-- Growth changes, November 2026. One self-contained script; safe to run twice.
-- Run in the Supabase SQL editor AFTER the matching code is deployed.
--
-- 1. tutor_requests: "find me a tutor" leads from families whose search found
--    nobody. Written only by the server (service role); RLS is on with no
--    policies, so the public anon key can neither read nor write it.
-- 2. tutor_profiles.profile_nudge_sent_at: when a tutor was last sent the
--    "complete your profile" reminder. ADDING THIS COLUMN SWITCHES THE REMINDER
--    ON: an approved tutor whose profile is missing a photo, introduction,
--    teaching days, travel areas or a monthly package gets one email, and then
--    at most one more every 60 days while something is still missing. A tutor
--    with a complete profile is never emailed. The first emails go out at the
--    next 08:00 UTC maintenance run after this script.

begin;

create table if not exists public.tutor_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  phone_digits text not null,
  subject text not null,
  location text not null,
  details text,
  source text,
  -- Worked by hand for now: new -> contacted -> matched / closed.
  status text not null default 'new',
  admin_note text
);

create index if not exists tutor_requests_created_at_idx
  on public.tutor_requests (created_at desc);
create index if not exists tutor_requests_phone_digits_idx
  on public.tutor_requests (phone_digits, created_at desc);

alter table public.tutor_requests enable row level security;
revoke all on public.tutor_requests from anon, authenticated;

alter table public.tutor_profiles
  add column if not exists profile_nudge_sent_at timestamptz;

commit;

-- Check:
--   select count(*) from public.tutor_requests;
--   select count(*) from public.tutor_profiles where profile_nudge_sent_at is null;
