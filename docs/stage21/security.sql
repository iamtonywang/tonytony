set local lock_timeout='3s';
-- The server verifies the session and binds p_member before calling this RPC.
-- Browser roles must never bypass the checkout availability gate.
do $migration$
declare
  body text:=pg_get_functiondef('direct_store.checkout(text,uuid,jsonb,text)'::regprocedure);
  rel text;
  f regprocedure;
begin
  if strpos(body,'auth_user_id=auth.uid()')=0 or strpos(body,'id::text=p_member for update')=0 then
    raise exception 'Unexpected checkout actor check';
  end if;
  execute replace(body,'auth_user_id=auth.uid()',
    'exists(select 1 from auth.users x where x.id=users.auth_user_id and x.email_confirmed_at is not null
      and x.deleted_at is null and (x.banned_until is null or x.banned_until<=now()))');
  if to_regprocedure('public.admin_dashboard_site_visit_stats()') is not null then
    body:=pg_get_functiondef('public.admin_dashboard_site_visit_stats()'::regprocedure);
    if strpos(body,$old$a.admin_role in ('super_admin','operator','settlement_manager','cs_manager')$old$)=0 then
      raise exception 'Unexpected visits guard';
    end if;
    execute replace(body,$old$a.admin_role in ('super_admin','operator','settlement_manager','cs_manager')$old$,
      $new$a.admin_role='super_admin' and exists(select 1 from direct_store.shop_owner s
       where s.staff=a.id and s.member=u.id and s.identity_ref=u.auth_user_id and s.granted_at=a.granted_at)$new$);
  end if;
  -- Preserve historical data and integrity triggers. Retire the old client grants.
  foreach rel in array array['partners','partner_applications','partner_bank_accounts','partner_codes',
    'partner_points','partner_point_logs','partner_settlement_requests','partner_settlement_request_items',
    'customer_partner_links','settlements'] loop
    if to_regclass('public.'||rel) is not null then
      execute format('revoke all on table public.%I from public,anon,authenticated',rel);
    end if;
  end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in
    ('admin_dashboard_summary','current_partner_pk','approve_partner_settlement_request',
     'reject_partner_settlement_request','mark_partner_settlement_request_paid') loop
    execute format('revoke execute on function %s from public,anon,authenticated,service_role',f);
  end loop;
end
$migration$;
revoke all on function public.direct_checkout_v1(text,uuid,jsonb,text),direct_store.checkout(text,uuid,jsonb,text)
  from public,anon,authenticated;
grant execute on function public.direct_checkout_v1(text,uuid,jsonb,text),direct_store.checkout(text,uuid,jsonb,text)
  to service_role;

-- This check is independent of the individual operation grants, so the owner
-- can still view the dashboard when an operation is intentionally disabled.
create function public.is_shop_owner_v1() returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $owner$
 select exists(select 1 from direct_store.shop_owner s
  join public.admins a on a.id=s.staff and a.user_id=s.member and a.granted_at=s.granted_at
  join public.users u on u.id=s.member and u.auth_user_id=s.identity_ref
  join auth.users x on x.id=s.identity_ref
  where s.identity_ref=auth.uid() and a.admin_status='active' and a.admin_role='super_admin'
    and u.user_status='active' and x.email_confirmed_at is not null and x.deleted_at is null
    and (x.banned_until is null or x.banned_until<=now()))
$owner$;
revoke all on function public.is_shop_owner_v1() from public,anon,authenticated,service_role;
grant execute on function public.is_shop_owner_v1() to authenticated;
