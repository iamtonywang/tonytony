set local lock_timeout='3s';
-- One private request per direct order. Keep exchange events in the existing
-- order ledger and reuse the corresponding action policy and staff grant.
create unique index exchange_step_once on direct_store.order_events(order_id,action)
 where action in ('x_collect','x_receive','x_inspect','x_ship','x_deliver','x_reject','x_sendback','x_sentback');
create unique index dispatch_including_exchange on direct_store.order_events(carrier,tracking)
 where action in ('ship','x_ship','x_sendback');
create function direct_store.exchange_scope(step text) returns text
language sql immutable security invoker set search_path='' as $$
 select case step when 'x_collect' then 'collect' when 'x_receive' then 'receive'
   when 'x_inspect' then 'inspect' when 'x_ship' then 'ship'
   when 'x_deliver' then 'deliver' when 'x_reject' then 'reject'
   when 'x_sendback' then 'ship' when 'x_sentback' then 'deliver'
   when 'record' then 'refund' else step end
$$;
revoke all on function direct_store.exchange_scope(text) from public,anon,authenticated,service_role;

do $install$
declare
 body text:=replace(pg_get_functiondef('direct_store.fulfillment(text,text,text,jsonb)'::regprocedure),chr(13),'');
 part record;
begin
 if strpos(body,'''exchangeReference''')=0 then raise exception 'missing private request support'; end if;
 for part in select * from (values
 ('  stage text;', '  stage text; exchange_step text;'),
 ($a$  select coalesce(array_agg(pol.action order by pol.action),'{}') into allowed
    from direct_store.operation_policy pol where pol.enabled and pol.action=any(options)
      and (not admin_view or exists(select from direct_store.operator_access g where g.admin_id=operator_id and g.action=pol.action));$a$,
 $b$  -- The existing order row lock serializes a return against the first exchange pickup.
  if exists(select from direct_store.exchange_requests where order_id=o.id) then
    select action into exchange_step from direct_store.order_events where order_id=o.id
      and action in ('x_collect','x_receive','x_inspect','x_ship','x_deliver','x_reject','x_sendback','x_sentback') order by seq desc limit 1;
    if exchange_step in ('x_collect','x_receive','x_inspect','x_ship','x_sendback') then
      options:='{}';
      if paid and refund.id is null and admin_view then
        options:=case exchange_step when 'x_collect' then array['x_receive','x_reject']
          when 'x_receive' then array['x_inspect','x_sendback']
          when 'x_inspect' then array['x_ship','x_sendback']
          when 'x_sendback' then array['x_sentback'] else array['x_deliver'] end;
        if 'x_sendback'=any(options) then
          perform 1 from direct_store.operator_access g join direct_store.operation_policy pol on pol.action=g.action
            where g.admin_id=operator_id and g.action='reject' and pol.enabled for share of g,pol;
          if not found then options:=array_remove(options,'x_sendback'); end if;
        end if;
      end if;
    elsif exchange_step is null and paid and refund.id is null and returning_goods and admin_view then
      options:=options||array['x_collect','x_reject'];
    end if;
  end if;
  select coalesce(array_agg(k order by k),'{}') into allowed
    from unnest(options) as actions(k) join direct_store.operation_policy pol
      on pol.action=direct_store.exchange_scope(k) and pol.enabled
    where not admin_view or exists(select from direct_store.operator_access g where g.admin_id=operator_id and g.action=pol.action);$b$),
 ($a$'ship'=any(allowed)$a$,$b$(allowed && array['ship','collect','x_collect','x_ship','x_sendback'])$b$),
 ($a$case p_action
    when 'cancel'$a$,$b$case p_action
    when 'x_sendback' then
      -- Return the original item, without changing sellable stock.
      if exists(select from direct_store.order_events where order_id=o.id and tracking=waybill) then return conflict; end if;
    when 'x_ship' then
      -- Returned goods are quarantined. Only dispatch of the replacement consumes stock.
      if exists(select from direct_store.order_events where order_id=o.id and tracking=waybill) then return conflict; end if;
      update direct_store.offers set available=available-item.quantity
        where product_id=item.product_id and available>=item.quantity;
      if not found then return conflict; end if;
      perform direct_store.link_movement(item.product_id,'x_ship',operator_id,memo,o.id);
    when 'x_deliver','x_sentback' then
      update public.orders set order_status='completed',completed_at=event_time,updated_at=event_time
        where id=o.id and order_status='shipped';
    when 'cancel'$b$)
 ) as fragments(needle,replacement) loop
  if length(body)-length(replace(body,part.needle,''))<>length(part.needle)
    then raise exception 'unexpected fulfillment definition near %',left(part.needle,45); end if;
  body:=replace(body,part.needle,part.replacement);
 end loop;
 if (length(body)-length(replace(body,$a$case when p_action='record' then 'refund' else p_action end$a$,'')))
      <>2*length($a$case when p_action='record' then 'refund' else p_action end$a$) then raise exception 'permission drift'; end if;
 body:=replace(body,$a$case when p_action='record' then 'refund' else p_action end$a$,'direct_store.exchange_scope(p_action)');
 if length(body)-length(replace(body,$a$p_action in ('ship','collect')$a$,''))<>3*length($a$p_action in ('ship','collect')$a$)
   then raise exception 'tracking drift'; end if;
 body:=replace(body,$a$p_action in ('ship','collect')$a$,$b$p_action in ('ship','collect','x_collect','x_ship','x_sendback')$b$);
 execute body;
end $install$;
