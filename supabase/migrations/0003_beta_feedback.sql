-- UJI Desk: BETA ONLY. Feedback from testers, sent from the backpack's Feedback page.
-- Run once: Supabase dashboard → SQL Editor → paste → Run. Doesn't depend on 0001/0002.
--
-- Deliberately open: anyone with the site (signed in or not) can add feedback and
-- read all of it, since the testers are trusted friends. Nobody can edit or delete
-- through the app; do that from the dashboard. Remove before launch, along with the
-- app code (search the source for "BETA ONLY"):
--
--   drop table public.beta_feedback;

create table public.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(btrim(body)) > 0 and char_length(body) <= 4000),
  created_at timestamptz not null default now()
);

alter table public.beta_feedback enable row level security;

create policy "Anyone can send feedback" on public.beta_feedback
  for insert to anon, authenticated with check (true);
create policy "Anyone can read feedback" on public.beta_feedback
  for select to anon, authenticated using (true);

grant select, insert on public.beta_feedback to anon, authenticated;
