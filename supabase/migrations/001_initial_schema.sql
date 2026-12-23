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
