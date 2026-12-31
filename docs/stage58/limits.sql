-- Switch only when the relay supports the same rolling 24-hour limits.
do $patch$
declare f text:=pg_get_functiondef('public.mobile_gate_v1'::regproc);
begin
 if strpos(f,'mobile_challenge)>=10')=0 or strpos(f,'where not profile)>=8')=0 then raise exception 'unexpected OTP gate';end if;
 execute replace(replace(f,'mobile_challenge)>=10','mobile_challenge)>=50'),'where not profile)>=8','where not profile)>=45');
end $patch$;
