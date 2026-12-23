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
