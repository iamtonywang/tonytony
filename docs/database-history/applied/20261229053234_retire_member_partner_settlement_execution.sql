-- Only the authenticated role on these six historical settlement routines.
DO $acl$
DECLARE
  f record;
  before_change boolean;
  should_allow boolean;
  expected_acl text;
  fn oid;
BEGIN
  IF (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN
    ('approve_partner_settlement_request','reject_partner_settlement_request','mark_partner_settlement_request_paid')) <> 6 THEN
    RAISE EXCEPTION 'unexpected overloads';
  END IF;
  FOREACH before_change IN ARRAY ARRAY[true,false] LOOP
    should_allow := before_change;
    FOR f IN SELECT * FROM (VALUES
      ('public.approve_partner_settlement_request(bigint,bigint,text)','63dd2b7dd3ccbc1f507b546dbab5a838',false),
      ('public.approve_partner_settlement_request(bigint,text)','6ff460829ca10fe8f56f087fbbb5ed9b',true),
      ('public.mark_partner_settlement_request_paid(bigint,bigint)','68ee67136c9b4bcb410ebe28e8d1765b',false),
      ('public.mark_partner_settlement_request_paid(bigint,text)','0183d835483d53713c72746468872a10',true),
      ('public.reject_partner_settlement_request(bigint,bigint,text)','f2aa8c423298d35d24ff2a8c128ac6f6',false),
      ('public.reject_partner_settlement_request(bigint,text)','1b427eefdab982115841e01b112b4ad9',true)
    ) AS checks(signature, fingerprint, service_allowed) LOOP
      fn := to_regprocedure(f.signature);
      expected_acl := '{postgres=X/postgres'
        || CASE WHEN f.service_allowed THEN ',service_role=X/postgres' ELSE '' END
        || CASE WHEN should_allow THEN ',authenticated=X/postgres' ELSE '' END || '}';
      IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=fn AND proowner='postgres'::regrole AND prosecdef
        AND md5(prosrc)=f.fingerprint AND proacl::text=expected_acl
        AND has_function_privilege('authenticated',fn,'EXECUTE')=should_allow
        AND NOT has_function_privilege('anon',fn,'EXECUTE')
        AND has_function_privilege('service_role',fn,'EXECUTE')=f.service_allowed
        AND has_function_privilege('postgres',fn,'EXECUTE')) THEN
        RAISE EXCEPTION 'ACL or definition drift %', f.signature;
      END IF;
    END LOOP;
    IF before_change THEN
      REVOKE EXECUTE ON FUNCTION
        public.approve_partner_settlement_request(bigint,bigint,text),
        public.approve_partner_settlement_request(bigint,text),
        public.mark_partner_settlement_request_paid(bigint,bigint),
        public.mark_partner_settlement_request_paid(bigint,text),
        public.reject_partner_settlement_request(bigint,bigint,text),
        public.reject_partner_settlement_request(bigint,text)
      FROM authenticated;
    END IF;
  END LOOP;
END
$acl$;
