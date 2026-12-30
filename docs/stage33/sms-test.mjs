// node docs/stage33/sms-test.mjs <directory containing pg and @embedded-postgres/...>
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
  const finish = (job,result) => work('finish',{id:job.id,token:job.token,result});
  const stage32 = fs.readFileSync(new URL('../stage32/alerts.sql',import.meta.url),'utf8');
  const migration = fs.readFileSync(new URL('sms.sql',import.meta.url),'utf8');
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
  for(const role of ['anon','authenticated','service_role']){
    await left.query('set role '+role);
    await assert.rejects(left.query('select * from shop_alerts.devices'),{code:'42501'});
    if(role!=='service_role'){
      await assert.rejects(admin('list'),{code:'42501'});
      await assert.rejects(work('claim'),{code:'42501'});
    }
  }
  await right.query('set role service_role');
  assert.equal((await admin('list',{},2)).code,'denied');
  assert.equal((await admin('list',{},null)).code,'denied');
  assert.ok((await admin('settings',{push:false,email:true})).ok);
  await sql("insert into public.orders values(7,'pending','pending')");
  const previous=await admin('list');
  assert.equal(previous.pending,1);
  await sql('begin;'+migration+'rollback;');
  assert.deepEqual(await admin('list'),previous);
  await sql('begin;'+migration+'commit;');
  const migrated=await admin('list');
  assert.deepEqual(migrated.settings,{...previous.settings,sms:false});
  assert.deepEqual(migrated.items,[{...previous.items[0],sms:'off'}]);
  assert.equal(migrated.pending,1);
  assert.equal((await admin('test',{channel:'sms'})).code,'disabled');
  assert.equal((await admin('test',{channel:'email'},2)).code,'denied');
  assert.equal((await admin('test',{channel:'sms',number:'invalid'})).code,'invalid');
  assert.equal((await admin('test',{channel:'other'})).code,'invalid');
  assert.equal((await admin('settings',{push:false,email:true,sms:'true'})).code,'invalid');
  const prior=(await work('claim')).items;
  assert.equal(prior.length,1); assert.equal(prior[0].channel,'email');
  assert.ok((await finish(prior[0],'sent')).ok);
  for(const role of ['anon','authenticated','service_role']){
    await right.query('set role '+role);
    await assert.rejects(right.query('select * from shop_alerts.test_window'),{code:'42501'});
    if(role!=='service_role'){
      await assert.rejects(right.query("select public.alert_admin_v1(1,'test','{}')"),{code:'42501'});
      await assert.rejects(work('claim',{},right),{code:'42501'});
    }
  }
  const sub={endpoint:'https://fcm.googleapis.com/push/demo',p256dh:'B'+'a'.repeat(86),auth:'x'.repeat(22)};
  assert.ok((await admin('subscribe',sub)).ok);
  assert.ok((await admin('settings',{push:true,email:true,sms:true})).ok);
  assert.ok((await admin('settings',{push:true,email:true})).ok);
  assert.equal((await admin('list')).settings.sms,true);
  await left.query("begin");
  assert.ok((await admin('settings',{sms:false})).ok);
  const concurrent = right.query("select public.alert_admin_v1(1,'settings',$1) v",[{email:true}]);
  let blocked=false;
  for(let i=0;i<40&&!blocked;i++){
    blocked=(await db.query('select $1::int=any(pg_blocking_pids($2)) blocked',[left.processID,right.processID])).rows[0].blocked;
    if(!blocked)await new Promise(resolve=>setTimeout(resolve,10));
  }
  await left.query("commit");
  assert.ok((await concurrent).rows[0].v.ok);
  assert.ok(blocked,"second connection waited for the settings lock");
  assert.deepEqual((await admin('list')).settings,{push:true,email:true,sms:false});
  assert.ok((await admin('settings',{sms:true})).ok);
  const both=await Promise.all([admin('test',{channel:'sms'}),
    right.query("select public.alert_admin_v1(1,'test','{\"channel\":\"sms\"}') v").then(r=>r.rows[0].v)]);
  assert.equal(both.filter(x=>x.ok).length,1); assert.equal(both.filter(x=>x.code==='rate_limited').length,1);
  const notice=both.find(x=>x.ok);
  const test=(await work('claim')).items;
  assert.equal(test.length,1);assert.equal(test[0].channel,'sms');assert.equal(test[0].kind,'test');
  assert.equal(test[0].ref,'0'); assert.equal(test[0].device,undefined);
  assert.ok((await finish(test[0],'retry')).ok);
  assert.equal((await admin('retry',{id:notice.id})).code,'missing');
  assert.equal((await admin('list')).items[0].sms,'failed');
  assert.equal((await admin('list')).items[0].push,'off');
  for(const channel of ['email','push']){
    const sample=await admin('test',{channel});assert.ok(sample.ok);
    assert.equal((await admin('test',{channel})).code,'rate_limited');
    const jobs=(await work('claim')).items;
    assert.equal(jobs.length,1);assert.equal(jobs[0].channel,channel);
    assert.ok((await finish(jobs[0],'retry')).ok);
    assert.equal((await admin('retry',{id:sample.id})).code,'missing');
  }
  await sql("update shop_alerts.test_window set requested=now()-interval '5 minutes' where channel='sms'");
  assert.ok((await admin('test',{channel:'sms'})).ok);
  assert.ok((await finish((await work('claim')).items[0],'sent')).ok);
  console.log('PASS migration rollback, existing jobs preserved, role and subscription controls, concurrent test cooldown');
  await sql(`insert into public.users(id) values(2);
    insert into public.payments values (1,7,'success');
    insert into public.inquiries values (1,'active','private');
    insert into public.orders values(8,'pending','pending');
    update public.orders set order_status='paid',payment_status='success' where id=8;`);
  await left.query('begin');
  const a=await work('claim',{limit:7});
  const b=await work('claim',{limit:7},right);
  await left.query('commit');
  const jobs=[...a.items,...b.items];
  assert.equal(jobs.length,9);assert.equal(new Set(jobs.map(j=>j.id)).size,9);
  const sms=jobs.filter(j=>j.channel==='sms');
  assert.equal(sms.length,1);assert.equal(sms[0].kind,'order');assert.equal(sms[0].ref,'8');
  for(const job of jobs.filter(j=>j.channel!=='sms'))
    assert.ok((await finish(job,job.kind==='order'?'retry':'sent')).ok);
  await sql("update shop_alerts.jobs set due=now()-interval '10 minutes' where status in ('pending','sending')");
  const repeated=(await work('claim')).items;
  assert.deepEqual(repeated.map(x=>x.channel).sort(),['email','push']);
  assert.equal((await finish(sms[0],'sent')).code,'missing');
  for(const job of repeated)assert.ok((await finish(job,'failed')).ok);
  const row=(await admin('list')).items.find(i=>i.kind==='order'&&i.ref==='8');
  assert.equal(row.sms,'failed');assert.equal(row.email,'failed');assert.equal(row.push,'failed');
  assert.ok((await admin('retry',{id:row.id})).ok);
  const manual=(await work('claim')).items;
  assert.deepEqual(manual.map(x=>x.channel).sort(),['email','push']);
  for(const job of manual)assert.ok((await finish(job,'sent')).ok);
  assert.equal((await work('due')).due,false);
  await sql("insert into public.orders values(9,'pending','pending')");
  assert.ok((await admin('settings',{push:false,email:false})).ok);
  const isolated=(await work('claim')).items;
  assert.equal(isolated.length,1);assert.equal(isolated[0].channel,'sms');
  assert.ok((await finish(isolated[0],'retry')).ok);
  assert.equal((await work('due')).due,false);
  await sql("insert into public.orders values(10,'pending','pending')");
  assert.ok((await admin('settings',{push:false,email:false,sms:false})).ok);
  assert.equal((await work('claim')).items.length,0);
  assert.equal((await admin('list')).items[0].sms,'off');
  assert.equal(await count('shop_alerts.jobs where device=-1 and attempt>1'),0);
  const stage34=fs.readFileSync(new URL('../stage34/test-delivery.sql',import.meta.url),'utf8');
  await sql('begin;'+stage34+'rollback;');
  await sql('begin;'+stage34+'commit;');
  await sql("delete from shop_alerts.test_window where channel='email'");
  assert.equal((await admin('test',{channel:'email'},2)).code,'denied');
  assert.ok((await admin('test',{channel:'email'})).ok);
  assert.equal((await admin('test',{channel:'email'})).code,'rate_limited');
  assert.ok((await admin('settings',{sms:false})).ok);
  await sql("insert into public.orders values(11,'pending','pending')");
  assert.equal((await admin('list')).settings.email,false);
  const onlyTest=(await work('claim')).items;
  assert.deepEqual(onlyTest.map(j=>[j.channel,j.kind]),[['email','test']]);
  assert.ok((await finish(onlyTest[0],'sent')).ok);
  console.log('PASS stage34 owner-only test email, cooldown and no live order delivery when off');
  await sql("update shop_alerts.inbox set created=now()-interval '31 days'");
  assert.ok((await work('cleanup')).ok);
  assert.equal(await count('shop_alerts.jobs'),0);
  console.log('PASS order-only SMS, concurrent leases, no SMS retry on timeout, preserved push/email retries, settings and retention');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await Promise.all(clients.map(c=>c.end()));
  if(started)ctl('-D',path.join(dir,'db'),'-m','fast','stop');
  if(path.dirname(dir)===tmpdir() && path.basename(dir).startsWith('alerts-pg-'))
    fs.rmSync(dir,{recursive:true,force:true});
});
