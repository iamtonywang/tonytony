-- Keep existing inquiries and old storefront inserts, enforce private posting.
set local lock_timeout='3s';
do $$ begin
 if exists(select from public.reviews) or
   (select count(*) from pg_class where oid in ('public.inquiries'::regclass,'public.reviews'::regclass) and relrowsecurity)<>2
 then raise exception 'recheck board baseline'; end if;
end $$;
create policy direct_inquiry_guest on public.inquiries as restrictive for select to anon using (false);
create policy direct_inquiry_reader on public.inquiries as restrictive for select to authenticated
using (user_id=public.current_user_pk() and inquiry_status in ('active','answered') and
 exists(select from public.users u where u.id=inquiries.user_id and u.user_status='active'));
revoke update on public.inquiries from authenticated,anon;
create function direct_store.private_inquiry() returns trigger language plpgsql
set search_path=pg_catalog,pg_temp as $$
begin
 new.is_private:=true;
 return new;
end $$;
revoke all on function direct_store.private_inquiry() from public,anon,authenticated,service_role;
create trigger direct_private_inquiry before insert on public.inquiries for each row execute function direct_store.private_inquiry();
create policy direct_inquiry_writer on public.inquiries as restrictive for insert to authenticated
with check (user_id=public.current_user_pk() and inquiry_status='active' and is_private and answer_content is null
 and answered_at is null and answered_by_admin_id is null and btrim(content)<>'' and
 exists(select from public.users u where u.id=inquiries.user_id and u.user_status='active') and
 exists(select from public.products p where p.id=inquiries.product_id and p.is_visible and p.product_status in ('active','sold_out')));
-- Old clients can still select the same columns but see no rows (baseline: zero reviews).
-- Public content is projected by the server and never includes order or user IDs.
create policy direct_review_reader on public.reviews as restrictive for select to anon,authenticated using (false);
create unique index direct_review_per_purchase on public.reviews(order_id,product_id);
create function public.direct_board_post_v1(p_actor bigint,p_slug text,p_kind text,p_content text,p_private boolean,p_rating integer)
returns text language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare pid bigint; oid_value bigint;
begin
 if p_actor is null or p_private is null or p_kind is null or p_kind not in ('inquiry','review')
    or p_rating not between 1 and 5 or p_content is null or p_content !~ '[^[:space:]]' or length(p_content)>4000
 then return 'invalid'; end if;
 perform 1 from public.users where id=p_actor and user_status='active' for share;
 if not found then return 'denied'; end if;
 select id into pid from public.products where slug=p_slug and is_visible and product_status in ('active','sold_out') for share;
 if not found then return 'denied'; end if;
 if p_kind='inquiry' then
   insert into public.inquiries(product_id,user_id,title,content,is_private,inquiry_status)
   values(pid,p_actor,btrim(left(btrim(p_content),80)),btrim(p_content),true,'active');
   return 'ok';
 end if;
 select o.id into oid_value from public.orders o where o.user_id=p_actor
   and o.order_status in ('paid','preparing','shipped','completed')
   and exists(select from public.order_items i where i.order_id=o.id and i.product_id=pid)
   and not exists(select from public.refunds r where r.order_id=o.id and r.refund_status in ('approved','completed'))
   order by o.created_at desc,o.id desc limit 1 for update of o;
 if not found or exists(select from public.refunds where order_id=oid_value and refund_status in ('approved','completed'))
 then return 'ineligible'; end if;
 insert into public.reviews(product_id,user_id,order_id,rating,content,is_private,review_status)
 values(pid,p_actor,oid_value,p_rating,btrim(p_content),p_private,'active')
 on conflict(order_id,product_id) do nothing;
 if not found then return 'duplicate'; end if;
 return 'ok';
end $$;
revoke all on function public.direct_board_post_v1(bigint,text,text,text,boolean,integer) from public,anon,authenticated;
grant execute on function public.direct_board_post_v1(bigint,text,text,text,boolean,integer) to service_role;
