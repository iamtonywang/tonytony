-- Only encrypted one-use jobs cross this queue. No login identifiers or clear phone numbers.
create table direct_store.otp_delivery (
 id uuid primary key, capability_hash text not null, envelope text,
 created timestamptz not null default clock_timestamp(), claimed timestamptz, receipt text
);
alter table direct_store.otp_delivery enable row level security;
revoke all on direct_store.otp_delivery from public,anon,authenticated,service_role;

create function public.otp_publish_v1(job uuid, capability_hash text, envelope text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if capability_hash !~ '^[0-9a-f]{64}$' or length(envelope) not between 40 and 512 then return false; end if;
 insert into direct_store.otp_delivery(id,capability_hash,envelope) values(job,capability_hash,envelope);
 return true;
end $$;
create function public.otp_receipt_v1(job uuid)
returns text language sql security definer set search_path='' as $$
 select receipt from direct_store.otp_delivery where id=job
$$;

create function public.otp_pickup_v1(capability text, job uuid, result text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare digest text; item direct_store.otp_delivery%rowtype;
begin
 if capability is null or capability !~ '^[0-9a-f]{64}$' then return null; end if;
 digest:=encode(sha256(convert_to(capability,'UTF8')),'hex');
 if job is not null then
  if result is null or result !~ '^[a-f0-9]{64}$' then return null; end if;
  update direct_store.otp_delivery set receipt=result
   where id=job and capability_hash=digest and claimed is not null and receipt is null
    and created>clock_timestamp()-interval '20 seconds';
  return to_jsonb(found);
 end if;
 select * into item from direct_store.otp_delivery where claimed is null
  and capability_hash=digest and created>clock_timestamp()-interval '9 seconds'
  order by created limit 1 for update skip locked;
 if not found then return null; end if;
 update direct_store.otp_delivery set claimed=clock_timestamp(), envelope=null where id=item.id;
 return jsonb_build_object('id',item.id,'envelope',item.envelope);
end $$;
revoke all on function public.otp_publish_v1(uuid,text,text), public.otp_receipt_v1(uuid),public.otp_pickup_v1(text,uuid,text) from public,anon,authenticated;
grant execute on function public.otp_publish_v1(uuid,text,text), public.otp_receipt_v1(uuid) to service_role;
grant execute on function public.otp_pickup_v1(text,uuid,text) to anon;
select cron.schedule('expire-otp-delivery','*/5 * * * *',$job$
 delete from direct_store.otp_delivery where created<now()-interval '1 minute';
$job$);
