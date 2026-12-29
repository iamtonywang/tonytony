-- Apply after 20261229170100. users.email is the internal login identity.
set local lock_timeout = '3s';
alter table public.users
  add column contact_email text,
  add column profile_revision uuid not null default gen_random_uuid(),
  add constraint member_contact_email_valid check (
    contact_email is null or (
      length(contact_email) <= 254 and contact_email ~ '^[^@[:space:][:cntrl:]]+@[^@[:space:][:cntrl:]]+\.[^@[:space:][:cntrl:]]+$'
      and contact_email !~* '^u_[0-9a-f]+@example\.com$'
      and lower(contact_email) is distinct from lower(email)
    )
  );

alter table public.user_profiles enable row level security;
revoke all on public.user_profiles from public, anon, authenticated;
grant select (user_id,real_name,zipcode,address1,address2) on public.user_profiles to authenticated;
create policy profile_active_self on public.user_profiles
  as restrictive for select to authenticated
  using (exists (select from public.users u where u.id = user_profiles.user_id
    and u.auth_user_id = (select auth.uid()) and u.user_status = 'active'));
grant usage on sequence public.user_profiles_id_seq to service_role;

-- The server has already verified the password independently of the browser's session.
-- Resolve and lock the owner again before changing either table. No order data is touched.
create function public.update_member_profile_v1(
  p_member bigint, p_auth uuid, p_revision uuid, p_phone text, p_contact text,
  p_name text, p_zip text, p_address1 text, p_address2 text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  owner_revision uuid;
begin
  select profile_revision into owner_revision from public.users
  where id=p_member and auth_user_id=p_auth and user_status='active' for update;
  if not found then return 'denied'; end if;
  if p_revision is distinct from owner_revision then return 'stale'; end if;
  if p_phone is null or p_phone !~ '^010[0-9]{8}$'
    or (p_name is not null and (length(btrim(p_name)) not between 1 and 80 or p_name ~ '[[:cntrl:]]'))
    or (p_zip is not null and p_zip !~ '^[0-9]{5}$')
    or (p_address1 is not null and (length(btrim(p_address1)) not between 1 and 250 or p_address1 ~ '[[:cntrl:]]'))
    or (p_address2 is not null and (length(btrim(p_address2)) not between 1 and 250 or p_address2 ~ '[[:cntrl:]]'))
    or ((p_zip is null) <> (p_address1 is null))
    or (p_address2 is not null and p_address1 is null)
    or (p_name is null and (p_address1 is not null or exists(select from public.user_profiles where user_id=p_member)))
  then return 'invalid'; end if;

  update public.users set phone=p_phone, contact_email=p_contact,
    updated_at=now(), profile_revision=gen_random_uuid() where id=p_member;
  if p_name is not null then
    insert into public.user_profiles(user_id,real_name,zipcode,address1,address2)
      values(p_member,p_name,p_zip,p_address1,p_address2)
    on conflict (user_id) do update set real_name=excluded.real_name,
      zipcode=excluded.zipcode,address1=excluded.address1,address2=excluded.address2,updated_at=now();
  end if;
  return 'saved';
end;
$$;
revoke execute on function public.update_member_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.update_member_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text)
  to service_role;

do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.users'::regclass)
    or exists(select from (values ('authenticated'),('anon')) as roles(r)
      where has_any_column_privilege(r::name,'public.user_profiles','UPDATE,INSERT')
        or has_any_column_privilege(r::name,'public.users','UPDATE,INSERT')
        or has_function_privilege(r::name,'public.update_member_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text)','EXECUTE'))
  then raise exception 'Unexpected direct member write privilege'; end if;
end;
$$;
