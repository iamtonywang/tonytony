-- Additive, no changes to existing credentials or profiles. Apply in one transaction.
set local lock_timeout='3s';
create table direct_store.password_reservations(
 identity_id uuid primary key references auth.users(id) on delete cascade,
 expires timestamptz not null, ticket uuid not null
);
alter table direct_store.password_reservations enable row level security;
revoke all on direct_store.password_reservations from public,anon,authenticated,service_role;

-- The opaque stamp changes on re-verification, credential change or revocation.
create function public.customer_identity_v1(p_phone text,p_login text,p_auth uuid,p_stamp text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u public.users%rowtype; c direct_store.member_control%rowtype; stamp text; nonce uuid;
begin
 if p_phone is null or p_phone !~ '^010[0-9]{8}$' then return null; end if;
 select * into u from public.users where phone=p_phone and user_status='active'
 and (p_login is null or login_id=p_login) and (p_auth is null or auth_user_id=p_auth) for update;
 if not found or u.auth_user_id is null or exists(select from public.admins where user_id=u.id)
 or exists(select from direct_store.shop_owner where member=u.id or identity_ref=u.auth_user_id)
 or not exists(select from auth.users where id=u.auth_user_id and deleted_at is null and (banned_until is null or banned_until<=now()))
 or exists(select from auth.mfa_factors where user_id=u.auth_user_id and status='verified') then return null; end if;
 select * into c from direct_store.member_control where member=u.id for update;
 if not found or c.verified_at is null then return null; end if;
 stamp:=md5(jsonb_build_array(u.auth_user_id,u.login_id,c.verified_at,c.revoked_at)::text);
 if p_stamp is not null then
   if p_login is null or p_auth is null or stamp<>p_stamp then return null; end if;
   nonce:=gen_random_uuid();
   insert into direct_store.password_reservations values(u.auth_user_id,clock_timestamp()+interval '45 seconds',nonce)
   on conflict(identity_id) do update set expires=excluded.expires,ticket=excluded.ticket
    where password_reservations.expires<=clock_timestamp();
   if not found then return null; end if;
 end if;
 return jsonb_build_object('auth',u.auth_user_id,'login',u.login_id,'stamp',stamp,'ticket',nonce);
end $$;
revoke all on function public.customer_identity_v1(text,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.customer_identity_v1(text,text,uuid,text) to service_role;

-- A profile change must not race a password reservation. The Auth API owns password storage.
create function direct_store.guard_password_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from direct_store.password_reservations where identity_id=old.auth_user_id and expires>clock_timestamp()) then
   raise exception 'account update busy';
 end if;
 if new.user_status='withdrawn' then
   delete from direct_store.password_reservations where identity_id=old.auth_user_id;
 end if;
 return new;
end $$;
revoke all on function direct_store.guard_password_change() from public,anon,authenticated,service_role;
create trigger guard_password_change before update of phone,user_status,auth_user_id,login_id on public.users
 for each row execute function direct_store.guard_password_change();

create function direct_store.close_password_sessions() returns trigger language plpgsql security definer set search_path='' as $$
declare target bigint; deadline timestamptz;
begin
 if (new.raw_app_meta_data->>'shop_change') is distinct from (old.raw_app_meta_data->>'shop_change') and new.raw_app_meta_data ? 'shop_change' then
   delete from direct_store.password_reservations where identity_id=new.id and ticket::text=new.raw_app_meta_data->>'shop_change' returning expires into deadline;
   if not found then raise exception 'change denied'; end if;
 elsif new.encrypted_password is distinct from old.encrypted_password then
   select expires into deadline from direct_store.password_reservations where identity_id=new.id;
   if not found then return new; end if;
 else return new;
 end if;
 if deadline is not null then
   if exists(select from public.users where auth_user_id=new.id and user_status='withdrawn') then return new; end if;
   select id into target from public.users where auth_user_id=new.id and user_status='active' for update;
   if deadline<=clock_timestamp() or target is null or exists(select from public.admins where user_id=target)
   or exists(select from direct_store.shop_owner where member=target or identity_ref=new.id)
   or new.deleted_at is not null or new.banned_until>now()
   or exists(select from auth.mfa_factors where user_id=new.id and status='verified') then raise exception 'change denied'; end if;
   update direct_store.member_control set revoked_at=clock_timestamp() where member=target and verified_at is not null;
   if not found then raise exception 'change denied'; end if;
 end if;
 return new;
end $$;
revoke all on function direct_store.close_password_sessions() from public,anon,authenticated,service_role;
create trigger close_password_sessions after update of encrypted_password,raw_app_meta_data on auth.users for each row execute function direct_store.close_password_sessions();
