-- ============================================================================
-- Mohsin FutureTech — 0015 Worldwide orders (Phase 5)
-- ----------------------------------------------------------------------------
-- Orders can now be delivered outside Pakistan.
--   - orders.country: ISO 3166-1 alpha-2 code; every existing order is 'PK'.
--   - Pakistan orders work exactly as before (PK mobile, flat delivery
--     charge, COD / JazzCash / Easypaisa).
--   - International orders: phone in international format (+<digits>), paid
--     ONLY by "payment_link". The shipping fee differs per country, so the
--     order is placed with the fee "to be confirmed" (shipping_pending): the
--     total excludes shipping and payment is blocked until an admin sets the
--     fee (admin_set_shipping_fee). The admin also pastes a payment link
--     (admin_set_payment_link); the customer pays through it, then uploads
--     the reference + receipt (submit_payment_evidence) and an admin approves
--     it (review_payment), exactly like the manual wallet flow.
--   - Unpaid international orders are cancelled after 7 days and their stock
--     returned (expire_unpaid_international_orders, run from the admin).
-- Prices stay in PKR.
-- ============================================================================

alter type public.payment_method add value if not exists 'payment_link';

-- International phone numbers in E.164 form: "+" and 8–15 digits.
create or replace function public.normalize_intl_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when d ~ '^[1-9][0-9]{7,14}$' then '+' || d else null end
  from (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as d) s;
$$;

alter table public.orders
  add column country text not null default 'PK' check (country ~ '^[A-Z]{2}$'),
  add column shipping_pending boolean not null default false,
  add column payment_link text check (
    payment_link is null or (payment_link ~ '^https://[^\s<>"]+$' and char_length(payment_link) <= 500)
  ),
  add column shipping_fee_set_at timestamptz;

alter table public.orders drop constraint orders_delivery_phone_check;
alter table public.orders add constraint orders_delivery_phone_check check (
  (country = 'PK' and delivery_phone ~ '^03[0-9]{9}$')
  or (country <> 'PK' and delivery_phone ~ '^\+[1-9][0-9]{7,14}$')
);
-- A pending shipping fee only exists on international orders, and is zero
-- until set.
alter table public.orders add constraint orders_shipping_pending_check check (
  not shipping_pending or (country <> 'PK' and delivery_charge = 0)
);
-- Only international orders carry a payment link.
alter table public.orders add constraint orders_payment_link_country_check check (
  payment_link is null or country <> 'PK'
);
create index orders_country_idx on public.orders (country, created_at desc) where country <> 'PK';

-- ----------------------------------------------------------------------------
-- Payment method must match the delivery country.
-- ----------------------------------------------------------------------------
create or replace function public.guard_offered_payment_method()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.country = 'PK' then
    if new.payment_method::text not in ('cod', 'jazzcash', 'easypaisa') then
      raise exception 'payment_method_not_offered';
    end if;
  elsif new.payment_method::text <> 'payment_link' then
    raise exception 'payment_method_not_offered';
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- place_order — now country-aware. Unchanged for Pakistan.
--   p_customer: { name, phone, email?, address, city, province?, postal_code?,
--                 notes?, country? }   country defaults to 'PK'
-- ----------------------------------------------------------------------------
create or replace function public.place_order(
  p_user_id uuid,
  p_customer jsonb,
  p_items jsonb,
  p_payment_method public.payment_method,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_qty constant integer := 10;
  v_settings public.store_settings;
  v_el jsonb;
  v_req record;
  v_row record;
  v_lines jsonb := '[]'::jsonb;
  v_price numeric(12, 2);
  v_subtotal numeric(12, 2) := 0;
  v_discount numeric(12, 2) := 0;
  v_delivery numeric(12, 2);
  v_total numeric(12, 2);
  v_coupon public.coupons;
  v_coupon_code text := nullif(upper(btrim(coalesce(p_coupon_code, ''))), '');
  v_problem text;
  v_phone text;
  v_country text := upper(btrim(coalesce(p_customer ->> 'country', 'PK')));
  v_intl boolean;
  v_postal text := nullif(btrim(coalesce(p_customer ->> 'postal_code', '')), '');
  v_province text := nullif(btrim(coalesce(p_customer ->> 'province', '')), '');
  v_payment_status public.payment_status;
  v_order public.orders;
begin
  -- Cart shape -----------------------------------------------------------
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'cart_empty';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'too_many_items';
  end if;
  for v_el in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_el) <> 'object'
       or coalesce(v_el ->> 'variant_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(v_el -> 'quantity') <> 'number'
       or (v_el ->> 'quantity') !~ '^[0-9]+$' then
      raise exception 'invalid_item';
    end if;
  end loop;

  -- Customer -------------------------------------------------------------
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
  end if;
  v_intl := v_country <> 'PK';
  if v_intl then
    if p_payment_method::text <> 'payment_link' then
      raise exception 'payment_method_not_offered';
    end if;
    v_phone := public.normalize_intl_phone(p_customer ->> 'phone');
    -- A Pakistani number with a foreign address is fine, stored as +92….
    if v_phone is null then
      raise exception 'invalid_phone';
    end if;
    if v_postal is not null and v_postal !~ '^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$' then
      raise exception 'invalid_customer';
    end if;
  else
    if p_payment_method::text = 'payment_link' then
      raise exception 'payment_method_not_offered';
    end if;
    v_phone := public.normalize_pk_phone(p_customer ->> 'phone');
    if v_phone is null then
      raise exception 'invalid_phone';
    end if;
  end if;
  if char_length(btrim(coalesce(p_customer ->> 'name', ''))) < 3
     or char_length(btrim(coalesce(p_customer ->> 'address', ''))) < 10
     or char_length(btrim(coalesce(p_customer ->> 'city', ''))) < 2
     or char_length(coalesce(v_province, '')) > 80 then
    raise exception 'invalid_customer';
  end if;

  select * into v_settings from public.store_settings where id = 1;
  if not found then
    raise exception 'store_not_configured';
  end if;

  -- Lines: merge duplicates, lock variants in a stable order --------------
  for v_req in
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if v_req.quantity < 1 or v_req.quantity > c_max_qty then
      raise exception 'invalid_quantity';
    end if;

    select v.id, v.sku, v.size, v.color, v.stock_quantity, v.price_override,
           v.is_active as variant_active, p.id as product_id, p.name, p.slug,
           p.base_price, p.is_active as product_active,
           (select i.url from public.product_images i
             where i.product_id = p.id order by i.sort_order, i.created_at limit 1) as image_url
      into v_row
      from public.product_variants v
      join public.products p on p.id = v.product_id
     where v.id = v_req.variant_id
       for update of v;

    if not found or not v_row.variant_active or not v_row.product_active then
      raise exception 'variant_unavailable' using detail = v_req.variant_id::text;
    end if;
    if v_req.quantity > v_row.stock_quantity then
      raise exception 'out_of_stock'
        using detail = jsonb_build_object(
          'variant_id', v_row.id, 'available', v_row.stock_quantity)::text;
    end if;

    v_price := coalesce(v_row.price_override, v_row.base_price);
    v_subtotal := v_subtotal + v_price * v_req.quantity;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_row.product_id,
      'variant_id', v_row.id,
      'product_name', v_row.name,
      'product_slug', v_row.slug,
      'sku', v_row.sku,
      'size', v_row.size,
      'color', v_row.color,
      'image_url', v_row.image_url,
      'unit_price', v_price,
      'quantity', v_req.quantity
    );
  end loop;

  -- Coupon (locked so max_uses cannot be exceeded under concurrency) -------
  if v_coupon_code is not null then
    select * into v_coupon from public.coupons where code = v_coupon_code for update;
    if not found then
      raise exception 'coupon_invalid';
    end if;
    v_problem := public.coupon_problem(v_coupon, v_subtotal);
    if v_problem is not null then
      raise exception '%', v_problem;
    end if;
    v_discount := public.coupon_discount(v_coupon.discount_type, v_coupon.discount_value, v_subtotal);
  end if;

  -- Pakistan: flat charge, free above the threshold. Abroad: set later by
  -- an admin (per-country rate), so 0 for now and payment waits for it.
  v_delivery := case
    when v_intl then 0
    when v_subtotal - v_discount >= v_settings.free_delivery_min then 0
    else v_settings.delivery_charge
  end;
  v_total := v_subtotal - v_discount + v_delivery;
  v_payment_status := case when p_payment_method = 'cod' then 'due' else 'awaiting_payment' end;

  -- Write ------------------------------------------------------------------
  insert into public.orders (
    order_number, user_id, customer_email, delivery_name, delivery_phone,
    delivery_address, city, province, postal_code, notes, subtotal,
    delivery_charge, discount_amount, coupon_code, total_amount,
    payment_method, payment_status, status, country, shipping_pending
  ) values (
    public.generate_order_number(),
    p_user_id,
    nullif(lower(btrim(coalesce(p_customer ->> 'email', ''))), ''),
    btrim(p_customer ->> 'name'),
    v_phone,
    btrim(p_customer ->> 'address'),
    btrim(p_customer ->> 'city'),
    v_province,
    v_postal,
    nullif(btrim(coalesce(p_customer ->> 'notes', '')), ''),
    v_subtotal, v_delivery, v_discount,
    case when v_coupon_code is not null then v_coupon.code end,
    v_total, p_payment_method, v_payment_status, 'pending', v_country, v_intl
  )
  returning * into v_order;

  insert into public.order_items (
    order_id, product_id, variant_id, product_name, product_slug, sku, size,
    color, image_url, unit_price, quantity
  )
  select v_order.id, l.product_id, l.variant_id, l.product_name, l.product_slug,
         l.sku, l.size, l.color, l.image_url, l.unit_price, l.quantity
    from jsonb_to_recordset(v_lines) as l(
      product_id uuid, variant_id uuid, product_name text, product_slug text,
      sku text, size text, color text, image_url text, unit_price numeric, quantity integer
    );

  update public.product_variants v
     set stock_quantity = v.stock_quantity - l.quantity
    from jsonb_to_recordset(v_lines) as l(variant_id uuid, quantity integer)
   where v.id = l.variant_id;

  insert into public.inventory_movements (variant_id, change, reason, order_id, actor_id)
  select l.variant_id, -l.quantity, 'order', v_order.id, p_user_id
    from jsonb_to_recordset(v_lines) as l(variant_id uuid, quantity integer);

  if v_coupon_code is not null then
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
    insert into public.coupon_redemptions (coupon_id, order_id, user_id)
    values (v_coupon.id, v_order.id, p_user_id);
  end if;

  insert into public.payments (order_id, method, amount, status)
  values (v_order.id, p_payment_method, v_total, v_payment_status);

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
  values (v_order.id, null, 'pending', p_user_id,
          case when v_intl then 'Order placed — shipping fee to be confirmed' else 'Order placed' end);

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'subtotal', v_order.subtotal,
    'discount_amount', v_order.discount_amount,
    'delivery_charge', v_order.delivery_charge,
    'total_amount', v_order.total_amount,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'status', v_order.status,
    'country', v_order.country,
    'shipping_pending', v_order.shipping_pending
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Order access: the signed-in owner, or the delivery phone (Pakistani or
-- international format).
-- ----------------------------------------------------------------------------
create or replace function public.resolve_order_access(
  p_order_number text,
  p_user_id uuid,
  p_phone text
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.id
    from public.orders o
   where o.order_number = upper(btrim(coalesce(p_order_number, '')))
     and (
       (p_user_id is not null and o.user_id = p_user_id)
       or (o.country = 'PK' and public.normalize_pk_phone(p_phone) is not null
           and o.delivery_phone = public.normalize_pk_phone(p_phone))
       or (o.country <> 'PK' and public.normalize_intl_phone(p_phone) is not null
           and o.delivery_phone = public.normalize_intl_phone(p_phone))
     );
$$;

-- ----------------------------------------------------------------------------
-- Evidence (reference + receipt): as before, plus international orders need
-- their shipping fee and payment link first.
-- ----------------------------------------------------------------------------
create or replace function public.submit_payment_evidence(
  p_order_number text,
  p_user_id uuid,
  p_phone text,
  p_transaction_id text,
  p_receipt_path text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := public.resolve_order_access(p_order_number, p_user_id, p_phone);
  v_order public.orders;
  v_current public.payments;
  v_txn text := btrim(coalesce(p_transaction_id, ''));
begin
  if v_id is null then
    raise exception 'order_not_found';
  end if;
  select * into v_order from public.orders where id = v_id for update;

  if v_order.payment_method = 'cod' then
    raise exception 'cod_no_evidence';
  end if;
  if v_order.status in ('cancelled', 'returned') then
    raise exception 'order_closed';
  end if;
  if v_order.shipping_pending then
    raise exception 'shipping_fee_pending';
  end if;
  if v_order.payment_method::text = 'payment_link' and v_order.payment_link is null then
    raise exception 'payment_link_missing';
  end if;
  if v_order.payment_status = 'pending_verification' then
    raise exception 'evidence_already_submitted';
  end if;
  if v_order.payment_status in ('approved', 'paid') then
    raise exception 'payment_already_approved';
  end if;
  if exists (select 1 from public.payment_attempts a
              where a.order_id = v_order.id and a.status in ('pending', 'processing')) then
    raise exception 'payment_in_progress';
  end if;
  if v_txn !~ '^[A-Za-z0-9-]{6,40}$' then
    raise exception 'invalid_transaction_id';
  end if;
  if coalesce(p_receipt_path, '') !~ ('^' || v_order.id::text || '/[A-Za-z0-9._-]+\.(jpg|png|webp)$') then
    raise exception 'invalid_receipt';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then
    raise exception 'note_too_long';
  end if;

  select * into v_current from public.payments
   where order_id = v_order.id order by seq desc limit 1 for update;

  begin
    if found and v_current.status = 'awaiting_payment' then
      update public.payments
         set status = 'pending_verification',
             amount = v_order.total_amount,
             transaction_id = v_txn,
             receipt_path = p_receipt_path,
             customer_note = nullif(btrim(coalesce(p_note, '')), ''),
             submitted_at = now()
       where id = v_current.id;
    else
      insert into public.payments (
        order_id, method, amount, status, transaction_id, receipt_path,
        customer_note, submitted_at
      ) values (
        v_order.id, v_order.payment_method, v_order.total_amount,
        'pending_verification', v_txn, p_receipt_path,
        nullif(btrim(coalesce(p_note, '')), ''), now()
      );
    end if;
  exception when unique_violation then
    raise exception 'transaction_id_used';
  end;

  update public.orders set payment_status = 'pending_verification' where id = v_order.id;

  return jsonb_build_object(
    'order_number', v_order.order_number,
    'payment_status', 'pending_verification'
  );
end;
$$;
grant execute on function public.submit_payment_evidence(text, uuid, text, text, text, text) to service_role;

-- ----------------------------------------------------------------------------
-- Admin: set (or correct) an international order's shipping fee, before the
-- customer has submitted a payment. The total is recalculated here.
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_shipping_fee(p_order_id uuid, p_fee numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_total numeric(12, 2);
begin
  perform public.require_admin();
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if v_order.country = 'PK' then
    raise exception 'not_international';
  end if;
  if v_order.status <> 'pending' or v_order.payment_status not in ('awaiting_payment', 'rejected') then
    raise exception 'shipping_fee_locked';
  end if;
  if p_fee is null or p_fee < 0 or p_fee > 1000000 or p_fee <> round(p_fee, 2) then
    raise exception 'invalid_shipping_fee';
  end if;

  v_total := v_order.subtotal - v_order.discount_amount + p_fee;
  update public.orders
     set delivery_charge = p_fee,
         total_amount = v_total,
         shipping_pending = false,
         shipping_fee_set_at = now()
   where id = v_order.id;
  -- Keep the open payment record's amount in step with the order.
  update public.payments
     set amount = v_total
   where id = (select id from public.payments where order_id = v_order.id order by seq desc limit 1)
     and status in ('awaiting_payment', 'rejected');

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
  values (v_order.id, v_order.status, v_order.status, (select auth.uid()),
          'International shipping fee set: Rs ' || to_char(p_fee, 'FM999,999,990.00'));

  return jsonb_build_object('order_id', v_order.id, 'delivery_charge', p_fee, 'total_amount', v_total);
end;
$$;

-- ----------------------------------------------------------------------------
-- Admin: paste (or clear) the payment link shown on the customer's order
-- page. https only.
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_payment_link(p_order_id uuid, p_link text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
begin
  perform public.require_admin();
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if v_order.country = 'PK' then
    raise exception 'not_international';
  end if;
  if v_order.status in ('cancelled', 'returned') or v_order.payment_status in ('approved', 'paid') then
    raise exception 'payment_link_locked';
  end if;
  if v_link is not null and (v_link !~ '^https://[^\s<>"]+$' or char_length(v_link) > 500) then
    raise exception 'invalid_payment_link';
  end if;
  update public.orders set payment_link = v_link where id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'payment_link', v_link);
end;
$$;

-- ----------------------------------------------------------------------------
-- Admin: cancel international orders still unpaid after p_days (stock is
-- returned by update_order_status). Days count from when the shipping fee was
-- set, so the customer always has p_days to pay. Run when an admin opens the
-- orders list.
-- ----------------------------------------------------------------------------
create or replace function public.expire_unpaid_international_orders(p_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  perform public.require_admin();
  for v_id in
    select o.id from public.orders o
     where o.country <> 'PK'
       and o.status = 'pending'
       and o.payment_status in ('awaiting_payment', 'rejected')
       -- Counted from when the customer could pay (fee set), or from placing.
       and greatest(o.created_at, coalesce(o.shipping_fee_set_at, o.created_at))
           < now() - make_interval(days => greatest(p_days, 1))
     order by o.created_at
  loop
    perform public.update_order_status(v_id, 'cancelled',
      'Cancelled automatically: not paid within ' || greatest(p_days, 1) || ' days');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.normalize_intl_phone(text) from public;
grant execute on function public.normalize_intl_phone(text) to anon, authenticated, service_role;
revoke all on function public.admin_set_shipping_fee(uuid, numeric) from public, anon;
grant execute on function public.admin_set_shipping_fee(uuid, numeric) to authenticated;
revoke all on function public.admin_set_payment_link(uuid, text) from public, anon;
grant execute on function public.admin_set_payment_link(uuid, text) to authenticated;
revoke all on function public.expire_unpaid_international_orders(integer) from public, anon;
grant execute on function public.expire_unpaid_international_orders(integer) to authenticated;
