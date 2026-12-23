-- ============================================================================
-- Secure Administrator Setup Script (Run ONLY in Supabase SQL Editor)
--
-- IMPORTANT:
-- 1. First create the administrator account inside Supabase Dashboard ->
--    Authentication -> Users -> "Add user" (with email & strong password,
--    and "Auto Confirm User" enabled), OR have the admin sign up via /register.
-- 2. Never hardcode admin passwords in frontend code or allow public admin
--    role selection during registration.
-- 3. Run the UPDATE statement below in the Supabase SQL Editor to grant the
--    admin role in public.profiles:
-- ============================================================================

update public.profiles
set role = 'admin'
where email = 'replace-with-admin-email@example.com';

-- Verify the administrator role was assigned:
select id, full_name, email, role, created_at
from public.profiles
where role = 'admin';
