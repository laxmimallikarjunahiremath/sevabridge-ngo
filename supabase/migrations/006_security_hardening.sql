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
