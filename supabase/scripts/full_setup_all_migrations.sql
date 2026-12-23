-- ============================================================================
-- Migration 001: Initial Schema for NGO Donation & Resource Management System
-- Run this FIRST in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null unique,
  phone text not null default '' check (char_length(phone) <= 30),
  role text not null default 'user' check (role in ('admin', 'volunteer', 'donor', 'user')),
  created_at timestamptz not null default now()
);

-- Automatically create a profile when a user signs up in Supabase Auth.
-- Security: Never allow self-assignment to 'admin' from signup metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'user');
  if requested_role not in ('user', 'donor', 'volunteer') then
    requested_role := 'user';
  end if;

  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    requested_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. VOLUNTEERS
-- ----------------------------------------------------------------------------
create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) > 0),
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null check (char_length(trim(phone)) >= 7),
  address text not null default '',
  skills text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_volunteers_user_id on public.volunteers(user_id);

-- ----------------------------------------------------------------------------
-- 3. DONORS
-- ----------------------------------------------------------------------------
create table if not exists public.donors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) > 0),
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null check (char_length(trim(phone)) >= 7),
  address text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_donors_user_id on public.donors(user_id);

-- ----------------------------------------------------------------------------
-- 4. DONATIONS
-- ----------------------------------------------------------------------------
create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.donors(id) on delete restrict,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  donation_type text not null check (donation_type in ('monetary', 'in_kind', 'recurring')),
  purpose text not null check (char_length(trim(purpose)) > 0),
  payment_reference text not null default '',
  donation_date date not null default current_date,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint donations_monetary_amount_check check (
    donation_type = 'in_kind' or amount > 0
  )
);

create index if not exists idx_donations_donor_id on public.donations(donor_id);
create index if not exists idx_donations_date on public.donations(donation_date desc);

-- ----------------------------------------------------------------------------
-- 5. INVENTORY
-- ----------------------------------------------------------------------------
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  item_name text not null check (char_length(trim(item_name)) > 0),
  category text not null check (
    category in ('Food & Water', 'Medical Aid', 'Clothing', 'Education', 'Shelter', 'Equipment')
  ),
  quantity integer not null default 0 check (quantity >= 0),
  unit text not null default 'units' check (char_length(trim(unit)) > 0),
  condition text not null default 'new' check (condition in ('new', 'good', 'fair', 'needs_inspection')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_inventory_category on public.inventory(category);

create or replace function public.set_inventory_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_inventory_updated_at on public.inventory;
create trigger trg_inventory_updated_at
  before update on public.inventory
  for each row execute procedure public.set_inventory_updated_at();

-- ----------------------------------------------------------------------------
-- 6. RESOURCE_DISTRIBUTIONS
-- ----------------------------------------------------------------------------
create table if not exists public.resource_distributions (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory(id) on delete restrict,
  quantity_distributed integer not null check (quantity_distributed > 0),
  distribution_date date not null default current_date,
  recipient_name text not null check (char_length(trim(recipient_name)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_distributions_inventory_id on public.resource_distributions(inventory_id);
create index if not exists idx_distributions_date on public.resource_distributions(distribution_date desc);

-- Atomic stock verification and deduction when distributing inventory
create or replace function public.handle_resource_distribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  available_qty integer;
begin
  if tg_op = 'INSERT' then
    select quantity into available_qty
    from public.inventory
    where id = new.inventory_id
    for update;

    if available_qty is null then
      raise exception 'Inventory item not found.';
    end if;

    if available_qty < new.quantity_distributed then
      raise exception 'Insufficient inventory stock. Available: %, Requested: %', available_qty, new.quantity_distributed;
    end if;

    update public.inventory
    set quantity = quantity - new.quantity_distributed
    where id = new.inventory_id;

    return new;
  elsif tg_op = 'DELETE' then
    update public.inventory
    set quantity = quantity + old.quantity_distributed
    where id = old.inventory_id;

    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_handle_resource_distribution on public.resource_distributions;
create trigger trg_handle_resource_distribution
  after insert or delete on public.resource_distributions
  for each row execute procedure public.handle_resource_distribution();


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


-- ============================================================================
-- Migration 003: Realtime Publication & Admin Dashboard DB Calculations RPC
-- Run this THIRD in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Safely add all 6 tables to supabase_realtime publication so Admin Dashboard
--    updates automatically on INSERT, UPDATE, or DELETE.
do $$
declare
  tbl text;
  tables text[] := array[
    'profiles',
    'volunteers',
    'donors',
    'donations',
    'inventory',
    'resource_distributions'
  ];
begin
  foreach tbl in array tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;

-- 2. Admin-only RPC for exact PostgreSQL aggregate counts and sums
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
      select sum(amount) from public.donations where donation_type = 'monetary'
    ), 0),
    'total_available_items', coalesce((select sum(quantity) from public.inventory), 0),
    'total_donation_transactions', coalesce((select count(*) from public.donations), 0),
    'total_registered_users', coalesce((select count(*) from public.profiles), 0)
  ) into result;

  return result;
end;
$$;

grant execute on function public.get_admin_dashboard_summary() to authenticated;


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


-- ============================================================================
-- Migration 006: Security Hardening (Search Path & Function Execute Grants)
-- ============================================================================

-- 1. Pin search_path on set_inventory_updated_at()
create or replace function public.set_inventory_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 2. Revoke PUBLIC and anon execute access on trigger & authenticated-only functions
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_resource_distribution() from public, anon, authenticated;

revoke all on function public.get_admin_dashboard_summary() from public, anon;
grant execute on function public.get_admin_dashboard_summary() to authenticated;

revoke all on function public.get_my_profile_role() from public, anon;
grant execute on function public.get_my_profile_role() to authenticated;

revoke all on function public.get_volunteer_status(uuid) from public, anon;
grant execute on function public.get_volunteer_status(uuid) to authenticated;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;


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


-- ============================================================================
-- Migration 010: Explicit Data API (PostgREST) Role Grants
-- Required when Supabase Data API auto-grants are disabled for new tables.
-- All row access remains strictly enforced by Row Level Security (RLS).
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- Public & authenticated read for NGO UPI/payment settings; admin-only write via RLS
grant select on public.ngo_payment_settings to anon, authenticated;
grant insert, update, delete on public.ngo_payment_settings to authenticated;

-- Authenticated table grants (all row permissions enforced by RLS policies)
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.volunteers to authenticated;
grant select, insert, update, delete on public.donors to authenticated;
grant select, insert, update, delete on public.donations to authenticated;
grant select, insert, update, delete on public.inventory to authenticated;
grant select, insert, update, delete on public.resource_distributions to authenticated;
grant select, insert, update, delete on public.donation_opportunities to authenticated;
