-- The cron job never carries a service key. One random, single-use grant per wakeup.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table shop_alerts.wakeups(
  fingerprint bytea primary key,
  expires timestamptz not null,
  request_id bigint,
  accepted timestamptz
);
alter table shop_alerts.wakeups enable row level security;
revoke all on shop_alerts.wakeups from public,anon,authenticated,service_role;
create function shop_alerts.consume(p_ticket text) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then return false; end if;
  update shop_alerts.wakeups set accepted=clock_timestamp()
  where fingerprint=sha256(convert_to(p_ticket,'UTF8')) and accepted is null and expires>clock_timestamp();
  return found;
end $$;
create function public.consume_alert_ticket_v1(p_ticket text) returns boolean
language sql security invoker set search_path=pg_catalog,pg_temp as $$
  select shop_alerts.consume(p_ticket)
$$;
revoke all on function shop_alerts.consume(text), public.consume_alert_ticket_v1(text) from public,anon,authenticated,service_role;
grant execute on function shop_alerts.consume(text), public.consume_alert_ticket_v1(text) to service_role;

create function shop_alerts.wake(p_probe boolean default false) returns bigint
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare ticket text; rid bigint; due jsonb;
begin
  if not pg_try_advisory_xact_lock(32005327) then return null; end if;
  due:=shop_alerts.work('due','{}');
  if due->>'ok' is distinct from 'true' then raise exception 'alert queue check failed'; end if;
  if not p_probe and due->>'due' is distinct from 'true' then return null; end if;
  ticket:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  select net.http_post(
    url:='https://www.iamtonywang.com/api/alerts/dispatch',
    headers:=jsonb_build_object('Content-Type','application/json','X-Alert-Ticket',ticket),
    body:='{}'::jsonb, timeout_milliseconds:=35000
  ) into rid;
  insert into shop_alerts.wakeups(fingerprint,expires,request_id)
    values(sha256(convert_to(ticket,'UTF8')),clock_timestamp()+interval '90 seconds',rid);
  return rid;
end $$;
create function shop_alerts.daily() returns void
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
  if shop_alerts.work('cleanup','{}')->>'ok' is distinct from 'true' then
    raise exception 'alert cleanup failed';
  end if;
  delete from shop_alerts.wakeups where expires<now()-interval '1 day';
  begin
    delete from cron.job_run_details where jobid in
    (select jobid from cron.job where jobname in ('tony32-delivery','tony32-cleanup'))
    and end_time<now()-interval '7 days';
  exception when insufficient_privilege or undefined_table then
    raise warning 'Scheduler history retention unavailable';
  end;
end $$;
revoke all on function shop_alerts.wake(boolean),shop_alerts.daily() from public,anon,authenticated,service_role;
select cron.schedule('tony32-delivery','* * * * *','select shop_alerts.wake()');
select cron.schedule('tony32-cleanup','45 18 * * *','select shop_alerts.daily()');
