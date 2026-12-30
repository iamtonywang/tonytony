import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as crypto from "node:crypto";
import vm from "node:vm";
import ts from "typescript";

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
      return respond();
    },
  });
  return { ...exports, calls };
}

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
