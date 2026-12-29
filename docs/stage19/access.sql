-- Run as part of a single migration. This does not seed staff or permissions.
set local lock_timeout='3s';
create table direct_store.catalog_editors (
  admin_id bigint primary key references public.admins(id)
);
create table direct_store.scope_events (
  id bigint generated always as identity primary key,
  actor bigint not null references public.admins(id),
  actor_user bigint not null references public.users(id),
  target bigint not null references public.admins(id),
  target_user bigint not null references public.users(id),
  scope text not null,
  assigned boolean not null,
  reason text not null check(length(btrim(reason)) between 1 and 300),
  previous text not null,
  recorded_at timestamptz not null default clock_timestamp(),
  check(actor<>target and actor_user<>target_user),
  unique(target,previous)
);
alter table direct_store.catalog_editors enable row level security;
alter table direct_store.scope_events enable row level security;
revoke all on direct_store.catalog_editors,direct_store.scope_events from public,anon,authenticated,service_role;
revoke all on sequence direct_store.scope_events_id_seq from public,anon,authenticated,service_role;

-- Only the definer below calls this private helper.
create function direct_store.staff_scope(p_id bigint)
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $staff$
  with grants_for_admin as (
    select 'catalog' capability from direct_store.catalog_editors where admin_id=p_id
    union all select 'price' from direct_store.price_editors where admin_id=p_id
    union all select 'cash' from direct_store.cash_access where admin_id=p_id
    union all select 'order.'||action from direct_store.operator_access where admin_id=p_id
    union all select kind||'.'||capability from direct_store.board_access where admin_id=p_id
    union all select area||'.list' from direct_store.record_readers where admin_id=p_id
    union all select area||'.detail' from direct_store.record_readers where admin_id=p_id and allow_detail
  ), grants_array as (
    select coalesce(array_agg(capability order by capability collate "C"),'{}'::text[]) rights from grants_for_admin
  )
  select jsonb_build_object(
    'id',a.id::text,'login',u.login_id,'role',a.admin_role,'rights',g.rights,
    'active',a.admin_status='active' and u.user_status='active' and x.email_confirmed_at is not null
      and x.deleted_at is null and (x.banned_until is null or x.banned_until<=now()),
    'version',encode(sha256(convert_to(jsonb_build_array(a.id,u.id,u.auth_user_id,u.login_id,a.admin_role,
      a.admin_status,u.user_status,extract(epoch from a.granted_at),g.rights,
      (select max(id) from direct_store.scope_events where target=p_id))::text,'UTF8')),'hex')
  )
  from public.admins a join public.users u on a.user_id=u.id
  left join auth.users x on x.id=u.auth_user_id cross join grants_array g where a.id=p_id
$staff$;
revoke all on function direct_store.staff_scope(bigint) from public,anon,authenticated,service_role;

create function direct_store.manage_scope(
  p_actor text,p_target text,p_scope text,p_change text,p_expected text,p_reason text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp set lock_timeout='3s' as $scope$
declare
  actor_id bigint;
  target_id bigint;
  target_user_id bigint;
  snapshot jsonb;
  rights jsonb;
  kind_name text := split_part(p_scope,'.',1);
  operation text := split_part(p_scope,'.',2);
  adding boolean := p_change='grant';
  denied constant jsonb := '{"state":"denied"}';
  conflict constant jsonb := '{"state":"conflict"}';
  invalid constant jsonb := '{"state":"invalid"}';
begin
  if coalesce(p_actor,'') !~ '^[1-9][0-9]{0,18}$' then return denied; end if;
  select a.id into actor_id from public.admins a join public.users u on u.id=a.user_id
    join auth.users x on x.id=u.auth_user_id
    where u.id::text=p_actor and a.admin_role='super_admin' and a.admin_status='active' and u.user_status='active'
      and x.email_confirmed_at is not null and x.deleted_at is null and (x.banned_until is null or x.banned_until<=now())
    for share of a,u,x;
  if not found then return denied; end if;
  if p_change='list' then
    return jsonb_build_object('state','ok','self',actor_id::text,'staff',
      (select jsonb_agg(direct_store.staff_scope(a.id) order by a.id) from public.admins a));
  end if;
  if coalesce(p_change,'') not in ('grant','revoke') or coalesce(p_target,'') !~ '^[1-9][0-9]{0,18}$'
     or coalesce(p_expected,'') !~ '^[a-f0-9]{64}$' or coalesce(length(p_reason),0) not between 1 and 300
     or p_reason !~ '[^[:space:]]' or p_reason ~ '[[:cntrl:]]' or coalesce(p_scope,'') not in (
       'catalog','price','cash','users.list','users.detail','orders.list','orders.detail','refunds.list','refunds.detail',
       'review.read','review.hide','review.history','inquiry.read','inquiry.answer','inquiry.hide','inquiry.history',
       'order.manage','order.queue','order.prepare','order.hold','order.release','order.ship','order.deliver',
       'order.accept_return','order.collect','order.receive','order.inspect','order.approve','order.reject','order.refund','order.restock'
     ) then return invalid; end if;

  -- Serialize changes per recipient, including the first grant when no access row exists.
  select a.id,a.user_id into target_id,target_user_id from public.admins a join public.users u on u.id=a.user_id
    where a.id::text=p_target and a.id<>actor_id and u.id::text<>p_actor
    for no key update of a for share of u;
  if not found then return denied; end if;
  if adding then
    perform 1 from auth.users x join public.users u on u.auth_user_id=x.id where u.id=target_user_id
      and x.email_confirmed_at is not null and x.deleted_at is null and (x.banned_until is null or x.banned_until<=now()) for share of x;
    if not found then return denied; end if;
  end if;
  snapshot := direct_store.staff_scope(target_id);
  if snapshot is null or (adding and ((snapshot->>'active')::boolean is not true
      or snapshot->>'role' not in ('super_admin','operator','settlement_manager','cs_manager')
      or (p_scope='cash' and snapshot->>'role' not in ('super_admin','operator')))) then return denied; end if;
  rights := snapshot->'rights';
  if snapshot->>'version' is distinct from p_expected or (rights ? p_scope)=adding then return conflict; end if;
  -- Keep prerequisites explicit. No mutation grants another permission implicitly.
  if kind_name in ('users','orders','refunds') then
    if operation='detail' then
      update direct_store.record_readers set allow_detail=adding where admin_id=target_id and area=kind_name and allow_detail<>adding;
    elsif adding then
      insert into direct_store.record_readers(admin_id,area) values(target_id,kind_name);
    else
      delete from direct_store.record_readers where admin_id=target_id and area=kind_name and not allow_detail;
    end if;
  elsif kind_name in ('review','inquiry','order') then
    if adding and operation not in ('read','manage') and not (rights ? (kind_name||case when kind_name='order' then '.manage' else '.read' end))
      then return conflict; end if;
    if not adding and operation in ('read','manage') and exists (
      select from jsonb_array_elements_text(rights) t(k) where split_part(k,'.',1)=kind_name and k<>p_scope
    ) then return conflict; end if;
    if kind_name='order' then
      if adding then insert into direct_store.operator_access(admin_id,action) values(target_id,operation);
      else delete from direct_store.operator_access where admin_id=target_id and action=operation; end if;
    else
      if adding then insert into direct_store.board_access(admin_id,kind,capability) values(target_id,kind_name,operation);
      else delete from direct_store.board_access where admin_id=target_id and kind=kind_name and capability=operation; end if;
    end if;
  elsif p_scope='price' then
    if adding then insert into direct_store.price_editors(admin_id) values(target_id);
    else delete from direct_store.price_editors where admin_id=target_id; end if;
  elsif p_scope='cash' then
    if adding then insert into direct_store.cash_access(admin_id) values(target_id);
    else delete from direct_store.cash_access where admin_id=target_id; end if;
  elsif p_scope='catalog' then
    if adding then insert into direct_store.catalog_editors(admin_id) values(target_id);
    else delete from direct_store.catalog_editors where admin_id=target_id; end if;
  else return invalid;
  end if;
  if not found then return conflict; end if;
  insert into direct_store.scope_events(actor,actor_user,target,target_user,scope,assigned,reason,previous)
    values(actor_id,p_actor::bigint,target_id,target_user_id,p_scope,adding,btrim(p_reason),p_expected);
  if not found then raise exception 'scope audit not recorded'; end if;
  return jsonb_build_object('state','saved');
end $scope$;
create function public.admin_scope_v1(
  p_actor text,p_target text,p_scope text,p_change text,p_expected text,p_reason text
) returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.manage_scope(p_actor,p_target,p_scope,p_change,p_expected,p_reason)
$$;
revoke all on function public.admin_scope_v1(text,text,text,text,text,text),
 direct_store.manage_scope(text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_scope_v1(text,text,text,text,text,text),
 direct_store.manage_scope(text,text,text,text,text,text) to service_role;
