-- A saved claim precedes the outbound POST. Only look up existing claims.
set local lock_timeout = '3s';
alter table direct_store.receipts add column recovery_checked_at timestamptz;

create function direct_store.payment_recovery(p_action text,p_order text,p_key text,p_amount numeric)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  batch jsonb;
  ord public.orders%rowtype;
  rec direct_store.receipts%rowtype;
  pay public.payments%rowtype;
  item public.order_items%rowtype;
  checked timestamptz := clock_timestamp();
  denied constant jsonb := '{"state":"denied"}';
begin
  if p_action in ('scan','locate') then
    -- Rotate unresolved entries so a single bad result cannot starve later claims.
    -- All locks end before the HTTP GET. Concurrent records use the original RPC locks.
    with candidates as materialized (
      select r.order_id, o.order_number, r.payment_key, o.final_amount, r.member_id,
             e.actor_id, e.seq
      from direct_store.receipts r
      join public.orders o on o.id=r.order_id and o.user_id=r.member_id
      join public.payments p on p.id=r.payment_id and p.order_id=o.id
      left join direct_store.order_events e on e.order_id=o.id and e.action='refund'
      where r.payment_key is not null and r.claimed_at is not null
        and o.currency='KRW' and o.shipping_amount is not null and p.payment_method='card'
        and p.requested_amount=o.final_amount
        and ((p_action='locate' and o.order_number=p_order and r.payment_key=p_key)
          or (p_action='scan' and r.claimed_at < checked-interval '1 minute'
              and (r.recovery_checked_at is null or r.recovery_checked_at < checked-interval '1 minute')))
        and ((e.actor_id is null and o.order_status='pending' and o.payment_status='pending'
              and p.payment_status='pending' and p.transaction_id is null)
          or (e.actor_id is not null and o.payment_status='success' and p.payment_status='success'
              and p.transaction_id=r.payment_key and exists (
                select from public.refunds f where f.id=e.refund_id and f.order_id=o.id
                and f.payment_id=p.id and f.refund_status='approved')))
      order by r.recovery_checked_at nulls first, r.claimed_at, r.order_id
      limit 20 for update of r skip locked
    ), touched as (
      update direct_store.receipts r set recovery_checked_at=checked
      from candidates c where r.order_id=c.order_id
      returning jsonb_build_object('orderId',c.order_number,'paymentKey',c.payment_key,
        'amount',c.final_amount,'member',c.member_id::text,'refundActor',c.actor_id::text,
        'version',c.seq) as job
    )
    select coalesce(jsonb_agg(job),'[]'::jsonb) into batch from touched;
    return batch;
  end if;

  -- Only a verified terminal, never-approved response can release stock.
  if p_action is null or p_action not in ('ABORTED','EXPIRED') then return denied; end if;
  select * into ord from public.orders where order_number=p_order and currency='KRW'
    and shipping_amount is not null and final_amount=p_amount for update;
  if not found then return denied; end if;
  select * into rec from direct_store.receipts where order_id=ord.id and member_id=ord.user_id
    and payment_key=p_key and claimed_at is not null for update;
  if not found then return denied; end if;
  select * into strict pay from public.payments where id=rec.payment_id and order_id=ord.id for update;
  if ord.order_status='cancelled' and ord.payment_status='failed' and pay.payment_status='failed'
     and pay.failure_reason=p_action then return '{"state":"closed"}'; end if;
  if ord.order_status<>'pending' or ord.payment_status<>'pending' or pay.payment_status<>'pending'
     or pay.transaction_id is not null or pay.payment_method<>'card' or pay.requested_amount<>p_amount
     or exists(select from public.payments where order_id=ord.id and id<>pay.id) then return denied; end if;
  select * into strict item from public.order_items where order_id=ord.id for share;
  update direct_store.offers set available=available+item.quantity
    where product_id=item.product_id and revision=rec.policy_revision and price_id=rec.price_id;
  if not found then return denied; end if;
  update public.payments set payment_status='failed',payment_provider='tosspayments',
    failure_reason=p_action,updated_at=checked where id=pay.id;
  update public.orders set order_status='cancelled',payment_status='failed',
    cancelled_at=checked,updated_at=checked where id=ord.id;
  return '{"state":"closed"}';
end $fn$;

create function public.direct_payment_recovery_v1(p_action text,p_order text,p_key text,p_amount numeric)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.payment_recovery(p_action,p_order,p_key,p_amount)
$$;
revoke all on function public.direct_payment_recovery_v1(text,text,text,numeric),
  direct_store.payment_recovery(text,text,text,numeric) from public,anon,authenticated,service_role;
grant execute on function public.direct_payment_recovery_v1(text,text,text,numeric),
  direct_store.payment_recovery(text,text,text,numeric) to service_role;

-- Record only a verified provider outcome for a previously authorized operation.
-- The original actor may since have lost access. No new claim, request, grant or payout here.
create function direct_store.post_verified(p_order text,p_key text,p_amount numeric,p_at timestamptz,p_ref text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  o public.orders%rowtype;
  r direct_store.receipts%rowtype;
  p public.payments%rowtype;
  f public.refunds%rowtype;
  e direct_store.order_events%rowtype;
  denied constant jsonb := '{"state":"denied"}';
begin
  if p_at is null or not isfinite(p_at) or p_at>clock_timestamp()+interval '1 minute'
     or p_amount<=0 or p_amount<>trunc(p_amount) then return denied; end if;
  select * into o from public.orders where order_number=p_order and currency='KRW'
    and shipping_amount is not null and final_amount=p_amount for update;
  if not found or p_at<o.ordered_at then return denied; end if;
  select * into r from direct_store.receipts where order_id=o.id and member_id=o.user_id
    and payment_key=p_key and claimed_at is not null for update;
  if not found then return denied; end if;
  select * into p from public.payments where id=r.payment_id and order_id=o.id
    and requested_amount=p_amount and payment_method='card' for update;
  if not found or exists(select from public.payments where id<>p.id and (order_id=o.id or transaction_id=p_key))
    then return denied; end if;
  if p_ref is null then
    if o.payment_status='success' and p.payment_status='success' and p.transaction_id=p_key
        and p.approved_amount=p_amount and p.approved_at=p_at then return '{"state":"paid"}'; end if;
    if o.order_status<>'pending' or o.payment_status<>'pending' or p.payment_status<>'pending'
       or p.transaction_id is not null then return denied; end if;
    update public.payments set payment_provider='tosspayments', transaction_id=p_key, payment_status='success',
      approved_amount=p_amount,approved_at=p_at,updated_at=clock_timestamp() where id=p.id;
    update public.orders set payment_status='success',order_status='paid',paid_at=p_at,updated_at=clock_timestamp() where id=o.id;
    return '{"state":"paid"}';
  end if;
  if length(btrim(p_ref)) not between 1 and 256 or p.transaction_id is distinct from p_key
      or p.payment_provider is distinct from 'tosspayments' or p.approved_amount is distinct from p_amount
      or p.approved_at is null or p_at<p.approved_at then return denied; end if;
  select * into e from direct_store.order_events where order_id=o.id and action='refund' and admin_id is not null;
  if not found then return denied; end if;
  select * into f from public.refunds where id=e.refund_id and order_id=o.id and payment_id=p.id
    and requested_by_user_id=o.user_id and refund_amount=p_amount and approved_at<=p_at for update;
  if not found then return denied; end if;
  if f.refund_status='completed' and o.order_status='refunded' and p.payment_status='refunded'
    and exists(select from direct_store.order_events where order_id=o.id and action='record'
      and provider_ref=p_ref and refund_id=f.id and occurred_at=p_at) then return '{"state":"ok"}'; end if;
  if f.refund_status<>'approved' or o.payment_status<>'success' or p.payment_status<>'success'
    or o.order_status not in ('paid','preparing','shipped','completed')
    or exists(select from direct_store.order_events where order_id=o.id and seq>e.seq) then return denied; end if;
  update public.refunds set refund_status='completed',completed_at=p_at where id=f.id;
  update public.payments set payment_status='refunded',refunded_at=p_at,updated_at=clock_timestamp() where id=p.id;
  update public.orders set order_status='refunded',payment_status='refunded',
    refunded_at=p_at,updated_at=clock_timestamp() where id=o.id;
  insert into direct_store.order_events(order_id,seq,actor_id,admin_id,item_id,quantity,refund_id,operation,
    fingerprint,action,revision,reason,provider_ref,occurred_at)
    values(o.id,e.seq+1,e.actor_id,e.admin_id,e.item_id,e.quantity,f.id,gen_random_uuid(),
      sha256(convert_to(p_ref,'UTF8')),'record',e.revision,'system: verified PG recovery',p_ref,p_at);
  return '{"state":"ok"}';
end $fn$;

create function public.direct_post_verified_v1(p_order text,p_key text,p_amount numeric,p_at timestamptz,p_ref text)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.post_verified(p_order,p_key,p_amount,p_at,p_ref)
$$;
revoke all on function public.direct_post_verified_v1(text,text,numeric,timestamptz,text),
  direct_store.post_verified(text,text,numeric,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.direct_post_verified_v1(text,text,numeric,timestamptz,text),
  direct_store.post_verified(text,text,numeric,timestamptz,text) to service_role;
