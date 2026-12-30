-- Install atomically. No changes to visit, user, order, stock or payment routines.
set local lock_timeout='2s';
create table direct_store.traffic_totals (
  day date not null,
  channel text not null check(channel in ('direct','google','naver','daum','instagram','facebook','youtube','kakao','tiktok','x','bing','other','internal')),
  medium text not null check(medium in ('none','organic','social','paid','email','referral')),
  country text not null check(country ~ '^[A-Z]{2}$'),
  device text not null check(device in ('mobile','desktop','tablet','other')),
  product text not null check(product='' or product ~ '^(nigajun-(00|11|22|44|55|77|88|99)|item-[a-z0-9][a-z0-9-]{0,47})$'),
  views bigint not null default 0,
  signups bigint not null default 0,
  primary key(day,channel,medium,country,device,product)
);
-- Only consented order references. No customer identifiers or URLs in the counters.
create table direct_store.order_channels (
  order_id bigint primary key references public.orders(id) on delete cascade,
  channel text not null check(channel in ('direct','google','naver','daum','instagram','facebook','youtube','kakao','tiktok','x','bing','other'))
);
alter table direct_store.traffic_totals enable row level security;
alter table direct_store.order_channels enable row level security;
revoke all on direct_store.traffic_totals,direct_store.order_channels from public,anon,authenticated,service_role;

create function public.analytics_hit_v1(p_channel text,p_medium text,p_country text,p_device text,p_product text)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='Asia/Seoul' set lock_timeout='400ms' as $$
begin
  if p_product<>'' and not exists(select from public.products where slug=p_product and is_visible
      and product_status in ('active','sold_out')) then return; end if;
  insert into direct_store.traffic_totals as t(day,channel,medium,country,device,product,views)
    values(current_date,p_channel,p_medium,p_country,p_device,p_product,1)
    on conflict(day,channel,medium,country,device,product) do update set views=t.views+1;
end $$;

create function public.analytics_link_v1(p_channel text,p_member text,p_key uuid)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp set timezone='Asia/Seoul' set lock_timeout='400ms' as $$
begin
  if p_member is null and p_key is null then
    insert into direct_store.traffic_totals as t(day,channel,medium,country,device,product,signups)
      values(current_date,p_channel,'none','ZZ','other','',1)
      on conflict(day,channel,medium,country,device,product) do update set signups=t.signups+1;
  else
    -- Existing checkout receipts are authoritative. Never overwrite a first attribution.
    insert into direct_store.order_channels(order_id,channel)
      select o.id,p_channel from direct_store.receipts r join public.orders o on o.id=r.order_id
       where r.member_id::text=p_member and o.user_id=r.member_id and r.request_key=p_key
         and o.created_at between now()-interval '1 minute' and now()
      on conflict do nothing;
  end if;
end $$;

create function public.analytics_report_v1(p_actor text,p_days int)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp set timezone='Asia/Seoul' as $$
declare start_day date:=current_date-(p_days-1); result jsonb;
begin
  if p_days is null or p_days not in(1,7,30,90) or not exists(
    select from direct_store.shop_owner b
    join public.admins a on a.id=b.staff and a.user_id=b.member and a.granted_at=b.granted_at
    join public.users u on u.id=b.member and u.auth_user_id=b.identity_ref
    join auth.users x on x.id=b.identity_ref
    join direct_store.cash_access g on g.admin_id=b.staff
    where b.member::text=p_actor and a.admin_role='super_admin' and a.admin_status='active'
      and u.user_status='active' and x.email_confirmed_at is not null and x.deleted_at is null
      and (x.banned_until is null or x.banned_until<=now())
      and (select count(*) from direct_store.record_readers where admin_id=b.staff
           and area in ('users','orders','refunds'))=3
  ) then return null; end if;
  with traffic as (
    select * from direct_store.traffic_totals where day between start_day and current_date
  ), sales as (
    select coalesce(c.channel,'unattributed') channel, o.ordered_at,
      case when p.payment_status in ('success','refunded') then p.approved_at end approved,
      p.approved_amount amount, r.payment_id
    from direct_store.receipts r join public.orders o on o.id=r.order_id
    join public.payments p on p.id=r.payment_id and p.order_id=o.id
    left join direct_store.order_channels c on c.order_id=o.id
    where o.currency='KRW'
  ), events as (
    select channel,sum(views) views,sum(signups) signups,0 orders,0 paid,0 gross,0 refunded
      from traffic group by channel
    union all
    select channel,0,0,count(*),0,0,0 from sales where ordered_at between start_day and now() group by channel
    union all
    select channel,0,0,0,count(*),sum(amount),0 from sales where approved between start_day and now() group by channel
    union all
    select s.channel,0,0,0,0,0,sum(f.refund_amount) from sales s join public.refunds f on f.payment_id=s.payment_id
      where f.refund_status='completed' and f.completed_at between start_day and now() group by s.channel
  ), by_channel as (
    select channel,sum(views) views,sum(signups) signups,sum(orders) orders,sum(paid) paid,
      sum(gross)::text gross,sum(refunded)::text refunded,(sum(gross)-sum(refunded))::text net
      from events group by channel
  ), splits as (
    select d.kind,d.label,sum(t.views) views from traffic t
    cross join lateral (values ('country',t.country),('device',t.device),('product',t.product),('medium',t.medium)) d(kind,label)
    where d.label<>'' and t.views>0 group by d.kind,d.label
  )
  select jsonb_build_object('start',start_day,'end',current_date,
     'signups',(select count(*) from public.users where created_at between start_day and now()),
     'channels',coalesce((select jsonb_agg(c order by c.views desc,c.channel) from by_channel c),'[]'),
     'splits',coalesce((select jsonb_agg(s order by s.views desc,s.label) from splits s),'[]'))
    into result;
  return result;
end $$;

revoke all on function public.analytics_hit_v1(text,text,text,text,text),
  public.analytics_link_v1(text,text,uuid),public.analytics_report_v1(text,int)
  from public,anon,authenticated,service_role;
grant execute on function public.analytics_hit_v1(text,text,text,text,text),
  public.analytics_link_v1(text,text,uuid),public.analytics_report_v1(text,int) to service_role;
