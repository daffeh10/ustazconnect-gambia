-- Public request board, December 2026. One self-contained script; safe to run twice.
-- Run in the Supabase SQL editor BEFORE the matching code is deployed: it only
-- adds things, so the live site keeps working, and the new /requests page then
-- works from its first minute. Needs supabase/growth_nov2026_manual.sql first
-- (it created tutor_requests; already run in production).
--
-- What it does:
-- 1. tutor_requests gets the fields an admin uses to approve a request for the
--    public board. Nothing is public until an admin ticks it in /admin/requests.
-- 2. public_tutor_requests: the ONLY public window onto requests. It exposes the
--    subject, the area, the admin's short note and the date. Never the family's
--    name, phone or their own notes. Open requests only, for 60 days.
-- 3. tutor_request_interests: "I can teach this" offers from tutors. Written only
--    by the server (service role); RLS on with no policies, so the public anon
--    key can neither read nor write it.

begin;

alter table public.tutor_requests
  add column if not exists is_public boolean not null default false,
  -- Written by an admin, shown to tutors. Never the family's own words.
  add column if not exists public_note text,
  add column if not exists published_at timestamptz,
  add column if not exists tutors_notified_at timestamptz,
  add column if not exists tutors_notified_count integer not null default 0;

create index if not exists tutor_requests_public_idx
  on public.tutor_requests (published_at desc)
  where is_public = true;

create or replace view public.public_tutor_requests
with (security_barrier = true)
as
select
  id,
  subject,
  location,
  public_note,
  published_at
from public.tutor_requests
where is_public = true
  and status in ('new', 'contacted')
  and published_at >= now() - interval '60 days';

-- "public" is Postgres's pseudo-role; Supabase's anon and authenticated roles
-- are granted ALL on new views separately, and this simple view would pass
-- their writes straight through to tutor_requests. Revoke all three, then give
-- back read access only. (See lock_public_views_dec2026_manual.sql.)
revoke all on public.public_tutor_requests from public, anon, authenticated;
grant select on public.public_tutor_requests to anon, authenticated;

create table if not exists public.tutor_request_interests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  request_id uuid not null references public.tutor_requests (id) on delete cascade,
  tutor_id uuid not null references public.tutor_profiles (id) on delete cascade,
  message text,
  unique (request_id, tutor_id)
);

create index if not exists tutor_request_interests_tutor_idx
  on public.tutor_request_interests (tutor_id, created_at desc);

alter table public.tutor_request_interests enable row level security;
revoke all on public.tutor_request_interests from anon, authenticated;

commit;

-- Check:
--   select count(*) from public.public_tutor_requests;          -- 0 until you approve one
--   select count(*) from public.tutor_request_interests;        -- 0
--   select has_table_privilege('anon', 'public.tutor_requests', 'SELECT');           -- false
--   select has_table_privilege('anon', 'public.public_tutor_requests', 'SELECT');    -- true
--   select has_table_privilege('anon', 'public.public_tutor_requests', 'UPDATE');    -- false
--   select has_table_privilege('anon', 'public.tutor_request_interests', 'SELECT');  -- false
