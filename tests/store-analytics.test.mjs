import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture() {
  const env = { VERCEL_ENV: "production" };
  const jobs = [], calls = [];
  const modules = {
    "server-only": {}, "next/server": { after: job => jobs.push(job) },
    "@/lib/supabase/admin": { getSupabaseAdminClient: () => ({ rpc(name, params) {
      calls.push({ name, params });
      return { abortSignal: async () => { throw Error("isolated failure"); } };
    } }) },
  };
  const load = file => {
    const exports = {};
    const js = ts.transpileModule(readFileSync("src/" + file + ".ts","utf8"),{
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
    }).outputText;
    vm.runInNewContext(js,{exports,require:id=>modules[id],process:{env},console:{warn(){}},URL,AbortSignal,Response});
    return exports;
  };
  modules["@/lib/analytics"] = load("lib/analytics");
  modules["@/lib/analyticsServer"] = load("lib/analyticsServer");
  modules["@/lib/catalogFields"] = load("lib/catalogFields");
  return { env, jobs, calls, ...modules["@/lib/analytics"], ...modules["@/lib/analyticsServer"],
    ...load("app/api/analytics/view/route") };
}

test("only category labels survive URL, ad, cookie and device input", () => {
  const f = fixture();
  const ref = "https://m.search.naver.com/private?identity=secret";
  assert.equal(f.classifySource(new URLSearchParams(), ref).channel,"naver");
  assert.equal(f.classifySource(new URLSearchParams(), "https://naver.com.invalid").channel,"other");
  const tags = new URLSearchParams("utm_source=ig&utm_medium=cpc&utm_campaign=secret&gclid=secret");
  const hit = f.viewData(new Headers({"user-agent":"iPhone secret","x-vercel-ip-country":"KR",
    cookie:"secret", "x-forwarded-for":"secret"}), "/products/nigajun-44", f.classifySource(tags, ref));
  assert.deepEqual({...hit},{p_channel:"instagram",p_medium:"paid",p_product:"nigajun-44",p_device:"mobile",p_country:"KR"});
  tags.append("utm_source","secret");
  assert.equal(f.classifySource(tags,ref).channel,"naver");
  assert.equal(f.consentSource("tonytony_source_v1=secret"),null);
});

test("conversion callbacks require consent and production, and failures stay outside checkout", async () => {
  const f=fixture(), origin="https://www.iamtonywang.com";
  const send=(cookie,base=origin)=>f.noteConversion(new Request(base,{headers:{cookie}}),{member:2,key:"fixture"});
  send(""); send("tonytony_source_v1=other?id=secret");
  const consent="auth=secret; tonytony_source_v1=naver";
  send(consent,"https://example.invalid");
  f.env.VERCEL_ENV="preview"; send(consent);
  assert.equal(f.jobs.length,0);
  f.env.VERCEL_ENV="production"; send(consent);
  assert.equal(f.jobs.length,1);
  assert.equal(f.calls.length,0);
  await f.jobs[0]();
  assert.deepEqual({...f.calls[0].params},{p_channel:"naver",p_member:"2",p_key:"fixture"});
});

test("client transitions reject cross-site and credentialed reports and unknown products",async()=>{
  const f=fixture(), origin="https://www.iamtonywang.com";
  const send=extra=>f.POST(new Request(origin+"/api/analytics/view",{method:"POST",headers:{
    origin,"sec-fetch-site":"same-origin","x-store-view":"nigajun-44",...extra}}));
  assert.equal((await send({cookie:"secret"})).status,403);
  assert.equal((await send({"sec-fetch-site":"cross-site"})).status,403);
  assert.equal((await send({"x-store-view":"private/path"})).status,400);
  assert.equal(f.calls.length,0);
  assert.equal((await send({})).status,204);
  assert.equal(f.calls[0].params.p_channel,"internal");
  f.env.VERCEL_ENV="preview";
  assert.equal((await send({})).status,403);
  assert.equal(f.calls.length,1);
});
