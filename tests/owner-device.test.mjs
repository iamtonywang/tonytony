import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const script=ts.transpileModule(readFileSync("src/app/admin/alerts/client.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const bytes=new Uint8Array(65).fill(4);
const key=Buffer.from(bytes).toString("base64url");
const active=()=>true;
function storage(){
  const data=new Map();
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
function lab(){
  const calls=[],api={},localStorage=storage(),sessionStorage=storage();
  const state={devices:[],mode:"ok",subscriptions:0,sub:null,now:Date.now()};
  const sub={options:{applicationServerKey:bytes.buffer},toJSON:()=>({endpoint:"private-endpoint",keys:{auth:"private-key"}})};
  const reg={active:{state:"activated"},pushManager:{
    getSubscription:async()=>state.sub,
    subscribe:async()=>{state.subscriptions++;return state.sub=sub;},
  }};
  const navigator={userAgent:"iPhone",standalone:true,serviceWorker:{register:async()=>reg},
    locks:{request:async(k,o,fn)=>fn({})}};
  const Notification={permission:"granted"};
  const window={Notification,PushManager:{},location:{origin:"https://shop.test"},isSecureContext:true,matchMedia:()=>({matches:false}),setTimeout,clearTimeout};
  const fetch=async(_,request)=>{
    const body=JSON.parse(request.body);calls.push(body);
    if(body.action==="list"){
      if(state.mode==="offline")throw Error("private-endpoint");
      return Response.json({ok:true,devices:state.devices});
    }
    if(body.action==="subscribe"){
      if(state.mode==="invalid")return Response.json({ok:false},{status:400});
      if(state.mode==="session")return Response.json({ok:false},{status:403});
      if(state.mode==="lost")throw Error("private-key");
      if(state.mode!=="missing")state.devices=[{id:"41"}];
      return Response.json({ok:true,id:"41"});
    }
    return Response.json({ok:true});
  };
  vm.runInNewContext(script,{exports:api,Error,AbortSignal,window,navigator,Notification,fetch,
    sessionStorage,localStorage,atob,btoa,crypto,TextEncoder,Date:{now:()=>state.now}});
  return {api,calls,reg,localStorage,sessionStorage,state,navigator,Notification};
}

test("refresh checks only the existing owner worker and never subscribes",async()=>{
  const {api,navigator,state,calls}=lab();
  let updates=0;
  const reg={scope:"https://shop.test/admin/",active:{scriptURL:"https://shop.test/owner-push.js"},update:async()=>{updates++}};
  navigator.serviceWorker.register=()=>assert.fail("unexpected registration");
  for(const item of [undefined,{...reg,scope:"https://shop.test/"},{...reg,active:null},{...reg,active:{scriptURL:"https://shop.test/other.js"}},{...reg,installing:{}},{...reg,waiting:{}},reg]){
    navigator.serviceWorker.getRegistration=async path=>{assert.equal(path,"/admin/");return item;};
    await api.updateOwnerWorker();
    assert.equal(updates,item===reg?1:0);
  }
  assert.equal(state.subscriptions,0);
  assert.deepEqual(calls,[]);
});

test("no permission prompts on setup, click starts subscription immediately and matches the saved ID",async()=>{
  const {api,reg,calls,state,navigator}=lab();
  navigator.standalone=false;
  await assert.rejects(api.preparePush(),/install/);
  navigator.standalone=true;
  assert.equal(await api.preparePush(),reg);
  assert.equal((await api.inspectDevice(reg,key,active)).fresh,true);
  assert.equal(state.subscriptions,0);assert.equal(calls.length,0);
  const saved=api.saveDevice(reg,key,true);
  assert.equal(state.subscriptions,1);
  assert.equal(await saved,"41");
  assert.deepEqual(calls.map(x=>x.action),["list","subscribe","list"]);
  state.mode="missing";state.devices=[{id:"42"}];
  await assert.rejects(api.saveDevice(reg,key),/missing/);
  state.mode="offline";
  await assert.rejects(api.saveDevice(reg,key),/verify/);
});

test("one interrupted first registration can resume once with the existing subscription",async()=>{
  const {api,reg,calls,state,localStorage,sessionStorage}=lab();
  state.mode="offline";
  await assert.rejects(api.saveDevice(reg,key,true),/save/);
  for(const store of [localStorage,sessionStorage]){
    assert.equal(store.data.size,1);
    for(const value of store.data.values()){
      assert.ok(!value.includes(key));assert.doesNotMatch(value,/private/);
    }
  }
  state.mode="ok";
  assert.equal((await api.inspectDevice(reg,key,active)).id,"41");
  state.devices=[];
  assert.equal((await api.inspectDevice(reg,key,active)).id,undefined);
  assert.equal(state.subscriptions,1);
  assert.equal(calls.filter(x=>x.action==="subscribe").length,1);
});

test("no implicit re-enrollment after cancellation, ambiguous save, stale intent or permission changes",async()=>{
  for(const scenario of ["existing","cancel","lost","invalid","session","expired","other","denied","different-key","other-tab","failed-resume"]){
    const {api,reg,calls,state,Notification,localStorage}=lab();
    state.mode=["lost","invalid","session"].includes(scenario)?scenario:"offline";
    await assert.rejects(api.saveDevice(reg,key,scenario!=="existing"));
    const before=calls.filter(x=>x.action==="subscribe").length;
    if(scenario==="cancel")api.cancelPending();
    if(scenario==="other-tab")localStorage.data.clear();
    if(scenario==="expired")state.now+=300000;
    if(scenario==="other")state.devices=[{id:"42"}];
    if(scenario==="denied")Notification.permission="denied";
    if(scenario==="failed-resume")await assert.rejects(api.inspectDevice(reg,key,active),/verify/);
    state.mode="ok";
    await api.inspectDevice(reg,scenario==="different-key"?"other":key,active);
    state.devices=[];Notification.permission="granted";
    await api.inspectDevice(reg,key,active);
    assert.equal(calls.filter(x=>x.action==="subscribe").length,before,scenario);
    assert.equal(state.subscriptions,1);
  }
});

test("a replaced browser subscription cannot inherit a saved device confirmation",async()=>{
  const {api,reg,state,localStorage,calls}=lab();
  const id=await api.saveDevice(reg,key);
  localStorage.setItem("tonywang:push-device",id);
  assert.equal((await api.inspectDevice(reg,key,active)).id,id);
  assert.equal((await api.inspectDevice(reg,"wrong",active)).id,undefined);
  for(const value of localStorage.data.values())assert.doesNotMatch(value,/private/);
  state.sub={...state.sub,toJSON:()=>({endpoint:"changed",keys:{auth:"private-key"}})};
  assert.equal((await api.inspectDevice(reg,key,active)).id,undefined);
  assert.equal(calls.filter(c=>c.action==="subscribe").length,1);
});

test("diagnostics transmit only fixed codes, never a raw exception or subscription",()=>{
  const {api,calls}=lab();
  assert.equal(api.diagnose(new Error("secret detail"),"subscription"),"subscription");
  assert.equal(api.diagnose(new Error("missing"),"save"),"missing");
  assert.deepEqual(calls,[{action:"diagnose",reason:"subscription"},{action:"diagnose",reason:"missing"}]);
});
