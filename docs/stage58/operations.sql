set local lock_timeout='3s';
-- Keep the CRM cap. The alternative queue is available only on a fresh, signed worker report.
create table shop_alerts.relay_status(
 singleton boolean primary key default true check(singleton), checked timestamptz not null,
 available bigint, orders boolean not null, healthy boolean not null
);
create table shop_alerts.queue_claims(job bigint primary key,claimed_at timestamptz not null default clock_timestamp());
alter table shop_alerts.relay_status enable row level security;
alter table shop_alerts.queue_claims enable row level security;
revoke all on shop_alerts.relay_status,shop_alerts.queue_claims from public,anon,authenticated,service_role;

create function public.sms_heartbeat_v1(p_at timestamptz,p_available bigint,p_orders boolean,p_healthy boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if abs(extract(epoch from clock_timestamp()-p_at))>120 or p_available<0 then return false;end if;
 insert into shop_alerts.relay_status values(true,p_at,p_available,p_orders,p_healthy)
 on conflict(singleton) do update set checked=p_at,available=p_available,orders=p_orders,healthy=p_healthy
 where relay_status.checked<p_at;
 return found;
end $$;

create function public.sms_overview_v1(p_actor bigint) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('balance',s.available,'checked',s.checked,'healthy',coalesce(s.healthy and s.checked>now()-interval '15 minutes',false),
 'relay',coalesce(s.orders and s.healthy and s.checked>now()-interval '15 minutes',false),
 'expanded',strpos(pg_get_functiondef('public.mobile_gate_v1'::regproc),'mobile_challenge)>=50')>0,
 'crm',(select count(*) from shop_alerts.sms_quota where claimed_at>=least(date_trunc('month',now(),'UTC'),date_trunc('month',now(),'Asia/Seoul'))),
 'extra',(select count(*) from shop_alerts.queue_claims where claimed_at>now()-interval '24 hours'),
 'total',(select count(*) from direct_store.mobile_challenge where issued>now()-interval '24 hours'),
 'general',(select count(*) from direct_store.mobile_challenge where not profile and issued>now()-interval '24 hours'),
 'failed',(select count(*) from direct_store.mobile_challenge where not sent and issued between now()-interval '1 hour' and now()-interval '1 minute'))
 from (select 1) t left join shop_alerts.relay_status s on true where p_actor=shop_alerts.owner_id()
$$;

create function public.claim_extra_sms_v1(p_job bigint) returns boolean language plpgsql security definer set search_path='' set lock_timeout='2s' as $$
declare t timestamptz:=clock_timestamp();
begin
 if current_setting('transaction_isolation')<>'read committed' then return false;end if;
 perform 1 from shop_alerts.jobs j join shop_alerts.inbox i on i.id=j.notice
 join shop_alerts.settings s on s.member=j.member
 where j.id=p_job and j.device=-1 and j.status='sending' and j.attempt=1 and j.token is not null and j.due>t
 and i.kind in ('order','test') and i.created>=t-interval '720 hours' and j.member=shop_alerts.owner_id() and s.sms for update of j;
 if not found then return false;end if;
 lock table shop_alerts.sms_quota,shop_alerts.queue_claims in share row exclusive mode;
 t:=clock_timestamp();
 if not exists(select from shop_alerts.jobs where id=p_job and due>t+interval '25 seconds') then return false; end if;
 delete from shop_alerts.queue_claims where claimed_at<t-interval '65 days';
 if not exists(select from shop_alerts.relay_status where orders and healthy and available>=30 and checked>t-interval '15 minutes')
 or exists(select from shop_alerts.sms_quota where job=p_job)
 or (select count(*) from shop_alerts.sms_quota where claimed_at>=least(date_trunc('month',t,'UTC'),date_trunc('month',t,'Asia/Seoul')))<48
 or (select count(*) from shop_alerts.queue_claims where claimed_at>t-interval '24 hours')>=50 then return false;end if;
 insert into shop_alerts.queue_claims(job) values(p_job) on conflict do nothing;
 return found;
end $$;
revoke all on function public.sms_heartbeat_v1(timestamptz,bigint,boolean,boolean), public.sms_overview_v1(bigint),public.claim_extra_sms_v1(bigint) from public,anon,authenticated,service_role;
grant execute on function public.sms_heartbeat_v1(timestamptz,bigint,boolean,boolean), public.sms_overview_v1(bigint),public.claim_extra_sms_v1(bigint) to service_role;

-- Never allow a single job to use both channels across a month boundary.
do $patch$
declare f text:=pg_get_functiondef('public.claim_owner_sms_v1(bigint)'::regprocedure);
begin
 if strpos(f,'stamp:=clock_timestamp();')=0 then raise exception 'quota mismatch';end if;
 execute replace(f,'stamp:=clock_timestamp();','if exists(select from shop_alerts.queue_claims where job=p_job) then return false; end if; stamp:=clock_timestamp();');
end $patch$;

-- Only explicitly selected customer-facing decline categories are visible. Never return operator notes.
do $patch$
declare f text:=pg_get_functiondef('direct_store.fulfillment(text,text,text,jsonb)'::regprocedure);
begin
 if strpos(f,'case when admin_view then reason end')=0 then raise exception 'history mismatch';end if;
 execute replace(f,'case when admin_view then reason end',$replacement$case when admin_view then reason
 when action='reject' and reason ~ '^\[customer:(window|evidence|condition|support)\] ' then split_part(reason,' ',1) end$replacement$);
end $patch$;
