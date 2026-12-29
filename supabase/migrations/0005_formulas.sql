-- UJI Desk: saved formulas from the Formula window, one row each, synced like desks.
-- Run after 0001_accounts.sql: Supabase dashboard → SQL Editor → paste → Run.
-- Until it's run, formulas still work but stay on each device. Safe to run again:
-- it keeps any formulas already saved.

create table if not exists public.formulas (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  -- The formula itself: { lines, values, find, sigFigs, angle }, as the app saves it.
  body jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id)
);

alter table public.formulas enable row level security;

drop policy if exists "Students read their own formulas" on public.formulas;
create policy "Students read their own formulas" on public.formulas
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Students add their own formulas" on public.formulas;
create policy "Students add their own formulas" on public.formulas
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Students update their own formulas" on public.formulas;
create policy "Students update their own formulas" on public.formulas
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Students delete their own formulas" on public.formulas;
create policy "Students delete their own formulas" on public.formulas
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.formulas to authenticated;

-- Ask the API to pick up the new table now, rather than in a few minutes.
notify pgrst, 'reload schema';
