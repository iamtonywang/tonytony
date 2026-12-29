-- KRW only. A statement may contain several approvals and full cancellations.
-- No default assignment. Statements and bank evidence are independent records.
set local lock_timeout='3s';
-- Hints are not financial evidence. A verified read can supersede a hint, never a newer check.
create table direct_store.pg_checks (
 order_id bigint primary key references public.orders(id),
 hint text,
 observed text,
 checked_at timestamptz,
 reserved_at timestamptz,
 ticket uuid
);
alter table direct_store.pg_checks enable row level security;
revoke all on direct_store.pg_checks from public,anon,authenticated,service_role;

create function direct_store.flag_check(p_order text,p_key text,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_status is null or p_status not in ('CANCELED','PARTIAL_CANCELED','DONE') then return false; end if;
 insert into direct_store.pg_checks(order_id,hint)
 select o.id,p_status from public.orders o join direct_store.receipts r on r.order_id=o.id
 where o.order_number=p_order and (r.payment_key=p_key or r.payment_key is null)
   and (p_status='PARTIAL_CANCELED' or (p_status='DONE' and o.payment_status='pending')
     or (p_status='CANCELED' and o.payment_status<>'refunded'))
 on conflict(order_id) do update set hint=excluded.hint,ticket=null,reserved_at=null
 where direct_store.pg_checks.hint is distinct from excluded.hint;
 return true;
end $$;
create function public.flag_payment_check_v1(p_order text,p_key text,p_status text)
returns boolean language sql security invoker set search_path='' as $$
 select direct_store.flag_check(p_order,p_key,p_status)
$$;
create function direct_store.check_pg(p_ticket uuid,p_result text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare batch jsonb;
begin
 if p_ticket is not null then
   if p_result is null or p_result not in ('DONE','CANCELED','PARTIAL_CANCELED','EXPIRED','ABORTED','UNKNOWN','INVALID') then
     return 'false'; end if;
   update direct_store.pg_checks set checked_at=clock_timestamp(),ticket=null,
     hint=case when p_result in ('UNKNOWN','INVALID') then hint end,
     observed=case when p_result='UNKNOWN' and observed in ('CANCELED','PARTIAL_CANCELED') then observed else p_result end
     where ticket=p_ticket;
   return to_jsonb(found);
 end if;
 with candidates as (
   select o.id from public.orders o join direct_store.receipts r on r.order_id=o.id
     left join direct_store.pg_checks c on c.order_id=o.id
    where (o.payment_status='success' or (o.payment_status='pending' and r.payment_key is null)
      or (o.payment_status='refunded' and c.observed is distinct from 'CANCELED')
      or c.hint is not null)
      and (c.reserved_at is null or c.reserved_at<now()-interval '2 minutes')
    order by c.reserved_at nulls first,(c.hint is not null) desc,o.id limit 8 for update of o skip locked
 ), reserved as (
   insert into direct_store.pg_checks(order_id,reserved_at,ticket)
   select id,clock_timestamp(),gen_random_uuid() from candidates
   on conflict(order_id) do update set reserved_at=excluded.reserved_at,ticket=excluded.ticket
   returning order_id,ticket
 )
 select coalesce(jsonb_agg(jsonb_build_object('ticket',c.ticket,'orderId',o.order_number,
   'paymentKey',r.payment_key,'amount',o.final_amount)),'[]') into batch
 from reserved c join public.orders o on o.id=c.order_id join direct_store.receipts r on r.order_id=o.id;
 return batch;
end $$;
create function public.check_pg_v1(p_ticket uuid,p_result text)
returns jsonb language sql security invoker set search_path='' as $$
 select direct_store.check_pg(p_ticket,p_result)
$$;
revoke all on function public.flag_payment_check_v1(text,text,text),direct_store.flag_check(text,text,text),
 public.check_pg_v1(uuid,text),direct_store.check_pg(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.flag_payment_check_v1(text,text,text),direct_store.flag_check(text,text,text),
 public.check_pg_v1(uuid,text),direct_store.check_pg(uuid,text) to service_role;
create table direct_store.cash_access (
 admin_id bigint primary key references public.admins(id)
);
create table direct_store.cash_batches (
 ref text primary key,
 expected bigint not null,
 actor bigint not null references public.admins(id),
 recorded timestamptz not null default clock_timestamp()
);
create table direct_store.cash_lines (
 batch text not null references direct_store.cash_batches(ref),
 payment_id bigint not null references public.payments(id),
 kind text not null check(kind in ('sale','refund')),
 gross bigint not null, fee bigint not null,
 primary key(payment_id,kind)
);
create table direct_store.cash_bank (
 reference text primary key,
 batch text unique not null references direct_store.cash_batches(ref),
 received bigint not null,
 actor bigint not null references public.admins(id),
 recorded timestamptz not null default clock_timestamp()
);
create table direct_store.cash_audit (
 id bigint generated always as identity primary key,
 actor bigint not null references public.admins(id),
 operation text not null, result text not null, evidence jsonb not null,
 recorded timestamptz not null default clock_timestamp()
);
alter table direct_store.cash_access enable row level security;
alter table direct_store.cash_batches enable row level security;
alter table direct_store.cash_lines enable row level security;
alter table direct_store.cash_bank enable row level security;
alter table direct_store.cash_audit enable row level security;
revoke all on direct_store.cash_access,direct_store.cash_batches,direct_store.cash_lines,
 direct_store.cash_bank,direct_store.cash_audit from public,anon,authenticated,service_role;

create function direct_store.company_cash(p_actor text,p_body jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 staff bigint;
 op text:=p_body->>'operation';
 ref_no text:=p_body->>'batch';
 ref_pattern constant text:='^[A-Za-z0-9_-]{1,64}$';
 money_pattern constant text:='^-?(0|[1-9][0-9]{0,12})$';
 item jsonb;
 pid bigint;
 verdict text:='ok';
 payload jsonb;
 pg integer;
begin
 select a.id into staff from public.users u join public.admins a on u.id=a.user_id
 join direct_store.cash_access g on g.admin_id=a.id
 where u.id::text=p_actor and u.user_status='active' and a.admin_status='active'
 and a.admin_role in ('super_admin','operator') for share of u,a,g;
 if not found then return '{"state":"denied"}'; end if;
 if op='access' then return '{"state":"ok"}'; end if;
 if op='list' then
   if coalesce(p_body->>'page','') !~ '^[0-9]{1,6}$' then return '{"state":"invalid"}'; end if;
   pg:=(p_body->>'page')::integer;
   with batches as (
     select b.ref,b.expected,b.recorded,k.reference,k.received
     from direct_store.cash_batches b left join direct_store.cash_bank k on k.batch=b.ref
     order by b.recorded desc,b.ref limit 20 offset pg*20
   ), totals as (
     select b.*,s.gross,s.fee,s.lines from batches b cross join lateral (
       select sum(l.gross) gross,sum(l.fee) fee,
         jsonb_agg(jsonb_build_object('order',o.order_number,'gross',l.gross,'fee',l.fee) order by o.id,l.kind) lines
       from direct_store.cash_lines l join public.payments p on p.id=l.payment_id
       join public.orders o on o.id=p.order_id where l.batch=b.ref
     ) s
   ), missing as (
     select o.order_number as "order",x.kind,x.amount from direct_store.receipts r
     join public.orders o on o.id=r.order_id join public.payments p on p.id=r.payment_id and p.order_id=o.id
     cross join lateral (values ('sale',p.approved_amount),('refund',-p.approved_amount)) x(kind,amount)
     where p.payment_status in ('success','refunded') and (x.kind='sale' or p.payment_status='refunded')
       and not exists(select from direct_store.cash_lines l where l.payment_id=p.id and l.kind=x.kind)
     order by o.id,x.kind limit 20 offset pg*20
   )
   select jsonb_build_object('batches',coalesce((select jsonb_agg(to_jsonb(t)||
     jsonb_build_object('net',gross-fee,'statementGap',expected-(gross-fee),'bankGap',received-expected,
       'status',case when expected<>gross-fee or received<>expected then 'difference'
                     when received is null then 'waiting' else 'matched' end)
     order by recorded desc,ref) from totals t),'[]'),
     'missing',coalesce((select jsonb_agg(m) from missing m),'[]'),
     'alerts',coalesce((select jsonb_agg(a) from (
       select o.order_number as "order",o.payment_status as local,c.hint,c.observed,c.checked_at,
         r.payment_key is null as unclaimed from public.orders o
         join direct_store.receipts r on r.order_id=o.id left join direct_store.pg_checks c on c.order_id=o.id
       where o.payment_status='pending' or c.hint in ('CANCELED','PARTIAL_CANCELED')
         or (c.observed is not null and not (
            (c.observed='DONE' and o.payment_status='success') or
            (c.observed='CANCELED' and o.payment_status='refunded') or
            (c.observed in ('EXPIRED','ABORTED') and o.payment_status in ('failed','cancelled'))))
       order by (c.hint is not null) desc,o.id limit 20 offset pg*20
     ) a),'[]'),
     'issues',coalesce((select jsonb_agg(i) from (select recorded,result,evidence->>'batch' batch,
       evidence->>'reference' reference,operation,(evidence->>'amount')::bigint amount,
       evidence->'lines' as lines from direct_store.cash_audit where result<>'ok'
       order by id desc limit 20 offset pg*20) i),'[]')) into payload;
 elsif op in ('statement','bank') then
   if coalesce(ref_no,'') !~ ref_pattern or coalesce(p_body->>'amount','') !~ money_pattern
     then return '{"state":"invalid"}'; end if;
   begin
     if op='statement' then
       if jsonb_typeof(p_body->'lines') is distinct from 'array' then return '{"state":"invalid"}'; end if;
       if jsonb_array_length(p_body->'lines') not between 1 and 500 then return '{"state":"invalid"}'; end if;
       insert into direct_store.cash_batches(ref,expected,actor) values(ref_no,(p_body->>'amount')::bigint,staff);
       for item in select value from jsonb_array_elements(p_body->'lines') order by value->>'order',value->>'gross' loop
         if coalesce(item->>'order','') !~ ref_pattern or coalesce(item->>'gross','') !~ money_pattern
           or coalesce(item->>'fee','') !~ money_pattern then raise exception using errcode='P1501'; end if;
         if abs((item->>'fee')::bigint)>abs((item->>'gross')::bigint)
           or (item->>'gross')::bigint * sign((item->>'fee')::numeric)<0 then
           raise exception using errcode='P1502';
         end if;
         select p.id into pid from public.orders o join direct_store.receipts r on r.order_id=o.id
           join public.payments p on p.id=r.payment_id and p.order_id=o.id
           where o.order_number=item->>'order' and o.currency='KRW'
             and p.payment_provider='tosspayments' and p.transaction_id=r.payment_key
             and p.approved_amount=o.final_amount and p.approved_amount=abs((item->>'gross')::bigint)
             and p.approved_amount>0 and p.payment_status=o.payment_status
             and p.payment_status in ('success','refunded')
             and ((item->>'gross')::bigint>0 or (p.payment_status='refunded' and exists(
               select from public.refunds f where f.order_id=o.id and f.refund_status='completed'
                 and f.refund_amount=p.approved_amount))) for share of p,o;
         if not found then raise exception using errcode='P1502'; end if;
         insert into direct_store.cash_lines values(ref_no,pid,
           case when (item->>'gross')::bigint>0 then 'sale' else 'refund' end,
           (item->>'gross')::bigint,(item->>'fee')::bigint);
       end loop;
     else
       if coalesce(p_body->>'reference','') !~ ref_pattern then return '{"state":"invalid"}'; end if;
       insert into direct_store.cash_bank(reference,batch,received,actor)
         values(p_body->>'reference',ref_no,(p_body->>'amount')::bigint,staff);
     end if;
   exception when unique_violation then verdict:='duplicate';
     when foreign_key_violation then verdict:='missing';
     when sqlstate 'P1502' then verdict:='mismatch';
     when sqlstate 'P1501' then return '{"state":"invalid"}';
   end;
 else return '{"state":"invalid"}';
 end if;
 insert into direct_store.cash_audit(actor,operation,result,evidence) values(staff,op,verdict,p_body);
 return jsonb_build_object('state',verdict,'data',payload);
end $$;
create function public.company_cash_v1(p_actor text,p_body jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select direct_store.company_cash(p_actor,p_body)
$$;
revoke all on function public.company_cash_v1(text,jsonb),direct_store.company_cash(text,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.company_cash_v1(text,jsonb),direct_store.company_cash(text,jsonb) to service_role;
