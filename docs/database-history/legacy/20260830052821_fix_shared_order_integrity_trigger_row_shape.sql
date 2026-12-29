CREATE OR REPLACE FUNCTION public.trg_validate_orders_payments_integrity()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
CALLED ON NULL INPUT
SECURITY INVOKER
PARALLEL UNSAFE
COST 100
AS $function$
DECLARE
  v_order_ids bigint[];
  v_order_id bigint;
  v_order_status public.order_status;
  v_order_payment_status public.payment_status;
  v_has_success_payment boolean;
  v_has_refunded_payment boolean;
BEGIN
  IF TG_TABLE_SCHEMA IS NULL
     OR TG_TABLE_SCHEMA <> 'public' THEN
    RAISE EXCEPTION
      'unsupported trigger source schema/table/operation: %.%.% (%)',
      TG_TABLE_SCHEMA,
      TG_TABLE_NAME,
      TG_OP,
      TG_NAME;
  END IF;

  IF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'INSERT' THEN
      v_order_ids := ARRAY[NEW.id]::bigint[];
    ELSIF TG_OP = 'UPDATE' THEN
      v_order_ids := ARRAY[OLD.id, NEW.id]::bigint[];
    ELSE
      RAISE EXCEPTION
        'unsupported trigger source schema/table/operation: %.%.% (%)',
        TG_TABLE_SCHEMA,
        TG_TABLE_NAME,
        TG_OP,
        TG_NAME;
    END IF;
  ELSIF TG_TABLE_NAME = 'payments' THEN
    IF TG_OP = 'INSERT' THEN
      v_order_ids := ARRAY[NEW.order_id]::bigint[];
    ELSIF TG_OP = 'UPDATE' THEN
      v_order_ids := ARRAY[OLD.order_id, NEW.order_id]::bigint[];
    ELSIF TG_OP = 'DELETE' THEN
      v_order_ids := ARRAY[OLD.order_id]::bigint[];
    ELSE
      RAISE EXCEPTION
        'unsupported trigger source schema/table/operation: %.%.% (%)',
        TG_TABLE_SCHEMA,
        TG_TABLE_NAME,
        TG_OP,
        TG_NAME;
    END IF;
  ELSE
    RAISE EXCEPTION
      'unsupported trigger source schema/table/operation: %.%.% (%)',
      TG_TABLE_SCHEMA,
      TG_TABLE_NAME,
      TG_OP,
      TG_NAME;
  END IF;

  SELECT coalesce(
    array_agg(DISTINCT candidate ORDER BY candidate),
    ARRAY[]::bigint[]
  )
  INTO v_order_ids
  FROM unnest(v_order_ids) AS u(candidate)
  WHERE candidate IS NOT NULL;

  FOREACH v_order_id IN ARRAY v_order_ids
  LOOP
    SELECT
      o.order_status,
      o.payment_status
    INTO
      v_order_status,
      v_order_payment_status
    FROM public.orders o
    WHERE o.id = v_order_id;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.payments p
      WHERE p.order_id = v_order_id
        AND p.payment_status = 'success'::public.payment_status
    )
    INTO v_has_success_payment;

    SELECT EXISTS (
      SELECT 1
      FROM public.payments p
      WHERE p.order_id = v_order_id
        AND p.payment_status = 'refunded'::public.payment_status
    )
    INTO v_has_refunded_payment;

    IF v_order_status IN (
         'paid'::public.order_status,
         'preparing'::public.order_status,
         'shipped'::public.order_status,
         'completed'::public.order_status
       )
       AND NOT v_has_success_payment THEN
      RAISE EXCEPTION
        'order_id % with order_status % requires at least one success payment row',
        v_order_id,
        v_order_status;
    END IF;

    IF v_order_status = 'refunded'::public.order_status
       AND NOT v_has_refunded_payment THEN
      RAISE EXCEPTION
        'order_id % with refunded status requires refunded payment row',
        v_order_id;
    END IF;

    IF v_order_payment_status = 'success'::public.payment_status
       AND NOT v_has_success_payment THEN
      RAISE EXCEPTION
        'orders.payment_status=success but no success payment row exists for order_id %',
        v_order_id;
    END IF;

    IF v_order_payment_status = 'refunded'::public.payment_status
       AND NOT v_has_refunded_payment THEN
      RAISE EXCEPTION
        'orders.payment_status=refunded but no refunded payment row exists for order_id %',
        v_order_id;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_validate_orders_refunds_integrity()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
CALLED ON NULL INPUT
SECURITY INVOKER
PARALLEL UNSAFE
COST 100
AS $function$
DECLARE
  v_order_ids bigint[];
  v_order_id bigint;
  v_order_status public.order_status;
  v_order_payment_status public.payment_status;
  v_has_refunded_payment boolean;
  v_has_completed_refund boolean;
  v_has_conflicting_refund boolean;
BEGIN
  IF TG_TABLE_SCHEMA IS NULL
     OR TG_TABLE_SCHEMA <> 'public' THEN
    RAISE EXCEPTION
      'unsupported trigger source schema/table/operation: %.%.% (%)',
      TG_TABLE_SCHEMA,
      TG_TABLE_NAME,
      TG_OP,
      TG_NAME;
  END IF;

  IF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'INSERT' THEN
      v_order_ids := ARRAY[NEW.id]::bigint[];
    ELSIF TG_OP = 'UPDATE' THEN
      v_order_ids := ARRAY[OLD.id, NEW.id]::bigint[];
    ELSE
      RAISE EXCEPTION
        'unsupported trigger source schema/table/operation: %.%.% (%)',
        TG_TABLE_SCHEMA,
        TG_TABLE_NAME,
        TG_OP,
        TG_NAME;
    END IF;
  ELSIF TG_TABLE_NAME = 'payments' THEN
    IF TG_OP = 'INSERT' THEN
      v_order_ids := ARRAY[NEW.order_id]::bigint[];
    ELSIF TG_OP = 'UPDATE' THEN
      v_order_ids := ARRAY[OLD.order_id, NEW.order_id]::bigint[];
    ELSIF TG_OP = 'DELETE' THEN
      v_order_ids := ARRAY[OLD.order_id]::bigint[];
    ELSE
      RAISE EXCEPTION
        'unsupported trigger source schema/table/operation: %.%.% (%)',
        TG_TABLE_SCHEMA,
        TG_TABLE_NAME,
        TG_OP,
        TG_NAME;
    END IF;
  ELSIF TG_TABLE_NAME = 'refunds' THEN
    IF TG_OP = 'INSERT' THEN
      v_order_ids := ARRAY[NEW.order_id]::bigint[];
    ELSIF TG_OP = 'UPDATE' THEN
      v_order_ids := ARRAY[OLD.order_id, NEW.order_id]::bigint[];
    ELSIF TG_OP = 'DELETE' THEN
      v_order_ids := ARRAY[OLD.order_id]::bigint[];
    ELSE
      RAISE EXCEPTION
        'unsupported trigger source schema/table/operation: %.%.% (%)',
        TG_TABLE_SCHEMA,
        TG_TABLE_NAME,
        TG_OP,
        TG_NAME;
    END IF;
  ELSE
    RAISE EXCEPTION
      'unsupported trigger source schema/table/operation: %.%.% (%)',
      TG_TABLE_SCHEMA,
      TG_TABLE_NAME,
      TG_OP,
      TG_NAME;
  END IF;

  SELECT coalesce(
    array_agg(DISTINCT candidate ORDER BY candidate),
    ARRAY[]::bigint[]
  )
  INTO v_order_ids
  FROM unnest(v_order_ids) AS u(candidate)
  WHERE candidate IS NOT NULL;

  FOREACH v_order_id IN ARRAY v_order_ids
  LOOP
    SELECT
      o.order_status,
      o.payment_status
    INTO
      v_order_status,
      v_order_payment_status
    FROM public.orders o
    WHERE o.id = v_order_id;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.payments p
      WHERE p.order_id = v_order_id
        AND p.payment_status = 'refunded'::public.payment_status
    )
    INTO v_has_refunded_payment;

    SELECT EXISTS (
      SELECT 1
      FROM public.refunds r
      WHERE r.order_id = v_order_id
        AND r.refund_status = 'completed'::public.refund_status
    )
    INTO v_has_completed_refund;

    SELECT EXISTS (
      SELECT 1
      FROM public.refunds r
      WHERE r.order_id = v_order_id
        AND r.refund_status IN (
          'requested'::public.refund_status,
          'approved'::public.refund_status
        )
    )
    INTO v_has_conflicting_refund;

    IF v_order_status = 'refunded'::public.order_status
       AND NOT v_has_refunded_payment THEN
      RAISE EXCEPTION 'refunded order requires refunded payment';
    END IF;

    IF (
         v_order_status = 'refunded'::public.order_status
         OR v_order_payment_status = 'refunded'::public.payment_status
       )
       AND NOT v_has_completed_refund THEN
      RAISE EXCEPTION 'refunded order requires completed refund';
    END IF;

    IF v_has_completed_refund
       AND v_has_conflicting_refund THEN
      RAISE EXCEPTION
        'completed refund cannot coexist with requested/approved';
    END IF;
  END LOOP;

  RETURN NULL;
END;
$function$;
