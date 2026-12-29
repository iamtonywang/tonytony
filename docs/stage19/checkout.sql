-- Apply after catalog.sql in the same transaction. Historical receipts remain unchanged.
set local lock_timeout = '3s';
alter table direct_store.receipts add column delivery_terms jsonb;

create function direct_store.delivery_valid(config jsonb)
returns boolean language plpgsql immutable set search_path='' as $valid$
declare
  k text;
  fee jsonb;
begin
  if jsonb_typeof(config) is distinct from 'object' or jsonb_typeof(config->'regions') is distinct from 'object'
    then return false; end if;
  foreach k in array array['shipping','freeAt','returnFee','exchangeFee'] loop
    if jsonb_typeof(config->k) is distinct from 'number' or (config->>k) !~ '^(0|[1-9][0-9]{0,9})$'
      then return false; end if;
  end loop;
  foreach k in array array['delivery','returns','returnAddress'] loop
    if jsonb_typeof(config->k) is distinct from 'string' or length(config->>k)>1000
      or (config->>k) !~ '[^[:space:]]' then return false; end if;
  end loop;
  for k,fee in select key,value from jsonb_each(config->'regions') loop
    if k !~ '^[0-9]{5}$' or jsonb_typeof(fee) is distinct from 'number'
      or fee::text !~ '^(0|[1-9][0-9]{0,9})$'
      or fee::text::numeric+(config->>'shipping')::numeric>=10000000000 then return false; end if;
  end loop;
  return true;
end $valid$;

-- The threshold applies to the discounted merchandise only. A destination
-- surcharge is added once per order, even when the base fee is waived.
create function direct_store.delivery_terms(config jsonb,net numeric,postal text)
returns jsonb language plpgsql immutable set search_path='' as $terms$
declare
  threshold numeric;
  base_fee numeric;
  extra numeric;
begin
  if not direct_store.delivery_valid(config) or postal is null or postal !~ '^[0-9]{5}$'
    or net is null or net<0 or net>=10000000000 or trunc(net)<>net then return null; end if;
  threshold := (config->>'freeAt')::numeric;
  base_fee := case when threshold>0 and net>=threshold then 0 else (config->>'shipping')::numeric end;
  extra := coalesce((config->'regions'->>postal)::numeric,0);
  return jsonb_build_object('shipping',config->'shipping','freeAt',threshold,'base',base_fee,'extra',extra,
    'returnFee',config->'returnFee','exchangeFee',config->'exchangeFee','returnAddress',config->'returnAddress',
    'delivery',config->'delivery','returns',config->'returns');
end $terms$;
revoke all on function direct_store.delivery_valid(jsonb),direct_store.delivery_terms(jsonb,numeric,text)
  from public,anon,authenticated,service_role;

create or replace function direct_store.checkout(p_action text,p_key uuid,p_body jsonb,p_member text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $checkout$
declare
  actor public.users%rowtype;
  item public.products%rowtype;
  price public.product_prices%rowtype;
  policy direct_store.offers%rowtype;
  prior direct_store.receipts%rowtype;
  managed direct_store.catalog%rowtype;
  terms jsonb;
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
  select * into managed from direct_store.catalog where product_id=item.id for share;
  if not found or exists (
    select from unnest(array['package','maker','seller','classification','expiry','instructions','source','image']) as fields(k)
    where jsonb_typeof(managed.data->k) is distinct from 'string' or (managed.data->>k) !~ '[^[:space:]]'
  ) then return response || '{"state":"unavailable"}';
  else
    terms := direct_store.delivery_terms(managed.data,subtotal-policy.discount,input->>'zipcode');
    if terms is null or (terms->>'shipping')::numeric is distinct from policy.shipping
      then return response || '{"state":"unavailable"}'; end if;
    policy.shipping := (terms->>'base')::numeric + (terms->>'extra')::numeric;
  end if;
  amount := subtotal-policy.discount+policy.shipping;
  if policy.discount>subtotal or subtotal>=10000000000 or amount<=0 or amount>=10000000000 or trunc(amount)<>amount
    then return response || '{"state":"unavailable"}'; end if;
  quote := jsonb_build_object('currency','KRW','shipping',policy.shipping::text,'discount',policy.discount::text,
    'total',amount::text,'revision',encode(sha256(convert_to(jsonb_build_array(actor.id,p_key,input,
    policy.revision,price.updated_at at time zone 'UTC',policy.shipping,policy.discount)::text,'UTF8')),'hex'));
  if terms is not null then
    quote := quote || jsonb_build_object('terms',terms,
      'revision',encode(sha256(convert_to(jsonb_build_array(quote->>'revision',managed.revision,terms)::text,'UTF8')),'hex'));
  end if;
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
  insert into direct_store.receipts(member_id,request_key,body_hash,order_id,payment_id,price_id,list_price,product_discount,policy_revision,delivery_terms)
    values(actor.id,p_key,fingerprint,oid,pid,price.id,price.price_amount,price.discount_amount,policy.revision,terms);
  set constraints trg_orders_subtotal,trg_order_items_subtotal,trg_orders_validate_payments_integrity,
    trg_orders_validate_refunds_integrity,trg_payments_validate_orders_integrity,trg_payments_validate_refunds_integrity immediate;
  return response || jsonb_build_object('state','committed','orderNumber',num);
end $checkout$;
