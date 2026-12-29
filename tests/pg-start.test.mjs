import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import * as crypto from "node:crypto";
import ts from "typescript";

const origin = "https://www.iamtonywang.com";
const intent = { orderId: "ORD-1700000000000-A123BC", paymentKey: "fixture", amount: 1900 };
const scripts = ["checkoutAccess", "tossPayment"].map(name => [name, ts.transpileModule(
  readFileSync("src/lib/" + name + ".ts", "utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022}},
).outputText]);

function fixture(overrides = {}, claim = "confirm") {
  const env = {
    VERCEL_ENV:"production", TOSS_LIVE_ENABLED:"true", TOSS_REFUNDS_ENABLED:"true",
    TOSS_CLIENT_KEY:"live_ck_fixture", TOSS_SECRET_KEY:"live_sk_fixture",
    TOSS_MID:"test_store", TOSS_VERIFIED_MID:"test_store", ...overrides,
  };
  const calls = [];
  const modules = {
    "server-only":{}, "node:crypto":crypto,
    "@/lib/memberSession":{getMemberSession:async () => {
      calls.push("session");
      return {authenticated:true, userId:7};
    }},
    "@/lib/supabase/admin":{getSupabaseAdminClient:() => ({rpc:async (name, p) => {
      assert.equal(name, "direct_payment_v1");
      assert.equal(p.p_member, "7");
      calls.push(p.p_action);
      if (p.p_action === "prepare") return {data:{state:"ready", currency:"KRW", orderId:intent.orderId, amount:intent.amount}};
      return {data:{state:p.p_action === "claim" ? claim : "paid"}};
    }})},
  };
  const fetch = async (_, opts) => {
    calls.push(opts.method);
    return Response.json({...intent, status:"DONE", currency:"KRW", method:"CARD", type:"NORMAL",
      totalAmount:intent.amount, balanceAmount:intent.amount, mId:env.TOSS_MID, approvedAt:"2026-01-01T00:00:00Z"});
  };
  for (const [name, code] of scripts) {
    const exports = {};
    vm.runInNewContext(code,{exports, require:key=>modules[key], process:{env}, Buffer, URL, Response, AbortSignal, fetch});
    modules["@/lib/"+name] = exports;
  }
  return {
    calls,
    enabled:modules["@/lib/checkoutAccess"].orderCreationEnabled(origin),
    send:(mode, source = origin) => modules["@/lib/tossPayment"].handlePayment(
      new Request(origin+"/api/payments/"+mode,{method:"POST", headers:{origin:source}, body:JSON.stringify(intent)}), mode),
  };
}

test("payment initiation and authorization require the same live card readiness as new orders", async () => {
  for (const env of [{TOSS_MID:""}, {TOSS_VERIFIED_MID:undefined}, {TOSS_VERIFIED_MID:"another_store"},
    {TOSS_REFUNDS_ENABLED:"false"}, {TOSS_REFUNDS_ENABLED:undefined}, {VERCEL_ENV:"preview"},
    {TOSS_LIVE_ENABLED:"false"}, {TOSS_CLIENT_KEY:undefined}, {TOSS_SECRET_KEY:"test_sk_fixture"}]) {
    const f = fixture(env);
    assert.equal(f.enabled,false);
    for (const mode of ["prepare","confirm"]) {
      const response = await f.send(mode);
      assert.equal(response.status,503);
      assert.equal((await response.json()).ok,false);
    }
    assert.deepEqual(f.calls,[]);
  }
  const denied = fixture();
  assert.equal((await denied.send("prepare","https://example.org")).status,503);
  assert.deepEqual(denied.calls,[]);
});

test("ready checkout authorizes once, repeated claims use lookup and paid orders skip the gateway", async () => {
  const ready = fixture();
  assert.equal(ready.enabled,true);
  const start = await ready.send("prepare");
  assert.equal(start.status,200);
  const data = await start.json();
  assert.equal(data.clientKey,"live_ck_fixture");
  assert.equal(data.amount,intent.amount);
  assert.ok(!JSON.stringify(data).includes("live_sk_"));
  assert.deepEqual(ready.calls,["session","prepare"]);
  for (const [state, actions] of [["confirm",["POST","record"]],["lookup",["GET","record"]],["paid",[]]]) {
    const f = fixture({},state);
    assert.equal((await f.send("confirm")).status,200);
    assert.deepEqual(f.calls,["session","claim",...actions]);
  }
});
