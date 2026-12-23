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
