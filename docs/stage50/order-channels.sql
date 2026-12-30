-- After stage 34. Keep existing privileges, owner checks and all unrelated events.
set local lock_timeout='3s';
do $policy$
declare
  body text:=pg_get_functiondef('shop_alerts.capture()'::regprocedure);
  original constant text:='select n,s.member,0 from shop_alerts.settings s where s.email';
  revised constant text:=original || ' and k<>''order''';
begin
  if exists(select from shop_alerts.jobs j join shop_alerts.inbox i on i.id=j.notice
            where i.kind='order' and j.device=0 and j.status in ('pending','sending','failed')) then
    raise exception 'Review outstanding order emails before changing routing';
  end if;
  if position(revised in body)>0 then return; end if;
  if array_length(string_to_array(body,original),1) is distinct from 2
     or position(original || chr(10) in replace(body,chr(13),''))=0 then
    raise exception 'Unexpected capture definition';
  end if;
  execute replace(body,original,revised);
end $policy$;
