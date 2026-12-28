-- UJI Desk: photos the photo reader got wrong, sent by students from the import window
-- or from a tool's "From your photo" chip. They become eval cases
-- (eval/reader/import-reports.ts), so the reader can be measured on real photos.
-- Run once: Supabase dashboard → SQL Editor → paste → Run. Doesn't depend on 0001–0003.
--
-- Send-only: anyone with the site (signed in or not) can add a report, and nobody can
-- read, change or delete one through the app. Only the dashboard sees them. Reports
-- are anonymous: no account, address or device is stored with them.
--
-- A cap keeps a flood of reports from filling the database (which would stop accounts
-- and notes working too): at most 100 an hour and 1,000 in all. Export them, then clear
-- them out to make room:
--
--   delete from public.reader_reports;
--
-- To remove this feature's table entirely:
--
--   drop table public.reader_reports;
--   drop function public.reader_reports_cap();

create table public.reader_reports (
  id uuid primary key default gen_random_uuid(),
  -- The photo as the reader saw it: a JPEG data URL, at most 1024 px on its long edge.
  photo text not null check (photo like 'data:image/jpeg;base64,%' and char_length(photo) <= 700000),
  -- What the reader read (src/data/reader/reading.ts).
  reading jsonb check (reading is null or pg_column_size(reading) <= 20000),
  -- The tool and inputs after the student fixed them, when the report came from the tool.
  fixed jsonb check (fixed is null or pg_column_size(fixed) <= 4000),
  -- The student's own words on what went wrong.
  note text check (note is null or char_length(note) <= 500),
  -- The model that read it.
  model text check (model is null or char_length(model) <= 80),
  created_at timestamptz not null default now()
);

create index reader_reports_created_at on public.reader_reports (created_at);

alter table public.reader_reports enable row level security;

create policy "Anyone can send a report" on public.reader_reports
  for insert to anon, authenticated with check (true);

-- Insert only. With no select grant, the app can't read reports back.
grant insert on public.reader_reports to anon, authenticated;

-- Runs as the table's owner, so it can count rows the sender can't see.
create function public.reader_reports_cap() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.reader_reports where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'reader reports: too many this hour' using errcode = 'P0001';
  end if;
  if (select count(*) from public.reader_reports) >= 1000 then
    raise exception 'reader reports: full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.reader_reports_cap() from public;

create trigger reader_reports_cap before insert on public.reader_reports
  for each row execute function public.reader_reports_cap();
