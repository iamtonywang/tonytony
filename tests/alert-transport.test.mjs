import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as crypto from "node:crypto";
import vm from "node:vm";
import * as push from "web-push";
import ts from "typescript";

const source = ts.transpileModule(readFileSync("src/lib/alertTransport.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const pair = push.generateVAPIDKeys();
const env = {
  ALERT_TO: "owner@example.invalid",
  VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey,
  ALERT_FROM: "Shop <notify@example.invalid>", RESEND_API_KEY: "re_test",
};
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/only-a-fixture",
  keys: { auth: crypto.randomBytes(16).toString("base64url"), p256dh: push.generateVAPIDKeys().publicKey },
};
const email = { channel: "email", id: "a-1", title: "Notice", body: "Sample alert" };
const notification = { ...email, channel: "push", subscription };

function fixture(config = env, status = 200, response = { id: "accepted" }) {
  const calls = [], messages = [], exports = {};
  const modules = {
    "node:crypto": crypto, "server-only": {},
    "web-push": {
      generateRequestDetails(sub, data, options) {
        messages.push(JSON.parse(data));
        return push.generateRequestDetails(sub, data, options);
      },
    },
  };
  vm.runInNewContext(source, {
    exports, require: name => modules[name], Buffer, Headers, URL, AbortSignal,
    process: { env: config },
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (!status) throw new Error("private network failure");
      return Response.json(response, { status });
    },
  });
  return { ...exports, calls, messages };
}

test("provider onboarding only for a synthetic alert to the service owner",async()=>{
  const config={...env,ALERT_TO:"heytonywang@gmail.com",ALERT_FROM:undefined};
  const f=fixture(config);
  assert.equal(f.emailReady(),false);
  assert.equal(f.emailTestReady(),true);
  assert.equal(fixture({...config,ALERT_FROM:"onboarding@resend.dev"}).emailReady(),false);
  assert.equal(await f.sendAlert(email),"unconfigured");
  assert.equal(await f.sendAlert({...email,test:true}),"sent");
  assert.equal(f.calls.length,1);
  assert.equal(JSON.parse(f.calls[0].options.body).from,"onboarding@resend.dev");
  assert.equal(await fixture({...config,ALERT_TO:"other@example.invalid"}).sendAlert({...email,test:true}),"unconfigured");
});

test("missing or multiple recipients disable only email", async () => {
  for (const ALERT_TO of [undefined, "a@example.invalid,b@example.invalid", "a@example.invalid\r\nBcc: b@example.invalid"]) {
    const f = fixture({ ...env, ALERT_TO });
    assert.equal(f.pushReady(), true);
    assert.equal(await f.sendAlert(email), "unconfigured");
    assert.equal(f.calls.length, 0);
  }
});

test("missing or invalid channel credentials do not initiate requests", async () => {
  for (const invalid of [{}, { ...env, ALERT_FROM: "ab\r\ncc: bad@example.invalid",
    VAPID_PRIVATE_KEY: push.generateVAPIDKeys().privateKey },
  { ...env, RESEND_API_KEY: "wrong", VAPID_PRIVATE_KEY: Buffer.alloc(32).toString("base64url") }]) {
    const f = fixture(invalid);
    assert.equal(f.emailReady(), false);
    assert.equal(f.pushReady(), false);
    assert.equal(await f.sendAlert(email), "unconfigured");
    assert.equal(await f.sendAlert(notification), "unconfigured");
    assert.equal(f.calls.length, 0);
  }
});

test("push targets require standard HTTPS service hosts and valid subscription keys", async () => {
  const f = fixture();
  for (const endpoint of [subscription.endpoint, "https://web.push.apple.com/fixture",
    "https://updates.push.services.mozilla.com/wpush/v2/fixture", "https://wns2-bl2p.notify.windows.com/w/?token=fixture"]) {
    assert.equal(f.validSubscription({ ...subscription, endpoint }), true);
  }
  for (const endpoint of ["http://fcm.googleapis.com/a", "https://localhost/a", "https://127.0.0.1/a",
    "https://fcm.googleapis.com:443/a", "https://fcm.googleapis.com@localhost/a", "https://web.push.apple.com.evil.invalid/a",
    "https://badnotify.windows.com/a", "https://fcm.googleapis.com/a#bad", "https://fcm.googleapis.com/a/../b"]) {
    assert.equal(await f.sendAlert({ ...notification, subscription: { ...subscription, endpoint } }), "failed");
  }
  for (const patch of [{ auth: "bad" }, { p256dh: Buffer.alloc(65, 4).toString("base64url") }]) {
    assert.equal(f.validSubscription({ ...subscription, keys: { ...subscription.keys, ...patch } }), false);
  }
  assert.equal(f.calls.length, 0);
});

test("signed encrypted push contains only the fixed alert fields", async () => {
  const f = fixture(env, 201);
  assert.equal(f.pushReady(), true);
  assert.equal(await f.sendAlert(notification), "sent");
  const [{ url, options }] = f.calls;
  assert.equal(url, subscription.endpoint);
  assert.equal(options.redirect, "error");
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(options.headers.get("Content-Encoding"), "aes128gcm");
  assert.equal(options.headers.get("Urgency"), "normal");
  assert.equal(options.headers.get("TTL"), "3600");
  assert.match(options.headers.get("Authorization"), /^vapid /);
  assert.equal(Buffer.from(options.body).includes(email.body), false);
  assert.deepEqual(f.messages, [{ title: email.title, body: email.body, id: email.id }]);
});

test("order and diagnostic pushes request prompt delivery",async()=>{
  for(const extra of [{urgent:true},{test:true}]){
    const f=fixture(env,201);
    assert.equal(await f.sendAlert({...notification,...extra}),"sent");
    assert.equal(f.calls[0].options.headers.get("Urgency"),"high");
  }
});

test("Resend recipient, destination and idempotency remain fixed on retry", async () => {
  const f = fixture();
  assert.equal(f.emailReady(), true);
  assert.equal(await f.sendAlert({ ...email, id: "bad\nvalue" }), "failed");
  assert.equal(await f.sendAlert({ ...email, title: "bad\rvalue" }), "failed");
  assert.equal(f.calls.length, 0);
  for (let i = 0; i < 2; i++) {
    assert.equal(await f.sendAlert({ ...email, to: ["other@example.invalid"] }), "sent");
    const { url, options } = f.calls[i];
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers.get("Idempotency-Key"), "tonytony-alert/a-1");
    assert.deepEqual(JSON.parse(options.body), {
      from: env.ALERT_FROM, to: [env.ALERT_TO], subject: email.title,
      text: email.body + "\n\nhttps://www.iamtonywang.com/admin/alerts",
    });
  }
});

test("provider failures distinguish temporary issues from expired devices", async () => {
  for (const job of [notification, email]) {
    for (const status of [0, 408, 429, 503]) assert.equal(await fixture(env, status).sendAlert(job), "retry");
    for (const status of [400, 401, 403]) assert.equal(await fixture(env, status).sendAlert(job), "failed");
    for (const status of [404, 410]) {
      assert.equal(await fixture(env, status).sendAlert(job), job.channel === "push" ? "gone" : "failed");
    }
  }
  assert.equal(await fixture(env, 409, { name: "concurrent_idempotent_requests" }).sendAlert(email), "retry");
  assert.equal(await fixture(env, 409, { name: "invalid_idempotent_request" }).sendAlert(email), "failed");
  assert.equal(await fixture(env, 200, {}).sendAlert(email), "retry");
});
