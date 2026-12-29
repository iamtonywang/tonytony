-- Run as one migration transaction. No live catalogue, policy or credential is seeded.
set local lock_timeout = '3s';
do $guard$
begin
  if has_schema_privilege('authenticated','public','create') or has_schema_privilege('anon','public','create')
     or to_regnamespace('direct_store') is not null
     or exists (select from pg_proc where pronamespace='public'::regnamespace and proname in ('direct_checkout_v1','direct_payment_v1'))
     or not exists (select from pg_constraint where conrelid='public.orders'::regclass
       and conname='chk_orders_final_matches_formula'
       and pg_get_constraintdef(oid)='CHECK ((final_amount = ((subtotal_amount - discount_amount) - point_used_amount)))')
  then raise exception 'checkout baseline changed'; end if;
end $guard$;

create schema direct_store;
revoke all on schema direct_store from public, anon, authenticated, service_role;
grant usage on schema direct_store to authenticated, service_role;
create table direct_store.offers (
  product_id bigint primary key references public.products(id),
  price_id bigint not null references public.product_prices(id),
  revision text not null check (length(btrim(revision)) > 0),
  shipping numeric(12,2) not null check (shipping >= 0 and shipping < 10000000000),
  discount numeric(12,2) not null check (discount >= 0 and discount < 10000000000),
  available integer not null check (available >= 0),
  enabled boolean not null default false
);
create table direct_store.receipts (
  member_id bigint not null references public.users(id),
  request_key uuid not null,
  body_hash bytea not null,
  order_id bigint not null unique references public.orders(id),
  payment_id bigint not null unique references public.payments(id),
  price_id bigint not null,
  list_price numeric(12,2) not null,
  product_discount numeric(12,2) not null,
  policy_revision text not null,
  payment_key text unique,
  claimed_at timestamptz,
  primary key(member_id, request_key)
);
alter table direct_store.offers enable row level security;
alter table direct_store.receipts enable row level security;
revoke all on all tables in schema direct_store from public, anon, authenticated, service_role;

alter table public.orders
  add column shipping_amount numeric(12,2),
  drop constraint chk_orders_final_matches_formula,
  add constraint chk_orders_direct_formula check (
    (shipping_amount is null and final_amount = subtotal_amount - discount_amount - point_used_amount)
    or (shipping_amount is not null and shipping_amount >= 0 and shipping_amount < 10000000000
      and final_amount = subtotal_amount - discount_amount + shipping_amount
      and final_amount > 0 and final_amount < 10000000000 and partner_id is null and referral_code is null
      and not is_point_payment and point_used_amount=0)
  );

create function direct_store.checkout(p_action text,p_key uuid,p_body jsonb,p_member text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $checkout$
declare
  actor public.users%rowtype;
  item public.products%rowtype;
  price public.product_prices%rowtype;
  policy direct_store.offers%rowtype;
  prior direct_store.receipts%rowtype;
  response jsonb := jsonb_build_object('key',p_key);
  input jsonb := p_body-'accepted';
  fingerprint bytea := sha256(convert_to(p_body::text,'UTF8'));
  field text;
  qty integer;
  subtotal numeric;
  amount numeric;
  quote jsonb;
  oid bigint;
  pid bigint;
  num text;
  suffix text;
  violated text;
begin
  if p_action is null or p_action not in ('quote','submit','status') or p_key is null
    or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>32768 then
    raise exception 'invalid request'; end if;
  select * into strict actor from public.users where auth_user_id=auth.uid() and user_status='active'
    and id::text=p_member for update;
  select * into prior from direct_store.receipts where member_id=actor.id and request_key=p_key;
  if found then
    if p_action <> 'status' and prior.body_hash is distinct from fingerprint then
      return response || '{"state":"conflict"}'; end if;
    select order_number into strict num from public.orders where id=prior.order_id and user_id=actor.id;
    return response || jsonb_build_object('state','committed','orderNumber',num);
  end if;
  if p_action='status' then return response || '{"state":"missing"}'; end if;

  if input - array['slug','name','productId','priceId','unit','quantity','agreeToTerms','paymentMethod',
      'buyerName','buyerPhone','buyerEmail','receiverName','receiverPhone','receiverEmail','zipcode','address1','address2'] <> '{}'
    or (input->'agreeToTerms') is distinct from 'true'::jsonb
    or jsonb_typeof(input->'quantity') is distinct from 'number'
    or (input->>'quantity') !~ '^[1-9][0-9]{0,9}$'
    or (input->>'quantity')::numeric > 2147483647
    or (input->>'unit') !~ '^(0|[1-9][0-9]{0,9})([.][0-9]{1,2})?$'
    or (input->>'paymentMethod') is distinct from 'card' then raise exception 'invalid checkout'; end if;
  foreach field in array array['slug','name','productId','priceId','unit','buyerPhone','receiverName','receiverPhone',
       'receiverEmail','zipcode','address1','buyerName','buyerEmail','address2'] loop
    if field in ('buyerName','buyerEmail','address2') and input->>field is null then continue; end if;
    if jsonb_typeof(input->field) is distinct from 'string' or (input->>field) !~ '[^[:space:]]'
       or length(input->>field)>500 then raise exception 'invalid snapshot'; end if;
    if field in ('receiverEmail','buyerEmail') and ((input->>field) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
       or (input->>field) ~* '^u_[0-9a-f]+@example[.]com$') then raise exception 'invalid contact'; end if;
  end loop;
  qty := (input->>'quantity')::int;
  select * into item from public.products where slug=input->>'slug' and id::text=input->>'productId'
    and product_name=input->>'name' and product_status='active' and is_visible for update;
  if not found then return response || '{"state":"requote"}'; end if;
  select * into policy from direct_store.offers where product_id=item.id and enabled for update;
  if not found then return response || '{"state":"unavailable"}'; end if;
  if policy.available<qty then return response || '{"state":"requote"}'; end if;
  select * into price from public.product_prices where product_id=item.id and id=policy.price_id
    and id::text=input->>'priceId' and is_active and currency='KRW'
    and effective_from<=clock_timestamp() and (effective_to is null or effective_to>clock_timestamp())
    and final_price_amount=price_amount-discount_amount and discount_amount>=0
    and final_price_amount=(input->>'unit')::numeric and final_price_amount>0 for share;
  if not found or exists(select from public.product_prices where product_id=item.id and is_active and id<>price.id)
    then return response || '{"state":"requote"}'; end if;
  subtotal := qty*price.final_price_amount;
  amount := subtotal-policy.discount+policy.shipping;
  if policy.discount>subtotal or subtotal>=10000000000 or amount<=0 or amount>=10000000000 or trunc(amount)<>amount
    then return response || '{"state":"unavailable"}'; end if;
  quote := jsonb_build_object('currency','KRW','shipping',policy.shipping::text,'discount',policy.discount::text,
    'total',amount::text,'revision',encode(sha256(convert_to(jsonb_build_array(actor.id,p_key,input,
    policy.revision,price.updated_at at time zone 'UTC',policy.shipping,policy.discount)::text,'UTF8')),'hex'));
  if p_action='quote' then return response || quote || '{"state":"quoted"}'; end if;
  if quote is distinct from p_body->'accepted' then return response || '{"state":"requote"}'; end if;

  update direct_store.offers set available=available-qty where product_id=item.id;
  for attempt in 1..3 loop
    suffix := '';
    for digit in 1..6 loop
      suffix := suffix || substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',1+floor(random()*36)::int,1);
    end loop;
    num := 'ORD-'||floor(extract(epoch from clock_timestamp())*1000)::bigint||'-'||suffix;
    begin
      insert into public.orders(user_id,order_number,currency,subtotal_amount,discount_amount,shipping_amount,final_amount,
        buyer_login_id_snapshot,buyer_real_name_snapshot,buyer_phone_snapshot,buyer_email_snapshot,
        receiver_name,receiver_phone,receiver_email,zipcode,address1,address2)
      values(actor.id,num,'KRW',subtotal,policy.discount,policy.shipping,amount,actor.login_id,input->>'buyerName',
        input->>'buyerPhone',input->>'buyerEmail',input->>'receiverName',input->>'receiverPhone',input->>'receiverEmail',
        input->>'zipcode',input->>'address1',input->>'address2') returning id into oid;
      exit;
    exception when unique_violation then
      get stacked diagnostics violated=constraint_name;
      if violated<>'uq_orders_order_number' or attempt=3 then raise; end if;
    end;
  end loop;
  insert into public.order_items(order_id,product_id,product_slug,product_name_snapshot,unit_price,quantity,line_total_amount)
    values(oid,item.id,item.slug,item.product_name,price.final_price_amount,qty,subtotal);
  insert into public.payments(order_id,payment_method,requested_amount) values(oid,'card',amount) returning id into pid;
  insert into direct_store.receipts(member_id,request_key,body_hash,order_id,payment_id,price_id,list_price,product_discount,policy_revision)
    values(actor.id,p_key,fingerprint,oid,pid,price.id,price.price_amount,price.discount_amount,policy.revision);
  set constraints trg_orders_subtotal,trg_order_items_subtotal,trg_orders_validate_payments_integrity,
    trg_orders_validate_refunds_integrity,trg_payments_validate_orders_integrity,trg_payments_validate_refunds_integrity immediate;
  return response || jsonb_build_object('state','committed','orderNumber',num);
end $checkout$;
create function public.direct_checkout_v1(p_action text,p_key uuid,p_body jsonb,p_member text)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.checkout(p_action,p_key,p_body,p_member)
$$;
revoke all on function public.direct_checkout_v1(text,uuid,jsonb,text), direct_store.checkout(text,uuid,jsonb,text)
  from public,anon,authenticated,service_role;
grant execute on function public.direct_checkout_v1(text,uuid,jsonb,text), direct_store.checkout(text,uuid,jsonb,text)
  to authenticated;

-- Called by the server only. A repeated claim permits lookup, never another charge.
create function direct_store.payment(p_action text,p_member text,p_order text,p_amount numeric,p_key text,p_approved_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $pay$
declare
  actor bigint;
  ord public.orders%rowtype;
  pay public.payments%rowtype;
  receipt direct_store.receipts%rowtype;
  denied jsonb := '{"state":"denied"}';
  now_at timestamptz := clock_timestamp();
begin
  select id into actor from public.users where id::text=p_member and user_status='active' for share;
  if not found then return denied; end if;
  select * into ord from public.orders where order_number=p_order and user_id=actor and currency='KRW' for update;
  if not found then return denied; end if;
  select * into receipt from direct_store.receipts where order_id=ord.id and member_id=actor for update;
  if not found then return denied; end if;
  select * into pay from public.payments where id=receipt.payment_id and order_id=ord.id for update;
  if not found or pay.requested_amount<>ord.final_amount or pay.payment_method<>'card'
    or ord.final_amount<=0 or ord.final_amount<>trunc(ord.final_amount) then return denied; end if;
  if p_action='prepare' and ord.order_status='pending' and ord.payment_status='pending'
    and pay.payment_status='pending' and receipt.payment_key is null then
    return jsonb_build_object('state','ready','amount',ord.final_amount,'currency','KRW','orderId',ord.order_number);
  end if;
  if p_amount is distinct from ord.final_amount or p_key is null or length(p_key) not between 1 and 200
    or p_key !~ '^[a-zA-Z0-9_-]+$' or p_action is null or p_action not in ('claim','record')
    or (receipt.payment_key is not null and receipt.payment_key<>p_key) then return denied; end if;
  if ord.payment_status='success' and pay.payment_status='success' and pay.transaction_id=p_key
    and pay.approved_amount=p_amount and receipt.payment_key=p_key then return '{"state":"paid"}'; end if;
  if ord.order_status<>'pending' or ord.payment_status<>'pending' or pay.payment_status<>'pending'
    or pay.transaction_id is not null or exists(select from public.payments where transaction_id=p_key)
    then return denied; end if;
  if p_action='claim' then
    if receipt.payment_key is not null then return '{"state":"lookup"}'; end if;
    update direct_store.receipts set payment_key=p_key, claimed_at=now_at where order_id=ord.id;
    return '{"state":"confirm"}';
  end if;
  if receipt.payment_key is distinct from p_key or p_approved_at is null or not isfinite(p_approved_at)
     or p_approved_at < ord.ordered_at or p_approved_at > now_at + interval '1 minute' then return denied; end if;
  update public.payments set payment_provider='tosspayments', transaction_id=p_key, payment_status='success',
    approved_amount=p_amount,approved_at=p_approved_at,updated_at=now_at where id=pay.id;
  update public.orders set payment_status='success',order_status='paid',paid_at=p_approved_at,updated_at=now_at where id=ord.id;
  set constraints trg_orders_validate_payments_integrity,trg_orders_validate_refunds_integrity,
    trg_payments_validate_orders_integrity,trg_payments_validate_refunds_integrity immediate;
  return '{"state":"paid"}';
end $pay$;
create function public.direct_payment_v1(p_action text,p_member text,p_order text,p_amount numeric,p_key text,p_approved_at timestamptz default null)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.payment(p_action,p_member,p_order,p_amount,p_key,p_approved_at)
$$;
revoke all on function public.direct_payment_v1(text,text,text,numeric,text,timestamptz),direct_store.payment(text,text,text,numeric,text,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.direct_payment_v1(text,text,text,numeric,text,timestamptz),direct_store.payment(text,text,text,numeric,text,timestamptz)
  to service_role;
