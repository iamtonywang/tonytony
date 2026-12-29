set local lock_timeout='3s';
alter table public.inquiries add column legacy_order_id bigint references public.orders(id) on delete restrict;
create policy no_direct_order_inquiry on public.inquiries as restrictive for insert to authenticated,anon
  with check (legacy_order_id is null);

-- Keep these messages inside the moderated private inbox. Never publish a hidden SKU.
create function public.legacy_order_inquiry_v1(p_actor bigint,p_number text,p_content text)
returns text language plpgsql security invoker set search_path='' as $$
declare
  oid_value bigint;
  pid bigint;
begin
  if p_content is null or p_content !~ '[^[:space:]]' or length(p_content)>4000
    or p_number is null or btrim(p_number)='' then return 'invalid'; end if;
  perform 1 from public.users where id=p_actor and user_status='active' for share;
  if not found then return 'denied'; end if;
  select o.id into oid_value from public.orders o
    where o.order_number=p_number and o.user_id=p_actor and o.shipping_amount is null for share;
  if not found then return 'denied'; end if;
  -- The inquiry concerns the whole order. Its first item supplies the required product FK.
  select product_id into pid from public.order_items where order_id=oid_value order by id limit 1 for share;
  if not found then return 'denied'; end if;
  insert into public.inquiries(legacy_order_id,product_id,user_id,title,content,is_private,inquiry_status)
    values(oid_value,pid,p_actor,'이전 주문 문의','[이전 주문 '||p_number||'] '||btrim(p_content),true,'active');
  return 'ok';
end;
$$;
revoke execute on function public.legacy_order_inquiry_v1(bigint,text,text) from public,anon,authenticated;
grant execute on function public.legacy_order_inquiry_v1(bigint,text,text) to service_role;
