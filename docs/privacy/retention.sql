-- New, private objects only. No enrollment or erasure at installation.
set local lock_timeout='2s';
create schema privacy_ops;
revoke all on schema privacy_ops from public,anon,authenticated,service_role;
create table privacy_ops.settings (
 singleton boolean primary key check(singleton), active boolean not null default false
);
insert into privacy_ops.settings(singleton) values(true);
create table privacy_ops.expiry (
 kind text not null check(kind in ('visit','inquiry','order')),
 record_id bigint not null check(record_id>0),
 row_version xid not null,
 basis_id uuid not null, -- external non-personal decision reference
 anchor timestamptz not null check(isfinite(anchor)),
 expires_at timestamptz not null check(isfinite(expires_at) and expires_at>anchor),
 approved_at timestamptz not null default now(),
 held boolean not null default true,
 status text not null default 'waiting' check(status in ('waiting','review','done')),
 finished_at timestamptz,
 primary key(kind,record_id),
 check ((status='done')=(finished_at is not null))
);
create index expiry_ready on privacy_ops.expiry(expires_at) where not held and status='waiting';
create table privacy_ops.runs (
 run_id uuid primary key, started_at timestamptz not null default clock_timestamp(),
 finished_at timestamptz, cron_agent boolean not null,
 state text not null default 'started' check(state in ('started','drained','limit','unavailable')),
 claimed int, completed int, queued bigint, due bigint,
 enabled boolean, erased int, review int, batch_failed boolean
);
alter table privacy_ops.settings enable row level security;
alter table privacy_ops.expiry enable row level security;
alter table privacy_ops.runs enable row level security;
revoke all on all tables in schema privacy_ops from public,anon,authenticated,service_role;

-- Caller locks the control row and individual ticket. A changed record needs new review.
create function privacy_ops.dispose(t privacy_ops.expiry) returns boolean
language plpgsql set search_path='' set timezone='Asia/Seoul' as $$
declare o public.orders%rowtype; i public.inquiries%rowtype; n int;
begin
 if t.held or t.status<>'waiting' or t.expires_at>now() or t.anchor>t.approved_at or t.approved_at>now() or not isfinite(t.approved_at)
    or not exists(select from privacy_ops.settings where active) then return false; end if;
 if t.kind='visit' then
   delete from public.site_daily_visits where id=t.record_id and xmin=t.row_version
     and visited_at<=t.anchor and visit_date < current_date;
 elsif t.kind='inquiry' then
   lock table direct_store.exchange_requests,direct_store.board_events in share mode nowait;
   select * into i from public.inquiries where id=t.record_id and xmin=t.row_version for update;
   if not found or i.inquiry_status<>'answered' or i.answered_at is null or i.legacy_order_id is not null
      or greatest(i.created_at,i.updated_at,i.answered_at)>t.anchor
      or t.expires_at < t.anchor + interval '3 years'
      or exists(select from direct_store.exchange_requests where inquiry_id=i.id)
      or exists(select from direct_store.board_events where kind='inquiry' and post_id=i.id and (occurred_at>t.anchor or action<>'answer'))
   then return false; end if;
   update direct_store.board_events set answer_body=case when answer_body is not null then '[removed]' end,
     reason=case when reason is not null then '[removed]' end where kind='inquiry' and post_id=i.id;
   update public.inquiries set title='[removed]',content='[removed]',answer_content='[removed]',updated_at=now() where id=i.id;
 elsif t.kind='order' then
   lock table public.payments,public.refunds,public.inquiries,direct_store.exchange_requests,
    direct_store.order_events,direct_store.pg_checks in share mode nowait;
   select * into o from public.orders where id=t.record_id and xmin=t.row_version for update;
   if not found or o.shipping_amount is null or t.expires_at < t.anchor + interval '5 years'
      or not ((o.order_status='completed' and o.payment_status='success' and o.completed_at is not null)
        or (o.order_status='refunded' and o.payment_status='refunded' and o.refunded_at is not null)
        or (o.order_status='cancelled' and o.payment_status in ('failed','cancelled') and o.cancelled_at is not null))
      or greatest(o.ordered_at,o.updated_at,o.created_at,o.completed_at,o.paid_at,o.cancelled_at,o.refunded_at)>t.anchor
      or exists(select from public.payments where order_id=o.id and (payment_status='pending' or updated_at>t.anchor))
      or exists(select from public.refunds where order_id=o.id and (refund_status in ('requested','approved') or updated_at>t.anchor))
      or exists(select from public.inquiries where legacy_order_id=o.id)
      or exists(select from direct_store.exchange_requests where order_id=o.id)
      or exists(select from direct_store.order_events where order_id=o.id and greatest(occurred_at,recorded_at)>t.anchor)
      or exists(select from direct_store.pg_checks where order_id=o.id and
        (ticket is not null or hint is not null or checked_at is null or observed is null or not (
           (observed='DONE' and o.payment_status='success') or
           (observed='CANCELED' and o.payment_status='refunded') or
           (observed in ('EXPIRED','ABORTED') and o.payment_status in ('failed','cancelled')))))
   then return false; end if;
   update public.orders set buyer_login_id_snapshot='[removed]', buyer_real_name_snapshot=null,
    buyer_phone_snapshot='[removed]',buyer_email_snapshot=null,receiver_name='[removed]',
    receiver_phone='[removed]',receiver_email='[removed]',zipcode='[removed]',address1='[removed]',address2=null,updated_at=now()
    where id=o.id;
 else return false; end if;
 get diagnostics n=row_count;
 return n=1;
end $$;
revoke all on function privacy_ops.dispose(privacy_ops.expiry) from public,anon,authenticated,service_role;
create function direct_store.store_privacy_run_v1(p_run uuid,p_agent boolean,p_state text,p_claimed integer,p_completed integer)
returns boolean language plpgsql security definer set search_path='' set lock_timeout='500ms' as $$
declare t privacy_ops.expiry; is_active boolean; ok boolean; removed int:=0; blocked int:=0; failed boolean:=false; q bigint; d bigint;
begin
 if p_state='started' then
  insert into privacy_ops.runs(run_id,cron_agent) values(p_run,p_agent);
  return true;
 end if;
 if p_state is null or p_state not in ('drained','limit','unavailable') or p_claimed is null or p_completed is null
    or p_claimed not between 0 and 12 or p_completed not between 0 and p_claimed then return false; end if;
 perform from privacy_ops.runs where run_id=p_run and cron_agent=p_agent and state='started'
    and started_at>now()-interval '2 minutes' for update;
 if not found then return false; end if;
 select count(*), count(*) filter(where retry_at<=now()) into q,d from direct_store.withdraw_cleanup;
 select active into strict is_active from privacy_ops.settings where singleton for update;
 if is_active and p_state='drained' and p_completed=p_claimed and q=0 then
  for t in select * from privacy_ops.expiry where not held and status='waiting' and expires_at<=now()
           order by expires_at,kind,record_id limit 16 for update skip locked loop
    begin
      ok:=privacy_ops.dispose(t);
    exception when others then
      failed:=true; ok:=false;
    end;
    if ok then removed:=removed+1; else blocked:=blocked+1; end if;
    update privacy_ops.expiry set status=case when ok then 'done' else 'review' end,
      finished_at=case when ok then clock_timestamp() end, held=not ok
      where kind=t.kind and record_id=t.record_id;
  end loop;
 end if;
 update privacy_ops.runs set finished_at=clock_timestamp(), state=p_state, claimed=p_claimed,
  completed=p_completed, queued=q, due=d, enabled=is_active, erased=removed, review=blocked, batch_failed=failed
  where run_id=p_run;
 return not failed and blocked=0 and q=0;
end $$;
create function public.store_privacy_run_v1(p_run uuid,p_agent boolean,p_state text,p_claimed integer,p_completed integer)
returns boolean language sql security invoker set search_path='' as $$
 select direct_store.store_privacy_run_v1(p_run,p_agent,p_state,p_claimed,p_completed)
$$;
revoke all on function public.store_privacy_run_v1(uuid,boolean,text,integer,integer),
 direct_store.store_privacy_run_v1(uuid,boolean,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.store_privacy_run_v1(uuid,boolean,text,integer,integer),
 direct_store.store_privacy_run_v1(uuid,boolean,text,integer,integer) to service_role;
