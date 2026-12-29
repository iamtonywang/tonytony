-- Apply in one transaction. Permissions are assigned separately, never by role alone.
set local lock_timeout='3s';
create table direct_store.board_access (
  admin_id bigint not null references public.admins(id),
  kind text not null check(kind in ('inquiry','review')),
  capability text not null check(capability in ('read','answer','hide','history')),
  check(kind='inquiry' or capability<>'answer'),
  primary key(admin_id,kind,capability)
);
create table direct_store.board_events (
  kind text not null check(kind in ('inquiry','review')),
  post_id bigint not null,
  action text not null check(action in ('answer','hide')),
  admin_id bigint not null references public.admins(id),
  actor_id bigint not null references public.users(id),
  occurred_at timestamptz not null,
  prior_status text not null,
  reason text,
  answer_body text,
  answer_by bigint,
  answer_at timestamptz,
  primary key(kind,post_id,action),
  check(action <> 'hide' or (reason is not null and length(btrim(reason)) between 1 and 300))
);
alter table direct_store.board_access enable row level security;
alter table direct_store.board_events enable row level security;
revoke all on direct_store.board_access,direct_store.board_events from public,anon,authenticated,service_role;

create function direct_store.moderate_board(p_actor text,p_kind text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $body$
declare
  operator_id bigint;
  rights text[];
  items jsonb;
  page_no integer;
  target bigint;
  prior text;
  revision text;
  answer text;
  author bigint;
  answered timestamptz;
  value text;
  stamp timestamptz;
  denied constant jsonb := '{"state":"denied"}';
  conflict constant jsonb := '{"state":"conflict"}';
begin
  if p_actor is null or p_actor !~ '^[1-9][0-9]{0,18}$' or
     p_kind is null or p_kind not in ('inquiry','review') or
     p_action is null or p_action not in ('access','list','answer','hide','history')
  then return denied; end if;

  select a.id into operator_id from public.users u join public.admins a on a.user_id=u.id
    where u.id::text=p_actor and u.user_status='active' and a.admin_status='active'
    and a.admin_role in ('super_admin','operator','settlement_manager','cs_manager')
    for share of u,a;
  if not found then return denied; end if;
  select array_agg(capability) into rights from (
    select capability from direct_store.board_access where admin_id=operator_id and kind=p_kind
    order by capability for share
  ) g;
  if rights is null or not ('read'=any(rights)) then return denied; end if;
  if p_action='access' then return jsonb_build_object('state','ok','rights',rights); end if;
  if p_action='list' then
    if coalesce(p_data->>'page','') !~ '^[0-9]{1,5}$' then return denied; end if;
    page_no:=(p_data->>'page')::int;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',b.id::text,'version',b.rev,'status',b.status,'product',p.product_name,
      'created',b.created_at,'content',case when b.status<>'hidden' then b.content end,
      'answer',b.answer,'rating',b.rating,'private',b.is_private
    ) order by b.created_at desc,b.id desc),'[]'::jsonb) into items
    from (
      select * from (
        select i.id,i.xmin::text rev,i.product_id,i.created_at,i.content,i.inquiry_status::text status,
          i.answer_content answer,null::integer rating,i.is_private
        from public.inquiries i where p_kind='inquiry' and i.inquiry_status in ('active','answered','hidden')
        union all
        select r.id,r.xmin::text,r.product_id,r.created_at,r.content,r.review_status::text,
          null::text,r.rating,r.is_private
        from public.reviews r where p_kind='review' and r.review_status in ('active','hidden')
      ) x where status<>'hidden' or 'history'=any(rights)
      order by created_at desc,id desc limit 21 offset page_no*20
    ) b left join public.products p on p.id=b.product_id;
    return jsonb_build_object('state','ok','items',items-20,'more',jsonb_array_length(items)>20,'rights',rights);
  end if;
  if not (p_action=any(rights)) or coalesce(p_data->>'id','') !~ '^[1-9][0-9]{0,18}$'
  then return denied; end if;
  target:=(p_data->>'id')::bigint;
  if p_action='history' then
    select coalesce(jsonb_agg(jsonb_build_object('action',action,'admin',admin_id::text,
      'at',occurred_at,'reason',reason,'answer',answer_body,'answerBy',answer_by::text,'answeredAt',answer_at,
      'prior',prior_status) order by occurred_at desc,action desc),'[]'::jsonb)
      into items from direct_store.board_events where kind=p_kind and post_id=target;
    return jsonb_build_object('state','ok','items',items);
  end if;

  value:=btrim(p_data->>'value');
  if value is null or value !~ '[^[:space:]]' or length(value)>(case when p_action='answer' then 4000 else 300 end)
    then return denied; end if;
  if p_kind='inquiry' then
    select i.inquiry_status::text,i.xmin::text,i.answer_content,i.answered_by_admin_id,i.answered_at
      into prior,revision,answer,author,answered from public.inquiries i where id=target for update;
  else
    select r.review_status::text,r.xmin::text into prior,revision from public.reviews r where id=target for update;
  end if;
  if not found or prior not in ('active','answered') or revision is distinct from (p_data->>'version')
    then return conflict; end if;
  stamp:=clock_timestamp();
  if p_action='answer' then
    if p_kind<>'inquiry' or prior<>'active' then return conflict; end if;
    answer:=value; author:=operator_id; answered:=stamp;
  end if;
  insert into direct_store.board_events(kind,post_id,action,admin_id,actor_id,occurred_at,
    prior_status,reason,answer_body,answer_by,answer_at)
    values(p_kind,target,p_action,operator_id,p_actor::bigint,stamp,prior,
      case when p_action='hide' then value end,answer,author,answered);
  if p_action='answer' then
    update public.inquiries set inquiry_status='answered',answer_content=answer,
      answered_by_admin_id=author,answered_at=answered,updated_at=stamp where id=target;
  elsif p_kind='inquiry' then
    update public.inquiries set inquiry_status='hidden',answer_content=null,
      answered_by_admin_id=null,answered_at=null,updated_at=stamp where id=target;
  else
    update public.reviews set review_status='hidden',updated_at=stamp where id=target;
  end if;
  if not found then raise exception 'board change not applied'; end if;
  return jsonb_build_object('state','ok');
end
$body$;
create function public.admin_board_v1(p_actor text,p_kind text,p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select direct_store.moderate_board(p_actor,p_kind,p_action,p_data)
$$;
revoke all on function public.admin_board_v1(text,text,text,jsonb),
 direct_store.moderate_board(text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.admin_board_v1(text,text,text,jsonb),
 direct_store.moderate_board(text,text,text,jsonb) to service_role;
