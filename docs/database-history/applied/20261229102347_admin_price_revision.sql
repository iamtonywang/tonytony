-- U10: no privileges or sale conditions are seeded. Apply in one transaction.
set local lock_timeout = '3s';
create table direct_store.price_editors (
  admin_id bigint primary key references public.admins(id)
);
create table direct_store.price_revisions (
  previous_id bigint primary key references public.product_prices(id),
  replacement_id bigint not null unique references public.product_prices(id),
  product_id bigint not null references public.products(id),
  admin_id bigint not null references public.admins(id),
  actor_id bigint not null references public.users(id),
  reason text not null check (length(btrim(reason)) between 1 and 300),
  changed_at timestamptz not null
);
alter table direct_store.price_editors enable row level security;
alter table direct_store.price_revisions enable row level security;
revoke all on direct_store.price_editors, direct_store.price_revisions from public,anon,authenticated,service_role;

create function direct_store.revise_price(
  p_actor text, p_slug text, p_expected text, p_base text, p_discount text, p_reason text
) returns jsonb language plpgsql security definer set search_path = pg_catalog,pg_temp as $fn$
declare
  operator_id bigint;
  item_id bigint;
  old_price public.product_prices%rowtype;
  new_id bigint;
  changed timestamptz;
  selling boolean;
begin
  if p_actor is null or p_actor !~ '^[1-9][0-9]{0,18}$' then
    return jsonb_build_object('state','denied');
  end if;
  select a.id into operator_id
  from public.users u join public.admins a on a.user_id=u.id
    join direct_store.price_editors e on e.admin_id=a.id
  where u.id::text=p_actor and u.user_status='active' and a.admin_status='active'
    and a.admin_role in ('super_admin','operator','settlement_manager','cs_manager')
  for share of u,a,e;
  if not found then return jsonb_build_object('state','denied'); end if;

  select id into item_id from public.products
    where slug=p_slug and is_visible and product_status in ('active','sold_out') for update;
  if not found then return jsonb_build_object('state','unavailable'); end if;
  select enabled into selling from direct_store.offers where product_id=item_id for update;
  if selling then return jsonb_build_object('state','selling'); end if;
  select * into old_price from public.product_prices
    where product_id=item_id and is_active for update;
  changed := clock_timestamp();
  if not found or old_price.currency <> 'KRW' or old_price.effective_from > changed
    or old_price.effective_to is not null
    or exists(select from public.product_prices where product_id=item_id and is_active and id<>old_price.id)
  then return jsonb_build_object('state','unavailable'); end if;

  if p_expected is null and p_base is null and p_discount is null and p_reason is null then
    return jsonb_build_object('state','editable','id',old_price.id::text,
      'base',old_price.price_amount,'discount',old_price.discount_amount);
  end if;
  if old_price.id::text is distinct from p_expected then return jsonb_build_object('state','conflict'); end if;
  if coalesce(p_base,'') !~ '^[1-9][0-9]{0,9}$' or coalesce(p_discount,'') !~ '^(0|[1-9][0-9]{0,9})$'
     or length(btrim(coalesce(p_reason,''))) not between 1 and 300
  then return jsonb_build_object('state','invalid'); end if;
  if p_discount::numeric >= p_base::numeric or
    (old_price.price_amount=p_base::numeric and old_price.discount_amount=p_discount::numeric)
  then return jsonb_build_object('state','invalid'); end if;

  update public.product_prices set is_active=false,effective_to=changed,updated_at=changed where id=old_price.id;
  insert into public.product_prices(product_id,currency,price_amount,discount_amount,final_price_amount,is_active,effective_from)
    values(item_id,'KRW',p_base::numeric,p_discount::numeric,p_base::numeric-p_discount::numeric,true,changed)
    returning id into new_id;
  insert into direct_store.price_revisions(previous_id,replacement_id,product_id,admin_id,actor_id,reason,changed_at)
    values(old_price.id,new_id,item_id,operator_id,p_actor::bigint,btrim(p_reason),changed);
  return jsonb_build_object('state','saved','id',new_id::text);
end
$fn$;
create function public.admin_price_revision_v1(
  p_actor text, p_slug text, p_expected text, p_base text, p_discount text, p_reason text
) returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.revise_price(p_actor,p_slug,p_expected,p_base,p_discount,p_reason)
$$;
revoke all on function public.admin_price_revision_v1(text,text,text,text,text,text),
 direct_store.revise_price(text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_price_revision_v1(text,text,text,text,text,text),
 direct_store.revise_price(text,text,text,text,text,text) to service_role;
