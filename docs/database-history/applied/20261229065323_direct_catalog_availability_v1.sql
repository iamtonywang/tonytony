-- Read-only storefront eligibility. Prices, stock and customer rows are not returned.
set local lock_timeout='3s';
do $$ begin
 if exists(select from direct_store.offers where enabled)
    or has_schema_privilege('anon','public','create') or has_schema_privilege('authenticated','public','create')
    or exists(select from pg_proc where pronamespace='public'::regnamespace and proname='direct_catalog_v1')
 then raise exception 'recheck catalog baseline'; end if;
end $$;
create function direct_store.catalog() returns table(slug text,product_id text,price_id text)
language sql stable security definer set search_path='' as $$
 select p.slug::text,p.id::text,x.id::text
 from public.products p
 join direct_store.offers f on f.product_id=p.id
 join public.product_prices x on x.product_id=p.id and x.id=f.price_id
 where p.is_visible and p.product_status='active' and btrim(p.product_name)<>''
   and f.enabled and f.available>0 and x.is_active and x.currency='KRW'
   and x.effective_from<=now() and (x.effective_to is null or x.effective_to>now())
   and x.final_price_amount>0 and x.final_price_amount=x.price_amount-x.discount_amount and x.discount_amount>=0
   and not exists(select from public.product_prices other where other.product_id=p.id and other.is_active and other.id<>x.id)
   and f.discount<=x.final_price_amount
   and (x.final_price_amount-f.discount+f.shipping)>0
   and (x.final_price_amount-f.discount+f.shipping)<10000000000
   and trunc(x.final_price_amount-f.discount+f.shipping)=x.final_price_amount-f.discount+f.shipping
$$;
revoke all on function direct_store.catalog() from public,anon,authenticated;
grant execute on function direct_store.catalog() to service_role;
create function public.direct_catalog_v1() returns table(slug text,product_id text,price_id text)
language sql stable security invoker set search_path='' as $$
 select * from direct_store.catalog()
$$;
revoke all on function public.direct_catalog_v1() from public,anon,authenticated;
grant execute on function public.direct_catalog_v1() to service_role;
