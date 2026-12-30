-- Apply in one transaction after stage 32. No replacement of tables or historical jobs.
-- Device codes: -1 server-side SMS destination, 0 server-side mailbox, >0 push device.
set local lock_timeout='3s';
alter table shop_alerts.settings add column sms boolean not null default false;
alter table shop_alerts.jobs drop constraint jobs_device_check,
  add constraint jobs_device_check check(device>=-1),
  add constraint jobs_sms_attempt check(device<>-1 or
    (attempt in (0,1) and (status<>'pending' or attempt=0) and (status<>'sending' or attempt=1)));

-- No destination or message content in the database. One test per channel per store.
create table shop_alerts.test_window (
  channel text primary key check(channel in ('push','email','sms')),
  requested timestamptz not null
);
alter table shop_alerts.test_window enable row level security;
revoke all on shop_alerts.test_window from public,anon,authenticated,service_role;
create sequence shop_alerts.test_sequence;
revoke all on sequence shop_alerts.test_sequence from public,anon,authenticated,service_role;

create or replace function shop_alerts.capture() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp set lock_timeout='250ms' as $$
declare k text; r bigint; src bigint; n bigint;
begin
  case tg_table_name
    when 'users' then
      if new.user_status='active' then k:='signup'; r:=new.id; end if;
    when 'orders' then
      r:=new.id;
      if tg_op='INSERT' then k:='order';
      elsif new.order_status='cancelled' and old.order_status is distinct from new.order_status
        and new.payment_status is distinct from 'failed' then k:='cancelled'; end if;
    when 'payments' then
      if tg_op='INSERT' or old.payment_status is distinct from new.payment_status then
        r:=new.order_id; src:=new.id;
        k:=case new.payment_status when 'success' then 'payment_success' when 'failed' then 'payment_failed' end;
      end if;
    when 'refunds' then
      if tg_op='INSERT' or old.refund_status is distinct from new.refund_status then
        r:=new.order_id; src:=new.id;
        k:=case new.refund_status
          when 'requested' then case when exists(select from public.orders where id=r and order_status in ('shipped','completed'))
            then 'return_request' else 'cancel_request' end
          when 'approved' then 'refund_approved' when 'rejected' then 'refund_rejected'
          when 'completed' then 'refunded' end;
      end if;
    when 'exchange_requests' then k:='exchange_request'; r:=new.order_id;
    when 'inquiries' then
      -- Exchange inserts the private inquiry first. Decide only after both inserts.
      if new.inquiry_status='active' and not exists(select from direct_store.exchange_requests where inquiry_id=new.id)
        then k:='inquiry'; r:=new.id; end if;
    when 'reviews' then
      if new.review_status='active' then k:='review'; r:=new.id; end if;
    when 'offers' then
      if new.enabled and new.available between 0 and 3 and
         (tg_op='INSERT' or not old.enabled or old.available>3 or
         (new.available=0 and old.available>0) or (new.available>0 and old.available=0)) then
        k:=case when new.available=0 then 'out_of_stock' else 'low_stock' end;
        r:=new.product_id;
        -- A restock followed by another threshold crossing is a new incident.
        src:=nextval('shop_alerts.stock_incident');
      end if;
    else return null;
  end case;
  if k is null then return null; end if;
  insert into shop_alerts.inbox(kind,ref,source) values(k,r,coalesce(src,r))
    on conflict(kind,source) do nothing returning id into n;
  if n is null then return null; end if;
  begin
    insert into shop_alerts.jobs(notice,member,device)
      select n,s.member,-1 from shop_alerts.settings s where s.sms and k='order'
      union all
      select n,s.member,0 from shop_alerts.settings s where s.email
      union all
      select n,s.member,d.id from shop_alerts.settings s join shop_alerts.devices d using(member) where s.push;
  exception when others then
    raise warning 'alert enqueue unavailable (%)',sqlstate;
  end;
  return null;
exception when others then
  raise warning 'alert capture unavailable (%)',sqlstate;
  return null;
end $$;

create or replace function shop_alerts.manage(p_actor bigint,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  ok constant jsonb:='{"ok":true}'; invalid constant jsonb:='{"ok":false,"code":"invalid"}';
  missing constant jsonb:='{"ok":false,"code":"missing"}';
  target bigint; cursor_id bigint; cfg shop_alerts.settings%rowtype;
  endpoint_url text:=p_data->>'endpoint'; key1 text:=p_data->>'p256dh'; key2 text:=p_data->>'auth';
  wants_push boolean; wants_email boolean; wants_sms boolean;
  channel_name text:=p_data->>'channel';
begin
  if p_actor is null or p_actor is distinct from shop_alerts.owner_id() then
    return '{"ok":false,"code":"denied"}';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' then return invalid; end if;
  if p_action='count' then
    return ok || jsonb_build_object('unread',(select count(*) from shop_alerts.inbox where read_at is null));
  end if;
  if p_action='list' then
    cursor_id:=(p_data->>'before')::bigint;
    if cursor_id<=0 then return invalid; end if;
    select * into cfg from shop_alerts.settings where member=p_actor;
    return ok || jsonb_build_object(
      'settings',jsonb_build_object('push',coalesce(cfg.push,false),'email',coalesce(cfg.email,false),'sms',coalesce(cfg.sms,false)),
      'devices',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'time',registered) order by id desc)
        from shop_alerts.devices where member=p_actor),'[]'),
      'unread',(select count(*) from shop_alerts.inbox where read_at is null),
      'pending',(select count(*) from shop_alerts.jobs where member=p_actor and status in ('pending','sending')),
      'failed',(select count(*) from shop_alerts.jobs where member=p_actor and status='failed'),
      'more',exists(select from shop_alerts.inbox where cursor_id is null or id<cursor_id limit 1 offset 30),
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'id',i.id::text,'kind',i.kind,'ref',i.ref::text,'time',i.created,'read',i.read_at is not null,
        'sms',coalesce((select j.status from shop_alerts.jobs j where j.notice=i.id and j.device=-1 and j.member=p_actor),'off'),
        'email',coalesce((select j.status from shop_alerts.jobs j where j.notice=i.id and j.device=0 and j.member=p_actor),'off'),
        'push',coalesce((select j.status from shop_alerts.jobs j where j.notice=i.id and j.device>0 and j.member=p_actor
          order by case j.status when 'failed' then 1 when 'sending' then 2 when 'pending' then 3 when 'sent' then 4 else 5 end limit 1),'off')
        ) order by i.id desc) from (select * from shop_alerts.inbox
          where cursor_id is null or id<cursor_id order by id desc limit 30) i),'[]'));
  end if;
  if p_action='read' and p_data='{"all":true}' then
    update shop_alerts.inbox set read_at=clock_timestamp() where read_at is null;
    return ok;
  end if;
  if p_action in ('read','retry','unsubscribe') then
    target:=(p_data->>'id')::bigint;
    if target is null or target<=0 then return invalid; end if;
    if p_action='read' then
      update shop_alerts.inbox set read_at=coalesce(read_at,clock_timestamp()) where id=target;
      if not found then return missing; end if;
      return ok;
    end if;
  end if;
  if p_action='subscribe' then
    if octet_length(coalesce(endpoint_url,'')) not between 16 and 2048 or strpos(endpoint_url,chr(92))>0
       or endpoint_url !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|([a-z0-9-]{1,63}[.])+notify[.]windows[.]com)/[^[:space:]#]+$'
       or coalesce(key1,'') !~ '^B[A-Za-z0-9_-]{86}$' or coalesce(key2,'') !~ '^[A-Za-z0-9_-]{22}$'
       then return invalid; end if;
  elsif p_action='settings' then
    if p_data='{}'::jsonb or p_data-array['push','email','sms']<>'{}'::jsonb
       or (p_data ? 'push' and jsonb_typeof(p_data->'push') is distinct from 'boolean')
       or (p_data ? 'email' and jsonb_typeof(p_data->'email') is distinct from 'boolean')
      then return invalid; end if;
    if p_data ? 'sms' and jsonb_typeof(p_data->'sms') is distinct from 'boolean' then return invalid; end if;
  elsif p_action='test' then
    if channel_name is null or channel_name not in ('sms','email','push') or p_data-'channel'<>'{}'::jsonb
      then return invalid; end if;
  elsif p_action is null or p_action not in ('unsubscribe','retry') then return invalid;
  end if;
  insert into shop_alerts.settings(member) values(p_actor) on conflict(member) do nothing;
  select * into strict cfg from shop_alerts.settings where member=p_actor for update;
  if p_action='test' then
    if (channel_name='sms' and not cfg.sms) or (channel_name='email' and not cfg.email)
      or (channel_name='push' and (not cfg.push or not exists(select from shop_alerts.devices where member=p_actor)))
      then return '{"ok":false,"code":"disabled"}'; end if;
    insert into shop_alerts.test_window(channel,requested) values(channel_name,clock_timestamp())
      on conflict(channel) do update set requested=clock_timestamp()
      where shop_alerts.test_window.requested<=clock_timestamp()-interval '5 minutes';
    if not found then return '{"ok":false,"code":"rate_limited"}'; end if;
    insert into shop_alerts.inbox(kind,ref,source) values('test',0,nextval('shop_alerts.test_sequence'))
      returning id into target;
    if channel_name='push' then
      insert into shop_alerts.jobs(notice,member,device)
        select target,p_actor,d.id from shop_alerts.devices d where d.member=p_actor;
    else
      insert into shop_alerts.jobs(notice,member,device)
        values(target,p_actor,case when channel_name='sms' then -1 else 0 end);
    end if;
    return ok || jsonb_build_object('id',target::text);
  end if;
  if p_action='subscribe' then
    select id into target from shop_alerts.devices where endpoint=endpoint_url and member=p_actor;
    if target is null and (select count(*) from shop_alerts.devices where member=p_actor)>=20 then return invalid; end if;
    insert into shop_alerts.devices(member,endpoint,p256dh,auth) values(p_actor,endpoint_url,key1,key2)
      on conflict(endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,registered=clock_timestamp()
      where shop_alerts.devices.member=p_actor returning id into target;
    if target is null then return invalid; end if;
    update shop_alerts.settings set push=true where member=p_actor;
    return ok || jsonb_build_object('id',target::text);
  elsif p_action='unsubscribe' then
    perform shop_alerts.remove_device(p_actor,target);
  elsif p_action='settings' then
    wants_push:=coalesce((p_data->>'push')::boolean,cfg.push);
    wants_email:=coalesce((p_data->>'email')::boolean,cfg.email);
    if p_data ? 'push' and wants_push and not exists(select from shop_alerts.devices where member=p_actor) then return invalid; end if;
    wants_sms:=coalesce((p_data->>'sms')::boolean,cfg.sms);
    update shop_alerts.settings set push=wants_push,email=wants_email,sms=wants_sms where member=p_actor;
    update shop_alerts.jobs set status='off',token=null where member=p_actor and status in ('pending','sending','failed')
      and ((not wants_email and device=0) or (not wants_push and device>0) or (not wants_sms and device=-1));
  else
    update shop_alerts.jobs j set status='pending',attempt=0,due=clock_timestamp()
      where j.member=p_actor and j.notice=target and j.status='failed' and j.device>=0
        and exists(select from shop_alerts.inbox i where i.id=j.notice and i.kind<>'test')
        and ((j.device=0 and cfg.email) or (cfg.push and exists(select from shop_alerts.devices d where d.id=j.device and d.member=p_actor)));
    if not found then return missing; end if;
  end if;
  return ok;
exception when invalid_text_representation or numeric_value_out_of_range then return invalid;
when others then return '{"ok":false,"code":"unavailable"}';
end $$;

create or replace function shop_alerts.work(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  ok constant jsonb:='{"ok":true}'; invalid constant jsonb:='{"ok":false,"code":"invalid"}';
  who bigint; amount int; now_at timestamptz:=clock_timestamp();
  claimed jsonb; outcome text; job shop_alerts.jobs%rowtype;
begin
  if jsonb_typeof(p_data) is distinct from 'object' then return invalid; end if;
  if p_action='cleanup' then
    -- Includes read and unread notices, device jobs and attempt history.
    delete from shop_alerts.inbox where created<now_at-interval '30 days';
    return ok;
  end if;
  who:=shop_alerts.owner_id();
  if p_action='due' then
    return ok || jsonb_build_object('due',exists(
      select from shop_alerts.jobs where member=who and status in ('pending','sending') and due<=now_at));
  end if;
  if who is null then return '{"ok":false,"code":"denied"}'; end if;
  if p_action='claim' then
    amount:=coalesce((p_data->>'limit')::integer,20);
    if amount not between 1 and 50 then return invalid; end if;
    -- SMS and synthetic tests are single-shot. A lost acknowledgement never proves non-delivery.
    with inactive as (
      select j.id,case when (j.attempt>=5 or (j.attempt>0 and (j.device=-1 or i.kind='test'))) then 'failed' else 'off' end as state
      from shop_alerts.jobs j
      join shop_alerts.inbox i on i.id=j.notice
      join shop_alerts.settings s on s.member=j.member
      where j.member=who and j.status in ('pending','sending') and j.due<=now_at
        and ((j.attempt>=5 or (j.attempt>0 and (j.device=-1 or i.kind='test'))) or i.created<now_at-interval '30 days' or
             case when j.device=-1 then not s.sms or i.kind not in ('order','test') when j.device=0 then not s.email else not s.push or not exists(
               select from shop_alerts.devices d where d.id=j.device and d.member=who) end)
      for update of j skip locked
    )
    update shop_alerts.jobs j set status=x.state,token=null from inactive x where j.id=x.id;
    with batch as (
      select j.id from shop_alerts.jobs j
      join shop_alerts.inbox i on i.id=j.notice
      join shop_alerts.settings s on s.member=j.member
      where j.member=who and j.status in ('pending','sending') and j.due<=now_at and j.attempt<5
        and (j.attempt=0 or (j.device>=0 and i.kind<>'test'))
        and i.created>=now_at-interval '30 days'
        and ((j.device=-1 and s.sms and i.kind in ('order','test')) or (j.device=0 and s.email)
          or (j.device>0 and s.push and exists(
          select from shop_alerts.devices d where d.id=j.device and d.member=who)))
      order by j.due,j.id limit amount for update of j skip locked
    ), leased as (
      update shop_alerts.jobs j set status='sending',attempt=j.attempt+1,token=gen_random_uuid(),
        due=now_at+interval '5 minutes'
      from batch b where b.id=j.id returning j.*
    )
    select jsonb_agg(jsonb_build_object('id',j.id::text,'token',j.token,'attempt',j.attempt,
      'kind',i.kind,'ref',i.ref::text,'time',i.created) ||
      case when j.device=-1 then '{"channel":"sms"}'::jsonb when j.device=0 then '{"channel":"email"}'::jsonb else
        jsonb_build_object('channel','push','device',jsonb_build_object(
          'id',d.id::text,'endpoint',d.endpoint,'auth',d.auth,'p256dh',d.p256dh)) end order by j.id)
      into claimed from leased j join shop_alerts.inbox i on i.id=j.notice
      left join shop_alerts.devices d on d.member=j.member and d.id=j.device;
    return ok || jsonb_build_object('items',coalesce(claimed,'[]'));
  elsif p_action='finish' then
    outcome:=p_data->>'result';
    if outcome is null or outcome not in ('sent','retry','failed','gone') then return invalid; end if;
    if outcome='gone' then perform 1 from shop_alerts.settings where member=who for update; end if;
    select * into job from shop_alerts.jobs j where j.member=who and j.id=(p_data->>'id')::bigint and
      j.status='sending' and j.token=(p_data->>'token')::uuid and j.due>now_at for update;
    if not found then return '{"ok":false,"code":"missing"}'; end if;
    if outcome='gone' then
      if job.device<=0 then return invalid; end if;
      insert into shop_alerts.history(job,attempt,result) values(job.id,job.attempt,'gone');
      perform shop_alerts.remove_device(who,job.device);
    else
      update shop_alerts.jobs set token=null,
        status=case when outcome='sent' then 'sent' when outcome='retry' and attempt<5 and job.device>=0
          and exists(select from shop_alerts.inbox i where i.id=job.notice and i.kind<>'test')
          then 'pending' else 'failed' end,
        due=now_at+interval '1 minute'*(1 << (attempt-1)) where id=job.id;
    end if;
    return ok;
  end if;
  return invalid;
exception when invalid_text_representation or numeric_value_out_of_range then return invalid;
when others then return '{"ok":false,"code":"unavailable"}';
end $$;

-- Replacing private function bodies keeps service-only RPC grants and existing trigger bindings intact.
revoke all on function shop_alerts.capture(),shop_alerts.manage(bigint,text,jsonb),shop_alerts.work(text,jsonb)
  from public,anon,authenticated;
