set local lock_timeout='3s';
-- Keep the original phone format/unique constraints. No dummy phone numbers.
alter table public.users alter column phone drop not null,
 add constraint users_phone_required_until_withdrawal
 check (phone is not null or user_status='withdrawn');

create table direct_store.withdraw_cleanup (
 member bigint primary key references public.users(id),
 identity_ref uuid not null unique,
 retry_at timestamptz not null default now()+interval '2 minutes',
 attempts bigint not null default 0
);
alter table direct_store.withdraw_cleanup enable row level security;
revoke all on direct_store.withdraw_cleanup from public,anon,authenticated,service_role;

create function direct_store.withdraw_member(p_member bigint,p_auth uuid,p_revision uuid)
returns text language plpgsql security definer set search_path='' as $$
declare rec public.users%rowtype;
begin
 select * into rec from public.users where id=p_member and auth_user_id=p_auth for update;
 if not found or rec.user_status<>'active' then return 'denied'; end if;
 if rec.profile_revision is distinct from p_revision then return 'stale'; end if;
 if exists(select from direct_store.shop_owner where member=p_member or identity_ref=p_auth)
    or exists(select from public.admins where user_id=p_member and admin_status='active')
 then return 'admin'; end if;

 perform id from public.orders where user_id=p_member order by id for update;
 if exists(select from public.orders o where o.user_id=p_member and (
    not ((o.order_status='completed' and o.payment_status='success')
      or (o.order_status='cancelled' and o.payment_status in ('failed','cancelled'))
      or (o.order_status='refunded' and o.payment_status='refunded'))
    or exists(select from public.payments p where p.order_id=o.id and p.payment_status='pending')
    or exists(select from public.refunds r where r.order_id=o.id and r.refund_status in ('requested','approved'))
    or (o.order_status='completed' and exists(select from direct_store.exchange_requests x where x.order_id=o.id)
       and not exists(select from direct_store.order_events e where e.order_id=o.id and e.action in ('x_deliver','x_reject','x_sentback')))
 )) then return 'pending'; end if;

 delete from public.user_profiles where user_id=p_member;
 update public.users set user_status='withdrawn',phone=null,email=null,contact_email=null,
   login_id='withdrawn:'||gen_random_uuid()::text,last_login_at=null,
   profile_revision=gen_random_uuid(),updated_at=now() where id=p_member;
 insert into public.audit_logs(actor_type,target_table,target_id,action_type,before_data,after_data)
 values('system','users',p_member,'member_withdrawn','{"status":"active"}','{"status":"withdrawn"}');
 insert into direct_store.withdraw_cleanup(member,identity_ref) values(p_member,p_auth);
 return 'withdrawn';
end $$;
create function public.withdraw_member_v1(p_member bigint,p_auth uuid,p_revision uuid)
returns text language sql security invoker set search_path='' as $$
 select direct_store.withdraw_member(p_member,p_auth,p_revision)
$$;
revoke all on function direct_store.withdraw_member(bigint,uuid,uuid),public.withdraw_member_v1(bigint,uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function direct_store.withdraw_member(bigint,uuid,uuid),public.withdraw_member_v1(bigint,uuid,uuid)
 to service_role;

-- One short lease for the immediate attempt, then bounded, non-overlapping retries.
create function direct_store.cleanup_withdrawn(p_auth uuid,p_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who bigint; jobs jsonb;
begin
 if p_auth is null and p_email is null then
   with ready as (
     select q.member from direct_store.withdraw_cleanup q
      join public.users u on u.id=q.member and u.auth_user_id=q.identity_ref
      where q.retry_at<=now() and u.user_status='withdrawn'
       and not exists(select from direct_store.shop_owner b where b.member=q.member or b.identity_ref=q.identity_ref)
       and not exists(select from public.admins a where a.user_id=q.member and a.admin_status='active')
      order by q.retry_at,q.member limit 4 for update of q skip locked
   ), claimed as (
     update direct_store.withdraw_cleanup q set retry_at=now()+interval '2 minutes',attempts=attempts+1
      from ready where ready.member=q.member returning q.identity_ref
   ) select coalesce(jsonb_agg(identity_ref),'[]'::jsonb) into jobs from claimed;
   return jobs;
 end if;
 if p_auth is null or p_email is null or p_email !~ '^withdrawn-[0-9a-f-]{36}@example[.]com$'
    then return 'false'::jsonb; end if;
 delete from direct_store.withdraw_cleanup q using public.users u,auth.users x
  where q.identity_ref=p_auth and u.id=q.member and u.auth_user_id=p_auth and u.user_status='withdrawn'
   and x.id=p_auth and x.email=p_email and not exists(select from auth.sessions s where s.user_id=p_auth)
  returning q.member into who;
 if not found then return 'false'::jsonb; end if;
 insert into public.audit_logs(actor_type,target_table,target_id,action_type,after_data)
 values('system','users',who,'member_auth_cleaned','{"complete":true}');
 return 'true'::jsonb;
end $$;
create function public.cleanup_withdrawn_v1(p_auth uuid,p_email text)
returns jsonb language sql security invoker set search_path='' as $$
 select direct_store.cleanup_withdrawn(p_auth,p_email)
$$;
revoke all on function direct_store.cleanup_withdrawn(uuid,text),public.cleanup_withdrawn_v1(uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function direct_store.cleanup_withdrawn(uuid,text),public.cleanup_withdrawn_v1(uuid,text)
 to service_role;
