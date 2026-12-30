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
  const relay=createRelay(db,{OTP_RELAY_TOKEN:token,SOLAPI_API_KEY:"test",SOLAPI_API_SECRET:"test",SOLAPI_SENDER:"01000000000"},async(url,init)=>{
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
  for(let i=1;i<10;i++) assert.equal(await send({id:randomUUID()}),502);
  assert.equal(await send({id:randomUUID()}),409);
  assert.equal(calls,10);
  db.close();
});
