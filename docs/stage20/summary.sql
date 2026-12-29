create function direct_store.shop_summary(actor text) returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object(
  'ready',direct_store.operable(),
  'approved',(select coalesce(sum(p.approved_amount),0)::text from direct_store.receipts r join public.payments p on p.id=r.payment_id where p.approved_at is not null and p.payment_status in ('success','refunded')),
  'refunded',(select coalesce(sum(f.refund_amount),0)::text from direct_store.receipts r join public.refunds f on f.payment_id=r.payment_id where f.refund_status='completed'),
  'items',(select coalesce(jsonb_agg(jsonb_build_object('slug',p.slug,'name',p.product_name,'qty',o.available,'enabled',coalesce(o.enabled,false),
   'price',(select case when count(*)=1 then max(x.final_price_amount) end from public.product_prices x where x.product_id=p.id and x.currency='KRW' and x.is_active and x.effective_from<=now() and (x.effective_to is null or x.effective_to>now()))) order by p.id),'[]')
   from public.products p left join direct_store.offers o on p.id=o.product_id
   where p.slug ~ '^(nigajun-(00|11|22|44|55|77|88|99)|item-[a-z0-9][a-z0-9-]{0,47})$'))
 from direct_store.shop_owner s join public.admins a on a.id=s.staff join public.users u on u.id=a.user_id
 join direct_store.cash_access g on g.admin_id=a.id join direct_store.catalog_editors e on e.admin_id=a.id
 where u.id=s.member and u.id::text=actor and u.auth_user_id=s.identity_ref and u.user_status='active' and a.admin_role='super_admin' and a.admin_status='active'
$$;
create function public.shop_summary_v1(actor text) returns jsonb language sql stable security invoker set search_path='' as $$
 select direct_store.shop_summary(actor)
$$;
revoke all on function direct_store.shop_summary(text),public.shop_summary_v1(text) from public,anon,authenticated,service_role;
grant execute on function direct_store.shop_summary(text),public.shop_summary_v1(text) to service_role;
