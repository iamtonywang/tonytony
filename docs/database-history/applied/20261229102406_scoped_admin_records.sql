-- Apply in one transaction. No staff or grants are seeded.
set local lock_timeout='3s';

create table direct_store.record_readers (
  admin_id bigint not null references public.admins(id),
  area text not null check (area in ('users','orders','refunds')),
  allow_detail boolean not null default false,
  primary key(admin_id,area)
);
create table direct_store.record_reads (
  id bigint generated always as identity primary key,
  admin_id bigint not null references public.admins(id),
  actor_id bigint not null references public.users(id),
  area text not null check (area in ('users','orders','refunds')),
  operation text not null check (operation in ('summary','list','detail')),
  page_no integer,
  record_id bigint,
  occurred_at timestamptz not null default clock_timestamp()
);
alter table direct_store.record_readers enable row level security;
alter table direct_store.record_reads enable row level security;
revoke all on direct_store.record_readers,direct_store.record_reads from public,anon,authenticated,service_role;

create function direct_store.read_records(p_actor text,p_area text,p_operation text,p_param text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $body$
declare
  operator_id bigint;
  details boolean;
  target bigint;
  page_idx integer;
  payload jsonb;
  denied constant jsonb := '{"state":"denied"}';
begin
  if p_actor is null or p_actor !~ '^[1-9][0-9]{0,18}$' or
    p_area is null or p_area not in ('users','orders','refunds') or
    p_operation is null or p_operation not in ('access','summary','list','detail')
  then return denied; end if;
  select a.id,g.allow_detail into operator_id,details
  from public.users u join public.admins a on a.user_id=u.id
    join direct_store.record_readers g on g.admin_id=a.id and g.area=p_area
  where u.id::text=p_actor and u.user_status='active' and a.admin_status='active'
    and a.admin_role in ('super_admin','operator','settlement_manager','cs_manager')
  for share of u,a,g;
  if not found then return denied; end if;
  if p_operation='access' then return jsonb_build_object('state','ok'); end if;
  if p_operation='summary' then
    if p_area='users' then
      select jsonb_build_object('total',count(*),'recent',count(*) filter(where created_at>=now()-interval '7 days'))
        into payload from public.users;
    elsif p_area='orders' then
      select jsonb_build_object('total',count(*),'pending',count(*) filter(where order_status='pending'))
        into payload from public.orders;
    else
      select jsonb_build_object('total',count(*),'pending',count(*) filter(where refund_status='requested'),
        'approved',count(*) filter(where refund_status='approved')) into payload from public.refunds;
    end if;
  elsif p_operation='list' then
    if coalesce(p_param,'') !~ '^(0|[1-9][0-9]{0,5})$' then return denied; end if;
    page_idx:=p_param::integer;
    select coalesce(jsonb_agg(jsonb_build_object('id',x.id::text,'label',x.label,'status',x.status,
      'at',x.at_time,'amount',x.amount,'currency',x.currency) order by x.id desc),'[]'::jsonb)
      into payload from (
      select * from (
        select u.id,u.login_id label,u.user_status::text status,u.created_at at_time,
          null::text amount,null::text currency from public.users u where p_area='users'
        union all
        select o.id,o.order_number,o.order_status::text,o.ordered_at,o.final_amount::text,o.currency
          from public.orders o where p_area='orders'
        union all
        select r.id,o.order_number,r.refund_status::text,r.requested_at,r.refund_amount::text,o.currency
          from public.refunds r join public.orders o on o.id=r.order_id where p_area='refunds'
      ) rows_by_area order by id desc limit 21 offset page_idx*20
    ) x;
    payload:=jsonb_build_object('items',payload-20,'more',jsonb_array_length(payload)>20,'details',details);
  else
    if not details or coalesce(p_param,'') !~ '^[1-9][0-9]{0,18}$' then return denied; end if;
    if p_param::numeric>9223372036854775807 then return denied; end if;
    target:=p_param::bigint;
    if p_area='users' then
      select jsonb_build_object('login',u.login_id,'status',u.user_status,'joined',u.created_at,
        'lastLogin',u.last_login_at,'phoneEnd',case when length(u.phone)>=8 then right(u.phone,4) end)
      into payload from public.users u where u.id=target;
    elsif p_area='orders' then
      select jsonb_build_object('number',o.order_number,'status',o.order_status,'payment',o.payment_status,
        'ordered',o.ordered_at,'paid',o.paid_at,'completed',o.completed_at,'cancelled',o.cancelled_at,
        'subtotal',o.subtotal_amount::text,'discount',o.discount_amount::text,'shipping',o.shipping_amount::text,
        'amount',o.final_amount::text,'currency',o.currency,
        'lines',coalesce((select jsonb_agg(jsonb_build_object('name',i.product_name_snapshot,
          'quantity',i.quantity,'amount',i.line_total_amount::text) order by i.id)
          from public.order_items i where i.order_id=o.id),'[]'::jsonb))
      into payload from public.orders o where o.id=target;
    else
      select jsonb_build_object('number',o.order_number,'status',r.refund_status,'amount',r.refund_amount::text,
        'currency',o.currency,'requested',r.requested_at,'approved',r.approved_at,
        'rejected',r.rejected_at,'completed',r.completed_at)
      into payload from public.refunds r join public.orders o on o.id=r.order_id where r.id=target;
    end if;
    if payload is null then return '{"state":"missing"}'::jsonb; end if;
  end if;
  insert into direct_store.record_reads(admin_id,actor_id,area,operation,page_no,record_id)
    values(operator_id,p_actor::bigint,p_area,p_operation,page_idx,target);
  return jsonb_build_object('state','ok','data',payload);
end
$body$;

create function public.admin_records_v1(p_actor text,p_area text,p_operation text,p_param text)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.read_records(p_actor,p_area,p_operation,p_param)
$$;
revoke all on function public.admin_records_v1(text,text,text,text),
  direct_store.read_records(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_records_v1(text,text,text,text),
  direct_store.read_records(text,text,text,text) to service_role;
