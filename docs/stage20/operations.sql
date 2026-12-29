-- One audited operator. Install after exchange.sql. No public role assignment endpoint.
set local lock_timeout='3s';
revoke execute on function public.admin_scope_v1(text,text,text,text,text,text),
 direct_store.manage_scope(text,text,text,text,text,text) from service_role;
create table direct_store.shop_owner(
 singleton boolean primary key default true check(singleton),
 staff bigint unique not null references public.admins(id),
 member bigint unique not null references public.users(id),
 identity_ref uuid not null,
 granted_at timestamptz not null,
 bound_at timestamptz not null default clock_timestamp()
);
alter table direct_store.shop_owner enable row level security;
revoke all on direct_store.shop_owner from public,anon,authenticated,service_role;

-- Clear grants on transfer, role/status change or explicit unbinding. Never promote a replacement.
create function direct_store.unbind_shop() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare who bigint;
begin
 if tg_table_name='admins' then
   if (new.admin_role,new.admin_status,new.user_id,new.granted_at) is distinct from (old.admin_role,old.admin_status,old.user_id,old.granted_at) then
    delete from direct_store.shop_owner where staff=old.id;
   end if;
   return new;
 elsif tg_table_name='users' then
   if (new.auth_user_id,new.user_status) is distinct from (old.auth_user_id,old.user_status) then
    delete from direct_store.shop_owner where member=old.id;
   end if;
   return new;
 end if;
 who:=old.staff;
 update direct_store.offers set enabled=false where enabled;
 delete from direct_store.catalog_editors where admin_id=who;
 delete from direct_store.price_editors where admin_id=who;
 delete from direct_store.cash_access where admin_id=who;
 delete from direct_store.record_readers where admin_id=who;
 delete from direct_store.operator_access where admin_id=who;
 delete from direct_store.board_access where admin_id=who;
 insert into public.audit_logs(actor_type,target_table,target_id,action_type,before_data,after_data)
 values('system','direct_store.shop_owner',who,'shop_owner_revoked',jsonb_build_object('bound_at',old.bound_at),'{}');
 return old;
end $$;
revoke all on function direct_store.unbind_shop() from public,anon,authenticated,service_role;
create trigger shop_unbind after delete on direct_store.shop_owner for each row execute function direct_store.unbind_shop();
create trigger shop_admin_change after update of admin_role,admin_status,user_id,granted_at on public.admins for each row execute function direct_store.unbind_shop();
create trigger shop_user_change after update of auth_user_id,user_status on public.users for each row execute function direct_store.unbind_shop();

create function direct_store.operable() returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select (select count(*) from direct_store.operation_policy where enabled)=16
 and exists(select from direct_store.shop_owner b join public.admins a on a.id=b.staff and a.user_id=b.member and a.granted_at=b.granted_at
 join public.users u on u.id=b.member and u.auth_user_id=b.identity_ref join auth.users x on x.id=b.identity_ref
 where a.admin_role='super_admin' and a.admin_status='active' and u.user_status='active'
 and x.email_confirmed_at is not null and x.deleted_at is null and (x.banned_until is null or x.banned_until<=now())
 and (select count(*) from direct_store.operator_access g where g.admin_id=b.staff and action in
 ('manage','queue','prepare','hold','release','ship','deliver','accept_return','collect','receive','inspect','approve','reject','refund','restock'))=15
 and exists(select from direct_store.cash_access where admin_id=b.staff)
 and exists(select from direct_store.catalog_editors where admin_id=b.staff)
 and exists(select from direct_store.price_editors where admin_id=b.staff))
$$;
revoke all on function direct_store.operable() from public,anon,authenticated,service_role;

-- Stock and its source are recorded atomically. Only non-sensitive identifiers leave the ledger.
alter table direct_store.catalog_events add column movement text, add column order_ref bigint;
create or replace function direct_store.track_stock() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
begin
 if tg_op='UPDATE' and old.available=new.available then return new; end if;
 insert into direct_store.catalog_events(product_id,action,before_qty,after_qty,movement)
 values(new.product_id,case when tg_op='INSERT' then 'initial' when new.available>old.available then 'in' else 'out' end,
 old.available,new.available,'pending');
 return new;
end $$;

create function direct_store.link_movement(sku_id bigint,kind text,operator_id bigint,note text,order_key bigint)
returns void language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
 update direct_store.catalog_events set movement=kind,staff=operator_id,reason=note,order_ref=order_key
 where id=(select id from direct_store.catalog_events where product_id=sku_id and movement='pending' order by id desc limit 1);
 if not found then raise exception 'stock movement missing'; end if;
end $$;
revoke all on function direct_store.link_movement(bigint,text,bigint,text,bigint) from public,anon,authenticated,service_role;

-- Verify the current bodies before replacing individual statements; abort on drift.
do $patch$
declare f regprocedure; b text; before_text text; after_text text; pair record;
begin
 for pair in select * from (values
 ('direct_store.manage_catalog(text,text,text,text,jsonb,text,boolean)',
  'if pg_ready is not true then', 'if not direct_store.operable() then missing:=array_append(missing,''operations''); end if; if pg_ready is not true then'),
 ('direct_store.manage_catalog(text,text,text,text,jsonb,text,boolean)',
  'select id::text,action,before_qty,after_qty,recorded_at', 'select id::text,action,before_qty,after_qty,recorded_at,movement,staff::text,reason,(select order_number from public.orders where id=order_ref) as reference'),
 ('direct_store.manage_catalog(text,text,text,text,jsonb,text,boolean)',
  'do update set available=excluded.available;', 'do update set available=excluded.available; perform direct_store.link_movement(item.id,op,staff_id,memo,null);'),
 ('direct_store.checkout(text,uuid,jsonb,text)',
  'if policy.available<qty then', 'if not direct_store.operable() or exists(select from direct_store.shop_owner where member=actor.id) then return response || ''{"state":"unavailable"}''; end if; if policy.available<qty then'),
 ('direct_store.checkout(text,uuid,jsonb,text)',
  'set constraints trg_orders_subtotal', 'perform direct_store.link_movement(item.id,''order'',null,null,oid); set constraints trg_orders_subtotal'),
 ('direct_store.fulfillment(text,text,text,jsonb)',
  '''events'',history,','''events'',history,''deliveryTerms'',receipt.delivery_terms,''exchangeStatus'',(select i.inquiry_status::text from direct_store.exchange_requests e join public.inquiries i on i.id=e.inquiry_id where e.order_id=o.id),''exchangeReference'',(select inquiry_id::text from direct_store.exchange_requests where order_id=o.id),'),
 ('direct_store.fulfillment(text,text,text,jsonb)',
  'if not found then return conflict; end if;'||chr(10)||'  end if;'||chr(10)||'  case p_action',
  'if not found then return conflict; end if; perform direct_store.link_movement(item.product_id,p_action,operator_id,memo,o.id); end if; case p_action'),
 ('direct_store.payment_recovery(text,text,text,numeric)',
  'update public.payments set payment_status=''failed''','perform direct_store.link_movement(item.product_id,''expiry'',null,p_action,ord.id); update public.payments set payment_status=''failed'''),
 ('direct_store.catalog()', 'where p.is_visible', 'where direct_store.operable() and p.is_visible')
 ) as patches(signature,old_text,new_text) loop
  f:=pair.signature::regprocedure;
  b:=replace(pg_get_functiondef(f),chr(13),'');
  before_text:=pair.old_text; after_text:=pair.new_text;
  if strpos(b,before_text)=0 or
    length(b)-length(replace(b,before_text,''))<>length(before_text) then raise exception 'unexpected % definition near %',f,before_text; end if;
  execute replace(b,before_text,after_text);
 end loop;
end $patch$;
