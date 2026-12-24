-- URGENT security fix, 23 December 2026. Safe to run twice. Run it on its own,
-- as soon as possible; it needs no code deploy and changes nothing visible.
--
-- THE HOLE
-- Supabase gives the anon and authenticated roles ALL rights on every new table
-- and view in the public schema. Earlier scripts ran
--   revoke all on public.public_tutors from public;
-- but "public" is Postgres's built-in pseudo-role, not Supabase's anon role, so
-- anon kept INSERT, UPDATE and DELETE on the view. public_tutors is a simple
-- view, so Postgres passes writes through to tutor_profiles, and because a view
-- runs with its owner's rights, row-level security on tutor_profiles is skipped.
--
-- Probed 23 Dec 2026 with the public anon key against an id that does not exist
-- (no row could change): PATCH and DELETE on public_tutors were ACCEPTED (200 /
-- 204) instead of refused. Anyone could therefore have edited or deleted every
-- listed tutor's profile, including hourly_rate, which bookings are priced from.
--
-- THE FIX
-- Take every write right on the public views away from the public roles. They
-- keep SELECT, so the site works exactly as before.

begin;

revoke insert, update, delete, truncate, references, trigger
  on public.public_tutors from anon, authenticated;

revoke insert, update, delete, truncate, references, trigger
  on public.public_tutor_packages from anon, authenticated;

commit;

-- CHECK (both must return false):
--   select has_table_privilege('anon', 'public.public_tutors', 'UPDATE');
--   select has_table_privilege('anon', 'public.public_tutors', 'DELETE');
-- And the site must still list tutors (both must return true):
--   select has_table_privilege('anon', 'public.public_tutors', 'SELECT');
--   select has_table_privilege('anon', 'public.public_tutor_packages', 'SELECT');
--
-- WORTH A LOOK AFTERWARDS: did anyone use the hole? Compare the listed tutors'
-- rates, bios and photos with what they expect, and check updated_at:
--   select id, name, hourly_rate, updated_at from public.tutor_profiles
--   where is_approved = true order by updated_at desc;
