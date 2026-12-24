# Lessons — corrections worth remembering

When an agent gets something wrong about this codebase and Abdul corrects it, add a
one-line rule here. Periodically promote recurring ones into `CLAUDE.md` §5 (Gotchas).

Format: `- YYYY-MM-DD — <the rule>. (why: <what went wrong>)`

---

- 2026-09-28 — Hand Abdul one self-contained migration, never "run A before B"; fold prerequisite cleanup into the same transaction. (why: the reconcile script was skipped and the recovery migration aborted.)

- 2026-09-28 — Before handing over a migration that adds unique payment indexes, preflight existing duplicates through read-only queries and prepare provider-verified reconciliation first. (why: historical pending checkouts blocked the recovery migration.)

- 2026-06-29 — Never compute or trust money on the client; the server recomputes
  every charge from the tutor's authoritative rate. (why: booking rows are inserted
  from the browser and amounts were tamperable.)
- 2026-06-29 — Middleware is `proxy.ts` (Next 16 rename), not `middleware.ts`.
  (why: an earlier note claimed there was no route protection.)
- 2026-06-29 — Payments are Waychit, not ModemPay. (why: stale docs referenced an
  abandoned ModemPay plan.)
- 2026-06-29 — `tutor_profiles.is_approved` / `verification_status` are locked by a
  DB trigger to the service role; set them only in `/api/admin/*`. (why: the RLS
  UPDATE policy let tutors self-approve and self-award badges.)
- 2026-07-26 — Verify security patch versions against the official release and
  run lint after dependency overrides. (why: an assumed patch and incompatible
  transitive override were corrected before shipping.)
- 2026-08-02 — Treat Supabase Auth email as a separate delivery channel from
  application Resend email; production Auth needs custom SMTP and canonical
  callback URLs. (why: app emails worked while resets and invitations failed.)
- 2026-09-01 — Public tutor visibility is enforced in Postgres by the
  `public_tutors` view (is_active + is_approved + the 90-day Basic grace), not by
  React. `isTutorPubliclyVisible` in the components is a redundant second check —
  do not describe it as the security boundary. (why: reported the browser filter
  as a gap when the view already covered it.)
- 2026-09-01 — The Supabase SQL editor connects as `postgres`, not `service_role`,
  so `auth.role()` is not 'service_role' there. Any trust-column trigger gated on
  that check silently reverts manual UPDATEs from the editor while still
  reporting success. Disable the trigger around the write, then re-enable it.
  (why: STEP 4 of a migration appeared to run twice and changed nothing.)
- 2026-12-21 — A page with no `metadata` of its own inherits the homepage's title
  and description, so Google sees it as a duplicate of the homepage. Every new
  public page needs its own title, description and canonical; a `'use client'`
  page gets them from a sibling `layout.tsx`. Private pages get
  `robots: { index: false, follow: true }`. (why: legal pages, tutor sign-up and
  login all shipped with the homepage title for months.)
- 2026-12-21 — Never disallow `/api/` in robots.ts: Google's renderer obeys
  robots.txt for the data a page fetches, so it would see empty pages.
- 2026-12-23 — `revoke all on <view> from public` does NOT touch Supabase's
  `anon`/`authenticated` roles: Supabase grants them ALL on every new table and
  view, and a simple view passes writes through to its table as the view owner,
  skipping RLS. Every public view must `revoke all ... from public, anon,
  authenticated` and then grant SELECT only. (why: public_tutors accepted anon
  UPDATE/DELETE for months; fixed by lock_public_views_dec2026_manual.sql.)
- 2026-12-23 — Never validate a redirect path with `startsWith('/') && !startsWith('//')`:
  browsers read `/\evil.com` as `//evil.com` and strip tabs. Use
  `getSafeRelativePath` in lib/safe-redirect.ts for every returnTo/next value.
- 2026-12-23 — A rule enforced only in a client component (e.g. "only families with
  a completed lesson can review") is not enforced. Writes that carry trust go
  through an API route, and the table gets restrictive no-write policies.
- 2026-12-24 — Supabase CAPTCHA protection, once on, rejects every sign-up,
  password sign-in, resend and reset request that has no token, including the
  admin login. Deploy the site key (NEXT_PUBLIC_TURNSTILE_SITE_KEY) first, then
  switch it on in Supabase. Any new form that calls supabase.auth sign-in/up must
  use `useCaptcha` + `CaptchaWidget` and pass `captchaToken`.
- 2026-12-24 — `next start` renames its process to `next-server`, so
  `pkill -f "next start"` misses it and a "restarted" server is really the old one.
  Stop a local server by port: `lsof -ti :3100 | xargs kill`. (why: a probe hit the
  old server and saved a test row in production tutor_requests.)
