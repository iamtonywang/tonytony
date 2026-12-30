import "server-only";
import { createECDH, ECDH, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { generateRequestDetails } from "web-push";

type Subscription = { endpoint: string; keys: { auth: string; p256dh: string } };
type Alert = {
  channel: "email" | "push";
  test?: boolean;
  urgent?: boolean;
  subscription?: Subscription;
  id: string;
  title: string;
  body: string;
};
type Result = "sent" | "retry" | "gone" | "failed" | "unconfigured";

const pushContact = "heytonywang@gmail.com";
const inbox = "https://www.iamtonywang.com/admin/alerts";
const pushHosts = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
const curve = "prime256v1";

function canonicalKey(value: unknown, size: number): value is string {
  if (typeof value !== "string" || value.length !== Math.ceil(size * 4 / 3)) return false;
  const bytes = Buffer.from(value, "base64url");
  return bytes.length === size && bytes.toString("base64url") === value;
}

export function validSubscription(input: unknown): input is Subscription {
  return subscriptionIssue(input) === null;
}

export function subscriptionIssue(input: unknown) {
  if (!input || typeof input !== "object") return "format";
  const { endpoint, keys } = input as Partial<Subscription>;
  if (typeof endpoint !== "string" || endpoint.length > 2048 ||
      !/^https:\/\/[a-z0-9.-]+\/[^\s#\\]+$/.test(endpoint)) return "endpoint";
  if (!canonicalKey(keys?.auth, 16) || !canonicalKey(keys.p256dh, 65)) return "encoding";
  try {
    const url = new URL(endpoint);
    if (url.href !== endpoint || url.pathname === "/" ||
        !(pushHosts.has(url.hostname) || /^(?:[a-z0-9-]{1,63}\.)+notify\.windows\.com$/.test(url.hostname))) return "provider";
    const point = Buffer.from(keys.p256dh, "base64url");
    return point[0] === 4 && point.equals(ECDH.convertKey(point, curve) as Buffer) ? null : "point";
  } catch {
    return "invalid";
  }
}

function vapid() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
  if (!canonicalKey(publicKey, 65) || !canonicalKey(privateKey, 32)) return null;
  try {
    const pair = createECDH(curve);
    pair.setPrivateKey(Buffer.from(privateKey, "base64url"));
    if (pair.getPublicKey().toString("base64url") !== publicKey) return null;
    return { subject: "mailto:" + pushContact, publicKey, privateKey };
  } catch {
    return null;
  }
}

function emailConfig(test=false) {
  const { RESEND_API_KEY: key, ALERT_FROM, ALERT_TO: to } = process.env;
  // Only the synthetic test job may use the provider's self-test sender.
  const from=ALERT_FROM || (test && to===pushContact ? "onboarding@resend.dev" : undefined);
  if (!to || to.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to)) return null;
  if (!key || !/^re_[A-Za-z0-9_-]+$/.test(key) || !from || from.length > 320 ||
      /[\r\n]/.test(from)) return null;
  const address = from.match(/^[^<>]+<([^<>]+)>$/)?.[1] ?? from;
  if (/@(?:[^@]+\.)?resend\.dev$/i.test(address) &&
      (!test || address!=="onboarding@resend.dev" || to!==pushContact)) return null;
  return /^[^\s<>,@]+@[^\s<>,@]+\.[^\s<>,@]+$/.test(address) ? { key, from, to } : null;
}

export const pushReady = () => !!vapid();
export const emailReady = () => !!emailConfig();
export const emailTestReady = () => !!emailConfig(true);

// Allow for delayed deliveries and a short reporting window after the last delivery.
const pushTTL = 3600;
const receiptLifetime = pushTTL + 600;
function signReceipt(value: string, secret: string) {
  return createHmac("sha256", secret).update("owner-push-test:v1:" + value).digest("hex");
}

function testReceipts() {
  const secret = process.env.CRON_SECRET;
  if (process.env.VERCEL_ENV !== "production" || !secret || secret.trim().length < 32) return;
  const nonce = randomBytes(16).toString("hex");
  const expires = Math.floor(Date.now() / 1000) + receiptLifetime;
  const issue = (event: "received" | "shown" | "failed" | "clicked") => {
    const value = [event, nonce, expires].join(".");
    return value + "." + signReceipt(value, secret);
  };
  return { received: issue("received"), shown: issue("shown"), failed: issue("failed"), clicked: issue("clicked") };
}

export function verifyPushReceipt(ticket: string) {
  const secret = process.env.CRON_SECRET;
  if (process.env.VERCEL_ENV !== "production" || !secret || secret.trim().length < 32) return null;
  const match = /^(received|shown|failed|clicked)\.([a-f0-9]{32})\.(\d{10})\.([a-f0-9]{64})$/.exec(ticket);
  if (!match) return null;
  const [, event, nonce, expires, signature] = match;
  const now = Math.floor(Date.now() / 1000);
  if (+expires <= now || +expires > now + receiptLifetime) return null;
  const expected = signReceipt([event, nonce, expires].join("."), secret);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex")) ? { event, nonce } : null;
}

export async function sendAlert(job: Alert): Promise<Result> {
  const { id, title, body, channel, subscription } = job;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_.:-]{1,128}$/.test(id) ||
      typeof title !== "string" || !title || /[\r\n]/.test(title) ||
      typeof body !== "string" || !body) return "failed";
  let endpoint: string;
  let headers: Headers;
  let testNonce: string | undefined;
  let payload: BodyInit;
  if (channel === "email") {
    const sender = emailConfig(job.test===true);
    if (!sender) return "unconfigured";
    endpoint = "https://api.resend.com/emails";
    headers = new Headers({
      Authorization: "Bearer " + sender.key,
      "Content-Type": "application/json",
      "Idempotency-Key": "tonytony-alert/" + id,
    });
    payload = JSON.stringify({ from: sender.from, to: [sender.to], subject: title, text: body + "\n\n" + inbox });
  } else if (channel === "push") {
    const vapidDetails = vapid();
    if (!vapidDetails) return "unconfigured";
    if (!validSubscription(subscription)) return "failed";
    endpoint = subscription.endpoint;
    try {
      const receipts = job.test === true ? testReceipts() : undefined;
      testNonce = receipts?.received.split(".")[1];
      const details = generateRequestDetails(subscription, JSON.stringify({ title, body, id, receipts }), {
        vapidDetails, TTL: pushTTL, contentEncoding: "aes128gcm",
        urgency: job.urgent || job.test ? "high" : "normal",
      });
      headers = new Headers();
      for (const [name, value] of Object.entries(details.headers)) headers.set(name, String(value));
      payload = new Uint8Array(details.body);
    } catch {
      return "failed";
    }
  } else return "failed";

  // Use a wall-clock deadline and forbid redirects even after the URL passed validation.
  // Never return provider bodies, credentials or subscription URLs to the worker.
  try {
    const res = await fetch(endpoint, {
      method: "POST", headers, body: payload, cache: "no-store",
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (channel === "email" && (res.ok || res.status === 409)) {
      const result = await res.json();
      if (res.status === 409) return result?.name === "concurrent_idempotent_requests" ? "retry" : "failed";
      return typeof result?.id === "string" && result.id ? "sent" : "retry";
    }
    if (testNonce) console.info("[owner-push-test]", "provider", res.status, testNonce);
    await res.body?.cancel();
    if (res.ok) return "sent";
    if (channel === "push" && (res.status === 404 || res.status === 410)) return "gone";
    return res.status === 408 || res.status === 429 || res.status >= 500 ? "retry" : "failed";
  } catch {
    return "retry";
  }
}
