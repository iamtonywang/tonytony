-- Apply atomically. Historical rows (including duplicates) retain their values.
set local lock_timeout = '3s';
lock table public.site_daily_visits in access exclusive mode;
do $baseline$
begin
  if md5((select prosrc from pg_proc where oid='public.record_site_daily_visit(date,uuid,text,boolean,text,text)'::regprocedure))
       <> '3d0ab160077ad4839a94bb14e98a4b31'
    or md5((select prosrc from pg_proc where oid='public.admin_dashboard_site_visit_stats()'::regprocedure))
       <> '15e76816625c3316e6a618b34ca2f56d'
    or has_any_column_privilege('anon','public.site_daily_visits','SELECT,INSERT,UPDATE')
    or has_any_column_privilege('authenticated','public.site_daily_visits','SELECT,INSERT,UPDATE')
  then raise exception 'Recheck visit baseline'; end if;
end
$baseline$;

-- Add with no default first. NULL marks existing data, true marks subsequent inserts.
alter table public.site_daily_visits add column dedupe_v2 boolean;
alter table public.site_daily_visits alter column dedupe_v2 set default true;
create unique index visit_member_day_v2 on public.site_daily_visits(visit_date,auth_user_id)
  where dedupe_v2 and is_authenticated;
create unique index visit_guest_day_v2 on public.site_daily_visits(visit_date,visitor_token)
  where dedupe_v2 and not is_authenticated;
create index visit_by_kst_day on public.site_daily_visits(visit_date);
alter table public.site_daily_visits enable row level security;
revoke all on public.site_daily_visits from public,anon,authenticated;

create or replace function public.record_site_daily_visit(
  p_visit_date date,p_auth_user_id uuid,p_visitor_token text,p_is_authenticated boolean,p_path text,p_referrer text
) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $write$
declare
  stamp timestamptz := clock_timestamp();
  local_time timestamp := timezone('Asia/Seoul',stamp);
  guest text := btrim(p_visitor_token);
begin
  -- Allow a request started immediately before KST midnight to finish.
  if p_visit_date is null or p_is_authenticated is null
    or p_visit_date not between (local_time - interval '2 minutes')::date and local_time::date
  then return; end if;
  if p_is_authenticated then
    if p_auth_user_id is null then return; end if;
    guest:=null;
  elsif guest is null or guest !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  then return;
  end if;

  -- Compatibility arguments p_path/p_referrer are intentionally not retained.
  insert into public.site_daily_visits(visit_date,visited_at,auth_user_id,visitor_token,is_authenticated)
  select p_visit_date,stamp,case when p_is_authenticated then p_auth_user_id end,guest,p_is_authenticated
  where not exists (
    select 1 from public.site_daily_visits v
    where v.visit_date=p_visit_date and v.is_authenticated=p_is_authenticated and
      (case when p_is_authenticated then v.auth_user_id=p_auth_user_id else v.visitor_token=guest end)
  )
  on conflict do nothing;
end
$write$;

create or replace function public.admin_dashboard_site_visit_stats()
returns json language plpgsql security definer set search_path=pg_catalog,pg_temp as $stats$
declare
  today_kst date := timezone('Asia/Seoul',now())::date;
begin
  perform 1 from public.users u join public.admins a on a.user_id=u.id
    where u.auth_user_id=auth.uid() and u.user_status='active' and a.admin_status='active'
      and a.admin_role in ('super_admin','operator','settlement_manager','cs_manager');
  if not found then raise insufficient_privilege using message='Admin access required'; end if;
  return (
    select json_build_object(
      'todayVisitors',count(*) filter(where last_day=today_kst),
      'last7DaysUniqueVisitors',count(*)
    )
    from (
      select max(visit_date) last_day from public.site_daily_visits
      where visit_date between today_kst-6 and today_kst
      group by is_authenticated,auth_user_id,visitor_token
    ) visitors
  );
end
$stats$;

revoke all on function public.record_site_daily_visit(date,uuid,text,boolean,text,text),
  public.admin_dashboard_site_visit_stats() from public,anon,authenticated,service_role;
grant execute on function public.record_site_daily_visit(date,uuid,text,boolean,text,text) to service_role;
grant execute on function public.admin_dashboard_site_visit_stats() to authenticated,service_role;
