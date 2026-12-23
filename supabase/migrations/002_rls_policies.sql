-- ============================================================================
-- Migration 002: Row Level Security (RLS) Policies & Public Aggregate RPC
-- Run this SECOND in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- Enable RLS on all application tables
alter table public.profiles enable row level security;
alter table public.volunteers enable row level security;
alter table public.donors enable row level security;
alter table public.donations enable row level security;
alter table public.inventory enable row level security;
alter table public.resource_distributions enable row level security;

-- Helper function: checks if the current authenticated user is an admin
-- Uses SECURITY DEFINER to avoid recursive RLS checks on public.profiles
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

grant execute on function public.is_admin() to authenticated;

create or replace function public.get_my_profile_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

grant execute on function public.get_my_profile_role() to authenticated;

-- ----------------------------------------------------------------------------
-- 1. PROFILES RLS
-- ----------------------------------------------------------------------------
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

-- Regular users can update their own name/phone, but CANNOT change their role
drop policy if exists "profiles_update_own_non_role_or_admin" on public.profiles;
create policy "profiles_update_own_non_role_or_admin"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (
    public.is_admin()
    or (
      auth.uid() = id
      and role = public.get_my_profile_role()
      and role <> 'admin'
    )
  );

-- Only admins can insert profiles manually or delete profiles
drop policy if exists "profiles_admin_insert" on public.profiles;
create policy "profiles_admin_insert"
  on public.profiles for insert
  with check (public.is_admin());

drop policy if exists "profiles_admin_delete" on public.profiles;
create policy "profiles_admin_delete"
  on public.profiles for delete
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. VOLUNTEERS RLS
-- ----------------------------------------------------------------------------
drop policy if exists "volunteers_admin_all" on public.volunteers;
create policy "volunteers_admin_all"
  on public.volunteers for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "volunteers_select_own" on public.volunteers;
create policy "volunteers_select_own"
  on public.volunteers for select
  using (auth.uid() = user_id);

drop policy if exists "volunteers_insert_own" on public.volunteers;
create policy "volunteers_insert_own"
  on public.volunteers for insert
  with check (auth.uid() = user_id);

drop policy if exists "volunteers_update_own" on public.volunteers;
create policy "volunteers_update_own"
  on public.volunteers for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. DONORS RLS
-- ----------------------------------------------------------------------------
drop policy if exists "donors_admin_all" on public.donors;
create policy "donors_admin_all"
  on public.donors for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "donors_select_own" on public.donors;
create policy "donors_select_own"
  on public.donors for select
  using (auth.uid() = user_id);

drop policy if exists "donors_insert_own" on public.donors;
create policy "donors_insert_own"
  on public.donors for insert
  with check (auth.uid() = user_id);

drop policy if exists "donors_update_own" on public.donors;
create policy "donors_update_own"
  on public.donors for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. DONATIONS RLS
-- ----------------------------------------------------------------------------
drop policy if exists "donations_admin_all" on public.donations;
create policy "donations_admin_all"
  on public.donations for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "donations_select_own" on public.donations;
create policy "donations_select_own"
  on public.donations for select
  using (
    auth.uid() = created_by
    or exists (
      select 1 from public.donors d
      where d.id = donor_id and d.user_id = auth.uid()
    )
  );

drop policy if exists "donations_insert_own" on public.donations;
create policy "donations_insert_own"
  on public.donations for insert
  with check (
    auth.uid() is not null
    and created_by = auth.uid()
    and exists (
      select 1 from public.donors d
      where d.id = donor_id and d.user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 5. INVENTORY RLS
-- ----------------------------------------------------------------------------
drop policy if exists "inventory_admin_all" on public.inventory;
create policy "inventory_admin_all"
  on public.inventory for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "inventory_authenticated_read" on public.inventory;
create policy "inventory_authenticated_read"
  on public.inventory for select
  using (auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- 6. RESOURCE_DISTRIBUTIONS RLS
-- ----------------------------------------------------------------------------
drop policy if exists "distributions_admin_all" on public.resource_distributions;
create policy "distributions_admin_all"
  on public.resource_distributions for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "distributions_authenticated_read" on public.resource_distributions;
create policy "distributions_authenticated_read"
  on public.resource_distributions for select
  using (auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- 7. PUBLIC AGGREGATE IMPACT STATS RPC (Zero PII exposed)
-- ----------------------------------------------------------------------------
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
      where donation_type in ('monetary', 'recurring')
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

grant execute on function public.get_public_impact_stats() to anon, authenticated;
