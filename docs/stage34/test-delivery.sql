-- Self-test only. Keep normal delivery opt-in and the existing owner and cooldown checks.
set local lock_timeout='3s';
do $migration$
declare
  admin_sql text:=pg_get_functiondef('shop_alerts.manage(bigint,text,jsonb)'::regprocedure);
  worker_sql text:=pg_get_functiondef('shop_alerts.work(text,jsonb)'::regprocedure);
begin
  if strpos(admin_sql,$a$ or (channel_name='email' and not cfg.email)$a$)=0
     or strpos(worker_sql,'when j.device=0 then not s.email else')=0
     or strpos(worker_sql,'(j.device=0 and s.email)')=0 then
    raise exception 'Stage 33 function mismatch';
  end if;
  admin_sql:=replace(admin_sql,$a$ or (channel_name='email' and not cfg.email)$a$,'');
  admin_sql:=replace(admin_sql,'(not wants_email and device=0)',
                     $a$(p_data ? 'email' and not wants_email and device=0)$a$);
  worker_sql:=replace(worker_sql,'when j.device=0 then not s.email else',
                      $a$when j.device=0 then not s.email and i.kind<>'test' else$a$);
  worker_sql:=replace(worker_sql,'(j.device=0 and s.email)',
                      $a$(j.device=0 and (s.email or i.kind='test'))$a$);
  execute admin_sql;
  execute worker_sql;
end
$migration$;
