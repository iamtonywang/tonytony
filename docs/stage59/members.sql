-- Match member_console_v1 search: include blocked members, exclude withdrawn ones.
-- Replace only the users summary and retain the existing owner checks and read audit.
do $members$
declare
  body text := pg_get_functiondef('direct_store.read_records(text,text,text,text)'::regprocedure);
  previous constant text := $before$if p_area='users' then
      select jsonb_build_object('total',count(*),'recent',count(*) filter(where created_at>=now()-interval '7 days'))
        into payload from public.users;$before$;
  revised constant text := replace(previous,'from public.users;', $after$from public.users where user_status<>'withdrawn';$after$);
begin
  body := replace(body,chr(13),'');
  if strpos(body,revised)>0 and strpos(body,previous)=0 then return; end if;
  if array_length(string_to_array(body,previous),1) is distinct from 2 or strpos(body,revised)>0 then
    raise exception 'Unexpected member summary definition';
  end if;
  execute replace(body,previous,revised);
end $members$;
