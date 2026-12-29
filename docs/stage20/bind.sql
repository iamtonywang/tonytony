-- One-time setup against the audited stage 18 identity. Fails on any grant drift.
set local lock_timeout='3s';
do $bind$
declare who bigint; owner_user bigint; auth_ref uuid; issued timestamptz; binding text;
begin
 lock table public.admins in share mode;
 lock table direct_store.record_readers,direct_store.operation_policy,direct_store.operator_access,
  direct_store.catalog_editors,direct_store.price_editors,direct_store.cash_access,direct_store.board_access,
  direct_store.offers in share row exclusive mode;
 if (select count(*) from public.admins where admin_status='active')<>1 or
   exists(select from direct_store.shop_owner) or exists(select from direct_store.operation_policy)
   or exists(select from direct_store.offers) or exists(select from direct_store.scope_events)
   or (select count(*) from direct_store.record_readers)<>3
   or exists(select from public.audit_logs where action_type in ('shop_owner_bound','lab18_revoke_lists_v1'))
   then raise exception 'operator baseline changed'; end if;
 select a.id,u.id,x.id,a.granted_at,
  encode(sha256(convert_to(concat_ws('|','lab18-scope-v1',a.id::text,u.id::text,u.auth_user_id::text,extract(epoch from a.granted_at)::text),'UTF8')),'hex')
 into strict who,owner_user,auth_ref,issued,binding
 from public.admins a join public.users u on u.id=a.user_id join auth.users x on x.id=u.auth_user_id
 where a.admin_role='super_admin' and a.admin_status='active' and u.user_status='active'
 and x.email_confirmed_at is not null and x.deleted_at is null and (x.banned_until is null or x.banned_until<=now())
 for share of a,u,x;
 if not exists(select from public.audit_logs where target_table='direct_store.record_readers' and target_id=who
   and actor_type='system' and action_type='lab18_restore_lists_v1' and after_data->>'mapping'=binding)
   or direct_store.staff_scope(who)->'rights' is distinct from '["orders.list","refunds.list","users.list"]'::jsonb
 then raise exception 'owner identity or permissions changed'; end if;
 insert into direct_store.shop_owner(staff,member,identity_ref,granted_at) values(who,owner_user,auth_ref,issued);
 update direct_store.record_readers set allow_detail=true where admin_id=who;
 insert into direct_store.catalog_editors values(who);
 insert into direct_store.price_editors values(who);
 insert into direct_store.cash_access(admin_id) values(who);
 insert into direct_store.board_access(admin_id,kind,capability)
 select who,b.k,b.v from (values('review','read'),('review','hide'),('review','history'),
 ('inquiry','read'),('inquiry','hide'),('inquiry','history'),('inquiry','answer')) b(k,v);
 insert into direct_store.operator_access(admin_id,action)
 select who,unnest(array['manage','queue','prepare','hold','release','ship','deliver','accept_return','collect','receive','inspect','approve','reject','refund','restock']);
 insert into direct_store.operation_policy(action,revision,enabled)
 select unnest(array['cancel','request','return','prepare','hold','release','ship','deliver','accept_return','collect','receive','inspect','approve','reject','refund','restock']),'single-store-v1',true;
 if not direct_store.operable() or jsonb_array_length(direct_store.staff_scope(who)->'rights')<>31 then raise exception 'incomplete binding'; end if;
 insert into public.audit_logs(actor_type,target_table,target_id,action_type,before_data,after_data)
 values('system','direct_store.shop_owner',who,'shop_owner_bound','["orders.list","refunds.list","users.list"]',
 jsonb_build_object('mapping',binding,'rights',direct_store.staff_scope(who)->'rights','policy','single-store-v1','executor',session_user));
end $bind$;
