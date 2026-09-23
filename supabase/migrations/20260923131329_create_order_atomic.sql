BEGIN;

ALTER TABLE public.orders
  ADD COLUMN idempotency_key text,
  ADD COLUMN request_hash text;

ALTER TABLE public.orders
  ADD CONSTRAINT chk_orders_idempotency_key_normalized
  CHECK (
    idempotency_key IS NULL
    OR (
      idempotency_key = pg_catalog.btrim(idempotency_key)
      AND pg_catalog.char_length(idempotency_key) BETWEEN 1 AND 128
    )
  );

ALTER TABLE public.orders
  ADD CONSTRAINT chk_orders_request_hash_sha256
  CHECK (
    request_hash IS NULL
    OR request_hash ~ '^[0-9a-f]{64}$'
  );

ALTER TABLE public.orders
  ADD CONSTRAINT chk_orders_idempotency_pair
  CHECK (
    (idempotency_key IS NULL) = (request_hash IS NULL)
  );

CREATE UNIQUE INDEX uq_orders_user_id_idempotency_key
ON public.orders (user_id, idempotency_key)
WHERE idempotency_key IS NOT NULL;

CREATE FUNCTION public.create_order_atomic(
  p_idempotency_key text,
  p_slug text,
  p_quantity integer,
  p_buyer_name text,
  p_buyer_phone text,
  p_buyer_email text,
  p_receiver_name text,
  p_receiver_phone text,
  p_receiver_email text,
  p_zipcode text,
  p_address1 text,
  p_address2 text,
  p_payment_method text,
  p_point_used_amount numeric,
  p_agree_to_terms boolean
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
PARALLEL UNSAFE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  v_idempotency_key text;
  v_slug text;
  v_quantity integer;
  v_buyer_name text;
  v_buyer_phone text;
  v_buyer_email text;
  v_receiver_name text;
  v_receiver_phone text;
  v_receiver_email text;
  v_zipcode text;
  v_address1 text;
  v_address2 text;
  v_payment_method text;
  v_point_used_amount numeric;
  v_agree_to_terms boolean;
  v_auth_user_id uuid;
  v_user_id bigint;
  v_user_login_id text;
  v_canonical_request_jsonb jsonb;
  v_request_hash text;
  v_existing_order_id bigint;
  v_existing_order_number text;
  v_existing_request_hash text;
  v_payment_id bigint;
  v_product_id bigint;
  v_product_slug text;
  v_product_name text;
  v_price_effective_at timestamptz;
  v_unit_price numeric(12,2);
  v_currency text;
  v_line_total_amount numeric(12,2);
  v_order_id bigint;
  v_order_number text;
  v_order_number_candidate text;
  v_order_inserted boolean;
BEGIN
  v_idempotency_key := pg_catalog.btrim(p_idempotency_key);
  v_slug := pg_catalog.btrim(p_slug);
  v_quantity := p_quantity;
  v_buyer_name := pg_catalog.btrim(p_buyer_name);
  v_buyer_phone := pg_catalog.btrim(p_buyer_phone);
  v_buyer_email := NULLIF(pg_catalog.lower(pg_catalog.btrim(p_buyer_email)), '');
  v_receiver_name := pg_catalog.btrim(p_receiver_name);
  v_receiver_phone := pg_catalog.btrim(p_receiver_phone);
  v_receiver_email := pg_catalog.lower(pg_catalog.btrim(p_receiver_email));
  v_zipcode := pg_catalog.btrim(p_zipcode);
  v_address1 := pg_catalog.btrim(p_address1);
  v_address2 := NULLIF(pg_catalog.btrim(p_address2), '');
  v_payment_method := pg_catalog.btrim(p_payment_method);
  v_point_used_amount := COALESCE(p_point_used_amount, 0::numeric);
  v_agree_to_terms := p_agree_to_terms;

  IF v_idempotency_key IS NULL
     OR pg_catalog.char_length(v_idempotency_key) < 1
     OR pg_catalog.char_length(v_idempotency_key) > 128 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_IDEMPOTENCY_KEY';
  END IF;

  IF v_quantity IS NULL OR v_quantity < 1 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_QUANTITY';
  END IF;

  IF v_agree_to_terms IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'TERMS_AGREEMENT_REQUIRED';
  END IF;

  IF v_slug IS NULL OR v_slug = ''
     OR v_buyer_name IS NULL OR v_buyer_name = ''
     OR v_buyer_phone IS NULL OR v_buyer_phone = ''
     OR v_receiver_name IS NULL OR v_receiver_name = ''
     OR v_receiver_phone IS NULL OR v_receiver_phone = ''
     OR v_receiver_email IS NULL OR v_receiver_email = ''
     OR v_zipcode IS NULL OR v_zipcode = ''
     OR v_address1 IS NULL OR v_address1 = ''
     OR v_payment_method IS NULL OR v_payment_method = '' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'REQUIRED_ORDER_FIELD_MISSING';
  END IF;

  IF v_point_used_amount <> 0::numeric THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'POINT_PAYMENT_NOT_SUPPORTED';
  END IF;

  v_point_used_amount := 0::numeric;
  v_agree_to_terms := TRUE;

  v_auth_user_id := auth.uid();
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'AUTHENTICATION_REQUIRED';
  END IF;

  SELECT u.id, u.login_id
    INTO v_user_id, v_user_login_id
  FROM public.users u
  WHERE u.auth_user_id = v_auth_user_id
    AND u.user_status = 'active'::public.user_status
  LIMIT 1;

  IF v_user_id IS NULL OR v_user_login_id IS NULL OR pg_catalog.btrim(v_user_login_id) = '' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'USER_NOT_FOUND_OR_INACTIVE';
  END IF;

  v_canonical_request_jsonb := pg_catalog.jsonb_build_object(
    'version', 'q08-create-order-v1',
    'user_id', v_user_id,
    'slug', v_slug,
    'quantity', v_quantity,
    'buyer_name', v_buyer_name,
    'buyer_phone', v_buyer_phone,
    'buyer_email', v_buyer_email,
    'receiver_name', v_receiver_name,
    'receiver_phone', v_receiver_phone,
    'receiver_email', v_receiver_email,
    'zipcode', v_zipcode,
    'address1', v_address1,
    'address2', v_address2,
    'payment_method', v_payment_method,
    'point_used_amount', v_point_used_amount,
    'agree_to_terms', v_agree_to_terms
  );

  v_request_hash := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(
        v_canonical_request_jsonb::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  SELECT o.id, o.order_number, o.request_hash
    INTO v_existing_order_id, v_existing_order_number, v_existing_request_hash
  FROM public.orders o
  WHERE o.user_id = v_user_id
    AND o.idempotency_key = v_idempotency_key
  LIMIT 1;

  IF v_existing_order_id IS NOT NULL THEN
    IF v_existing_request_hash IS DISTINCT FROM v_request_hash THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST';
    END IF;

    SELECT p.id
      INTO v_payment_id
    FROM public.payments p
    WHERE p.order_id = v_existing_order_id
    ORDER BY p.id ASC
    LIMIT 1;

    IF v_payment_id IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'IDEMPOTENT_ORDER_PAYMENT_MISSING';
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'ok', true,
      'orderId', v_existing_order_id,
      'orderNumber', v_existing_order_number,
      'paymentId', v_payment_id,
      'message', 'Order created',
      'errors', NULL
    );
  END IF;

  SELECT p.id, p.slug, p.product_name
    INTO v_product_id, v_product_slug, v_product_name
  FROM public.products p
  WHERE p.slug = v_slug
    AND p.product_status = 'active'::public.product_status
    AND p.is_visible = true
  LIMIT 1;

  IF v_product_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PRODUCT_NOT_PURCHASABLE';
  END IF;

  v_price_effective_at := pg_catalog.clock_timestamp();

  BEGIN
    SELECT pp.final_price_amount, pp.currency
      INTO STRICT v_unit_price, v_currency
    FROM public.product_prices pp
    WHERE pp.product_id = v_product_id
      AND pp.is_active = true
      AND pp.effective_from <= v_price_effective_at
      AND (pp.effective_to IS NULL OR pp.effective_to > v_price_effective_at)
      AND pp.final_price_amount > 0;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ACTIVE_PRODUCT_PRICE_NOT_FOUND';
    WHEN TOO_MANY_ROWS THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ACTIVE_PRODUCT_PRICE_NOT_FOUND';
  END;

  IF v_currency IS NULL OR pg_catalog.btrim(v_currency) = '' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ACTIVE_PRODUCT_PRICE_NOT_FOUND';
  END IF;

  v_line_total_amount := pg_catalog.round(
    v_unit_price * (v_quantity::numeric),
    2
  );

  v_order_id := NULL;
  v_order_number := NULL;

  v_order_number_candidate := pg_catalog.format(
    'ORD-%s-%s%s%s%s%s%s',
    pg_catalog.floor(
      EXTRACT(EPOCH FROM pg_catalog.clock_timestamp()) * 1000
    )::bigint,
    pg_catalog.substr(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      pg_catalog.floor(pg_catalog.random() * 36)::integer + 1,
      1
    ),
    pg_catalog.substr(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      pg_catalog.floor(pg_catalog.random() * 36)::integer + 1,
      1
    ),
    pg_catalog.substr(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      pg_catalog.floor(pg_catalog.random() * 36)::integer + 1,
      1
    ),
    pg_catalog.substr(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      pg_catalog.floor(pg_catalog.random() * 36)::integer + 1,
      1
    ),
    pg_catalog.substr(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      pg_catalog.floor(pg_catalog.random() * 36)::integer + 1,
      1
    ),
    pg_catalog.substr(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      pg_catalog.floor(pg_catalog.random() * 36)::integer + 1,
      1
    )
  );

  INSERT INTO public.orders (
    user_id,
    partner_id,
    referral_code,
    order_number,
    order_status,
    payment_status,
    currency,
    subtotal_amount,
    discount_amount,
    final_amount,
    is_point_payment,
    point_used_amount,
    buyer_login_id_snapshot,
    buyer_real_name_snapshot,
    buyer_phone_snapshot,
    buyer_email_snapshot,
    receiver_name,
    receiver_phone,
    receiver_email,
    zipcode,
    address1,
    address2,
    idempotency_key,
    request_hash
  ) VALUES (
    v_user_id,
    NULL,
    NULL,
    v_order_number_candidate,
    'pending'::public.order_status,
    'pending'::public.payment_status,
    v_currency,
    v_line_total_amount,
    0::numeric,
    v_line_total_amount,
    false,
    v_point_used_amount,
    v_user_login_id,
    v_buyer_name,
    v_buyer_phone,
    v_buyer_email,
    v_receiver_name,
    v_receiver_phone,
    v_receiver_email,
    v_zipcode,
    v_address1,
    v_address2,
    v_idempotency_key,
    v_request_hash
  )
  ON CONFLICT (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL
  DO NOTHING
  RETURNING id, order_number
  INTO v_order_id, v_order_number;

  v_order_inserted := FOUND;

  IF v_order_inserted THEN
    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_slug,
      product_name_snapshot,
      unit_price,
      quantity,
      line_total_amount
    ) VALUES (
      v_order_id,
      v_product_id,
      v_product_slug,
      v_product_name,
      v_unit_price,
      v_quantity,
      v_line_total_amount
    );

    INSERT INTO public.payments (
      order_id,
      payment_method,
      payment_status,
      requested_amount
    ) VALUES (
      v_order_id,
      v_payment_method,
      'pending'::public.payment_status,
      v_line_total_amount
    )
    RETURNING id
    INTO v_payment_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', true,
      'orderId', v_order_id,
      'orderNumber', v_order_number,
      'paymentId', v_payment_id,
      'message', 'Order created',
      'errors', NULL
    );
  END IF;

  SELECT o.id, o.order_number, o.request_hash
    INTO v_existing_order_id, v_existing_order_number, v_existing_request_hash
  FROM public.orders o
  WHERE o.user_id = v_user_id
    AND o.idempotency_key = v_idempotency_key
  LIMIT 1;

  IF v_existing_order_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'IDEMPOTENCY_CONCURRENCY_RESOLUTION_FAILED';
  END IF;

  IF v_existing_request_hash IS DISTINCT FROM v_request_hash THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST';
  END IF;

  SELECT p.id
    INTO v_payment_id
  FROM public.payments p
  WHERE p.order_id = v_existing_order_id
  ORDER BY p.id ASC
  LIMIT 1;

  IF v_payment_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'IDEMPOTENT_ORDER_PAYMENT_MISSING';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'orderId', v_existing_order_id,
    'orderNumber', v_existing_order_number,
    'paymentId', v_payment_id,
    'message', 'Order created',
    'errors', NULL
  );
END;
$function$;

ALTER FUNCTION public.create_order_atomic(
  text,
  text,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  numeric,
  boolean
) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_order_atomic(
  text,
  text,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  numeric,
  boolean
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.create_order_atomic(
  text,
  text,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  numeric,
  boolean
) FROM anon;

GRANT EXECUTE ON FUNCTION public.create_order_atomic(
  text,
  text,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  numeric,
  boolean
) TO authenticated;

COMMIT;
