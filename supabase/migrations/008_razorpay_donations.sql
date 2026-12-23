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
