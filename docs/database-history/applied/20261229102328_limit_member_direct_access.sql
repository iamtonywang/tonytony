-- U10. Keep member access separate from authorized server-side operations.
set local lock_timeout = '3s';

create policy direct_member_self on public.users
  as restrictive for select to authenticated
  using (auth_user_id = (select auth.uid()) and user_status = 'active');

create policy direct_admin_self on public.admins
  as restrictive for select to authenticated
  using (admin_status = 'active' and exists (
    select 1 from public.users u where u.id = admins.user_id
      and u.auth_user_id = (select auth.uid()) and u.user_status = 'active'
  ));

create policy direct_order_self on public.orders
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.users u where u.id = orders.user_id
      and u.auth_user_id = (select auth.uid()) and u.user_status = 'active'
  ));

create policy direct_refund_self on public.refunds
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o where o.id = refunds.order_id
      and o.user_id = (select public.current_user_pk())
  ));

revoke insert, update on table public.product_prices from authenticated;

do $$
begin
  if (select count(*) from pg_class where oid in (
      'public.users'::regclass, 'public.admins'::regclass,
      'public.orders'::regclass, 'public.refunds'::regclass
    ) and relrowsecurity) <> 4
    or has_any_column_privilege('authenticated','public.product_prices','INSERT,UPDATE')
    or has_any_column_privilege('anon','public.product_prices','INSERT,UPDATE')
  then
    raise exception 'Unexpected member access baseline';
  end if;
end
$$;
