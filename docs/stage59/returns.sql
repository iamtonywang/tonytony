-- Apply atomically after stage58. No historical rows are rewritten.
set local lock_timeout='3s';

-- Only a rejection AFTER inspection leaves the goods in our custody.
-- Consult the last event under the same order lock as the caller. Each new
-- return has a separate refund id, even if the order was declined before.
create function direct_store.pending_sendback(p_order bigint) returns bigint
language sql stable security invoker set search_path='' as $$
  select e.refund_id from (
    select action, refund_id from direct_store.order_events
    where order_id=p_order order by seq desc limit 1
  ) e where e.action='r_sendback' or (e.action='reject' and exists(
    select from direct_store.order_events i where i.order_id=p_order
      and i.refund_id=e.refund_id and i.action='inspect'
  ))
$$;
revoke all on function direct_store.pending_sendback(bigint) from public,anon,authenticated,service_role;

create unique index return_dispatch_once on direct_store.order_events(refund_id,action)
  where action in ('r_sendback','r_sentback');
create unique index dispatch_including_returns on direct_store.order_events(carrier,tracking)
  where action in ('ship','x_ship','x_sendback','r_sendback');

do $patch$
declare
  f text:=replace(pg_get_functiondef('direct_store.fulfillment(text,text,text,jsonb)'::regprocedure),chr(13),'');
  b text;
  part record;
begin
  if strpos(f,'when action=''reject'' and reason')=0 then raise exception 'stage58 required'; end if;
  for part in select * from (values
    ($a$stage text; exchange_step text;$a$, $b$stage text; exchange_step text; pending_id bigint;$b$),
    ($a$r.refund_status as "refundStatus"$a$,
     $b$r.refund_status as "refundStatus",direct_store.pending_sendback(ord.id) is not null as "returnsPending"$b$),
    ($a$left join public.refunds r on r.order_id=ord.id and r.refund_status in ('requested','approved','completed')$a$,
     $b$left join lateral (
          select r1.refund_status from public.refunds r1 where r1.order_id=ord.id
          order by (r1.refund_status='rejected'),r1.id desc limit 1
        ) r on true$b$),
    ($a$  select coalesce(array_agg(k order by k),'{}') into allowed$a$,
     $b$  pending_id:=direct_store.pending_sendback(o.id);
  if pending_id is not null then
    if refund.id is not null then return conflict; end if;
    select * into refund from public.refunds where id=pending_id and order_id=o.id
      and payment_id=pay.id and requested_by_user_id=o.user_id and refund_status='rejected' for update;
    if not found then return conflict; end if;
    options:='{}';
    if admin_view and paid and returning_goods then
      if exists(select from direct_store.order_events where order_id=o.id and refund_id=pending_id and action='r_sendback')
        then options:=array['r_sentback'];
        else options:=array['r_sendback'];
      end if;
    end if;
  end if;
  select coalesce(array_agg(k order by k),'{}') into allowed$b$),
    ($a$'refundStatus',refund.refund_status$a$,
     $b$'returnsPending',pending_id is not null,'refundStatus',coalesce(refund.refund_status::text,
        (select 'rejected'::text from public.refunds where order_id=o.id and refund_status='rejected' limit 1))$b$),
    ($a$when 'x_sendback' then
      -- Return the original item$a$,
     $b$when 'x_sendback','r_sendback' then
      -- Return the original item$b$),
    ($a$when 'x_deliver','x_sentback' then$a$, $b$when 'x_deliver','x_sentback','r_sentback' then$b$)
  ) as replacements(needle,replacement) loop
    if length(f)-length(replace(f,part.needle,''))<>length(part.needle) then
      raise exception 'unexpected fulfillment definition near %',left(part.needle,45);
    end if;
    f:=replace(f,part.needle,part.replacement);
  end loop;
  -- Address projection, tracking validation and both ledger fields.
  b:=$a$'ship','collect','x_collect','x_ship','x_sendback'$a$;
  if length(f)-length(replace(f,b,''))<>4*length(b) then raise exception 'tracking drift'; end if;
  execute replace(f,b,b||$a$,'r_sendback'$a$);

  f:=pg_get_functiondef('direct_store.exchange_scope(text)'::regprocedure);
  b:=$a$when 'record' then 'refund'$a$;
  if strpos(f,b)=0 then raise exception 'permission drift'; end if;
  execute replace(f,b,$a$when 'r_sendback' then 'ship' when 'r_sentback' then 'deliver' $a$||b);

  f:=pg_get_functiondef('direct_store.exchange_inquiry(text,text,text)'::regprocedure);
  b:='if purchase.order_status not in';
  if strpos(f,b)=0 then raise exception 'exchange drift'; end if;
  execute replace(f,b,'if direct_store.pending_sendback(purchase.id) is not null or purchase.order_status not in');

  f:=pg_get_functiondef('direct_store.withdraw_member(bigint,uuid,uuid)'::regprocedure);
  b:='or exists(select from public.refunds r where r.order_id=o.id';
  if strpos(f,b)=0 then raise exception 'withdrawal drift'; end if;
  execute replace(f,b,'or direct_store.pending_sendback(o.id) is not null '||b);
end $patch$;
