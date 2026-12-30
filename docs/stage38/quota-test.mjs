// node docs/stage38/quota-test.mjs <directory containing pg and @embedded-postgres/...>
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
const dir = fs.mkdtempSync(path.join(tmpdir(), 'sms-quota-pg-'));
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
  const quota=fs.readFileSync(new URL('quota.sql',import.meta.url),'utf8');
  console.log((await sql('show server_version')).rows[0],crypto.createHash('sha256').update(quota).digest('hex'));
  await sql('begin;'+migration+latest+quota+'commit;');
  const claim=async(id,c=left)=>(await c.query('select public.claim_owner_sms_v1($1) ok',[id])).rows[0].ok;
  for(const role of ['anon','authenticated','service_role']){
    await left.query('set role '+role);
    if(role!=='service_role')await assert.rejects(claim(1),{code:'42501'});
    await assert.rejects(left.query('select * from shop_alerts.sms_quota'),{code:'42501'});
    await assert.rejects(left.query('delete from shop_alerts.sms_quota'),{code:'42501'});
  }
  await right.query("set role service_role; set timezone='America/Los_Angeles'");
  assert.equal((await admin('settings',{sms:true})).ok,true);
  assert.equal((await admin('test',{channel:'sms'})).ok,true);
  await sql("insert into public.orders select n,'pending','pending' from generate_series(1,50) n");
  assert.equal(await count('shop_alerts.jobs'),51);
  for(const id of [null,-1,0,1,500])assert.equal(await claim(id),false);
  const jobs=[...(await work('claim',{limit:50})).items,...(await work('claim')).items];
  assert.equal(jobs.length,51);
  assert.ok(jobs.every(j=>j.channel==='sms'));
  const probe=jobs.find(j=>j.kind==='test');
  const orders=jobs.filter(j=>j.kind==='order');
  for(const q of [
    "update shop_alerts.jobs set due=now() where id=$1",
    "update shop_alerts.jobs set device=0 where id=$1",
    "update shop_alerts.inbox set kind='refund' where id=(select notice from shop_alerts.jobs where id=$1)",
    "update shop_alerts.settings set sms=false where member=1",
    "update public.admins set admin_status='blocked'",
  ]){
    await sql('begin');
    await sql(q,q.includes('$1')?[probe.id]:[]);
    assert.equal(await claim(probe.id,db),false);
    await sql('rollback');
  }
  await left.query('begin isolation level repeatable read');
  assert.equal(await claim(probe.id),false);
  await left.query('rollback');
  assert.equal(await count('shop_alerts.sms_quota'),0);
  console.log('PASS role isolation, pending/expired/wrong device, kind, disabled settings and owner');
  // Only the isolated fixture overrides the clock to exercise both directions of month rollover.
  for(const [stamp,boundary] of [['2026-12-31 16:00+00','2026-12-01 00:00+00'],
                                 ['2027-01-01 01:00+00','2026-12-31 15:00+00']]){
    await sql('begin');
    await sql("update shop_alerts.jobs set due=$1::timestamptz+interval '5 min'",[stamp]);
    await sql("update shop_alerts.inbox set created=$1::timestamptz",[stamp]);
    await sql("insert into shop_alerts.sms_quota select 1000+n,$1::timestamptz from generate_series(1,48) n",[boundary]);
    await sql(quota.slice(quota.indexOf('create function public.')).replace('create function','create or replace function')
      .replace('stamp:=clock_timestamp()', "stamp:=timestamptz '"+stamp+"'"));
    assert.equal(await claim(probe.id,db),false);
    await sql("update shop_alerts.sms_quota set claimed_at=claimed_at-interval '1 second' where job=1001");
    assert.equal(await claim(probe.id,db),true);
    await sql('rollback');
  }
  console.log('PASS isolated clock fixtures for UTC-only and KST-only limits');
  await sql("insert into shop_alerts.sms_quota values(901,now()-interval '66 days'),(902,now()-interval '64 days')");
  async function race(a,b){
    await left.query('begin');
    assert.equal(await claim(a),true);
    const waiting=claim(b,right);
    let blocked=false;
    for(let i=0;i<100;i++){
      blocked=(await sql('select $1::int=any(pg_blocking_pids($2::int)) b',[left.processID,right.processID])).rows[0].b;
      if(blocked)break;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    await left.query('commit');
    assert.equal(await waiting,false);
    assert.ok(blocked,'second connection actually waited for the first');
  }
  await race(probe.id,probe.id);
  assert.equal(await count('shop_alerts.sms_quota where job=901'),0);
  assert.equal(await count('shop_alerts.sms_quota where job=902'),1);
  assert.equal((await work('finish',{id:probe.id,token:probe.token,result:'failed'})).ok,true);
  assert.equal(await claim(probe.id),false);
  for(const job of orders.slice(0,46))assert.equal(await claim(job.id),true);
  await race(orders[46].id,orders[47].id);
  assert.equal(await claim(orders[48].id),false);
  assert.equal(await count('shop_alerts.sms_quota where job<901'),48);
  await sql("update shop_alerts.inbox set created=now()-interval '31 days'");
  assert.equal((await work('cleanup')).ok,true);
  assert.equal(await count('shop_alerts.jobs'),0);
  assert.equal(await count('shop_alerts.sms_quota where job<901'),48);
  console.log('PASS two-session duplicate and 48th slot races, failed attempt retained, 65-day expiry and inbox cascade isolation');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await Promise.all(clients.map(c=>c.end()));
  if(started)ctl('-D',path.join(dir,'db'),'-m','fast','stop');
  if(path.dirname(dir)===tmpdir() && path.basename(dir).startsWith('sms-quota-pg-'))
    fs.rmSync(dir,{recursive:true,force:true});
});
