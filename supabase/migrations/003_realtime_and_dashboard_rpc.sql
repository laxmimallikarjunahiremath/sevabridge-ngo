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
