import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

function load(file,mocks) {
  const js=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
  }}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,require:name=>mocks[name],Response,URL});
  return exports;
}

test("carrier links allow verified lookup forms only without forwarding a waybill",()=>{
  const {carrierPage}=load("src/lib/carriers.ts",{});
  for(const [input,domain] of [["CJ 대한통운","www.cjlogistics.com"],["한진택배","www.hanjin.com"],
      ["우체국 택배","trace.epost.go.kr"],["일양로지스","www.ilyanglogis.com"]]) {
    const link=new URL(carrierPage(input));
    assert.equal(link.hostname,domain);assert.equal(link.protocol,"https:");
  }
  for(const value of [null,"","https://other.example","CJ대한통운 123456789","한진택배.example"]) assert.equal(carrierPage(value),undefined);
});

test("exchange inquiry binds identity, rejects invalid input and reports retries",async()=>{
  const calls=[];
  let signedIn=true;
  let result="ok";
  const {POST}=load("src/app/api/mypage/exchange/route.ts",{
    "@/lib/memberSession":{getMemberSession:async()=>({authenticated:signedIn,userId:"28"})},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc:async(name,args)=>{
      calls.push({name,...args});return {data:result};
    }})}
  });
  const orderNumber="ORD-1234567890123-123ABC";
  const post=(extra={},origin="https://shop.example")=>POST(new Request("https://shop.example/api/mypage/exchange",{
    headers:{origin},method:"POST",body:JSON.stringify({orderNumber,category:"wrong",...extra})
  }));
  assert.equal((await post({},"https://other.example")).status,403);
  signedIn=false;
  assert.equal((await post()).status,401);
  signedIn=true;
  for (const body of [{orderNumber:"fake"},{category:"unlisted"},{content:"private"},{actor:"1"},{isPrivate:false}])
    assert.equal((await post(body)).status,400);
  assert.equal(calls.length,0);
  assert.equal((await post()).status,200);
  assert.deepEqual(calls[0],{name:"exchange_inquiry_v1",actor:"28",number_text:orderNumber,category:"wrong"});
  result="exists";
  assert.match((await (await post()).json()).message,/이미 접수/);
  result="denied";
  assert.equal((await post()).status,403);
  result=null;
  assert.equal((await post()).status,503);
});

test("order-time terms render charged shipping and exchange fees without exposing unrelated fields",()=>{
  const {ReceiptTerms}=load("src/components/Fulfillment.tsx",{
    "react/jsx-runtime":jsx,react:{}, "next/link":{default:"a"}, "./Fulfillment.module.css":{default:{}}
  });
  assert.equal(ReceiptTerms({terms:null}),null);
  const html=renderToStaticMarkup(ReceiptTerms({terms:{
    shipping:4000,base:0,extra:2500,delivery:"출고 안내",returns:"반품 안내",
    returnAddress:"회수지 테스트",returnFee:3000,exchangeFee:6000,source:"internal-only",
  }}));
  assert.match(html,/2,500원/);
  assert.match(html,/6,000원/);
  assert.match(html,/회수지 테스트/);
  assert.doesNotMatch(html,/4,000원|internal-only/);
});
