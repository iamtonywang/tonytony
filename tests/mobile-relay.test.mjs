import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID,createHmac} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {initialize,createRelay} from "../docs/stage52/otp-relay.mjs";

test("mobile relay accepts one signed domestic code, rejects replay, malformed and ambiguous requests", async()=>{
  const db=new DatabaseSync(":memory:");
  initialize(db);
  const token=randomBytes(32).toString("hex");
  let calls=0;
  const relay=createRelay(db,{OTP_MODE:"production",OTP_RELAY_TOKEN:token,SOLAPI_API_KEY:"test",SOLAPI_API_SECRET:"test",SOLAPI_SENDER:"01000000000"},async(url,init)=>{
    if(url==="https://api.solapi.com/cash/v1/balance") return Response.json({balance:0,point:2200,autoRecharge:0});
    calls++;
    assert.equal(url,"https://api.solapi.com/messages/v4/send-many/detail");
    const {messages}=JSON.parse(init.body);
    assert.equal(messages.length,1);
    assert.equal(messages[0].to,"01000000001");
    assert.match(messages[0].text,/012345/);
    return Response.json(calls>1?{}:{failedMessageList:[],groupInfo:{groupId:"ok",status:"SENDING",count:{total:1,registeredSuccess:1,registeredFailed:0,sentFailed:0}}});
  });
  const sample={at:Date.now(),code:"012345",to:"01000000001",id:randomUUID()};
  const send=(fields={},secret=token)=>{
    const body=Buffer.from(JSON.stringify({...sample,...fields}));
    return relay(body,createHmac("sha256",secret).update(body).digest("hex"));
  };
  assert.equal(await send({},"bad"),403);
  assert.equal(await send({at:Date.now()-61000}),403);
  for(const patch of [{code:"12345"},{to:"+821000000001"},{text:"test"}]) assert.equal(await send(patch),400);
  assert.equal(await send(),200);
  assert.equal(await send(),409);
  for(let i=1;i<50;i++) assert.equal(await send({id:randomUUID()}),502);
  assert.equal(await send({id:randomUUID()}),409);
  assert.equal(calls,50);
  db.close();
});

test("pilot relay refuses missing scope, conflicting flags and all but the chosen phone",async()=>{
  const db=new DatabaseSync(":memory:");
  initialize(db);
  const token=randomBytes(32).toString("hex");
  const base={OTP_RELAY_TOKEN:token,SOLAPI_API_KEY:"test",SOLAPI_API_SECRET:"test",SOLAPI_SENDER:"01000000000"};
  const phone="01000000001";
  for(const scope of [{},{OTP_MODE:"pilot"},{OTP_MODE:"production",OTP_PILOT_PHONE:phone},{OTP_MODE:"pilot",OTP_PILOT_PHONE:"*"}])
    assert.throws(()=>createRelay(db,{...base,...scope},fetch),/scope/);
  let calls=0;
  const relay=createRelay(db,{...base,OTP_MODE:"pilot",OTP_PILOT_PHONE:phone},async()=>{
    calls++;
    return Response.json({},{status:503});
  });
  const send=to=>{
    const body=Buffer.from(JSON.stringify({id:randomUUID(),at:Date.now(),code:"012345",to}));
    return relay(body,createHmac("sha256",token).update(body).digest("hex"));
  };
  assert.equal(await send("01000000002"),403);
  assert.equal(calls,0);
  assert.equal(await send(phone),503);
  assert.equal(calls,1);
  db.close();
});

test("shared wallet protects order SMS and does not trigger automatic recharge",async()=>{
  const db=new DatabaseSync(":memory:");
  initialize(db);
  const token=randomBytes(32).toString("hex");
  let wallet,posts=0;
  const relay=createRelay(db,{OTP_MODE:"production",OTP_RELAY_TOKEN:token,SOLAPI_API_KEY:"test",SOLAPI_API_SECRET:"test",SOLAPI_SENDER:"01000000000"},async(url,init)=>{
    if(init.method==="POST")posts++;
    return Response.json(wallet);
  });
  for(wallet of [{balance:149,point:0,autoRecharge:0},{balance:0,point:210,autoRecharge:1},{balance:1000},{}]){
    const body=Buffer.from(JSON.stringify({id:randomUUID(),at:Date.now(),code:"123456",to:"01000000001"}));
    assert.equal(await relay(body,createHmac("sha256",token).update(body).digest("hex")),503);
  }
  assert.equal(posts,0);
  db.close();
});
