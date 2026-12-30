-- Additive member controls. Existing members have no verified timestamp until a successful OTP.
set local lock_timeout='3s';
create table direct_store.member_control (
 member bigint primary key references public.users(id), verified_at timestamptz, revoked_at timestamptz
);
create table direct_store.member_actions (
 actor bigint not null, member bigint not null, operation text not null, reason text not null,
 at_time timestamptz not null default clock_timestamp()
);
create index member_actions_history on direct_store.member_actions(member,at_time desc);
alter table direct_store.member_actions enable row level security;
alter table direct_store.member_control enable row level security;
revoke all on direct_store.member_actions,direct_store.member_control from public,anon,authenticated,service_role;
create function direct_store.clear_mobile_proof() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.phone is distinct from new.phone or new.user_status='withdrawn' then
   update direct_store.member_control set verified_at=null where member=new.id;
 end if;
 return new;
end $$;
revoke all on function direct_store.clear_mobile_proof() from public,anon,authenticated,service_role;
create trigger clear_mobile_proof after update of phone,user_status on public.users
for each row execute function direct_store.clear_mobile_proof();

-- Refreshed access tokens keep their session id. Do not write Supabase-managed session rows.
create function public.member_session_allowed_v1() returns boolean language sql stable security definer set search_path='' as $$
 select not exists (
   select from public.users u join direct_store.member_control c on c.member=u.id
   where u.auth_user_id=auth.uid() and c.revoked_at is not null and
   (u.user_status<>'active' or not exists(select from auth.sessions s where s.user_id=u.auth_user_id
     and s.id::text=auth.jwt()->>'session_id' and s.created_at>c.revoked_at))
 )
$$;
revoke all on function public.member_session_allowed_v1() from public,anon;
grant execute on function public.member_session_allowed_v1() to authenticated;
do $$
declare t text;
begin
 foreach t in array array['users','orders','refunds','reviews','inquiries','user_profiles','admins','partner_applications','partners'] loop
  if t in ('partner_applications','partners') and to_regclass('public.'||t) is null then continue; end if;
  execute format('create policy member_session_gate on public.%I as restrictive for all to authenticated using ((select public.member_session_allowed_v1())) with check ((select public.member_session_allowed_v1()))',t);
 end loop;
end $$;

create function public.member_console_v1(p_actor bigint,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u public.users%rowtype;
 q text:=lower(trim(coalesce(p_data->>'query','')));
 page_no integer:=coalesce((p_data->>'page')::integer,0);
 reason text:=trim(coalesce(p_data->>'reason',''));
 protected boolean;
 outcome text;
begin
 if not exists(select from direct_store.shop_owner o join public.users x on x.id=o.member
 join public.admins a on a.id=o.staff and a.user_id=x.id
 join direct_store.record_readers r on r.admin_id=a.id and r.area='users' and r.allow_detail
 where o.member=p_actor and x.auth_user_id=o.identity_ref and x.user_status='active' and o.granted_at=a.granted_at
 and a.admin_status='active' and a.admin_role='super_admin' for share of o,x,a,r)
 then return null; end if;
 if p_action='search' then
  if length(q)>80 or page_no not between 0 and 999999 then return null; end if;
  insert into direct_store.member_actions(actor,member,operation,reason) values(p_actor,p_actor,'search','');
  return jsonb_build_object('items',coalesce((select jsonb_agg(rowdata order by n desc) from (
   select x.id n,jsonb_build_object('id',x.id::text,'login',x.login_id,'last4',right(x.phone,4),
   'status',x.user_status,'joined',x.created_at,'verified',c.verified_at) rowdata
   from public.users x left join direct_store.member_control c on c.member=x.id
   where x.user_status<>'withdrawn' and (q='' or strpos(lower(x.login_id),q)>0 or
   (q ~ '^[0-9 -]+$' and length(translate(q,' -',''))>=4 and strpos(x.phone,translate(q,' -',''))>0))
   order by x.id desc limit 21 offset page_no*20) a),'[]'));
 end if;
 select * into u from public.users where id=(p_data->>'id')::bigint and user_status<>'withdrawn' for update;
 if not found then return null; end if;
 protected:=u.id=p_actor or lower(u.login_id)='tonywang'
 or exists(select from direct_store.shop_owner where member=u.id or identity_ref=u.auth_user_id)
 or exists(select from public.admins where user_id=u.id);
 if p_action='detail' then
  perform 1 from direct_store.record_readers r join direct_store.shop_owner o on o.staff=r.admin_id
    where o.member=p_actor and r.area='orders' and r.allow_detail for share of r;
  if not found then return null; end if;
  perform 1 from direct_store.record_readers r join direct_store.shop_owner o on o.staff=r.admin_id
    where o.member=p_actor and r.area='refunds' and r.allow_detail for share of r;
  if not found then return null; end if;
  insert into direct_store.member_actions(actor,member,operation,reason) values(p_actor,u.id,p_action,'');
  return jsonb_build_object('login',u.login_id,'revision',u.profile_revision,'protected',protected,
   'last',u.last_login_at,'status',u.user_status,'verified',(select verified_at from direct_store.member_control where member=u.id),
   'orders',(select count(*) from public.orders where user_id=u.id),
   'paid',(select coalesce(sum(final_amount),0)::text from public.orders where user_id=u.id and payment_status='success' and currency='KRW'),
   'cancelled',(select count(*) from public.orders where user_id=u.id and order_status='cancelled'),
   'refunds',(select count(*) from public.refunds r join public.orders o on o.id=r.order_id where o.user_id=u.id),
   'inquiries',(select count(*) from public.inquiries where user_id=u.id),
   'reviews',(select count(*) from public.reviews where user_id=u.id),
   'recent',coalesce((select jsonb_agg(rec) from (select order_number,order_status,payment_status,ordered_at from public.orders where user_id=u.id order by id desc limit 5) rec),'[]'),
   'history',coalesce((select jsonb_agg(rec) from (select operation,h.reason,at_time from direct_store.member_actions h where member=u.id and operation not in ('search','detail') order by at_time desc limit 10) rec),'[]'));
 end if;
 if u.profile_revision is null or u.profile_revision::text is distinct from p_data->>'revision' then return null; end if;
 if p_action='phone' then
   insert into direct_store.member_actions(actor,member,operation,reason) values(p_actor,u.id,p_action,'');
   return jsonb_build_object('phone',u.phone);
 end if;
 if protected or p_data->>'login' is distinct from u.login_id or reason not in ('request','abuse','security','policy')
  or p_action is null or p_action not in ('block','restore','logout','withdraw') then return null; end if;
 if (p_action='restore' and u.user_status<>'blocked') or (p_action not in ('restore','withdraw') and u.user_status<>'active')
    or u.user_status not in ('active','blocked') then return null; end if;
 if p_action='withdraw' then
   -- No externally visible reactivation. Roll back the entire subtransaction on any refusal.
   begin
     if u.user_status='blocked' then update public.users set user_status='active' where id=u.id; end if;
     outcome:=public.withdraw_member_v1(u.id,u.auth_user_id,u.profile_revision);
     if outcome is distinct from 'withdrawn' then raise sqlstate 'P5201'; end if;
   exception when sqlstate 'P5201' then return jsonb_build_object('error',coalesce(outcome,'denied'));
   end;
 else
   if p_action='block' then u.user_status:='blocked';
   elsif p_action='restore' then u.user_status:='active'; end if;
   update public.users set user_status=u.user_status,profile_revision=gen_random_uuid() where id=u.id;
 end if;
 insert into direct_store.member_control(member,revoked_at) values(u.id,clock_timestamp())
 on conflict(member) do update set revoked_at=clock_timestamp(),verified_at=case when p_action='withdraw' then null else member_control.verified_at end;
 insert into direct_store.member_actions(actor,member,operation,reason) values(p_actor,u.id,p_action,reason);
 return jsonb_build_object('ok',true,'cleanup',case when p_action='withdraw' then u.auth_user_id end);
end $$;
revoke all on function public.member_console_v1(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.member_console_v1(bigint,text,jsonb) to service_role;
