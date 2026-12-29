-- A private exchange inquiry is not a refund, inventory movement or shipping approval.
set local lock_timeout='3s';
create table direct_store.exchange_requests (
  order_id bigint primary key references public.orders(id),
  inquiry_id bigint not null unique references public.inquiries(id),
  requested_at timestamptz not null default clock_timestamp()
);
alter table direct_store.exchange_requests enable row level security;
revoke all on direct_store.exchange_requests from public,anon,authenticated,service_role;

create function direct_store.exchange_inquiry(actor text,number_text text,category text)
returns text language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  customer bigint;
  purchase public.orders%rowtype;
  product bigint;
  inquiry bigint;
  reason text;
begin
  reason:=case category when 'damage' then '파손·불량' when 'wrong' then '다른 상품 수령'
    when 'other' then '기타 교환 상담' end;
  if reason is null or coalesce(number_text,'') !~ '^ORD-[0-9]{13}-[0-9A-Z]{6}$' then return 'denied'; end if;
  select id into customer from public.users where id::text=actor and user_status='active' for share;
  if not found then return 'denied'; end if;
  -- Serialize with cancellation, return and duplicate requests on this order.
  select o.* into purchase from public.orders o
    join direct_store.receipts r on r.order_id=o.id and r.member_id=o.user_id
    where o.user_id=customer and o.order_number=number_text for update of o;
  if not found then return 'denied'; end if;
  if exists(select from direct_store.exchange_requests where order_id=purchase.id) then return 'exists'; end if;
  if purchase.order_status not in ('shipped','completed') or purchase.payment_status is distinct from 'success'
     or exists(select from public.refunds where order_id=purchase.id and refund_status in ('requested','approved','completed'))
    then return 'denied'; end if;
  select product_id into strict product from public.order_items where order_id=purchase.id for share;
  -- Never copy a customer's identifier, order number, shipping details or arbitrary text to the board.
  insert into public.inquiries(product_id,user_id,title,content,is_private,inquiry_status)
    values(product,customer,'교환 문의','[교환 문의] '||reason||' · 교환 가능 여부와 절차를 안내해 주세요.',true,'active')
    returning id into inquiry;
  insert into direct_store.exchange_requests(order_id,inquiry_id) values(purchase.id,inquiry);
  return 'ok';
end $$;
create function public.exchange_inquiry_v1(actor text,number_text text,category text)
returns text language sql security invoker set search_path='' as $$
  select direct_store.exchange_inquiry(actor,number_text,category)
$$;
revoke all on function direct_store.exchange_inquiry(text,text,text),public.exchange_inquiry_v1(text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function direct_store.exchange_inquiry(text,text,text),public.exchange_inquiry_v1(text,text,text)
  to service_role;
