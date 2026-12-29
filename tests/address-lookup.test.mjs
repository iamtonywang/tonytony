import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import ts from "typescript";

function load(file) {
  const exports={};
  const code=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
  }}).outputText;
  vm.runInNewContext(code,{exports,require:()=>({}),Response,crypto});
  return exports;
}

test("one lookup event supplies both fields and keeps postal-code leading zeros",()=>{
  const {postalPair}=load("src/components/PostcodeLookup.tsx");
  const good=postalPair({zonecode:"01234",address:"  Test  ",ignored:"detail"});
  assert.equal(good.zipcode,"01234");
  assert.equal(good.address1,"Test");
  assert.equal(Object.keys(good).length,2);
  for(const data of [null,{}, {zonecode:12345,address:"Test"},{zonecode:"1234",address:"Test"},
    {zonecode:"12345",address:" "},{zonecode:"12345",address:"line\n2"},{zonecode:"12345",address:"a".repeat(251)}]){
    assert.equal(postalPair(data),null);
  }
});

test("lookup uses a separate window with no opener, personal form fields or referrer",async()=>{
  const {GET}=load("src/app/postcode/route.ts");
  const res=GET();
  assert.equal(res.headers.get("Referrer-Policy"),"no-referrer");
  const html=await res.text();
  const policy=res.headers.get("Content-Security-Policy");
  for(const key of ["default-src","frame-ancestors","connect-src","form-action","worker-src"]) assert.ok(policy.includes(key+" 'none'"));
  const nonce=html.match(/<script nonce="([0-9a-f]{32})">/)[1];
  assert.ok(policy.includes("script-src 'nonce-"+nonce+"' https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"));
  assert.ok(policy.includes("frame-src https://postcode.map.kakao.com"));
  assert.ok(!GET().headers.get("Content-Security-Policy").includes(nonce));
  assert.match(html,/https:\/\/t1\.kakaocdn\.net\/mapjsapi\/bundle\/postcode\/prod\/postcode\.v2\.js/);
  assert.doesNotMatch(html,/address2|realName|password|receiverName|phone|localStorage|sessionStorage/i);
  assert.match(readFileSync("src/components/PostcodeLookup.tsx","utf8"),/noopener,noreferrer/);
});
