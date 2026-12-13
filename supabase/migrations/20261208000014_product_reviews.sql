-- ============================================================================
-- Mohsin FutureTech — 0014 Product reviews
-- ----------------------------------------------------------------------------
-- Only a signed-in customer who bought the product, in an order that was
-- DELIVERED, can review it: 1–5 stars and a short text. One review per
-- customer per product (editing it sends it back for approval). Reviews are
-- hidden until an admin approves them; admins can hide them again.
--
-- No sample / seed reviews exist anywhere: every review comes from a real
-- delivered order.
--
-- Nobody writes the table directly:
--   submit_review()          the customer (authenticated), eligibility checked
--   admin_moderate_review()  admins: approve / hide / back to pending
-- RLS: everyone reads APPROVED reviews; a customer also reads their own;
-- admins read all.
-- ============================================================================

create type public.review_status as enum ('pending', 'approved', 'hidden');

create table public.product_reviews (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  order_id      uuid references public.orders (id) on delete set null,
  rating        smallint not null check (rating between 1 and 5),
  title         text check (title is null or char_length(title) between 1 and 80),
  body          text not null check (char_length(body) between 10 and 1000),
  author_name   text not null check (char_length(author_name) between 1 and 40),
  status        public.review_status not null default 'pending',
  moderated_by  uuid references public.profiles (id) on delete set null,
  moderated_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (product_id, user_id)
);
create index product_reviews_product_idx on public.product_reviews (product_id, status, created_at desc);
create index product_reviews_status_idx on public.product_reviews (status, created_at desc);

create trigger product_reviews_updated_at
  before update on public.product_reviews
  for each row execute function public.set_updated_at();

alter table public.product_reviews enable row level security;
alter table public.product_reviews force row level security;
revoke all on public.product_reviews from anon, authenticated;
grant select on public.product_reviews to anon, authenticated;

create policy "product_reviews: public read approved" on public.product_reviews
  for select to anon, authenticated using (status = 'approved');
create policy "product_reviews: read own" on public.product_reviews
  for select to authenticated using (user_id = (select auth.uid()));
create policy "product_reviews: admin read" on public.product_reviews
  for select to authenticated using ((select public.is_admin()));

-- ----------------------------------------------------------------------------
-- Eligibility: the caller's most recent DELIVERED order containing the product.
-- ----------------------------------------------------------------------------
create or replace function public.review_eligible_order(p_user_id uuid, p_product_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.id
    from public.orders o
    join public.order_items i on i.order_id = o.id
   where o.user_id = p_user_id
     and o.status = 'delivered'
     and i.product_id = p_product_id
   order by o.created_at desc
   limit 1;
$$;
revoke all on function public.review_eligible_order(uuid, uuid) from public, anon, authenticated;

/** For the product page: can the signed-in caller review this product? */
create or replace function public.can_review_product(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and public.review_eligible_order(auth.uid(), p_product_id) is not null;
$$;
revoke all on function public.can_review_product(uuid) from public, anon;
grant execute on function public.can_review_product(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- submit_review — create or edit the caller's review (back to pending).
-- ----------------------------------------------------------------------------
create or replace function public.submit_review(p_product_id uuid, p_rating integer, p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ctrl constant text := '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]';
  v_title text := nullif(btrim(regexp_replace(regexp_replace(coalesce(p_title, ''), v_ctrl, '', 'g'), '\s+', ' ', 'g')), '');
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), v_ctrl, '', 'g'));
  v_order uuid;
  v_name text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'sign_in_required';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'invalid_rating';
  end if;
  if char_length(v_body) < 10 or char_length(v_body) > 1000 or (v_title is not null and char_length(v_title) > 80) then
    raise exception 'invalid_review';
  end if;
  v_order := public.review_eligible_order(v_uid, p_product_id);
  if v_order is null then
    raise exception 'not_eligible';
  end if;

  -- Public name: first name + last initial ("Ayesha K."), never the email.
  select case
           when btrim(full_name) = '' then 'Customer'
           when position(' ' in btrim(full_name)) = 0 then left(btrim(full_name), 40)
           else left(split_part(btrim(full_name), ' ', 1), 36) || ' ' ||
                upper(left(regexp_replace(btrim(full_name), '^.*\s', ''), 1)) || '.'
         end
    into v_name
    from public.profiles where id = v_uid;

  insert into public.product_reviews (product_id, user_id, order_id, rating, title, body, author_name)
  values (p_product_id, v_uid, v_order, p_rating, v_title, v_body, coalesce(v_name, 'Customer'))
  on conflict (product_id, user_id) do update set
    order_id = excluded.order_id,
    rating = excluded.rating,
    title = excluded.title,
    body = excluded.body,
    author_name = excluded.author_name,
    status = 'pending',
    moderated_by = null,
    moderated_at = null
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_review(uuid, integer, text, text) from public, anon;
grant execute on function public.submit_review(uuid, integer, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- admin_moderate_review — approve / hide / back to pending.
-- ----------------------------------------------------------------------------
create or replace function public.admin_moderate_review(p_id uuid, p_status public.review_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  update public.product_reviews
     set status = p_status,
         moderated_by = case when p_status = 'pending' then null else auth.uid() end,
         moderated_at = case when p_status = 'pending' then null else now() end
   where id = p_id;
  if not found then
    raise exception 'review_not_found';
  end if;
end;
$$;
revoke all on function public.admin_moderate_review(uuid, public.review_status) from public, anon;
grant execute on function public.admin_moderate_review(uuid, public.review_status) to authenticated;

-- ----------------------------------------------------------------------------
-- Rating summary of APPROVED reviews (public).
-- ----------------------------------------------------------------------------
create or replace function public.product_rating_summary(p_product_id uuid)
returns table (review_count integer, average_rating numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer, round(avg(rating)::numeric, 1)
    from public.product_reviews
   where product_id = p_product_id and status = 'approved';
$$;
revoke all on function public.product_rating_summary(uuid) from public;
grant execute on function public.product_rating_summary(uuid) to anon, authenticated, service_role;
