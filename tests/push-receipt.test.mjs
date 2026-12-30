import { test } from "node:test";
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as push from "web-push";

const site = "https://www.iamtonywang.com";
const script = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
function fixture() {
  const pair = push.generateVAPIDKeys();
  const env = { VERCEL_ENV:"production", CRON_SECRET:crypto.randomBytes(32).toString("hex"),
    VAPID_PUBLIC_KEY:pair.publicKey,VAPID_PRIVATE_KEY:pair.privateKey };
  const messages = [], logs = [], events = {}, reports = [], opened = [], shown = [];
  const modules = { "node:crypto":crypto, "server-only":{}, "web-push":{
    generateRequestDetails(sub, body, options) {
      messages.push(JSON.parse(body));
      return push.generateRequestDetails(sub, body, options);
    },
  }};
  function load(file) {
    const exports = {};
    const js = ts.transpileModule(script(file), {compilerOptions:{
      target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS,
    }}).outputText;
    vm.runInNewContext(js, {exports, require:k=>modules[k], process:{env}, Buffer, URL,
      Headers, AbortSignal, Response, fetch:async()=>new Response(null,{status:201}),
      console:{info:(...args)=>logs.push(args)}});
    return exports;
  }
  const transport=modules["@/lib/alertTransport"]=load("src/lib/alertTransport.ts");
  const {POST}=load("src/app/api/alerts/push-receipt/route.ts");
  const subscription={endpoint:"https://web.push.apple.com/example", keys:{
    p256dh:push.generateVAPIDKeys().publicKey, auth:crypto.randomBytes(16).toString("base64url"),
  }};
  const send=async flag=>{
    assert.equal(await transport.sendAlert({id:"91",channel:"push",subscription,
      title:"Mock",body:"Message",test:flag}),"sent");
    return messages.at(-1);
  };
  const post=(body,origin=site)=>POST(new Request(origin+"/api/alerts/push-receipt",{
    method:"POST",headers:{"Content-Type":"text/plain"},body,
  }));
  const state={};
  const self={location:{origin:site},addEventListener:(name,fn)=>{events[name]=fn;},
    registration:{showNotification:async(title,opts)=>{
      if(state.reject)throw Error("blocked");
      shown.push(opts);
    }},
    clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(script("public/owner-push.js"),{self,URL,AbortSignal,
    fetch:async(url,opts)=>{
      reports.push({url,opts});
      if(state.offline || (state.once && reports.length===1))throw Error("offline");
      return post(opts.body);
    }});
  const trigger=async(name,msg)=>{
    let done;
    events[name]({data:{json:()=>msg},notification:{data:shown.at(-1)?.data,close(){}},
      waitUntil:p=>{done=p;}});
    await done;
  };
  return {env,logs,send,post,state,trigger,reports,opened,shown};
}

test("only encrypted test notifications report display and click with a common opaque tag",async()=>{
  const f=fixture();
  const order=await f.send(false);
  assert.deepEqual(order,{title:"Mock",body:"Message",id:"91"});
  await f.trigger("push",order);
  await f.trigger("notificationclick");
  assert.equal(f.reports.length,0);
  const msg=await f.send(true);
  await f.trigger("push",msg);
  assert.equal(f.logs.length,3);
  assert.deepEqual(Object.keys(f.shown.at(-1).data),["clicked"]);
  await f.trigger("notificationclick");
  const nonce=f.logs[0][3];
  assert.match(nonce,/^[a-f0-9]{32}$/);
  assert.deepEqual(f.logs[0],["[owner-push-test]","provider",201,nonce]);
  assert.deepEqual(f.logs.slice(1).map(r=>r[1]).sort(),["clicked","received","shown"]);
  assert.ok(f.logs.slice(1).every(r=>r[2]===nonce));
  assert.equal(f.opened.at(-1),site+"/admin/alerts");
  for(const {url,opts} of f.reports){
    assert.equal(url,"/api/alerts/push-receipt");
    assert.equal(opts.credentials,"omit");
    assert.equal(opts.redirect,"error");
    assert.equal(opts.referrerPolicy,"no-referrer");
    assert.ok(!opts.body.includes(f.env.CRON_SECRET));
  }
});

test("invalid signatures, wrong event, expired or overlong tickets and non-production are rejected",async()=>{
  const f=fixture();
  const {shown}= (await f.send(true)).receipts;
  const sign=seconds=>{
    const value="shown."+"0".repeat(32)+"."+(Math.floor(Date.now()/1000)+seconds);
    return value+"."+crypto.createHmac("sha256",f.env.CRON_SECRET).update("owner-push-test:v1:"+value).digest("hex");
  };
  for(const body of [shown.replace("shown","clicked"),shown.replace("shown","failed"),shown+"a",shown.slice(0,-64)+"0".repeat(64),sign(-1),sign(4400)])
    assert.equal((await f.post(body)).status,403);
  assert.equal((await f.post("x".repeat(129))).status,400);
  assert.equal((await f.post(shown,"https://example.invalid")).status,404);
  assert.equal(f.logs.length,1); // provider only
  assert.equal((await f.post(sign(3600))).status,204);
  f.env.VERCEL_ENV="preview";
  assert.equal((await f.post(shown)).status,404);
  assert.equal((await f.send(true)).receipts,undefined);
  assert.equal(f.logs.length,2);
});

test("display failure is distinct from receipt and offline reports cannot prevent opening the inbox",async()=>{
  const f=fixture(), msg=await f.send(true);
  f.state.reject=true;
  await assert.rejects(f.trigger("push",msg),/blocked/);
  assert.deepEqual(f.reports.map(r=>r.opts.body.split(".")[0]).sort(),["failed","received"]);
  f.state.reject=false;
  f.state.offline=true;
  await f.trigger("push",msg);
  await f.trigger("notificationclick");
  assert.equal(f.shown.length,1);
  assert.equal(f.reports.length,8);
  assert.deepEqual(f.opened,[site+"/admin/alerts"]);
  assert.equal(f.logs.length,3);
});

test("retry a transient report error without repeating the notification",async()=>{
  const f=fixture(), msg=await f.send(true);
  f.state.once=true;
  await f.trigger("push",msg);
  assert.equal(f.shown.length,1);
  assert.equal(f.reports.length,3);
  assert.deepEqual(f.logs.slice(1).map(r=>r[1]).sort(),["received","shown"]);
});
