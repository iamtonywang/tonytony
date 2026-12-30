import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import ts from "typescript";

function load(file, imports, env) {
  const source=readFileSync(new URL("../src/"+file+".ts",import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const out={};
  Function("require","exports","process",outputText)(name=>imports[name],out,{env});
  return out;
}
const site="https://www.iamtonywang.com";
test("dispatch requires production and an unused ticket, binds job leases, separates failures",async()=>{
  const env={VERCEL_ENV:"preview"},finished=[];
  let allowed=false,claimed=0;
  const rpc=async(name,args)=>{
    if(name==="consume_alert_ticket_v1"){const data=allowed;allowed=false;return {data};}
    assert.equal(name,"alert_worker_v1");
    if(args.p_action==="claim"){
      claimed++;
      return {data:{ok:true,items:["1","2","3"].map(id=>({kind:"order",id,token:"lease"+id,channel:"email"}))}};
    }
    finished.push(args.p_data);return {data:{ok:true}};
  };
  const {dispatch}=load("lib/dispatchAlerts",{
    "@/lib/alerts":load("lib/alerts",{},env),
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc})},
    "@/lib/alertTransport":{sendAlert:async({id})=>{
      if(id==="3")throw Error("interrupted");
      return id==="1"?"sent":"unconfigured";
    }}
  },env);
  const call=async(origin=site,key="a".repeat(64))=>(await dispatch(new Request(origin+"/api/alerts/dispatch",{method:"POST",headers:{"x-alert-ticket":key}}))).status;
  assert.equal(await call(),404);
  env.VERCEL_ENV="production";
  assert.equal(await call("https://localhost"),404);
  assert.equal(await call(site,""),403);
  assert.equal(await call(),403);
  assert.equal(claimed,0);
  allowed=true;
  assert.equal(await call(),503);
  assert.equal(await call(),403);
  assert.equal(claimed,1);
  assert.deepEqual(finished,[{id:"1",token:"lease1",result:"sent"},{id:"2",token:"lease2",result:"failed"}]);
});
test("admin alert mutations use the session, reject other origins and unavailable delivery",async()=>{
  let isAdmin=false;
  const calls=[];
  const {POST}=load("app/api/admin/alerts/route",{
    "@/app/admin/_server/getAdminSession":{getAdminSession:async()=>({isAdmin,userId:17})},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc:async(_,a)=>{
      calls.push(a);return {data:{ok:true,devices:[{id:"9",time:"now",endpoint:"secret"}]}};
    }})},
    "@/lib/alertTransport":{pushReady:()=>false,emailReady:()=>false}
  },{});
  const call=(body,origin=site)=>POST(new Request(site+"/api/admin/alerts",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)}));
  assert.equal((await call({action:"list"})).status,403);
  isAdmin=true;
  assert.equal((await call({action:"read",all:true},"https://example.com")).status,403);
  assert.equal((await call({action:"settings",push:false,email:true})).status,400);
  assert.equal((await call({action:"claim"})).status,400);
  const body=await (await call({action:"list",userId:1})).json();
  assert.deepEqual(body.devices,[{id:"9",time:"now"}]);
  assert.deepEqual(calls,[{p_actor:17,p_action:"list",p_data:{}}]);
});
