-- Reviews can only be written by the server, December 2026. Safe to run twice.
-- Run in the Supabase SQL editor AFTER the matching code is deployed (the old
-- code wrote reviews from the browser; the new code goes through /api/reviews).
--
-- THE GAP
-- The rule "only a family with a completed lesson can review" was checked only
-- in the browser, and the browser chose the star rating and the name shown. Any
-- signed-in account could insert reviews directly with the public key: unlimited
-- 5-star (or 1-star) reviews for any tutor, under any name.
--
-- THE FIX
-- /api/reviews now checks everything on the server. These restrictive policies
-- stop the public roles writing to reviews at all, the same pattern already used
-- for payments and bookings. Reading reviews is unchanged. The server uses the
-- service-role key, which these policies do not apply to.

begin;

drop policy if exists reviews_server_insert_only on public.reviews;
create policy reviews_server_insert_only on public.reviews as restrictive
  for insert to anon, authenticated with check (false);

drop policy if exists reviews_server_update_only on public.reviews;
create policy reviews_server_update_only on public.reviews as restrictive
  for update to anon, authenticated using (false) with check (false);

drop policy if exists reviews_server_delete_only on public.reviews;
create policy reviews_server_delete_only on public.reviews as restrictive
  for delete to anon, authenticated using (false);

commit;

-- CHECK: leaving a review on the live site still works for a family with a
-- completed lesson, and the reviews on tutor profiles still show.
--
-- WORTH A LOOK: reviews from accounts that never had a completed lesson with the
-- tutor were possible until now. This lists any:
--   select r.id, r.tutor_id, r.family_name, r.rating, r.created_at
--   from public.reviews r
--   where not exists (
--     select 1 from public.lessons l
--     where l.family_id = r.family_id and l.tutor_id = r.tutor_id and l.status = 'completed'
--   );
