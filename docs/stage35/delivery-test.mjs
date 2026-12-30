import vm from 'node:vm';
import ts from 'typescript';
import * as push from 'web-push';
// node docs/stage35/delivery-test.mjs <directory containing pg and @embedded-postgres/...>
// Dedicated, ephemeral cluster only. Never accepts database connection settings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const modules = path.resolve(process.argv[2] || 'node_modules');
const { Client } = createRequire(import.meta.url)(path.join(modules, 'pg'));
const system = process.platform === 'win32' ? 'windows' : process.platform;
const binaries = path.join(modules, '@embedded-postgres', system + '-' + process.arch, 'native/bin');
const dir = fs.mkdtempSync(path.join(tmpdir(), 'alerts-pg-'));
const port = crypto.randomInt(46001, 49000), password = crypto.randomBytes(32).toString('hex');
const run = (name, args) => {
  const r = spawnSync(path.join(binaries, name + (system === 'windows' ? '.exe' : '')), args,
    { windowsHide: true, timeout: 30000, encoding: 'utf8', stdio: name === 'pg_ctl' ? 'ignore' : 'pipe' });
  if (r.status !== 0) throw r.error || Error(name + ' ' + r.stderr);
};
const ctl = (...args) => run('pg_ctl', ['-w', '-t', '20', ...args]);
let started = false;
const clients = [];
async function connect() {
  const c = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres', password, ssl: false,
    connectionTimeoutMillis: 4000, query_timeout: 7000 });
  await c.connect(); clients.push(c); return c;
}
async function test() {
  const pwfile = path.join(dir, 'password');
  fs.writeFileSync(pwfile, password + '\n', {flag:'wx',mode:0o600});
  try {
    run('initdb', ['-N', '-D', path.join(dir,'db'), '-U', 'postgres', '--no-locale', '-E', 'UTF8', '-A', 'scram-sha-256', '--pwfile=' + pwfile]);
  } finally { fs.unlinkSync(pwfile); }
  ctl('-D',path.join(dir,'db'),'-l',path.join(dir,'test.log'),'-o','-h 127.0.0.1 -p '+port,'start'); started=true;
  const db = await connect(), left = await connect(), right = await connect();
  const sql = (q,params) => db.query(q,params);
  const count = async q => (await sql('select count(*)::int n from '+q)).rows[0].n;
  const admin = async (action, payload={}, actor=1) => (await left.query(
    'select public.alert_admin_v1($1,$2,$3) v',[actor,action,payload])).rows[0].v;
  const work = async (action,payload={},client=left) => (await client.query(
    'select public.alert_worker_v1($1,$2) v',[action,payload])).rows[0].v;

  const stage32 = fs.readFileSync(new URL('../stage32/alerts.sql',import.meta.url),'utf8');
  const migration = fs.readFileSync(new URL('../stage33/sms.sql',import.meta.url),'utf8');
  console.log((await sql('show server_version')).rows[0],crypto.createHash('sha256').update(migration).digest('hex'));
  await sql(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema direct_store;
    create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
    create type user_status as enum('active','blocked','withdrawn');
    create type payment_status as enum('cancelled','pending','success','failed','refunded');
    create type order_status as enum('cancelled','pending','preparing','shipped','completed','paid','refunded');
    create type refund_status as enum('requested','approved','rejected','completed');
    create type inquiry_status as enum('active','hidden','deleted','answered');
    create type review_status as enum('active','hidden','deleted');
    create table public.users(id bigint primary key,user_status user_status default 'active',auth_user_id uuid);
    create table public.admins(id bigint,user_id bigint,granted_at timestamptz,admin_role text,admin_status text);
    create table direct_store.shop_owner(singleton boolean,staff bigint,member bigint unique,identity_ref uuid,granted_at timestamptz);
    create table public.inquiries(id bigint,inquiry_status inquiry_status,content text);
    create table public.reviews(id bigint,review_status review_status);
    create table public.orders(id bigint,order_status order_status,payment_status payment_status);
    create table public.payments(id bigint,order_id bigint,payment_status payment_status);
    create table public.refunds(id bigint,order_id bigint,refund_status refund_status);
    create table direct_store.exchange_requests(order_id bigint,inquiry_id bigint);
    create table direct_store.offers(product_id bigint,enabled boolean,available int);
    insert into auth.users values(gen_random_uuid(),now());
    insert into public.users select 1,'active',id from auth.users;
    insert into public.admins values(4,1,now(),'super_admin','active');
    insert into direct_store.shop_owner select true,4,1,id,now() from auth.users;
    begin; ${stage32} commit;`);
  const latest = fs.readFileSync(new URL('../stage34/test-delivery.sql',import.meta.url),'utf8');
  const scheduler = fs.readFileSync(new URL('../stage32/scheduler.sql',import.meta.url),'utf8');
  const tickets = scheduler.slice(scheduler.indexOf('create table shop_alerts.wakeups'),scheduler.indexOf('create function shop_alerts.wake('));
  await sql('begin;'+migration+latest+tickets+'commit;');
  const routing=fs.readFileSync(new URL('../stage50/order-channels.sql',import.meta.url),'utf8');
  await sql('begin;'+routing+routing+'commit;');
  await left.query('set role service_role');
  await right.query('set role service_role');
  const pair=push.generateVAPIDKeys();
  const env={VERCEL_ENV:'production',VAPID_PUBLIC_KEY:pair.publicKey,VAPID_PRIVATE_KEY:pair.privateKey,
    ALERT_TO:'owner@example.invalid',ALERT_FROM:'sender@example.invalid',RESEND_API_KEY:'re_fixture',
    SOLAPI_API_KEY:'fixture',SOLAPI_API_SECRET:'mock',SOLAPI_SENDER:'0212345678',ALERT_PHONE:'+821000000000'};
  const site='https://www.iamtonywang.com';
  const calls=[];
  let workerQueue=Promise.resolve();
  const api=async(name,args)=>{
    if(name==='alert_admin_v1') return {data:await admin(args.p_action,args.p_data,args.p_actor)};
    if(name==='alert_worker_v1') {
      // Serialize concurrent acknowledgements over the fixture's single worker connection.
      workerQueue=workerQueue.then(()=>work(args.p_action,args.p_data,right));
      return {data:await workerQueue};
    }
    assert.equal(name,'consume_alert_ticket_v1');
    return {data:(await right.query('select public.consume_alert_ticket_v1($1) ok',[args.p_ticket])).rows[0].ok};
  };
  const imports={'server-only':{},'node:crypto':crypto,'web-push':push,
    '@/lib/supabase/admin':{getSupabaseAdminClient:()=>({rpc:api})},
    '@/app/admin/_server/getAdminSession':{getAdminSession:async()=>({isAdmin:true,userId:1})}};
  const load=(name,fetch)=>{
    const source=fs.readFileSync(new URL('../../src/'+name+'.ts',import.meta.url),'utf8');
    const exports={};
    vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
      exports,require:key=>imports[key],process:{env},fetch,Headers,URL,Response,Request,Buffer,Uint8Array,atob,AbortSignal,
      window:{setTimeout,clearTimeout,Notification:{permission:'granted'}},Notification:{permission:'granted'}});
    return exports;
  };
  const post=async(url,options)=>{
    calls.push({url,options});
    if(url==='https://api.resend.com/emails') return Response.json({id:'mock'});
    if(url==='https://api.solapi.com/messages/v4/send-many/detail') return Response.json({
      failedMessageList:[],groupInfo:{groupId:'mock',status:'SENDING',count:{total:1,registeredSuccess:1,registeredFailed:0,sentFailed:0}}});
    return new Response(null,{status:201});
  };
  for(const name of ['alerts','alertTransport','alertSms']) imports['@/lib/'+name]=load('lib/'+name,post);
  const {POST}=load('app/api/admin/alerts/route',post);
  const {dispatch}=load('lib/dispatchAlerts',post);
  const {saveDevice,action}=load('app/admin/alerts/client',(url,options)=>{
    assert.equal(url,'/api/admin/alerts');
    return POST(new Request(site+url,{...options,headers:{...options.headers,origin:site}}));
  });
  const list=await action('list');
  assert.equal(list.key,pair.publicKey);
  const endpoints=['https://fcm.googleapis.com/fcm/send/mock','https://web.push.apple.com/mock'];
  for(const endpoint of endpoints){
    const keys={auth:crypto.randomBytes(16).toString('base64url'),p256dh:push.generateVAPIDKeys().publicKey};
    const registration={pushManager:{subscribe:async opts=>{
      assert.equal(Buffer.from(opts.applicationServerKey).toString('base64url'),pair.publicKey);
      assert.equal(opts.userVisibleOnly,true);
      return {toJSON:()=>({endpoint,expirationTime:null,keys})};
    }}};
    const id=await saveDevice(registration,list.key);
    assert.equal(await saveDevice(registration,list.key),id);
    await assert.rejects(action('subscribe',{subscription:{endpoint,keys:{...keys,auth:'bad'}}}));
  }
  const box=await action('list');
  assert.equal(box.devices.length,2);
  assert.equal(box.settings.push,true);
  assert.deepEqual(Object.keys(box.devices[0]).sort(),['id','time']);
  console.log('PASS generated Web Push keys, client → owner API → SQL RPC, duplicate registration and invalid keys');
  await action('settings',{email:true});
  await action('settings',{sms:true});
  await sql("begin; insert into public.orders values(99,'pending','pending'); rollback;");
  assert.equal(await count('shop_alerts.jobs'),0);
  await sql("insert into public.orders values(100,'pending','pending')");
  assert.equal((await action('list')).pending,3);
  assert.equal((await work('due')).due,true);
  const ticket=crypto.randomBytes(32).toString('hex');
  await sql("insert into shop_alerts.wakeups(fingerprint,expires) values(sha256(convert_to($1,'UTF8')),now()+interval '90 seconds')",[ticket]);
  const deliver=()=>dispatch(new Request(site+'/api/alerts/dispatch',{method:'POST',headers:{'x-alert-ticket':ticket}}));
  assert.equal((await deliver()).status,204);
  assert.equal((await deliver()).status,403);
  assert.equal(calls.length,3);
  for(const endpoint of endpoints){
    const {options}=calls.find(x=>x.url===endpoint);
    assert.equal(options.headers.get('content-encoding'),'aes128gcm');
    assert.match(options.headers.get('authorization'),/^vapid /i);
    assert.ok(options.body.length>100);
  }
  assert.equal(calls.some(x=>x.url==='https://api.resend.com/emails'),false);
  assert.equal(await count("shop_alerts.jobs where device=0"),0);
  const sms=calls.find(x=>x.url==='https://api.solapi.com/messages/v4/send-many/detail');
  assert.match(JSON.parse(sms.options.body).messages[0].text,/구매 요청/);
  assert.equal(await count("shop_alerts.jobs where status='sent' and attempt=1"),3);
  assert.equal(await count("shop_alerts.history where result='sent'"),3);
  const result=await action('list');
  assert.equal(result.pending+result.failed,0);
  for(const channel of ['push','sms'])assert.equal(result.items[0][channel],'sent');
  assert.equal(result.items[0].email,'off');
  assert.equal((await work('due')).due,false);
  console.log('PASS order: two encrypted pushes, one SMS, no email; rollback and replay blocked');
  await sql("insert into public.payments values(100,100,'success'); update public.orders set order_status='cancelled' where id=100");
  await action('test',{channel:'email'});
  for(const kind of ['payment_success','cancelled','test']){
    assert.equal(await count("shop_alerts.jobs j join shop_alerts.inbox i on i.id=j.notice where j.device=0 and i.kind='"+kind+"'"),1);
  }
  console.log('PASS payment, cancellation and manual test email unaffected');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await Promise.all(clients.map(c=>c.end()));
  if(started)ctl('-D',path.join(dir,'db'),'-m','fast','stop');
  if(path.dirname(dir)===tmpdir() && path.basename(dir).startsWith('alerts-pg-'))
    fs.rmSync(dir,{recursive:true,force:true});
});
