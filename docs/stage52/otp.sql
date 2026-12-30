-- Apply as one transaction before OTP cutover. Service-only, no change to existing members.
set local lock_timeout='3s';
create table direct_store.mobile_challenge(
 id uuid primary key, mobile text not null, addr text not null, profile boolean not null, binding text not null, proof text,
 issued timestamptz not null default clock_timestamp(), tries int not null default 0, sent boolean not null default false
);
alter table direct_store.mobile_challenge enable row level security;
revoke all on direct_store.mobile_challenge from public,anon,authenticated,service_role;
create function public.mobile_gate_v1(op text, challenge uuid, mobile_key text, address_key text, context_key text, digest_key text, for_profile boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare t timestamptz; passed boolean;
begin
 perform pg_advisory_xact_lock(525251);
 t:=clock_timestamp();
 if op='issue' then
  delete from direct_store.mobile_challenge where issued<=t-interval '24 hours';
  if (select count(*) from direct_store.mobile_challenge)>=10 or
    (not for_profile and (select count(*) from direct_store.mobile_challenge where not profile)>=8) or
    (select count(*) from direct_store.mobile_challenge where addr=address_key and issued>t-interval '1 hour')>=5 or
    (select count(*) from direct_store.mobile_challenge where mobile=mobile_key and issued>t-interval '1 hour')>=3 or
    exists(select from direct_store.mobile_challenge where mobile=mobile_key and issued>t-interval '60 seconds')
   then return false; end if;
  insert into direct_store.mobile_challenge(id,mobile,addr,binding,proof,profile) values(challenge,mobile_key,address_key,context_key,digest_key,for_profile);
  return true;
 elsif op='sent' then
  update direct_store.mobile_challenge set sent=true where id=challenge and proof is not null and not sent and issued>t-interval '180 seconds';
  if not found then return false; end if;
  update direct_store.mobile_challenge set proof=null where mobile=mobile_key and binding=context_key and id<>challenge;
  return true;
 elsif op='consume' then
  select proof=digest_key into passed from direct_store.mobile_challenge
   where id=challenge and mobile=mobile_key and binding=context_key and sent and proof is not null and tries<5 and issued>t-interval '180 seconds' for update;
  if not found then return false; end if;
  update direct_store.mobile_challenge set tries=tries+1,proof=case when passed or tries>=4 then null else proof end where id=challenge;
  return coalesce(passed,false);
 end if;
 return false;
end $$;
-- Only server-issued, short-lived tickets. No login ID retained in Auth metadata.
create table direct_store.signup_ticket(
 ticket uuid primary key, login text not null, phone text not null, expires timestamptz not null
);
alter table direct_store.signup_ticket enable row level security;
revoke all on direct_store.signup_ticket from public,anon,authenticated,service_role;
create function public.prepare_mobile_signup_v1(p_login text,p_phone text)
returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid:=gen_random_uuid();
begin
 if p_phone !~ '^010[0-9]{8}$' or length(p_login) not between 1 and 100 then raise exception 'invalid profile'; end if;
 insert into direct_store.signup_ticket values(k,p_login,p_phone,clock_timestamp()+interval '60 seconds');
 return k;
end $$;
create function direct_store.attach_mobile_member() returns trigger language plpgsql security definer set search_path='' as $$
declare item direct_store.signup_ticket%rowtype;
begin
 delete from direct_store.signup_ticket where ticket=(new.raw_app_meta_data->>'mobile_ticket')::uuid and expires>clock_timestamp()
 returning * into item;
 if not found or new.email is distinct from 'u_'||encode(convert_to(item.login,'UTF8'),'hex')||'@example.com'
 then raise exception 'invalid mobile registration'; end if;
 perform public.create_user_after_signup(new.id,item.login,item.phone,new.email);
 insert into direct_store.member_control(member,verified_at)
 select id,clock_timestamp() from public.users where auth_user_id=new.id and phone=item.phone and login_id=item.login;
 if not found then raise exception 'invalid profile'; end if;
 return new;
end $$;
revoke all on function direct_store.attach_mobile_member() from public,anon,authenticated,service_role;
create trigger attach_mobile_member after insert on auth.users for each row
 when (new.raw_app_meta_data ? 'mobile_ticket') execute function direct_store.attach_mobile_member();
create trigger update_mobile_member after update of raw_app_meta_data on auth.users for each row
 when (new.raw_app_meta_data ? 'mobile_ticket' and old.raw_app_meta_data->>'mobile_ticket' is distinct from new.raw_app_meta_data->>'mobile_ticket')
 execute function direct_store.attach_mobile_member();
create function public.save_verified_profile_v1(p_member bigint,p_auth uuid,p_revision uuid,p_phone text,p_contact text,
 p_name text,p_zip text,p_address1 text,p_address2 text,p_verified boolean)
returns text language plpgsql security definer set search_path='' as $$
declare existing text; outcome text;
begin
 select phone into existing from public.users where id=p_member and auth_user_id=p_auth and user_status='active' for update;
 if not found then return 'denied'; end if;
 if existing is distinct from p_phone and p_verified is not true then return 'otp'; end if;
 outcome:=public.update_member_profile_v1(p_member,p_auth,p_revision,p_phone,p_contact,p_name,p_zip,p_address1,p_address2);
 if outcome='saved' and p_verified then
  insert into direct_store.member_control(member,verified_at) values(p_member,clock_timestamp())
   on conflict(member) do update set verified_at=excluded.verified_at;
 end if;
 return outcome;
end $$;
revoke all on function public.mobile_gate_v1(text,uuid,text,text,text,text,boolean),public.prepare_mobile_signup_v1(text,text),public.save_verified_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.mobile_gate_v1(text,uuid,text,text,text,text,boolean),public.prepare_mobile_signup_v1(text,text),public.save_verified_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text,boolean) to service_role;
select cron.schedule('mobile-gate-cleanup','*/5 * * * *',$job$
 delete from direct_store.signup_ticket where expires<=now();
 delete from direct_store.mobile_challenge where issued<=now()-interval '24 hours';
 update direct_store.mobile_challenge set proof=null where proof is not null and issued<=now()-interval '180 seconds';
$job$);
