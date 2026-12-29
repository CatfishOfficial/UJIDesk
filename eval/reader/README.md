# Photo reader eval

Checks how well the photo reader reads worksheet problems, and how fast and how cheaply.

It draws about 90 worksheet pages and sends each one to the real reader. Then it checks that the tool that opens gives the right answer. Each page has one problem, and some have a second problem beside it.

- **Figures:** practice problems for the 7 shape tools, drawn as figures. The drawings vary the way real photos do: printed or handwritten, turned, mirrored, blurred, tilted, on lined paper, sometimes with no letters.
- **Classics:** the 10 figures that real photos were misread on.
- **Text:** 24 word problems for the other tools, plus a few stories.
- **Reported:** real photos students sent with "Wrong? Send this photo", once you've confirmed their answers (below).

## Running it

```sh
npm run eval:reader -- --dry               # draw the pages and check the answer key (free, no key needed)
npm run eval:reader                        # the new reader, as the app runs it
npm run eval:reader -- --reader baseline   # the reader from before the rebuild
npm run eval:reader -- --prompt previous   # the new reader with the longer 2026-12-28 prompt
npm run eval:reader -- --effort none --px 1536 --only pythag,classic
```

It needs `OPENAI_API_KEY` in `.env.local`, and never prints the key. A full run costs about a dollar on gpt-6.1-terra. Use `--only` to try a few pages first.

The other flags are listed at the top of `run.ts`.

## What comes out

The pages, a JSON report and an HTML report go in `eval/reader/out/`, which git ignores. The HTML report shows each page beside what was read.

The table it prints:

- **right:** the tool opened with the right answer. This is the number that matters.
- **tool:** it picked the right tool.
- **sure:** it opened the tool straight away, with no second look.
- **sure✗:** it opened straight away and was wrong. This is the worst kind of miss, so keep it near 0.
- **reread:** the share of pages that got a second, careful read.
- **first50, p50, p90:** in seconds, the time to the first words, and the middle and slow end of the time to open the tool.
- **¢/pg:** the cost per page.

## Adding a case

- **A figure:** add it to `CLASSICS` in `cases.ts`. Give its drawing, its words, the facts a perfect reader would read, and the tool and inputs it should open.
- **A word problem:** add it to `TEXT`.

Then run `--dry`. It checks that every answer key solves, and that the perfect reading routes to it.

## Real photos students sent

Students can send a photo the reader got wrong. The photos land in the `reader_reports` table in Supabase. Only the dashboard can read them.

1. In the Supabase dashboard, open Table editor → `reader_reports` → Export → CSV.
2. Run `npm run eval:reader:import -- ~/Downloads/reader_reports_rows.csv`.
3. Open `eval/reader/reported/cases.json`. For each report, look at its photo (same folder) and check `expect`, the tool and inputs a right reading opens. When the student fixed the tool before sending, their fix is already there. Then set `"confirmed": true`.
4. Run `npm run eval:reader -- --only reported`.

Running the import again adds only new reports and keeps your edits. `eval/reader/reported/` holds students' homework, so git ignores it. Once a report is imported, clear the table to make room (`delete from public.reader_reports;` in the SQL editor), because it holds at most 1,000.
