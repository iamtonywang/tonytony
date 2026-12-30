-- Only after the OTP deployment is active, tested, and previous deployment URLs are restricted.
revoke execute on function public.create_user_after_signup(uuid,text,text,text),public.update_member_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated,service_role;
-- Restore before rolling back the web app:
-- grant execute on function public.create_user_after_signup(uuid,text,text,text),public.update_member_profile_v1(bigint,uuid,uuid,text,text,text,text,text,text) to service_role;
