-- Q08 DB AUDIT ARTIFACT
-- PURPOSE: public.create_order_atomic normal-function existence/overload/definition
-- DEPENDENCY: none
-- ARTIFACT_FORMAT: FORMAT_B
-- STAGE: CANONICAL_ADOPTED_STATIC_VERIFIED_HARDENED_NOT_LIVE_EXECUTED
-- READ_ONLY: true
-- USER_SELECTED_PATH: docs/db-audit/queries/q08-create-order-atomic-function-definition.sql
-- PATH_SELECTION_SOURCE: EXISTING_Q07_FORMAT_B_AND_NUMBERED_AUDIT_PATH_CONVENTION
-- FUTURE_HARDENING_CHANGE_UNIT_COUNT: 0
-- LIVE_DB_EXECUTION_REQUIRES_SEPARATE_APPROVAL: true
-- BEGIN_Q08_SQL
SELECT
  COUNT(*)::int AS create_order_atomic_overload_count,
  COALESCE(
    json_agg(
      json_build_object(
        'function_oid', p.oid,
        'function_schema', pn.nspname,
        'function_name', p.proname,
        'function_identity_arguments', pg_catalog.pg_get_function_identity_arguments(p.oid),
        'function_identity', pg_catalog.format('%I.%I(%s)', pn.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid)),
        'function_result', pg_catalog.pg_get_function_result(p.oid),
        'language_name', l.lanname,
        'volatility_label', CASE p.provolatile WHEN 'i' THEN 'IMMUTABLE' WHEN 's' THEN 'STABLE' WHEN 'v' THEN 'VOLATILE' ELSE p.provolatile::text END,
        'security_mode', CASE p.prosecdef WHEN true THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END,
        'function_owner', r.rolname,
        'explicit_acl', p.proacl::text,
        'proconfig', p.proconfig,
        'function_definition', pg_catalog.pg_get_functiondef(p.oid)
      )
      ORDER BY p.oid
    ),
    '[]'::json
  ) AS create_order_atomic_overloads
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace pn ON pn.oid = p.pronamespace
JOIN pg_catalog.pg_language l ON l.oid = p.prolang
JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
WHERE pn.nspname = 'public'
  AND p.proname = 'create_order_atomic'
  AND p.prokind = 'f';
-- END_Q08_SQL
