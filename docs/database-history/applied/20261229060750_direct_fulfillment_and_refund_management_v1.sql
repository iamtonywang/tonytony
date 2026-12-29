-- No business thresholds or operator grants are seeded by this migration.
set local lock_timeout = '3s';
do $$
begin
  if exists (select from pg_proc where pronamespace='public'::regnamespace and proname='direct_fulfillment_v1')
    or has_schema_privilege('authenticated','public','create') or has_schema_privilege('anon','public','create')
    or not exists (select from pg_proc where pronamespace='direct_store'::regnamespace and proname='payment'
      and md5(prosrc)='c1867a29f3518ce9bfe2cfb07a1ae093')
    or exists (select from public.refunds) then raise exception 'recheck fulfillment baseline'; end if;
end $$;
create unique index direct_one_refund_order on public.refunds(order_id)
  where refund_status in ('requested','approved','completed');
create unique index direct_one_refund_payment on public.refunds(payment_id)
  where refund_status in ('requested','approved','completed') and payment_id is not null;

create table direct_store.operation_policy (
  action text primary key check(action in ('cancel','request','return','prepare','hold','release','ship','deliver',
    'accept_return','collect','receive','inspect','approve','reject','refund','restock')),
  revision text not null check(length(btrim(revision))>0),
  enabled boolean not null default false
);
create table direct_store.operator_access (
  admin_id bigint references public.admins(id), action text not null,
  primary key(admin_id,action)
);
create table direct_store.order_events (
  order_id bigint not null references public.orders(id),
  seq integer not null check(seq>0),
  actor_id bigint not null references public.users(id),
  admin_id bigint references public.admins(id),
  item_id bigint not null references public.order_items(id),
  quantity int not null check(quantity>0),
  refund_id bigint references public.refunds(id),
  operation uuid not null,
  fingerprint bytea not null,
  action text not null,
  revision text not null,
  reason text,
  carrier text,
  tracking text,
  provider_ref text unique,
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(order_id,seq),unique(order_id,actor_id,operation)
);
create unique index once_per_order on direct_store.order_events(order_id,action)
  where action in ('ship','deliver','cancel','refund','record','restock');
create unique index unique_dispatch on direct_store.order_events(carrier,tracking) where action='ship';
alter table direct_store.operation_policy enable row level security;
alter table direct_store.operator_access enable row level security;
alter table direct_store.order_events enable row level security;
revoke all on direct_store.operation_policy,direct_store.operator_access,direct_store.order_events from public,anon,authenticated,service_role;

create function direct_store.fulfillment(p_actor text,p_order text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $fn$
declare
  actor bigint;
  operator_id bigint;
  o public.orders%rowtype;
  pay public.payments%rowtype;
  receipt direct_store.receipts%rowtype;
  item public.order_items%rowtype;
  refund public.refunds%rowtype;
  previous direct_store.order_events%rowtype;
  version_no integer;
  rule text;
  requested uuid;
  memo text := nullif(btrim(p_data->>'reason'),'');
  company text := nullif(btrim(p_data->>'carrier'),'');
  waybill text := nullif(btrim(p_data->>'tracking'),'');
  event_time timestamptz;
  blocked boolean;
  paid boolean;
  returning_goods boolean;
  stage text;
  admin_view boolean := p_action='manage' or p_action not in ('view','cancel','request','return');
  options text[] := '{}';
  allowed text[];
  history jsonb;
  digest bytea := sha256(convert_to(jsonb_build_array(p_action,case when p_action='refund'
    then p_data - array['verifiedKey','verifiedAmount'] else p_data end)::text,'UTF8'));
  claim jsonb;
  forbidden constant jsonb := '{"state":"denied"}';
  conflict constant jsonb := '{"state":"conflict"}';
begin
  if p_action is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>8192 then return forbidden; end if;
  select id into actor from public.users where id::text=p_actor and user_status='active' for share;
  if not found then return forbidden; end if;
  if admin_view then
    select a.id into operator_id from public.admins a join direct_store.operator_access g on g.admin_id=a.id
      where a.user_id=actor and a.admin_status='active' and g.action='manage' for share of a,g;
    if not found then return forbidden; end if;
    if p_action<>'manage' then
      perform 1 from direct_store.operator_access where admin_id=operator_id
        and action=case when p_action='record' then 'refund' else p_action end for share;
      if not found then return forbidden; end if;
    end if;
  end if;
  if p_action='queue' then
    if (p_data->>'page') is null or (p_data->>'page') !~ '^[0-9]{1,5}$' then return conflict; end if;
    return jsonb_build_object('state','ok','items',coalesce((
      select jsonb_agg(to_jsonb(x)-'id' order by x.id desc) from (
        select ord.id as id,ord.order_number as "orderNumber",ord.order_status as "orderStatus",
          ord.payment_status as "paymentStatus",r.refund_status as "refundStatus",ord.ordered_at as "orderedAt"
        from public.orders ord join direct_store.receipts dr on dr.order_id=ord.id
        left join public.refunds r on r.order_id=ord.id and r.refund_status in ('requested','approved','completed')
        where ord.user_id<>actor order by ord.id desc offset ((p_data->>'page')::int*20) limit 21
      ) x),'[]'::jsonb));
  end if;
  select * into o from public.orders where order_number=p_order and (admin_view or user_id=actor) for update;
  if not found or o.shipping_amount is null or o.currency<>'KRW' or (admin_view and o.user_id=actor) then return forbidden; end if;
  select * into receipt from direct_store.receipts where order_id=o.id and member_id=o.user_id for update;
  if not found then return forbidden; end if;
  select * into strict pay from public.payments where id=receipt.payment_id and order_id=o.id for update;
  select * into strict item from public.order_items where order_id=o.id for share;
  select * into refund from public.refunds where order_id=o.id and refund_status in ('requested','approved','completed') for update;
  if refund.id is not null and (refund.payment_id is distinct from pay.id or refund.refund_amount<>o.final_amount
    or refund.requested_by_user_id<>o.user_id) then return conflict; end if;
  select coalesce(max(seq),0) into version_no from direct_store.order_events where order_id=o.id;
  select action='hold' into blocked from direct_store.order_events where order_id=o.id and action in ('hold','release') order by seq desc limit 1;
  blocked:=coalesce(blocked,false);
  select action into stage from direct_store.order_events where order_id=o.id and refund_id=refund.id order by seq desc limit 1;
  returning_goods:=o.order_status in ('shipped','completed');
  paid:=coalesce(o.payment_status='success' and pay.payment_status='success' and pay.transaction_id=receipt.payment_key
    and pay.payment_provider='tosspayments' and pay.approved_amount=o.final_amount and pay.requested_amount=o.final_amount
    and pay.approved_at is not null and pay.payment_method='card',false);
  if not admin_view and refund.id is null then
    if o.order_status='pending' and o.payment_status='pending' and receipt.payment_key is null
        and pay.transaction_id is null and pay.payment_status='pending' then options:=array['cancel'];
    elsif paid and o.order_status in ('paid','preparing') then options:=array['request'];
    elsif paid and returning_goods then options:=array['return']; end if;
  elsif admin_view and paid then
    if refund.id is null and o.order_status in ('paid','preparing') then
      if blocked then options:=array['release'];
      else options:=array['hold',case when o.order_status='paid' then 'prepare' else 'ship' end]; end if;
    elsif refund.id is null and o.order_status='shipped' then options:=array['deliver'];
    elsif refund.refund_status='requested' then
      options:=case stage
        when 'request' then array['approve','reject']
        when 'return' then array['accept_return','reject']
        when 'accept_return' then array['collect']
        when 'collect' then array['receive']
        when 'receive' then array['inspect']
        when 'inspect' then array['approve','reject']
        else array[]::text[] end;
    elsif refund.refund_status='approved' and stage in ('approve','refund') then
      options:=case when stage='refund' then array['refund','record'] else array['refund'] end;
    end if;
  elsif admin_view and refund.refund_status='completed' and o.order_status='refunded'
      and stage='record' and pay.payment_status='refunded' then options:=array['restock']; end if;

  select coalesce(array_agg(pol.action order by pol.action),'{}') into allowed
    from direct_store.operation_policy pol where pol.enabled and pol.action=any(options)
      and (not admin_view or exists(select from direct_store.operator_access g where g.admin_id=operator_id and g.action=pol.action));
  if p_action in ('view','manage') then
    select coalesce(jsonb_agg(jsonb_build_object('action',action,'at',occurred_at,'carrier',carrier,
      'tracking',tracking,'reason',case when admin_view then reason end) order by seq),'[]') into history
      from direct_store.order_events where order_id=o.id;
    return jsonb_build_object('state','ok','version',version_no,'orderStatus',o.order_status,
      'paymentStatus',o.payment_status,'refundStatus',refund.refund_status,'amount',o.final_amount,
      'quantity',item.quantity,'product',item.product_name_snapshot,'actions',allowed,'events',history,
      'destination',case when admin_view and 'ship'=any(allowed) then jsonb_build_object('name',o.receiver_name,
        'phone',o.receiver_phone,'zip',o.zipcode,'address',o.address1,'detail',o.address2) end);
  end if;
  if (p_data->>'key') is null then return conflict; end if;
  requested:=(p_data->>'key')::uuid;
  select * into previous from direct_store.order_events where order_id=o.id and actor_id=actor and operation=requested;
  if found then
    if previous.fingerprint<>digest then return conflict; end if;
    if p_action<>'refund' or refund.refund_status='completed' then return '{"state":"ok"}'; end if;
  end if;
  if not (p_action=any(options)) then return conflict; end if;
  if not (p_action='refund' and stage='refund') and (p_data->>'version')::integer is distinct from version_no then return conflict; end if;
  select revision into rule from direct_store.operation_policy where enabled
    and action=case when p_action='record' then 'refund' else p_action end for share;
  if not found then return forbidden; end if;
  if p_action not in ('refund','record') and (memo is null or length(memo)>500) then return conflict; end if;
  if p_action in ('ship','collect') and (company is null or waybill is null or length(company)>60 or length(waybill)>100)
    then return conflict; end if;
  event_time:=clock_timestamp();
  if p_action in ('cancel','restock') then
    update direct_store.offers set available=available+item.quantity
      where product_id=item.product_id and revision=receipt.policy_revision and price_id=receipt.price_id;
    if not found then return conflict; end if;
  end if;
  case p_action
    when 'cancel' then
      update public.payments set payment_status='cancelled',cancelled_at=event_time,updated_at=event_time where id=pay.id;
      update public.orders set order_status='cancelled',payment_status='cancelled',cancelled_at=event_time,updated_at=event_time where id=o.id;
    when 'request','return' then
      insert into public.refunds(order_id,payment_id,refund_amount,refund_reason,requested_by_user_id,requested_at)
        values(o.id,pay.id,o.final_amount,memo,actor,event_time) returning * into refund;
    when 'approve' then
      update public.refunds set refund_status='approved',approved_at=event_time,processed_by_admin_id=operator_id where id=refund.id;
    when 'reject' then
      update public.refunds set refund_status='rejected',rejected_at=event_time,processed_by_admin_id=operator_id,rejection_reason=memo where id=refund.id;
    when 'prepare' then update public.orders set order_status='preparing',updated_at=event_time where id=o.id;
    when 'ship' then update public.orders set order_status='shipped',updated_at=event_time where id=o.id;
    when 'deliver' then update public.orders set order_status='completed',completed_at=event_time,updated_at=event_time where id=o.id;
    when 'refund' then
      claim:=jsonb_build_object('state',case when stage='refund' then 'lookup' else 'cancel' end,
        'paymentKey',pay.transaction_id,'amount',o.final_amount,'orderId',o.order_number,
        'version',case when stage='refund' then version_no else version_no+1 end);
      if stage='refund' then return claim; end if;
      if not (p_data ? 'verifiedKey') then
        return claim || jsonb_build_object('state','preflight','version',version_no);
      end if;
      if (p_data->>'verifiedKey') is distinct from pay.transaction_id
        or (p_data->>'verifiedAmount')::numeric is distinct from o.final_amount then return conflict; end if;
    when 'record' then
      if p_data->>'paymentKey' is distinct from pay.transaction_id or (p_data->>'amount')::numeric is distinct from o.final_amount
        or nullif(btrim(p_data->>'reference'),'') is null then return conflict; end if;
      event_time:=(p_data->>'at')::timestamptz;
      if event_time is null or not isfinite(event_time) or event_time<refund.approved_at or event_time>clock_timestamp()+interval '1 minute'
        then return conflict; end if;
      update public.refunds set refund_status='completed',completed_at=event_time where id=refund.id;
      update public.payments set payment_status='refunded',refunded_at=event_time,updated_at=clock_timestamp() where id=pay.id;
      update public.orders set order_status='refunded',payment_status='refunded',refunded_at=event_time,updated_at=clock_timestamp() where id=o.id;
    else null;
  end case;
  insert into direct_store.order_events(order_id,seq,actor_id,admin_id,item_id,quantity,refund_id,operation,
      fingerprint,action,revision,reason,carrier,tracking,provider_ref,occurred_at)
    values(o.id,version_no+1,actor,operator_id,item.id,item.quantity,refund.id,requested,digest,p_action,rule,memo,
      case when p_action in ('ship','collect') then company end, case when p_action in ('ship','collect') then waybill end,
      case when p_action='record' then p_data->>'reference' end,event_time);
  set constraints trg_orders_validate_payments_integrity,trg_orders_validate_refunds_integrity,
    trg_payments_validate_orders_integrity,trg_payments_validate_refunds_integrity,trg_refunds_validate_orders_integrity immediate;
  return coalesce(claim,'{"state":"ok"}'::jsonb);
end $fn$;
create function public.direct_fulfillment_v1(p_actor text,p_order text,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.fulfillment(p_actor,p_order,p_action,p_data)
$$;
revoke all on function public.direct_fulfillment_v1(text,text,text,jsonb),direct_store.fulfillment(text,text,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.direct_fulfillment_v1(text,text,text,jsonb),direct_store.fulfillment(text,text,text,jsonb)
  to service_role;
