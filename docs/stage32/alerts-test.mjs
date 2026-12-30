// node docs/stage32/alerts-test.mjs <directory containing pg and @embedded-postgres/...>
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
  const migration = fs.readFileSync(new URL('alerts.sql',import.meta.url),'utf8');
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
    begin; ${migration} commit;`);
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
  assert.deepEqual((await admin('list')).settings,{push:false,email:false});
  assert.equal((await admin('settings',{push:true,email:true})).code,'invalid');
  assert.equal((await work('due')).due,false);
  await sql("insert into public.users(id) values (2); insert into public.inquiries values(1,'active','never-copy');");
  assert.equal((await admin('list')).pending,0);
  assert.equal((await admin('list')).unread,2);
  assert.deepEqual(await admin('count'),{ok:true,unread:2});
  assert.equal((await admin('count',{},2)).code,'denied');
  const sub = {endpoint:'https://fcm.googleapis.com/push/fixture',p256dh:'B'+'a'.repeat(86),auth:'x'.repeat(22)};
  assert.equal((await admin('subscribe',{...sub,endpoint:'https://localhost/private'})).code,'invalid');
  const device=(await admin('subscribe',sub)).id;
  assert.ok(device); assert.equal((await admin('subscribe',sub)).id,device);
  const second=(await admin('subscribe',{...sub,endpoint:sub.endpoint+'2'})).id;
  assert.ok(second&&second!==device);
  assert.equal((await admin('list')).settings.push,true);
  assert.ok((await admin('settings',{push:true,email:true})).ok);
  await sql("insert into public.orders values(3,'pending','pending')");
  assert.equal((await work('due')).due,true);
  await left.query('begin');
  const a=await work('claim',{limit:2});
  const b=await work('claim',{limit:5},right);
  assert.equal(a.items.length,2);assert.equal(b.items.length,1);
  await left.query('commit');
  const jobs=a.items.concat(b.items);
  assert.equal(new Set(jobs.map(j=>j.id)).size,3);
  assert.equal(jobs.filter(j=>j.channel==='push').length,2);
  assert.ok(jobs.every(j=>j.kind==='order'&&j.ref==='3'&&j.attempt===1));
  assert.equal((await work('due')).due,false);
  const push=jobs.find(j=>j.device?.id===device);
  for(const job of jobs)assert.ok((await finish(job,job===push?'retry':'sent')).ok);
  assert.equal((await finish(push,'sent')).code,'missing');
  assert.equal((await work('claim')).items.length,0);
  for(let n=2;n<=5;n++){
    await sql("update shop_alerts.jobs set due=now()-interval '1 minute' where status='pending'");
    const retry=await work('claim');
    assert.equal(retry.items.length,1);assert.equal(retry.items[0].attempt,n);
    assert.equal(retry.items[0].device.id,device);
    assert.ok((await finish(retry.items[0],'retry')).ok);
  }
  const list=await admin('list');
  assert.equal(list.failed,1);assert.equal(list.items[0].push,'failed');assert.equal(list.items[0].email,'sent');
  assert.doesNotMatch(JSON.stringify(list),/never-copy|fixture|endpoint|p256dh|token/);
  assert.ok((await admin('retry',{id:list.items[0].id})).ok);
  const stale=(await work('claim')).items[0];
  await sql("update shop_alerts.jobs set due=now()-interval '1 minute' where status='sending'");
  const fresh=(await work('claim')).items[0];
  assert.notEqual(fresh.token,stale.token);assert.equal((await finish(stale,'sent')).code,'missing');
  assert.ok((await finish(fresh,'gone')).ok);
  assert.equal((await admin('list')).devices.length,1);
  assert.ok((await admin('unsubscribe',{id:second})).ok);
  assert.equal((await admin('list')).settings.push,false);
  console.log('PASS role isolation, opt-in, per-device concurrency, retries, stale lease, revocation');
  await sql(`insert into public.payments values(1,3,'pending'),(2,4,'failed');
    update public.payments set payment_status='success' where id=1;
    update public.payments set payment_status='success' where id=1;
    insert into public.orders values(4,'pending','pending'),(5,'pending','pending');
    update public.orders set order_status='cancelled',payment_status='failed' where id=4;
    update public.orders set order_status='cancelled',payment_status='cancelled' where id=5;
    insert into public.refunds values(1,3,'requested');
    update public.refunds set refund_status='rejected' where id=1;
    update public.orders set order_status='shipped' where id=3;
    insert into public.refunds values(2,3,'requested');
    update public.refunds set refund_status='approved' where id=2;
    update public.refunds set refund_status='completed' where id=2;
    insert into public.reviews values(2,'active');
    insert into public.inquiries values(2,'active','exchange');
    insert into direct_store.exchange_requests values(3,2);
    insert into direct_store.offers values(4,true,4);
    update direct_store.offers set available=3;
    update direct_store.offers set available=2;
    update direct_store.offers set available=0;`);
  const kinds=(await admin('list')).items.map(i=>i.kind);
  assert.deepEqual(kinds.sort(),['signup','inquiry','order','order','order','payment_success','payment_failed','cancelled',
    'cancel_request','return_request','refund_approved','refund_rejected','refunded','review','exchange_request','low_stock','out_of_stock'].sort());
  await sql("begin; insert into public.orders values(101,'pending','pending'); rollback;");
  assert.equal((await admin('list')).unread,kinds.length);
  await sql("alter table shop_alerts.jobs add constraint reject_jobs check(false) not valid");
  await sql("insert into public.orders values(102,'pending','pending')");
  assert.equal((await admin('list')).unread,kinds.length+1);
  await sql("alter table shop_alerts.jobs drop constraint reject_jobs; alter table shop_alerts.inbox add constraint reject_inbox check(false) not valid");
  await sql("insert into public.orders values(103,'pending','pending')");
  assert.equal(await count('public.orders where id in(102,103)'),2);
  await sql("alter table shop_alerts.inbox drop constraint reject_inbox");
  await sql("update auth.users set banned_until=now()+interval '1 day'");
  assert.equal((await admin('list')).code,'denied');assert.equal((await work('due')).due,false);
  await sql("update auth.users set banned_until=null");
  await sql("insert into public.users(id) select generate_series(10,44)");
  const first=await admin('list');
  assert.ok(first.more&&first.items.length===30);
  assert.equal((await admin('list',{before:first.items[29].id})).items.length,first.unread-30);
  assert.ok((await admin('read',{id:first.items[0].id})).ok);
  assert.equal((await admin('list')).unread,first.unread-1);
  assert.ok((await admin('read',{all:true})).ok);assert.equal((await admin('list')).unread,0);
  assert.ok((await admin('settings',{push:false,email:false})).ok);
  assert.equal((await work('due')).due,false);
  assert.ok(await count('shop_alerts.history')>0);
  await sql("update shop_alerts.inbox set created=now()-interval '31 days'");
  assert.ok((await work('cleanup')).ok);
  for(const t of ['inbox','jobs','history'])assert.equal(await count('shop_alerts.'+t),0);
  await admin('subscribe',sub);
  await sql('delete from direct_store.shop_owner');
  assert.equal((await admin('list')).code,'denied');assert.equal(await count('shop_alerts.devices'),0);
  console.log('PASS 15 event kinds, exchange dedup, rollback, capture and queue fault isolation, read, purge, owner removal');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await Promise.all(clients.map(c=>c.end()));
  if(started)ctl('-D',path.join(dir,'db'),'-m','fast','stop');
  if(path.dirname(dir)===tmpdir() && path.basename(dir).startsWith('alerts-pg-'))
    fs.rmSync(dir,{recursive:true,force:true});
});
