-- Applied after access.sql, before checkout.sql. No products or grants are seeded.
set local lock_timeout='3s';
create table direct_store.catalog (
 product_id bigint primary key references public.products(id),
 data jsonb not null default '{}',
 revision bigint not null default 0,
 registered boolean not null default false
);
create table direct_store.catalog_events (
 id bigint generated always as identity primary key,
 product_id bigint not null references public.products(id),
 staff bigint references public.admins(id),
 action text not null, reason text, before_qty integer, after_qty integer,
 snapshot jsonb, recorded_at timestamptz not null default clock_timestamp()
);
create index on direct_store.catalog_events(product_id,id desc);
alter table direct_store.catalog enable row level security;
alter table direct_store.catalog_events enable row level security;
revoke all on direct_store.catalog,direct_store.catalog_events from public,anon,authenticated,service_role;
revoke all on sequence direct_store.catalog_events_id_seq from public,anon,authenticated,service_role;

-- The same locked stock row is used for manual movements, purchases and returns.
create function direct_store.track_stock() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
begin
 if tg_op='UPDATE' and old.available=new.available then return new; end if;
 insert into direct_store.catalog_events(product_id,action,before_qty,after_qty)
 values(new.product_id,case when tg_op='INSERT' then 'initial' when new.available>old.available then 'in' else 'out' end,old.available,new.available);
 return new;
end $$;
revoke all on function direct_store.track_stock() from public,anon,authenticated,service_role;
create trigger stock_history after insert or update of available on direct_store.offers
 for each row execute function direct_store.track_stock();

-- A different price/policy must not block the old order's one-time restock.
-- Keep matching the same SKU and validate the historical receipt and price.
do $patch$
declare f regprocedure; body text; old_guard text; ref text;
begin
 foreach f in array array['direct_store.fulfillment(text,text,text,jsonb)'::regprocedure,
   'direct_store.payment_recovery(text,text,text,numeric)'::regprocedure] loop
  ref:=case when f::text like '%fulfillment%' then 'receipt' else 'rec' end;
  body:=pg_get_functiondef(f);
  old_guard:='revision='||ref||'.policy_revision and price_id='||ref||'.price_id';
  if strpos(body,old_guard)=0 then raise exception 'stock baseline changed'; end if;
  execute replace(body,old_guard,'('||old_guard||' or (exists(select from direct_store.catalog c where c.product_id=item.product_id) and exists(select from public.product_prices px where px.product_id=item.product_id and px.id='||ref||'.price_id)))');
 end loop;
 -- Allow the existing price editor to revise a private, registered draft.
 body:=pg_get_functiondef('direct_store.revise_price(text,text,text,text,text,text)'::regprocedure);
 old_guard:='is_visible and product_status in (''active'',''sold_out'')';
 if strpos(body,old_guard)=0 then raise exception 'price baseline changed'; end if;
 execute replace(body,old_guard,'('||old_guard||' or (not is_visible and product_status=''draft'' and exists(select from direct_store.catalog c where c.product_id=products.id and c.registered)))');
end $patch$;

create function direct_store.manage_catalog(actor text,sku text,op text,expected text,arg jsonb,memo text,pg_ready boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare
 staff_id bigint; editor boolean; pricing boolean;
 item public.products%rowtype; cost public.product_prices%rowtype;
 offer direct_store.offers%rowtype; card direct_store.catalog%rowtype;
 token text; qty bigint; result jsonb; missing text[]:='{}'; k text;
 denied jsonb:='{"state":"denied"}'; invalid jsonb:='{"state":"invalid"}'; conflict jsonb:='{"state":"conflict"}';
begin
 select a.id into staff_id from public.admins a join public.users u on u.id=a.user_id
 where u.id::text=actor and a.admin_status='active' and u.user_status='active'
 and a.admin_role in ('super_admin','operator','settlement_manager','cs_manager') for share of a,u;
 if not found then return denied; end if;
 perform from direct_store.catalog_editors where admin_id=staff_id for share;
 editor:=found;
 perform from direct_store.price_editors where admin_id=staff_id for share;
 pricing:=found;
 if not editor and not pricing then return denied; end if;
 if op='list' then
   return jsonb_build_object('state','ok','editor',editor,'items',coalesce((
     select jsonb_agg(jsonb_build_object('slug',p.slug,'name',p.product_name,'enabled',coalesce(o.enabled,false),'qty',o.available) order by p.id)
     from direct_store.catalog c join public.products p on p.id=c.product_id
     left join direct_store.offers o on o.product_id=p.id where c.registered),'[]'));
 end if;
 if sku is null or sku !~ '^(nigajun-(00|11|22|44|55|77|88|99)|item-[a-z0-9][a-z0-9-]{0,47})$'
   or jsonb_typeof(arg) is distinct from 'object' or octet_length(arg::text)>64000 then return invalid; end if;
 if op<>'read' and (coalesce(length(btrim(memo)),0) not between 1 and 300) then return invalid; end if;
 if op='create' then
   if not editor or sku not like 'item-%' then return denied; end if;
   if jsonb_typeof(arg->'name') is distinct from 'string' or length(btrim(arg->>'name')) not between 1 and 100 then return invalid; end if;
   insert into public.products(slug,product_name,product_status,is_visible)
    values(sku,btrim(arg->>'name'),'draft',false) on conflict(slug) do nothing returning * into item;
   if not found then return conflict; end if;
   insert into direct_store.catalog(product_id,registered) values(item.id,true);
 else
   select * into item from public.products where slug=sku for update;
   if not found then return invalid; end if;
   select * into card from direct_store.catalog where product_id=item.id for update;
   if sku like 'item-%' and card.registered is not true then return denied; end if;
   select * into offer from direct_store.offers where product_id=item.id for update;
   select * into cost from public.product_prices where product_id=item.id and is_active for share;
   token:=concat_ws('/',coalesce(card.revision,0),coalesce(cost.id,0),coalesce(offer.available,-1),coalesce(offer.enabled,false),
      coalesce((select max(id) from direct_store.catalog_events where product_id=item.id),0));
   if op<>'read' and token is distinct from expected then return conflict; end if;
   if op not in ('read','price') and not editor then return denied; end if;
   if op in ('read','start') then
     foreach k in array array['package','maker','seller','classification','expiry','instructions','source','image','delivery','returns','returnAddress'] loop
       if jsonb_typeof(card.data->k) is distinct from 'string' or coalesce(card.data->>k,'') !~ '[^[:space:]]' then missing:=array_append(missing,k); end if;
     end loop;
     if direct_store.delivery_valid(card.data) is not true then missing:=array_append(missing,'fees'); end if;
     if offer.available is null or offer.available<=0 then missing:=array_append(missing,'stock'); end if;
     if cost.id is null or cost.currency<>'KRW' or cost.final_price_amount<=0 or cost.discount_amount<0
       or cost.final_price_amount<>cost.price_amount-cost.discount_amount or trunc(cost.final_price_amount)<>cost.final_price_amount
       or cost.effective_from>now() or cost.effective_to is not null
       or exists(select from public.product_prices where product_id=item.id and is_active and id<>cost.id)
       then missing:=array_append(missing,'price'); end if;
     if not (item.is_visible and item.product_status='active' or card.registered is true and not item.is_visible and item.product_status='draft')
       then missing:=array_append(missing,'status'); end if;
     if pg_ready is not true then missing:=array_append(missing,'payment'); end if;
     if op='read' then
      return jsonb_build_object('state','ok','editor',editor,'firstPrice',pricing and cost.id is null and card.registered,
       'name',item.product_name,'token',token,'enabled',coalesce(offer.enabled,false),'qty',offer.available,'price',cost.final_price_amount,
       'data',case when editor then coalesce(card.data,'{}') else '{}'::jsonb end,'missing',missing,
       'log',coalesce((select jsonb_agg(t order by t.id desc) from
        (select id::text,action,before_qty,after_qty,recorded_at from direct_store.catalog_events
         where product_id=item.id and after_qty is not null order by catalog_events.id desc limit 12)t),'[]'));
     end if;
     if cardinality(missing)>0 or arg->'verified' is distinct from 'true'::jsonb or offer.enabled then return conflict; end if;
     update public.products set product_status='active',is_visible=true,updated_at=now() where id=item.id;
     update direct_store.offers set price_id=cost.id,revision=gen_random_uuid()::text,shipping=(card.data->>'shipping')::numeric,
       discount=0, enabled=true where product_id=item.id;
     if not exists(select from direct_store.catalog() x where x.product_id=item.id::text) then raise exception 'invalid sale'; end if;
   elsif op='stop' then
     update direct_store.offers set enabled=false where product_id=item.id and enabled;
     if not found then return conflict; end if;
   elsif op='price' then
     if not pricing or not coalesce(card.registered,false) or cost.id is not null or offer.enabled is true then return denied; end if;
     if coalesce(arg->>'price','') !~ '^[1-9][0-9]{0,9}$' then return invalid; end if;
     insert into public.product_prices(product_id,currency,price_amount,discount_amount,final_price_amount,is_active,effective_from)
      values(item.id,'KRW',(arg->>'price')::numeric,0,(arg->>'price')::numeric,true,now());
   elsif op='save' then
     if offer.enabled then return conflict; end if;
     for k in select jsonb_object_keys(arg) loop
      if k=any(array['package','maker','seller','classification','expiry','instructions','source','delivery','returns','returnAddress','image']) then
       if jsonb_typeof(arg->k)<>'string' or length(arg->>k)>1000 then return invalid; end if;
      elsif k=any(array['freeAt','shipping','returnFee','exchangeFee']) then
       if jsonb_typeof(arg->k)<>'number' or arg->>k !~ '^(0|[1-9][0-9]{0,9})$' then return invalid; end if;
      elsif k='regions' then
       if jsonb_typeof(arg->k)<>'object' then return invalid; end if;
       if exists(select from jsonb_each(arg->k) where key !~ '^[0-9]{5}$' or jsonb_typeof(value)<>'number' or value::text !~ '^(0|[1-9][0-9]{0,9})$') then return invalid; end if;
      else return invalid; end if;
     end loop;
     if arg ? 'image' and arg->>'image' !~ '^/[a-zA-Z0-9_/-]+[.](webp|png|jpg|jpeg|avif)$' then return invalid; end if;
     insert into direct_store.catalog(product_id,data) values(item.id,arg)
       on conflict(product_id) do update set data=excluded.data;
   elsif op in ('in','out') then
     if cost.id is null or coalesce(arg->>'quantity','') !~ '^[1-9][0-9]{0,9}$' then return invalid; end if;
     qty:=coalesce(offer.available,0)::bigint+(case op when 'in' then 1 else -1 end)*(arg->>'quantity')::bigint;
     if qty not between 0 and 2147483647 then return invalid; end if;
     insert into direct_store.offers(product_id,price_id,revision,shipping,discount,available,enabled)
       values(item.id,cost.id,gen_random_uuid()::text,0,0,qty,false)
       on conflict(product_id) do update set available=excluded.available;
   else return invalid;
   end if;
 end if;
 update direct_store.catalog set revision=revision+1 where product_id=item.id;
 insert into direct_store.catalog_events(product_id,staff,action,reason,snapshot)
 values(item.id,staff_id,op,btrim(memo),arg);
 return '{"state":"saved"}';
end $fn$;
create function public.manage_catalog_v1(actor text,sku text,op text,expected text,arg jsonb,memo text,pg_ready boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select direct_store.manage_catalog(actor,sku,op,expected,arg,memo,pg_ready)
$$;
create function direct_store.published(sku text) returns jsonb language sql stable security definer set search_path='' as $$
 select c.data-'source' from direct_store.catalog c join public.products p on p.id=c.product_id
 join direct_store.offers o on o.product_id=c.product_id where p.slug=sku and p.is_visible and o.enabled
$$;
create function public.published_product_v1(sku text) returns jsonb language sql stable security invoker set search_path='' as $$
 select direct_store.published(sku)
$$;
revoke all on function direct_store.manage_catalog(text,text,text,text,jsonb,text,boolean),
 public.manage_catalog_v1(text,text,text,text,jsonb,text,boolean),direct_store.published(text),public.published_product_v1(text)
 from public,anon,authenticated,service_role;
grant execute on function direct_store.manage_catalog(text,text,text,text,jsonb,text,boolean),
 public.manage_catalog_v1(text,text,text,text,jsonb,text,boolean),direct_store.published(text),public.published_product_v1(text) to service_role;
