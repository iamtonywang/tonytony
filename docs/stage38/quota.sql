-- Apply atomically after stages 32-34. One store-wide budget shared by tests and orders.
set local lock_timeout='3s';

-- Deliberately independent of the 30-day inbox cascade. Never store a phone, message,
-- owner, order reference or lease token. Each accepted attempt consumes both budgets.
create table shop_alerts.sms_quota (
  job bigint primary key,
  claimed_at timestamptz not null
);
alter table shop_alerts.sms_quota enable row level security;
revoke all on shop_alerts.sms_quota from public,anon,authenticated,service_role;

create function public.claim_owner_sms_v1(p_job bigint) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp
set lock_timeout='3s' as $$
declare
  stamp timestamptz;
  deadline timestamptz;
  utc_start timestamptz;
  kst_start timestamptz;
begin
  -- A transaction-wide snapshot could miss a concurrent reservation after waiting.
  if p_job is null or p_job<=0 or current_setting('transaction_isolation')<>'read committed'
    then return false; end if;
  select j.due into deadline from shop_alerts.jobs j
    where j.id=p_job and j.status='sending' and j.device=-1 and j.attempt=1
      and j.token is not null for update;
  if not found then return false; end if;
  lock table shop_alerts.sms_quota in share row exclusive mode;
  stamp:=clock_timestamp();
  if deadline<=stamp or not exists (
    select from shop_alerts.jobs j
      join shop_alerts.inbox i on i.id=j.notice
      join shop_alerts.settings s on s.member=j.member
    where j.id=p_job and j.member=shop_alerts.owner_id() and s.sms
      and i.kind in ('order','test') and i.created>=stamp-interval '720 hours'
  ) then return false; end if;

  delete from shop_alerts.sms_quota where claimed_at<stamp-interval '1560 hours';
  -- The earlier of the two current month starts covers both windows.
  utc_start:=date_trunc('month',stamp,'UTC');
  kst_start:=date_trunc('month',stamp,'Asia/Seoul');
  if (select count(*) from shop_alerts.sms_quota
      where claimed_at>=least(utc_start,kst_start))>=48 then return false; end if;
  insert into shop_alerts.sms_quota(job,claimed_at) values(p_job,stamp) on conflict do nothing;
  return found;
exception when lock_not_available or serialization_failure or deadlock_detected then
  return false;
end $$;
revoke all on function public.claim_owner_sms_v1(bigint) from public,anon,authenticated,service_role;
grant execute on function public.claim_owner_sms_v1(bigint) to service_role;
