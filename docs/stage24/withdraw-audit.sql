-- Only aggregate counts. A zero count is not proof of historical erasure.
begin read only;
with closed as (
 select u.id,u.auth_user_id, (u.phone is not null or u.email is not null or u.contact_email is not null or u.login_id not like 'withdrawn:%' or u.login_id is null or u.last_login_at is not null) as residual
 from public.users u where u.user_status='withdrawn'
)
select count(*) as closed,
 count(*) filter(where residual or exists (select from public.user_profiles p where p.user_id=c.id)) as profile_attention,
 count(*) filter(where exists (select from auth.sessions s where s.user_id=c.auth_user_id)) as session_attention,
 count(*) filter(where not exists (select from auth.users a where a.id=c.auth_user_id and a.email ~ '^withdrawn-[0-9a-f-]{36}@example[.]com$')) as auth_review,
 (select count(*) from direct_store.withdraw_cleanup) as queued,
 (select count(*) from direct_store.withdraw_cleanup where retry_at <= now()) as retry_due,
 (select count(*) from direct_store.withdraw_cleanup q where not exists (select from closed w where w.id=q.member and w.auth_user_id=q.identity_ref)) as unexpected_queue
from closed c;
commit;
