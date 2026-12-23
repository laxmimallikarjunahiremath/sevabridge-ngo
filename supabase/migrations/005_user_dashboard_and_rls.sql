-- ============================================================================
-- Migration 005: Volunteer Status, Donation Opportunities & Strict User RLS
-- Run this FIFTH in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Add status column to public.volunteers (only admins can approve/activate)
alter table public.volunteers
  add column if not exists status text not null default 'pending'
  check (status in ('pending', 'approved', 'active', 'inactive'));

-- 2. Tighten volunteers RLS so users can view/edit only their own record
--    and CANNOT self-approve their volunteer status.
drop policy if exists "volunteers_insert_own" on public.volunteers;
create policy "volunteers_insert_own"
  on public.volunteers for insert
  with check (
    auth.uid() = user_id
    and status = 'pending'
  );

-- Helper function to read volunteer status without recursive RLS evaluation
create or replace function public.get_volunteer_status(vol_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select status from public.volunteers where id = vol_id;
$$;

grant execute on function public.get_volunteer_status(uuid) to authenticated;

drop policy if exists "volunteers_update_own" on public.volunteers;
create policy "volunteers_update_own"
  on public.volunteers for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and status = public.get_volunteer_status(id)
  );

-- 3. Restrict resource_distributions strictly to administrators (protects recipient_name privacy)
drop policy if exists "distributions_authenticated_read" on public.resource_distributions;

-- 4. Create donation_opportunities table for live relief campaigns/drives
create table if not exists public.donation_opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  category text not null check (
    category in ('Food & Water', 'Medical Aid', 'Clothing', 'Education', 'Shelter', 'General Relief')
  ),
  description text not null default '',
  target_amount numeric(12, 2) not null default 0 check (target_amount >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.donation_opportunities enable row level security;

drop policy if exists "opportunities_admin_all" on public.donation_opportunities;
create policy "opportunities_admin_all"
  on public.donation_opportunities for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "opportunities_authenticated_read" on public.donation_opportunities;
create policy "opportunities_authenticated_read"
  on public.donation_opportunities for select
  using (auth.role() = 'authenticated' and is_active = true);
