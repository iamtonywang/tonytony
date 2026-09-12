-- Q07 DB AUDIT ARTIFACT
-- PURPOSE: orders/payments/refunds integrity trigger linkage metadata
-- DEPENDENCY: Q06
-- ARTIFACT_FORMAT: FORMAT_B
-- STAGE: HARDENED_STATIC_VERIFIED_NOT_LIVE_EXECUTED
-- READ_ONLY: true
-- USER_SELECTED_PATH: docs/db-audit/queries/q07-orders-payments-refunds-trigger-linkage.sql
-- PATH_SELECTION_SOURCE: EXPLICIT_USER_ARCHITECTURAL_DECISION
-- FUTURE_HARDENING_CHANGE_UNIT_COUNT: 0
-- LIVE_DB_EXECUTION_REQUIRES_SEPARATE_APPROVAL: true
-- BEGIN_Q07_SQL
SELECT
  n.nspname AS table_schema,
  c.relname AS table_name,
  t.oid AS trigger_oid,
  t.tgname AS trigger_name,
  CASE t.tgenabled
    WHEN 'O' THEN 'origin'
    WHEN 'D' THEN 'disabled'
    WHEN 'R' THEN 'replica'
    WHEN 'A' THEN 'always'
    ELSE t.tgenabled::text
  END AS enabled_label,
  (t.tgtype & 2) = 2 AS is_before,
  (t.tgtype & 1) = 1 AS is_for_each_row,
  (t.tgtype & 4) = 4 AS fires_on_insert,
  (t.tgtype & 16) = 16 AS fires_on_update,
  (t.tgtype & 8) = 8 AS fires_on_delete,
  (t.tgtype & 32) = 32 AS fires_on_truncate,
  t.tgdeferrable AS is_deferrable,
  t.tginitdeferred AS initially_deferred,
  pn.nspname AS function_schema,
  p.oid AS function_oid,
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS function_identity_arguments,
  pg_catalog.format(
    '%I.%I(%s)',
    pn.nspname,
    p.proname,
    pg_catalog.pg_get_function_identity_arguments(p.oid)
  ) AS function_identity
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
JOIN pg_catalog.pg_namespace pn ON pn.oid = p.pronamespace
WHERE NOT t.tgisinternal
  AND n.nspname = 'public'
  AND c.relname IN ('orders', 'payments', 'refunds')
  AND (
    t.tgname ILIKE '%orders#_payments#_integrity%' ESCAPE '#'
    OR t.tgname ILIKE '%orders#_refunds#_integrity%' ESCAPE '#'
    OR p.proname IN (
      'validate_orders_payments_integrity',
      'trg_validate_orders_payments_integrity',
      'validate_orders_refunds_integrity',
      'trg_validate_orders_refunds_integrity'
    )
  )
ORDER BY c.relname, t.tgname, function_identity;
-- END_Q07_SQL
