import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import ts from "typescript";

const require=createRequire(import.meta.url);
const orderNumber="ORD-1700000000000-ABC123";
function load(path, mocks) {
  const out={};
  const {outputText}=ts.transpileModule(readFileSync(path,"utf8"),{
    fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}
  });
  new Function("exports","require",outputText)(out,id=>mocks[id]??require(id));
  return out;
}
function api(isAdmin, result={state:"ok"}) {
  const calls=[];
  const {fulfill}=load("src/lib/fulfillment.ts",{
    "server-only":{},
    "@/lib/memberSession":{getMemberSession:async()=>({authenticated:true,userId:17})},
    "@/app/admin/_server/getAdminSession":{getAdminSession:async()=>({authenticated:true,isAdmin,userId:23})},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc:async(name,args)=>{
      assert.equal(name,"direct_fulfillment_v1");
      calls.push(args);
      return {data:result};
    }})}
  });
  return {calls,send:body=>fulfill(new Request("https://example.test/api/fulfillment",{
    method:"POST",body:JSON.stringify(body)
  }))};
}
const job={orderNumber,action:"r_sendback",version:10,key:randomUUID(),reason:"Handover",carrier:"Carrier",tracking:"TEST123"};
test("declined return dispatch and confirmation require an administrator",async()=>{
  const {calls,send}=api(false);
  for(const action of ["r_sendback","r_sentback"])assert.equal((await send({...job,action})).status,403);
  assert.equal(calls.length,0);
});
test("validate tracking and forward only the admin session, version and operation fields",async()=>{
  const {calls,send}=api(true);
  for(const change of [{carrier:" "},{tracking:""},{version:null},{userId:17}])
    assert.equal((await send({...job,...change})).status,400);
  assert.equal(calls.length,0);
  assert.equal((await send(job)).status,200);
  const {action,orderNumber:number,...payload}=job;
  assert.deepEqual(calls,[{p_actor:"23",p_action:action,p_order:number,p_data:payload}]);
  const {version,reason}=job;
  assert.equal((await send({orderNumber,action:"r_sentback",version:version+1,key:randomUUID(),reason})).status,200);
  assert.equal(calls[1].p_action,"r_sentback");
  assert.equal(calls[1].p_data.tracking,undefined);
});
test("a stale dispatch cannot silently succeed or automatically retry",async()=>{
  const {calls,send}=api(true,{state:"conflict"});
  assert.equal((await send(job)).status,409);
  assert.equal(calls.length,1);
});
test("queue keeps rejected status and distinguishes outstanding shipments",async()=>{
  const items=[true,false].map(returnsPending=>({orderNumber,refundStatus:"rejected",returnsPending}));
  const {send}=api(true,{state:"ok",items});
  const response=await send({action:"queue",page:0});
  assert.deepEqual((await response.json()).detail,items);
});
function render(lang,admin,dispatched) {
  const detail={product:"Item",quantity:1,orderStatus:"completed",paymentStatus:"success",
    amount:1000,refundStatus:"rejected",returnsPending:true,
    events:dispatched?[{action:"r_sendback",tracking:"TEST123",at:0}]:[{action:"reject",at:0}],
    actions:admin?[dispatched?"r_sentback":"r_sendback"]:[]};
  const {default:Panel}=load("src/components/Fulfillment.tsx",{
    "./Fulfillment.module.css":{default:{}}, "@/lib/language":{useLanguage:()=>lang},
    "@/lib/carriers":{carrierPage:()=>null},"@/lib/refusal":{},
    react:{useState:v=>[v===null?detail:v],useRef:v=>({current:v})}
  });
  return renderToStaticMarkup(createElement(Panel,{orderNumber,admin}));
}
test("customer sees custody and tracking without a second exchange option",()=>{
  for(const lang of ["ko","en"]){
    const waiting=render(lang,false,false);
    assert.match(waiting,lang==="ko"?/상품 반송을 기다리고/:/awaiting shipment back/);
    assert.doesNotMatch(waiting,/<form|<select|<fieldset/);
    assert.match(render(lang,false,true),/TEST123/);
    assert.match(render(lang,true,false),/value="r_sendback"/);
    assert.match(render(lang,true,true),/value="r_sentback"/);
  }
});
