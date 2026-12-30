import "server-only";
import { createHmac, randomBytes } from "node:crypto";

const endpoint = "https://api.solapi.com/messages/v4/send-many/detail";
const crmPrefix = "https://api.solapi.com/crm-core/v1/webhooks/incoming/";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function smsConfig() {
  const { SMS_RELAY_URL: url, SMS_RELAY_TOKEN: token } = process.env;
  const { SOLAPI_CRM_URL: webhook, SOLAPI_CRM_SECRET: webhookSecret } = process.env;
  if (webhook !== undefined || webhookSecret !== undefined) {
    if (process.env.VERCEL_ENV !== "production" || url !== undefined || token !== undefined ||
        !webhook?.startsWith(crmPrefix) || !uuid.test(webhook.slice(crmPrefix.length)) ||
        !webhookSecret || !uuid.test(webhookSecret)) return null;
    return { mode: "crm" as const, webhook, webhookSecret };
  }
  if (url !== undefined || token !== undefined) {
    if (process.env.VERCEL_ENV !== "production" ||
        !url || url.length > 280 || !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\/v1\/sms$/.test(url) ||
        !token || !/^[a-f0-9]{64}$/.test(token)) return null;
    return { mode: "relay" as const, url, token };
  }
  const {
    SOLAPI_API_KEY: key, SOLAPI_API_SECRET: secret, SOLAPI_SENDER: sender, ALERT_PHONE: phone,
  } = process.env;
  if (!key || !/^[A-Za-z0-9_-]{1,128}$/.test(key) || !secret || !/^[!-~]{1,256}$/.test(secret) ||
      !sender || !phone || !/^\+8210\d{8}$/.test(phone)) return null;
  const from = sender.replace(/^\+82(?=[1-9])/, "0");
  if (!/^(?:0\d{8,10}|1[568]\d{6})$/.test(from)) return null;
  return { mode: "direct" as const, key, secret, from, to: phone.replace(/^\+82/, "0") };
}

export function smsReady(): boolean {
  return !!smsConfig();
}

export function crmConfigured(): boolean {
  return smsConfig()?.mode === "crm";
}

// The caller must durably claim the event once. Never repeat an ambiguous paid request.
// "sent" means accepted by SOLAPI, not confirmed handset delivery.
export async function sendSms(test: boolean, jobId?: string): Promise<"sent" | "failed" | "unconfigured"> {
  const config = smsConfig();
  if (!config) return "unconfigured";
  if (typeof test !== "boolean") return "failed";
  const text = test ? "[토니왕] 문자 알림 테스트입니다. 실제 주문이 아닙니다."
    : "[토니왕] 새 구매 요청이 있습니다. 관리자에서 확인하세요.";
  if (config.mode !== "direct" && (typeof jobId !== "string" || !/^[1-9]\d{0,18}$/.test(jobId))) return "failed";
  if (config.mode === "crm") {
    try {
      const response = await fetch(config.webhook, {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": config.webhookSecret,
          "x-idempotency-key": "tonywang-sms-" + jobId,
        },
        body: JSON.stringify({ data: { notice: text } }),
      });
      if (!response.ok) return "failed";
      const result = await response.json();
      return result?.success === true && result.enrolled === 1 && !result.deduplicated ? "sent" : "failed";
    } catch {
      return "failed";
    }
  }
  if (config.mode === "relay") {
    try {
      const body = JSON.stringify({jobId, test, at: Date.now()});
      const signature = createHmac("sha256", config.token).update(body).digest("hex");
      const response = await fetch(config.url, {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json", "X-SMS-Signature": signature }, body,
      });
      return response.status === 200 && (await response.json())?.accepted === true ? "sent" : "failed";
    } catch {
      return "failed";
    }
  }
  const { key, secret, from, to } = config;
  try {
    const date = new Date().toISOString();
    const salt = randomBytes(16).toString("hex");
    const signature = createHmac("sha256", secret).update(date + salt).digest("hex");
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`,
      },
      body: JSON.stringify({ messages: [{ from, to, type: "SMS", text }], allowDuplicates: false }),
    });
    if (!response.ok) return "failed";
    const { failedMessageList, groupInfo } = await response.json();
    const count = groupInfo?.count;
    return Array.isArray(failedMessageList) && failedMessageList.length === 0 &&
      typeof groupInfo?.groupId === "string" && groupInfo.groupId.trim() &&
      count?.total === 1 && count.registeredSuccess === 1 && count.registeredFailed === 0 &&
      count.sentFailed === 0 && (groupInfo.status === "SENDING" ||
        (groupInfo.status === "COMPLETE" && count.sentSuccess === 1)) ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
