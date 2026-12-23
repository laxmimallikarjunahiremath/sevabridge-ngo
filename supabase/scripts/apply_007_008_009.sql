-- ============================================================================
-- Migration 007: NGO Payment / UPI Scanner Settings
-- ============================================================================

create table if not exists public.ngo_payment_settings (
  id integer primary key default 1 check (id = 1),
  payee_name text not null default 'SevaBridge NGO' check (char_length(trim(payee_name)) > 0),
  upi_id text not null default '',
  bank_account_name text not null default '',
  bank_name text not null default '',
  account_number text not null default '',
  ifsc_code text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.ngo_payment_settings enable row level security;

-- Public and authenticated users can view NGO payment instructions/UPI QR details
drop policy if exists "payment_settings_public_read" on public.ngo_payment_settings;
create policy "payment_settings_public_read"
  on public.ngo_payment_settings for select
  to anon, authenticated
  using (true);

-- Only administrators can insert or update payment settings
drop policy if exists "payment_settings_admin_all" on public.ngo_payment_settings;
create policy "payment_settings_admin_all"
  on public.ngo_payment_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Ensure single config row exists (with empty UPI ID until admin sets their real UPI ID)
insert into public.ngo_payment_settings (id, payee_name, upi_id)
values (1, 'SevaBridge NGO', '')
on conflict (id) do nothing;


-- ============================================================================
-- Migration 008: Razorpay UPI Donation & Payment Tracking Schema
-- Run this in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Extend public.donations for Razorpay Order/Payment/QR & Donor details
alter table public.donations
  alter column donor_id drop not null;

alter table public.donations
  add column if not exists donor_name text not null default '',
  add column if not exists donor_email text not null default '',
  add column if not exists donor_phone text not null default '',
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text,
  add column if not exists razorpay_qr_id text,
  add column if not exists transaction_id text not null default '',
  add column if not exists payment_status text not null default 'success'
    check (payment_status in ('pending', 'success', 'failed')),
  add column if not exists payment_method text not null default '',
  add column if not exists failure_reason text not null default '',
  add column if not exists paid_at timestamptz;

-- Backfill existing verified donations with donor snapshot & paid_at
update public.donations d
set
  donor_name = coalesce(nullif(d.donor_name, ''), dn.full_name, 'Donor'),
  donor_email = coalesce(nullif(d.donor_email, ''), dn.email, ''),
  donor_phone = coalesce(nullif(d.donor_phone, ''), dn.phone, ''),
  transaction_id = coalesce(nullif(d.transaction_id, ''), d.payment_reference, ''),
  paid_at = coalesce(d.paid_at, d.created_at)
from public.donors dn
where d.donor_id = dn.id
  and (d.donor_name = '' or d.paid_at is null);

-- Prevent duplicate Razorpay transactions at the database level
create unique index if not exists idx_donations_razorpay_order_id_unique
  on public.donations(razorpay_order_id)
  where razorpay_order_id is not null;

create unique index if not exists idx_donations_razorpay_payment_id_unique
  on public.donations(razorpay_payment_id)
  where razorpay_payment_id is not null;

create unique index if not exists idx_donations_razorpay_qr_id_unique
  on public.donations(razorpay_qr_id)
  where razorpay_qr_id is not null;

create index if not exists idx_donations_payment_status
  on public.donations(payment_status);

-- Update payment type check constraint to include 'Razorpay UPI' and 'UPI QR'
alter table public.donations
  drop constraint if exists donations_donation_type_check;

alter table public.donations
  add constraint donations_donation_type_check
  check (
    donation_type in (
      'Cash',
      'UPI',
      'Razorpay UPI',
      'UPI QR',
      'Bank Transfer',
      'Item Donation',
      'monetary',
      'in_kind',
      'recurring'
    )
  );

-- 2. Harden donations RLS:
--    - Admins have full access.
--    - Authenticated users can view donations matching their user_id or email.
--    - Authenticated manual submissions cannot forge Razorpay payment IDs.
drop policy if exists "donations_select_own" on public.donations;
create policy "donations_select_own"
  on public.donations for select
  to authenticated
  using (
    auth.uid() = created_by
    or lower(donor_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or exists (
      select 1 from public.donors d
      where d.id = donor_id and d.user_id = auth.uid()
    )
  );

drop policy if exists "donations_insert_own" on public.donations;
create policy "donations_insert_own"
  on public.donations for insert
  to authenticated
  with check (
    auth.uid() is not null
    and created_by = auth.uid()
    and razorpay_order_id is null
    and razorpay_payment_id is null
    and razorpay_qr_id is null
    and exists (
      select 1 from public.donors d
      where d.id = donor_id and d.user_id = auth.uid()
    )
  );

-- 3. Secure Receipt Lookup RPC (returns non-PII receipt info by donation ID)
create or replace function public.get_donation_receipt(p_donation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rec jsonb;
begin
  select jsonb_build_object(
    'id', d.id,
    'donor_name', coalesce(nullif(d.donor_name, ''), dn.full_name, 'Supporter'),
    'amount', d.amount,
    'donation_type', d.donation_type,
    'purpose', d.purpose,
    'razorpay_order_id', d.razorpay_order_id,
    'razorpay_payment_id', d.razorpay_payment_id,
    'transaction_id', coalesce(nullif(d.transaction_id, ''), d.razorpay_payment_id, d.payment_reference),
    'payment_status', d.payment_status,
    'payment_method', d.payment_method,
    'failure_reason', d.failure_reason,
    'donation_date', d.donation_date,
    'paid_at', coalesce(d.paid_at, d.created_at),
    'created_at', d.created_at
  )
  into rec
  from public.donations d
  left join public.donors dn on dn.id = d.donor_id
  where d.id = p_donation_id;

  return rec;
end;
$$;

revoke all on function public.get_donation_receipt(uuid) from public;
grant execute on function public.get_donation_receipt(uuid) to anon, authenticated;

-- 4. Update Admin Dashboard Summary RPC: count ONLY verified successful monetary donations
create or replace function public.get_admin_dashboard_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Access denied: administrator role required.';
  end if;

  select jsonb_build_object(
    'total_volunteers', coalesce((select count(*) from public.volunteers), 0),
    'total_donors', coalesce((select count(*) from public.donors), 0),
    'total_monetary_donations', coalesce((
      select sum(amount)
      from public.donations
      where payment_status = 'success'
        and donation_type not in ('Item Donation', 'in_kind')
    ), 0),
    'total_item_donations', coalesce((
      select count(*)
      from public.donations
      where payment_status = 'success'
        and donation_type in ('Item Donation', 'in_kind')
    ), 0),
    'successful_donations_count', coalesce((
      select count(*) from public.donations where payment_status = 'success'
    ), 0),
    'pending_donations_count', coalesce((
      select count(*) from public.donations where payment_status = 'pending'
    ), 0),
    'failed_donations_count', coalesce((
      select count(*) from public.donations where payment_status = 'failed'
    ), 0),
    'total_available_items', coalesce((select sum(quantity) from public.inventory), 0),
    'total_donation_transactions', coalesce((
      select count(*) from public.donations where payment_status = 'success'
    ), 0),
    'total_registered_users', coalesce((select count(*) from public.profiles), 0)
  ) into result;

  return result;
end;
$$;

-- 5. Update Public Impact Stats RPC: count ONLY verified successful donations
create or replace function public.get_public_impact_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'total_monetary_amount', coalesce((
      select sum(amount) from public.donations
      where payment_status = 'success'
        and donation_type not in ('Item Donation', 'in_kind')
    ), 0),
    'total_donations_count', coalesce((
      select count(*) from public.donations where payment_status = 'success'
    ), 0),
    'active_volunteers_count', coalesce((
      select count(*) from public.volunteers
    ), 0),
    'total_donors_count', coalesce((
      select count(*) from public.donors
    ), 0),
    'total_resource_units', coalesce((
      select sum(quantity) from public.inventory
    ), 0),
    'total_allocations_count', coalesce((
      select count(*) from public.resource_distributions
    ), 0),
    'resource_breakdown', coalesce((
      select jsonb_agg(cat_row)
      from (
        select
          category,
          count(*) as item_types,
          coalesce(sum(quantity), 0) as total_units
        from public.inventory
        group by category
        order by total_units desc
      ) cat_row
    ), '[]'::jsonb),
    'recent_campaigns', coalesce((
      select jsonb_agg(purpose_row)
      from (
        select
          purpose as campaign,
          donation_type as category,
          count(*) as contributions,
          coalesce(sum(amount), 0) as raised_amount,
          max(donation_date) as latest_activity
        from public.donations
        where payment_status = 'success'
        group by purpose, donation_type
        order by latest_activity desc
        limit 4
      ) purpose_row
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;


-- ============================================================================
-- Migration 009: College Demo / Test Mode Payment Simulator RPCs
-- Allows testing Success / Pending / Failed UPI donations in Supabase
-- without requiring a Razorpay merchant account or PAN.
-- ============================================================================

alter table public.donations
  drop constraint if exists donations_donation_type_check;

alter table public.donations
  add constraint donations_donation_type_check
  check (
    donation_type in (
      'Cash',
      'UPI',
      'Razorpay UPI',
      'UPI QR',
      'Test Mode UPI',
      'Bank Transfer',
      'Item Donation',
      'monetary',
      'in_kind',
      'recurring'
    )
  );

create or replace function public.record_demo_test_donation(
  p_amount numeric,
  p_donor_name text,
  p_donor_email text,
  p_donor_phone text default '',
  p_purpose text default 'Community Relief Fund',
  p_outcome text default 'success',
  p_payment_method text default 'upi_test_simulator'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_donor_email, '')));
  v_name text := trim(coalesce(p_donor_name, ''));
  v_phone text := trim(coalesce(p_donor_phone, ''));
  v_safe_phone text;
  v_purpose text := coalesce(nullif(trim(p_purpose), ''), 'Community Relief Fund');
  v_outcome text := lower(trim(coalesce(p_outcome, 'success')));
  v_donor_id uuid;
  v_donation_id uuid;
  v_suffix text;
  v_order_id text;
  v_tx_id text;
begin
  if p_amount is null or p_amount < 1 then
    raise exception 'Donation amount must be at least 1 INR.';
  end if;

  if char_length(v_name) < 2 then
    raise exception 'Donor name must be at least 2 characters.';
  end if;

  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid donor email address.';
  end if;

  if v_outcome not in ('success', 'pending', 'failed') then
    raise exception 'Invalid simulated outcome.';
  end if;

  -- Reuse existing donor by email or create a new donor record
  select id into v_donor_id
  from public.donors
  where lower(email) = v_email
  limit 1;

  if v_donor_id is null then
    v_safe_phone := case
      when char_length(regexp_replace(v_phone, '\D', '', 'g')) >= 7 then v_phone
      else '0000000000'
    end;

    insert into public.donors (user_id, full_name, email, phone, address)
    values (auth.uid(), v_name, v_email, v_safe_phone, '')
    on conflict (email) do update set full_name = excluded.full_name
    returning id into v_donor_id;
  end if;

  v_suffix := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  v_order_id := 'SIM_ORDER_' || v_suffix;
  v_tx_id := case
    when v_outcome = 'pending' then ''
    else 'SIM_TXN_' || v_suffix
  end;

  insert into public.donations (
    donor_id,
    donor_name,
    donor_email,
    donor_phone,
    amount,
    donation_type,
    purpose,
    payment_reference,
    transaction_id,
    payment_status,
    payment_method,
    failure_reason,
    paid_at,
    donation_date,
    created_by
  )
  values (
    v_donor_id,
    v_name,
    v_email,
    v_phone,
    round(p_amount, 2),
    'Test Mode UPI',
    v_purpose,
    coalesce(nullif(v_tx_id, ''), v_order_id),
    coalesce(nullif(v_tx_id, ''), v_order_id),
    v_outcome,
    coalesce(nullif(trim(p_payment_method), ''), 'upi_test_simulator'),
    case when v_outcome = 'failed' then 'Simulated payment decline (Test Mode Demo).' else '' end,
    case when v_outcome = 'success' then now() else null end,
    current_date,
    auth.uid()
  )
  returning id into v_donation_id;

  return jsonb_build_object(
    'donation_id', v_donation_id,
    'status', v_outcome,
    'order_id', v_order_id,
    'transaction_id', coalesce(nullif(v_tx_id, ''), v_order_id)
  );
end;
$$;

revoke all on function public.record_demo_test_donation(numeric, text, text, text, text, text, text) from public;
grant execute on function public.record_demo_test_donation(numeric, text, text, text, text, text, text) to anon, authenticated;

create or replace function public.complete_demo_test_donation(
  p_donation_id uuid,
  p_new_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text := lower(trim(coalesce(p_new_status, '')));
  v_row public.donations%rowtype;
  v_suffix text;
begin
  if v_status not in ('success', 'failed') then
    raise exception 'Simulated status must be success or failed.';
  end if;

  select * into v_row
  from public.donations
  where id = p_donation_id
    and donation_type = 'Test Mode UPI';

  if v_row.id is null then
    raise exception 'Simulated Test Mode donation record not found.';
  end if;

  if v_row.payment_status = 'success' then
    return jsonb_build_object('donation_id', v_row.id, 'status', 'success', 'alreadyProcessed', true);
  end if;

  v_suffix := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  update public.donations
  set
    payment_status = v_status,
    transaction_id = case
      when v_row.transaction_id like 'SIM_TXN_%' then v_row.transaction_id
      else 'SIM_TXN_' || v_suffix
    end,
    payment_reference = case
      when v_row.payment_reference like 'SIM_TXN_%' then v_row.payment_reference
      else 'SIM_TXN_' || v_suffix
    end,
    failure_reason = case
      when v_status = 'failed' then 'Simulated payment decline (Test Mode Demo).'
      else ''
    end,
    paid_at = case when v_status = 'success' then now() else null end
  where id = v_row.id;

  return jsonb_build_object('donation_id', v_row.id, 'status', v_status, 'alreadyProcessed', false);
end;
$$;

revoke all on function public.complete_demo_test_donation(uuid, text) from public;
grant execute on function public.complete_demo_test_donation(uuid, text) to anon, authenticated;
