begin read only;
select now() as checked_at, (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select started_at,finished_at,cron_agent,state,claimed,completed,queued,due,enabled,erased,review,batch_failed from privacy_ops.runs order by started_at desc limit 5)x) runs,(select count(*) from direct_store.withdraw_cleanup) as pending,(select count(*) from privacy_ops.expiry where status='review') as review;
commit;
