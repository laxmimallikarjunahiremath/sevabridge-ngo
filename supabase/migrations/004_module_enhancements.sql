-- ============================================================================
-- Migration 004: Volunteer Registration Date & Donation Payment Types
-- Run this FOURTH in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Add explicit registration_date column to public.volunteers
alter table public.volunteers
  add column if not exists registration_date date not null default current_date;

-- Backfill registration_date from created_at for any existing rows
update public.volunteers
set registration_date = (created_at at time zone 'utc')::date
where registration_date is null;

-- 2. Update public.donations payment type and monetary amount constraints
alter table public.donations
  drop constraint if exists donations_donation_type_check;

alter table public.donations
  add constraint donations_donation_type_check
  check (
    donation_type in (
      'Cash',
      'UPI',
      'Bank Transfer',
      'Item Donation',
      'monetary',
      'in_kind',
      'recurring'
    )
  );

alter table public.donations
  drop constraint if exists donations_monetary_amount_check;

alter table public.donations
  add constraint donations_monetary_amount_check
  check (
    donation_type in ('Item Donation', 'in_kind') or amount > 0
  );

-- 3. Update Admin Dashboard summary RPC to separate monetary payment types
--    (Cash, UPI, Bank Transfer, monetary, recurring) from Item Donations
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
      where donation_type not in ('Item Donation', 'in_kind')
    ), 0),
    'total_item_donations', coalesce((
      select count(*)
      from public.donations
      where donation_type in ('Item Donation', 'in_kind')
    ), 0),
    'total_available_items', coalesce((select sum(quantity) from public.inventory), 0),
    'total_donation_transactions', coalesce((select count(*) from public.donations), 0),
    'total_registered_users', coalesce((select count(*) from public.profiles), 0)
  ) into result;

  return result;
end;
$$;

-- 4. Update Public Impact Stats RPC to match monetary vs item donation separation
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
      where donation_type not in ('Item Donation', 'in_kind')
    ), 0),
    'total_donations_count', coalesce((
      select count(*) from public.donations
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
        group by purpose, donation_type
        order by latest_activity desc
        limit 4
      ) purpose_row
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;
