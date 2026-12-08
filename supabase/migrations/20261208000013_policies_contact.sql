-- ============================================================================
-- Mohsin FutureTech — 0013 Editable policies, announcement line, contact form
-- ----------------------------------------------------------------------------
--   store_settings     + announcement_text and five policy texts. NULL means
--                        "use the default wording in src/config/policies.ts".
--   contact_messages   messages sent from the Contact us form; read and
--                        managed by admins in Admin → Messages.
--
-- Nobody inserts contact_messages directly: the Next.js server calls
-- contact_submit() with the service role after validating the form, and the
-- function enforces a per-sender rate limit in the database (shared by every
-- server instance).
-- ============================================================================

alter table public.store_settings
  add column announcement_text text check (announcement_text is null or char_length(announcement_text) between 1 and 160),
  add column policy_privacy    text check (policy_privacy is null or char_length(policy_privacy) <= 20000),
  add column policy_terms      text check (policy_terms is null or char_length(policy_terms) <= 20000),
  add column policy_shipping   text check (policy_shipping is null or char_length(policy_shipping) <= 20000),
  add column policy_refund     text check (policy_refund is null or char_length(policy_refund) <= 20000),
  add column policy_return     text check (policy_return is null or char_length(policy_return) <= 20000);

-- ----------------------------------------------------------------------------
-- contact_messages
-- ----------------------------------------------------------------------------
create type public.contact_status as enum ('new', 'read', 'archived');

create table public.contact_messages (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (id) on delete set null,
  name          text not null check (char_length(name) between 2 and 80),
  email         text not null check (char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  order_number  text check (order_number is null or order_number ~ '^MF-[0-9]{6}-[0-9]{5,}$'),
  subject       text check (subject is null or char_length(subject) between 1 and 120),
  body          text not null check (char_length(body) between 10 and 2000),
  sender_hash   text not null check (sender_hash ~ '^[0-9a-f]{64}$'),
  status        public.contact_status not null default 'new',
  read_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index contact_messages_inbox_idx on public.contact_messages (status, created_at desc);
create index contact_messages_sender_idx on public.contact_messages (sender_hash, created_at desc);
create index contact_messages_email_idx on public.contact_messages (lower(email), created_at desc);

create trigger contact_messages_updated_at
  before update on public.contact_messages
  for each row execute function public.set_updated_at();

alter table public.contact_messages enable row level security;
alter table public.contact_messages force row level security;
revoke all on public.contact_messages from anon, authenticated;
grant select on public.contact_messages to authenticated;

create policy "contact_messages: admin read" on public.contact_messages
  for select to authenticated using ((select public.is_admin()));

-- ----------------------------------------------------------------------------
-- contact_submit — service role only. Rate limit: at most p_max_per_hour
-- messages per sender (hashed IP) and per email address in the last hour.
-- ----------------------------------------------------------------------------
create or replace function public.contact_submit(
  p_user_id uuid,
  p_name text,
  p_email text,
  p_phone text,
  p_order_number text,
  p_subject text,
  p_body text,
  p_sender_hash text,
  p_max_per_hour integer default 5
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ctrl constant text := '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]';
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), v_ctrl, '', 'g'));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), v_ctrl, '', 'g'));
  v_subject text := nullif(btrim(regexp_replace(coalesce(p_subject, ''), v_ctrl, '', 'g')), '');
  v_recent integer;
  v_id uuid;
begin
  if p_sender_hash is null or p_sender_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_sender';
  end if;

  -- Serialise submissions from one sender so two parallel requests cannot
  -- both slip under the limit.
  perform pg_advisory_xact_lock(hashtextextended('contact:' || p_sender_hash, 0));

  select count(*) into v_recent
    from public.contact_messages
   where created_at > now() - interval '1 hour'
     and (sender_hash = p_sender_hash or lower(email) = v_email);
  if v_recent >= greatest(1, coalesce(p_max_per_hour, 5)) then
    raise exception 'rate_limited';
  end if;

  insert into public.contact_messages (user_id, name, email, phone, order_number, subject, body, sender_hash)
  values (p_user_id, v_name, v_email, nullif(btrim(coalesce(p_phone, '')), ''), nullif(btrim(coalesce(p_order_number, '')), ''),
          v_subject, v_body, p_sender_hash)
  returning id into v_id;
  return v_id;
exception
  when check_violation then
    raise exception 'invalid_contact_message';
end;
$$;

revoke all on function public.contact_submit(uuid, text, text, text, text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.contact_submit(uuid, text, text, text, text, text, text, text, integer) to service_role;

-- ----------------------------------------------------------------------------
-- admin_set_contact_status — admins mark a message read / archived / new.
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_contact_status(p_id uuid, p_status public.contact_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  update public.contact_messages
     set status = p_status,
         read_at = case when p_status = 'new' then null else coalesce(read_at, now()) end
   where id = p_id;
  if not found then
    raise exception 'contact_not_found';
  end if;
end;
$$;

revoke all on function public.admin_set_contact_status(uuid, public.contact_status) from public, anon;
grant execute on function public.admin_set_contact_status(uuid, public.contact_status) to authenticated;
