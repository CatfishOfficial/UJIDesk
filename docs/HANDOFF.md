# Handoff: Terminal, Python and what's left

For the next agent picking up the Terminal / Python work in UJI Desk. Phases 0–2 of the plan are done, deployed and tested by the owner. This file lists what's left (Phase 3 and later), what still needs a real-browser check, and how to work in this repo without tripping over its quirks.

Read the README's **Terminal**, **Python** and **Scratchpad Code mode** rows (under *What works*) and the *Component map* first. They describe what exists. This file only covers what's next.

---

## 2026-12-28

- **Photo reader rebuilt** (branch `reader-redo`, merged into `customize`): the model only copies a photo's words and its figure as facts in a fixed vocabulary, and `src/data/reader/route.ts` picks and fills the tool. It adds an automatic careful second read when the checks catch something, cropping for worksheets, the photo kept beside the tool, per-student limits, and misread reports. HOW-UJI-WORKS §10 has how it fits together. The old `recognitionSchema.ts` and `recognitionPrompt.ts` are gone; `eval/reader/baseline/` keeps a copy of them so the eval can compare.
- **Eval** (`eval/reader/`): `npm run eval:reader -- --dry` passes (90 pages; every answer key solves and every perfect reading routes to it). **No live numbers yet:** there was no `OPENAI_API_KEY` in `.env.local`. With a key, run the baseline and the new reader (`--reader baseline`, then the default), terra at `none` vs `low`, and 1024 vs 1536 px, and record the numbers here. Targets: geometry answer-right at 90% or more, quick-read p50 ≤ 4 s and p90 ≤ 8 s.
- **Misread reports:** checked in headless Chromium with the reader and Supabase faked (sent from the review, sent from the tool's photo chip with the student's fix, and the not-switched-on message). `0004_reader_reports.sql` still has to be run in the Supabase SQL editor. `npm run eval:reader:import` turns the table's CSV export into eval cases; the photos stay out of git.
- **Still for the owner on a real deploy:** real photos, especially the old misreads; signed-in vs signed-out limits; and on Vercel, that no `RECOGNIZE_*` variable still names a gpt-5 model or `minimal`.

## 2026-12-21

- **Retired OpenAI models replaced:** OpenAI shut down `gpt-5`, `gpt-5-mini` and `gpt-5-nano` on 2026-12-11. The photo reader now defaults to `gpt-6.1-terra` (quick at low effort, careful at medium) and the Terminal's `ai` uses `gpt-6-luna` at effort `none`. The gpt-6 models don't take `minimal`, so an old `RECOGNIZE_EFFORT=minimal` now counts as `none`. On Vercel, any `RECOGNIZE_MODEL*` value that still names a gpt-5 model has to be changed or cleared.

## 2026-12-06

- **Big Fish back to chunky pixels:** the bowl-resolution drawing looked too detailed next to every other fish. It's a 20×15 sprite again, scaled 4× so its pixels line up with the bowl, still pressed into the glass (pale where it touches, squashed lips, crumpled tail, fin flat against the surface). Its breath is a second pixel frame now, not a CSS scale. Checked in headless Chrome; still for the owner to look at on a real screen.
- **Big Fish and 4D Fish redrawn:** the Big Fish is now pressed into the bowl's glass instead of a scaled-up sprite, and the 4D Fish is a real tesseract (four copies, turning through the fourth dimension). Details in HOW-UJI-WORKS §19.
- **Fish batch 5, secret and seasonal:** Perfect Set Fish (a perfect ten-question set) and Insomniac Fish (a da Ship trip between 2 and 4 AM; a "GO TO BED" sign in its bowl after 11 PM) are secret, found with `findSecretFish` like the Squished Fish. Finals Fish and Winter Break Fish only bite in season (`data/seasons.ts`, default dates from the owner's notes; change them there if the district differs). HOW-UJI-WORKS §19 has the details. Checked in headless Chrome: all four in the bowl, the sign (with the timezone moved to 4 AM), and the catch log's Seasonal group. Still for the owner to try: a real perfect ten, and (if anyone's up) a 2 AM trip.
- **Fish batch 4, the wacky tier:** seven fish above legendary (1 cast in 100): School Bus, Big Fish, Crockpot, Black Hole, 4D, Hatsune Mikoi and Hydra. HOW-UJI-WORKS has what each does. Two of them reach outside the bowl. The Black Hole's click can clear the desk, the same reset as Close every window (it asks twice, and Undo is in the toast). The Hydra grows extra bowls (`growHeads` in `store.ts`), the only exception to one bowl per desk; picking another fish removes them. Checked in headless Chrome: every fish at rest and clicked, the desk being eaten and undone, the Hydra's bowls growing and calming, feeding, and the catch log. Still for the owner to try on a real screen: the black-hole spiral with many windows, and the Hydra on a small screen.
- **Over-time stickers spaced out:** Matcha, Gold star and Trophy bass all used to come in a student's first set (first solve, first set, 50 points). They now need 10 problems solved, 3 sets finished and 300 points earned (first tried as 25 / 10 / 1,000, which the owner found too slow: later stickers will cover the long game) (`MATCHA_SOLVED`, `GOLDSTAR_SETS`, `BASS_POINTS` in `data/stickers.tsx`). Anyone who already has them keeps them. The subject (mastery) stickers are unchanged.

## 2026-12-05

- **Notes sync** (`2afdf1c`): a missing notes table no longer switches notes off for the whole session. Sync asks again every 3 minutes and before sign-out, and students are told while notes are only on their device. `0002_notes.sql` is now safe to re-run. The owner ran it on the live project the same day and confirmed notes sync across devices.
- **Browser checks:** the owner has tried everything in the "Checked in headless Chromium" lists below, and the "Still to verify" list.
- **`docs/HOW-UJI-WORKS.md`** is the whole-app explainer, now covering everything through `07dc5c4`.
- **Prompt and token optimisation** for the photo reader and `ai` is the owner's ongoing work (now `data/reader/prompt.ts` and `api/`; see 2026-12-28). Check with them, and run the eval, before changing it.
- **Beta feedback, same day** (`c4424ab`, `c39935c`, then the easter egg commit): Lewis dots in the periodic table's element facts; the backpack slam easter egg (5 slams → the secret Squished Fish, plus Invert colours and Black & white buttons at the bottom of Home). The egg is the one deliberate exception to "only practice and da Ship grant things", at the owner's request. The owner found it far too easy, so it now counts only a hard drag of the scroll bar itself (no wheel, trackpad or touch), measured in thumb pixels. Checked in headless Chrome with real input: hard wheel spins and normal drags never count, ~2 px/ms drags rarely do, ~4.5 px/ms yanks always did; the owner then asked for a little harder, then a touch more, so it's now 4.5 px/ms over 140px (was 3 over 90, then 4 over 120). If it still needs tuning, it's `speed` and `travel` in `SLAM_DEFAULTS` (`state/slam.ts`).
- **Terminal log download is back:** the engine's built-in `export` (scrollback as .txt) had been replaced by `export <window>` of the same name. It's now `log`, and `export log` runs it.

## Science batch, 2026-12-03 (afternoon)

Six pieces of beta feedback, plus the owner's request to redesign how the periodic table lays out. The owner said to push each feature to `main`; that held for this batch only.

| Commit | What shipped |
| --- | --- |
| `5fb5823` | `config` lists and changes the desk's settings too (theme, grid, motion, tips, scale, snapping). There is one table, `terminal/appSettings.ts`, shared with the `theme` and `scale` commands. `purge config` still resets only the terminal's own settings. |
| `76e9939` | Atom model: a charge stepper, a **Usual ion** button, and **Valence electrons** and **Charge** rows. Ions are drawn and named (chloride ion, iron(III) ion). New functions: `bohr.ts` `ionFacts` / `valenceOf` / `commonCharge`, and `chem/names.ts`. |
| `a1daad8` | The periodic table always fits its window. `science/ptLayout.ts` (tested) works out one cell size from width *and* height. The panel goes beside the table, under it, or folds into a strip with a details card; narrow windows get menus in the top bar. |
| `dae1260` | New **Bonding** window (one catalog entry; the separate Ionic and Covalent entries were dropped later). The engine is `science/chem/`: `formula`, `ionic`, `lewis` (finds the skeleton by trying trees and scoring them), `vsepr` (shapes and 3D positions), `polarity`, `compounds`, `analyze`. The window is `BondingTool.tsx`, `bonding/LewisDiagram.tsx` (SVG) and `bonding/MoleculeCanvas.tsx` (3D). |
| `fa47333` | Periodic table: a **Bond** button; formulas in the search box (case matters, so CO ≠ Co) with a compound card; suggestions for the picked elements. |
| (this one) | Terminal `bond` and `molar`. |

**Checked in headless Chromium, not by the owner yet.** Please try:
1. **Periodic table:**
   - resize it from tiny up to full screen;
   - nothing should scroll or clip;
   - in small windows, try the Details strip.
2. **Bonding:**
   - H2O, CO2, C2H4, CH4O, NaCl, MgCl2, Fe, O (switch iron's charge) and SF4;
   - drag the 3D model and turn on Show dipoles;
   - check dark mode.
3. **Periodic table, compounds:** type H2O in the search box and press Bond; shift-pick Na and Cl and press Bond.
4. **Atom model:** Usual ion on Na and on Cl.
5. **Terminal:** `config`, `config theme dark`, `bond H2O`, `molar Ca(OH)2`.

**Notes for the next agent:**
- **Lewis limits:** up to 5 backbone atoms (anything but H and halogens) and 16 atoms in all. Anything bigger, polyatomic ions, and metals together get "facts" (molar mass and composition) with the reason.
- **H₂SO₄-style acids** are drawn with octets (S +2), not expanded double bonds. That was deliberate, to keep to the octet rule as taught.
- **Polarity** ignores bonds with ΔEN < 0.4, the usual classroom cut-off, so O₃ comes out nonpolar.

## Overnight, 2026-12-02 to 03

The owner left an agent working through the night: six pieces of beta feedback, a terminal `export` the owner asked for, then the safe parts of Phase 3. That night the owner said to push each finished feature straight to `main`; that applied only to that night. Every push had both typechecks, all tests (434 → 506) and a production build passing.

| Commit | What shipped |
| --- | --- |
| `384726a` | Sticky notes: no stray line under the text while typing. The global focus ring was being clipped to its bottom edge. |
| `6964596` | Grapher math boxes: drag to select (across fractions and exponents, Desmos-style), double-click for a word, triple-click for the line. |
| `83866d0` | Graph tables: **Fit a curve** (linear … sinusoidal, nine models) with data-based starting guesses, R² (and r for lines), a residuals table, the residual list `e_1`, and **Plot residuals**. |
| `af964dd` | Explain this curve: polynomials up to degree 10 (exact roots, factored form, end behaviour); rational functions (holes, vertical, horizontal and slant asymptotes, domain), with dashed asymptotes and open-circle holes on the paper. |
| `812c922` | `lim_(x→a)`, one-sided and at ∞; `f^(-1)(v)` and `y = f^(-1)(x)`; a definite integral on its own line shades its area; **Take it further** on the card (derivative, inverse, area under it). |
| `6645e41` | New **Atom model** window: an animated Bohr model of any element, plus an **Atom** button and a live mini-atom on the periodic table's element card. |
| `3e9c6af` | Terminal `export <window\|desk\|list> [--copy\|--print] [--ink]`: everything a window holds as JSON. A graph also gets an outline of its folders and lines, with each line's results. |
| `7907e67` | Phase 3.3: `tokens`/`stats`, `fish` (`pick`), `decor` (`toggle`), `stickers` (`place`), `bowl`, `ship`. Ownership is checked in the command and again in `DeskEnv.arcadeOps`. |
| `c255050` | Phase 3.4: `import` opens the backpack's photo reader. Its open state moved into `useUI.importOpen`. |
| `d947bfa` | Phase 3.5: `fire`, `fireworks` and the rain, ported from `~/UJIFrame/web/UJICore.js`. Reworked the next morning so glitter is a config, as in UJI Core (see Phase 3 item 5). |
| `69be7f2` | Phase 3.2: answers typed in advance for `input()`: the scratchpad's **Input** box and `py --input "a\nb"`, with a clear message when they run out. |

**Checked in headless Chromium, not by the owner yet.** Ask the owner to try each of these on the deployed site:

1. Grapher:
   - drag-select in an expression;
   - **Fit a curve** on a table, then Residuals, then Plot residuals;
   - an asymptote and a hole, e.g. `y = (x-2)/((x-2)(x+3)) + 1`;
   - type a limit with the keypad's new f(x) row;
   - **Take it further**, then **Area under it**.
2. Atom model: open it from the periodic table, and check it in dark mode.
3. Sticky note: click into the text; no line should appear above the colour dots.
4. Terminal: `export graph`, `fish`, `import`, `config glitter lively` (then a slow chain like `wait 3s ; echo hi`, and a `purge`), and `py --input "Ada" -c "print(input())"`.
5. Scratchpad: the Input box, on a narrow pad.

**Notes for the next agent:**
- `src/components/MoveNotice.tsx` warns everyone that uji.cail.website moves to desk.uji.website on 2026-12-07, until they click Got it (`localStorage['uji.moveNotice']`). It never shows on desk.uji.website. Delete it (and its line in `Toasts.tsx` and its `.move-notice` CSS) once the old address is gone.
- On the owner's Kali Linux machine, Node, npm and Chromium are all on PATH. Plain `npx tsc`, `npx vitest` and `npx vite` work there, so the Electron workaround below is only for the school laptop.
- You can take screenshots of the app on that machine by driving headless Chromium over CDP from a scratch script against `vite` on a local port. Keep such scripts out of the repo.
- If such a script reaches into the stores with `import('/src/state/store.ts')`, restart `vite` after editing anything the store imports. After a hot reload, the app imports a `?t=` copy of the module, and the script ends up with a second store that nothing renders.
- New code: grapher math in `src/math/graph/` (`regModels.ts`, `polyfit.ts`, `calculusLines.ts`, plus `lim`, inverses and `nodeText` in `parse.ts` / `compile.ts`); the atom model in `src/science/` (`bohr.ts`, `AtomCanvas.tsx`, `AtomModelTool.tsx`); terminal commands in `export.ts` and `arcade.ts`; effects in `components/tools/terminal/Effects.tsx`.
- Skipped on purpose: Phase 3.1 (COOP/COEP), which still waits for the Chromebook test.

---

## How the owner works (follow this)

- **Commit locally, then ask before pushing.** Push to `main` only when the owner says so (they usually write "push to main"). There are no feature branches; `main` deploys to Vercel.
- **The owner tests on the deployed site** and sends screenshots. On their school laptop, browser automation (DevTools, headless screenshots) is blocked by policy, so you can't check UI yourself there: rely on unit tests, then ask the owner to try it.
- Commit messages: a short imperative title, a body explaining what changed and why, and the `Co-Authored-By` trailer your harness gives you.
- **New dependencies must be at least two weeks old** (pin an older version if the latest is newer). Pyodide is pinned exactly at `0.29.4`.
- Keep the voice: UI copy and code comments are short, plain sentences written for high-school students. Look at any `src/terminal/commands/*.ts` for the tone.

## Environment quirks

- **No Node on PATH on the owner's laptop.** Run tools through VS Code's bundled Electron in Git Bash:
  ```bash
  NODE="$LOCALAPPDATA/Programs/Microsoft VS Code/Code.exe"   # or the full path to Code.exe
  export ELECTRON_RUN_AS_NODE=1
  "$NODE" node_modules/typescript/bin/tsc -b --noEmit       # typecheck src (api/ has its own: tsc -p api --noEmit)
  "$NODE" node_modules/vitest/vitest.mjs run                # all tests (~440)
  "$NODE" node_modules/vite/bin/vite.js build --outDir <somewhere temp> --emptyOutDir
  ```
- **Use npm 11, not npm 10,** for any install: npm 10 strips the `libc` fields from `package-lock.json`. Don't run `npm dedupe` (it upgraded TypeScript/vitest/@types/node and broke the build once).
- **C: is nearly full.** Build into a temp folder and delete it afterwards.
- `prettier` isn't installed. Match the existing formatting by hand.
- `/api/*` (the photo reader and `ai`) doesn't run under `vite` dev. Test those on a deploy or with `vercel dev`.

## Where things are

| Area | Files |
| --- | --- |
| Engine (no DOM) | `src/terminal/engine.ts` (built-ins like help, history, alias, loop, sudoseq, purge, config), `parse.ts`, `types.ts` |
| Bridge to the app | `src/terminal/env.ts` (the `DeskEnv` interface: the **only** way commands reach stores), `session.ts` (binds it to the real stores, the singleton engine, `openTerminal`) |
| Commands | `src/terminal/commands/*.ts`: `desk` (windows, settings), `tools`, `problems`, `files` (desks, notes), `drawing`, `account` (account, feedback), `python`, `ai`, `fun` |
| Tests | `src/terminal/*.test.ts`, using `fakeEnv.ts` (`rig()` gives an engine on a recording fake desk). Python tests use `src/python/fakeWorker.ts` (a tiny scripted "Python") |
| Window | `src/components/tools/TerminalTool.tsx`, `terminal/MatrixRain.tsx`, styles under `/* Terminal */` in `src/styles/tools.css` (class prefix `tty-`) |
| Python | `src/python/runtime.ts` (one shared worker, one job at a time, stop = terminate), `worker.ts` (Pyodide, `input()` via JSPI, the REPL), `protocol.ts`, `padOutput.ts` |
| Pyodide hosting | `vite.config.ts` (`pyodideAssets()` copies files to `/pyodide/<ver>/`), `src/pwa/sw.js` (its own `uji-py-<ver>` cache), `vercel.json` (immutable headers) |
| Scratchpad Code mode | `src/components/tools/code/PadCode.tsx`, `CodeEditor.tsx` (CodeMirror, lazy chunk), notes carry `code` (`src/state/notes.ts`, `sync.ts`) |
| AI | `api/ask.ts` (moderation, then gpt-6-luna, NDJSON stream), `api/_lib.ts` (rate limits, shared with `api/recognize.ts`), `src/terminal/ask.ts` (client) |

**Adding a command:** add it to a `commands/*.ts` list (or a new file registered in `session.ts`). If it needs the app, add a method to `DeskEnv` in `env.ts`, bind it in `session.ts`, and add a recording default in `fakeEnv.ts`. Rules that every command follows:

- `raw: true` keeps `|` for math; `raw: 'line'` gets the whole line, `;` included.
- `practice: 'block'` pauses a command during a Challenge set.
- Destructive actions use `ctx.confirm(tier)` (tiers 1–4, exact passphrases in `TIER_PHRASES`) plus the store's Undo toast.
- Error paths must `return 1` after printing. `return void ctx.print(…, 'err')` reports success and breaks `&&` chains.
- **Nothing in the terminal may grant** tokens, stickers, fish or decor.

---

## Still to verify in a real browser (ask the owner)

These shipped with unit tests only:

1. **Photo reader after the refactor.** `api/recognize.ts` now imports its rate-limit, origin and IP helpers from `api/_lib.ts`. One photo read on the deployed site confirms nothing broke.
2. **`ai` refusing a flagged question.** It should say "The AI won't answer that one…". Moderation fails closed (503) if OpenAI's moderation endpoint errors.
3. **REPL blank line.** `while True:` then Enter on an empty line should print `IndentationError` and go back to `>>>`. This was fixed in the worker's `_uji_repl`, which only runs in a browser.
4. **Saving a script and reopening it from Notes** (opens in Code mode; `py <name>` runs it). `py script 1` was confirmed working.
5. **Desk switching from the terminal** (`desk open`, `desk new`): every window is replaced, then `reopenTerminal()` should bring the Terminal back with its scrollback.
6. **`purge desks`**: tier-3 phrase, then Undo from the toast; check the account copy after a `sync`.

---

## Phase 3 (2–5 done on 2026-12-03; 1 not started)

### 1. Cross-origin isolation: `SharedArrayBuffer` for Python

**Why:** today `input()` only waits for typing where JSPI exists (Chrome/Edge 137+, ChromeOS). Ctrl+C has to terminate the worker, which loses every REPL variable. With `SharedArrayBuffer`:
- `input()` can block in any browser (the worker waits on `Atomics.wait` for a line the page writes into a shared buffer).
- A real `KeyboardInterrupt` via `pyodide.setInterruptBuffer`, which keeps variables.

**Gate first:** the owner wants this tried on a **managed school Chromebook** before it ships, because the headers apply to the whole site.

**Steps:**

1. Add the headers in `vercel.json` (for `/(.*)`) and in Vite `server.headers` / `preview.headers`:
   - `Cross-Origin-Opener-Policy: same-origin`
   - `Cross-Origin-Embedder-Policy: require-corp`. If anything breaks, try `credentialless`.
2. Check nothing cross-origin is embedded. When planned: there were no iframes or cross-origin subresources, but Google Fonts or Supabase would need checking if added. Supabase `fetch` calls are fine (CORS), but confirm sign-in still works.
3. Deploy to a **preview** URL (not main) and have the owner test on a Chromebook:
   - Python loads
   - sign-in and sync work
   - the photo reader works
   - the PWA installs and works offline
   - `crossOriginIsolated === true` in the console
4. Then in `src/python/protocol.ts`, add the stdin buffer layout plus encode/decode helpers. Add a `protocol.test.ts` round trip using `worker_threads`.
5. In `worker.ts`:
   - When `crossOriginIsolated`, `_uji_input` waits on the shared buffer instead of `run_sync`.
   - Call `setInterruptBuffer` with a shared `Int32Array`.
6. In `runtime.ts`, `stop()` writes `2` (SIGINT) to the interrupt buffer and only terminates the worker if the program doesn't stop within about a second. Update `commands/python.ts`: "Python stopped" should no longer say the variables were cleared when they weren't.

**Design notes** (from a planning pass on 2026-12-02; check them against `2c9d6ad`, which since made a stop at `input()` keep Python via JSPI):

- Ship the code first, switched on only when `crossOriginIsolated`, with the headers in Vite dev/preview. Put the `vercel.json` header change on its own branch (e.g. `isolation-headers`) for the owner to push as a preview.
- `protocol.ts` stdin buffer: an `Int32Array` control word `[0]` = state (0 idle, 1 waiting, 2 line ready, 3 EOF), `[1]` = byte length, then the UTF-8 bytes after 8 bytes, capped at ~64 KB (truncate). Helpers `makeStdinBuffer`, `writeStdin(buf, line | null)`, `readStdin(buf)`. `init` gains optional `stdinBuffer` and `interruptBuffer`; `ready` reports whether input can wait (JSPI **or** shared).
- `worker.ts`: with buffers, `py.setInterruptBuffer(interrupt)`, and a JS `_uji_sync_read` that flushes output, sets state 1, posts `stdinRequest`, then loops `Atomics.wait(ctrl, 0, 1, 100)`, checking `interrupt[0] === 2` each slice (then resets it and returns so Python raises `KeyboardInterrupt`). `_uji_input` tries prefilled lines, then `_uji_sync_read`, then JSPI.
- `runtime.ts`: a constructor option `shared: () => boolean` (tests pass true, using Node's `SharedArrayBuffer`). On `stdinRequest` in shared mode, write the answer into the buffer, only if it's still the current job.
- `fakeWorker.ts`: a shared mode that polls the buffer for input and honours the interrupt. Add a `protocol.test.ts` round trip.

### 2. Lines typed in advance for `input()`: DONE (`69be7f2`)

For browsers with neither JSPI nor isolation. The `prefilled` field already travels in every `run` / `repl` message, and the worker already reads `_uji_prefilled` before asking. Still needed:

- `py --input "Ada\n15" -c "…"` / `py --input … pad` in `commands/python.ts`.
- An **Input** box in the scratchpad's Code mode toolbar (store it as `stdin?: string` in the pad's window data), passed to `runPad`.
- A clear message when `input()` runs out of lines.

### 3. Stickers and arcade commands (read-only, plus actions on owned items): DONE (`7907e67`)

**Rules:**
- Never grant anything.
- Only act on items in `progress` (`stickersEarned`, `fishOwned`, `decorOwned`, `tickets`; see `Progress` in `src/state/types.ts`).
- Unowned fish show as `???`.

**Commands:**
- `tokens` / `stats`: tokens, lifetime tokens, problems solved, sets finished, trips, tickets.
- `fish`: the roster from `data/fish.tsx`, with catch counts.
- `fish pick <id>`: sets `fishSelected`, but only for an owned fish.
- `decor` and `decor toggle <id>`: owned decor only, changing `decorShown`.
- `bowl`: opens or focuses the fishbowl.
- `ship`: opens Trip on da Ship. It must not buy tickets.
- `sticker`: lists earned stickers. A `sticker place <id>` would need the board's sticker placement API (`useUI.selectSticker`).

Add `DeskEnv` methods for each, binding to `useWorkspace` actions that already exist (look for how the backpack's Stuff/Arcade views do it in `src/components/backpack/views.tsx`). Write tests that try to pick an unowned fish or decor and expect a refusal.

### 4. `import`: bring in a photo from the terminal: DONE (`c255050`)

Add a `useUI` flag (for example `importOpen`) that opens the photo `RecognitionDialog` (rendered in `src/components/backpack/BackpackOverlay.tsx`). Then `import` sets the flag. The dialog stays the only place a photo is chosen. Pause it during practice like `solve`.

### 5. Effects: DONE (`d947bfa`, then reworked: glitter is a config, as in UJI Core)

As shipped: `config glitter lively|focus|static`, the same as UJI Core.
- **lively:** loading rain (no rainbow), the purge fire before a purge runs, and fireworks when switched on.
- **static:** a still label.
- **focus (default):** nothing. The owner asked for focus to show no overlay.

The engine's `state.loading` / `state.fireworks` say *when*; `TerminalTool` decides the look. `matrix` is still a standalone effect, and `fire` / `fireworks` are hidden previews.

The original brief:

`matrix` exists (`components/tools/terminal/MatrixRain.tsx`, started with `ctx.effect('matrix')`). Add the remaining UJI Core effects the same way, each as a canvas over the terminal's output:
- `fire`
- `glitter`
- `fireworks`

Each needs to:
- end on any key or click;
- show a still frame when `settings.motion === 'reduced'` or the OS asks for reduced motion;
- add its name to `EffectName` in `types.ts`.

---

## Later (ideas, not committed to)

- **`turtle`**: a small turtle module in the worker that sends line segments back, drawn as scratchpad strokes.
- **numpy / matplotlib**: self-host the Pyodide wheels next to the core files (copy them in `pyodideAssets()`, add them to `PYODIDE_FILES` or a lazy list). Allow `import numpy`, which today prints a "not available" hint (`_uji_report` in `worker.ts`). Mind the size: numpy is several MB.
- **ANSI colours** in Python output (`\x1b[31m…`), parsed into spans.
- **Optional history sync**: terminal history and aliases are device-only by design (`uji.terminal` in localStorage).
- **Ctrl+C at an idle `>>>` prompt** currently leaves the REPL (the engine aborts the command). Real Python prints `KeyboardInterrupt` and stays. To match it, the REPL's `readLine` would need to catch the cancel and keep looping.
- **README sections** "Terminal" and "Adding a command" (the rules above) as a proper doc.

## Known limits (by design, for now)

- One Python program at a time across the whole app. A second one gets "Python is busy in the Scratchpad/Terminal".
- Output over 400,000 characters per run is cut off (`OUTPUT_CAP` in `runtime.ts`).
- `ai`:
  - always uses `gpt-6-luna` with no reasoning (effort `none`), with a 900-token reply cap;
  - is limited to 15 per 10 minutes and 100 a day per IP, but only once Redis is connected (otherwise the limits fail open);
  - is paused during practice.
- `purge all` only clears the terminal's own data. `purge desks` is separate on purpose.
