import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as crypto from "node:crypto";
import vm from "node:vm";
import ts from "typescript";
import { DatabaseSync } from "node:sqlite";
import { createRelay, initialize } from "../docs/stage34/relay.mjs";

const source = ts.transpileModule(readFileSync("src/lib/alertSms.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const env = {
  SOLAPI_API_KEY: "fixture", SOLAPI_API_SECRET: "synthetic_secret",
  SOLAPI_SENDER: "0212345678", ALERT_PHONE: "+821000000000",
};
const count = { total: 1, registeredSuccess: 1, registeredFailed: 0, sentFailed: 0 };
const group = { groupId: "test-group", status: "SENDING", count };
const accepted = { failedMessageList: [], groupInfo: group };

function fixture(config = {}, respond = () => Response.json(accepted)) {
  const calls = [], exports = {};
  vm.runInNewContext(source, {
    exports, require: name => ({ "node:crypto": crypto, "server-only": {} })[name],
    process: { env: { ...env, ...config } }, AbortSignal,
    fetch: async (url, options) => {
      calls.push({ url, options });
      return respond(options);
    },
  });
  return { ...exports, calls };
}

const relayConfig = {
  VERCEL_ENV: "production", SMS_RELAY_URL: "https://sms.example.invalid/v1/sms",
  SMS_RELAY_TOKEN: crypto.randomBytes(32).toString("hex"),
};

test("partial or unsafe relay setup cannot fall back to direct SMS", async () => {
  for (const changes of [
    { SMS_RELAY_TOKEN: undefined }, { SMS_RELAY_TOKEN: "weak" }, { VERCEL_ENV: "preview" },
    { SMS_RELAY_URL: undefined }, { SMS_RELAY_URL: "http://sms.example.invalid/v1/sms" },
    { SMS_RELAY_URL: "https://user@sms.example.invalid/v1/sms" },
  ]) {
    const f = fixture({ ...relayConfig, ...changes });
    assert.equal(f.smsReady(), false);
    assert.equal(await f.sendSms(false, "5"), "unconfigured");
    assert.equal(f.calls.length, 0);
  }
  const f = fixture(relayConfig, () => Response.json({ accepted: false }));
  assert.equal(await f.sendSms(false), "failed");
  assert.equal(f.calls.length, 0);
  assert.equal(await f.sendSms(false, "5"), "failed");
  assert.equal(f.calls.length, 1);
});

test("relay receives only signed metadata, consumes each job before sending, and ignores replays", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  initialize(db);
  const calls = [];
  const post = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 2) throw Error("lost acknowledgement");
    return Response.json(accepted);
  };
  const config = { ...env, SMS_RELAY_TOKEN: relayConfig.SMS_RELAY_TOKEN };
  const relay = createRelay(db, config, post);
  const f = fixture({ ...Object.fromEntries(Object.keys(env).map(k => [k, undefined])), ...relayConfig },
    async options => {
      const status = await relay(Buffer.from(options.body), options.headers["X-SMS-Signature"]);
      return Response.json({ accepted: status === 200 }, { status });
    });
  assert.equal(f.smsReady(), true);
  assert.deepEqual(await Promise.all([f.sendSms(false, "71"), f.sendSms(false, "71")]), ["sent", "failed"]);
  const { url, options } = f.calls[0];
  assert.equal(url, relayConfig.SMS_RELAY_URL);
  assert.equal(options.redirect, "error");
  assert.deepEqual(Object.keys(options.headers).sort(), ["Content-Type", "X-SMS-Signature"]);
  const payload = JSON.parse(options.body);
  assert.deepEqual(payload, { jobId: "71", test: false, at: payload.at });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.solapi.com/messages/v4/send-many/detail");
  assert.match(JSON.parse(calls[0].options.body).messages[0].text, /구매 요청/);
  assert.equal(await f.sendSms(true, "72"), "failed");
  const restarted = createRelay(db, config, post);
  const signed = data => {
    const body = JSON.stringify(data);
    return restarted(body, crypto.createHmac("sha256", config.SMS_RELAY_TOKEN).update(body).digest("hex"));
  };
  assert.equal(await signed({ ...payload, jobId: "72" }), 409);
  assert.equal(await signed({ ...payload, jobId: "73", test: true }), 409);
  assert.equal(await signed({ ...payload, jobId: "73", to: "override" }), 400);
  assert.equal(await signed({ ...payload, jobId: "73", at: 0 }), 403);
  assert.equal(await restarted(options.body, "0".repeat(64)), 403);
  assert.equal(calls.length, 2);
  assert.match(JSON.parse(calls[1].options.body).messages[0].text, /테스트/);
});

test("SMS requires a single +82 mobile recipient and server credentials", async () => {
  for (const config of [
    ...Object.keys(env).map(name => ({ [name]: undefined })),
    { SOLAPI_API_KEY: "key\r\ninvalid" }, { SOLAPI_API_SECRET: " " },
    { SOLAPI_SENDER: "+12025550100" }, { SOLAPI_SENDER: "010-0000-0000" },
    { ALERT_PHONE: "01000000000" }, { ALERT_PHONE: "+8201000000000" },
    { ALERT_PHONE: "+821000000000,+821000000001" },
  ]) {
    const f = fixture(config);
    assert.equal(f.smsReady(), false);
    assert.equal(await f.sendSms(false), "unconfigured");
    assert.equal(f.calls.length, 0);
  }
  const f = fixture();
  assert.equal(await f.sendSms({ text: "override" }), "failed");
  assert.equal(f.calls.length, 0);
});

test("SMS signs each fixed one-recipient message with a fresh salt and no order fields", async () => {
  const f = fixture({ SOLAPI_SENDER: "+82212345678" });
  assert.equal(f.smsReady(), true);
  const salts = new Set();
  for (const isTest of [false, true]) {
    assert.equal(await f.sendSms(isTest), "sent");
    const { url, options } = f.calls.at(-1);
    assert.equal(url, "https://api.solapi.com/messages/v4/send-many/detail");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal instanceof AbortSignal);
    const [, date, salt, signature] = options.headers.Authorization.match(
      /^HMAC-SHA256 apiKey=fixture, date=([^,]+), salt=([a-f0-9]{32}), signature=([a-f0-9]{64})$/);
    assert.equal(date, new Date(date).toISOString());
    assert.equal(signature, crypto.createHmac("sha256", env.SOLAPI_API_SECRET).update(date + salt).digest("hex"));
    salts.add(salt);
    const body = JSON.parse(options.body);
    const text = body.messages[0].text;
    assert.match(text, isTest ? /테스트.*실제 주문이 아닙니다/ : /새 구매 요청/);
    assert.ok(Buffer.byteLength(text) <= 90);
    assert.deepEqual(body, { messages: [{ from: "0212345678", to: "01000000000", type: "SMS", text }], allowDuplicates: false });
  }
  assert.equal(salts.size, 2);
  assert.equal(f.calls.length, 2);
});

test("SMS rejects uncertain, failed or inconsistent responses without retry", async () => {
  const result = changes => () => Response.json({ ...accepted, groupInfo: { ...group, ...changes } });
  for (const respond of [
    () => { throw new Error("timeout"); }, () => new Response("invalid"),
    () => Response.json(accepted, { status: 429 }), () => Response.json(accepted, { status: 503 }),
    () => Response.json({}), () => Response.json({ ...accepted, failedMessageList: [{}] }),
    result({ groupId: "" }), result({ status: "FAILED" }), result({ status: "PENDING" }),
    result({ count: { ...count, registeredSuccess: 0 } }), result({ count: { ...count, sentFailed: 1 } }),
    result({ status: "COMPLETE", count: { ...count, sentSuccess: 0 } }),
  ]) {
    const f = fixture({}, respond);
    assert.equal(await f.sendSms(false), "failed");
    assert.equal(f.calls.length, 1);
  }
  const f = fixture({}, result({ status: "COMPLETE", count: { ...count, sentSuccess: 1 } }));
  assert.equal(await f.sendSms(true), "sent");
});
