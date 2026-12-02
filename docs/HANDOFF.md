# Handoff: Terminal, Python and what's left

For the next agent picking up the Terminal / Python work in UJI Desk. Phases 0–2 of the plan are done, deployed and tested by the owner. This file lists what's left (Phase 3 and later), what still needs a real-browser check, and how to work in this repo without tripping over its quirks.

Read the README's **Terminal**, **Python** and **Scratchpad Code mode** rows (under *What works*) and the *Component map* first. They describe what exists. This file only covers what's next.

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
| AI | `api/ask.ts` (moderation, then gpt-5-nano, NDJSON stream), `api/_lib.ts` (rate limits, shared with `api/recognize.ts`), `src/terminal/ask.ts` (client) |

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

## Phase 3 (not started)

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

### 2. Lines typed in advance for `input()`

For browsers with neither JSPI nor isolation. The `prefilled` field already travels in every `run` / `repl` message, and the worker already reads `_uji_prefilled` before asking. Still needed:

- `py --input "Ada\n15" -c "…"` / `py --input … pad` in `commands/python.ts`.
- An **Input** box in the scratchpad's Code mode toolbar (store it as `stdin?: string` in the pad's window data), passed to `runPad`.
- A clear message when `input()` runs out of lines.

### 3. Stickers and arcade commands (read-only, plus actions on owned items)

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

### 4. `import`: bring in a photo from the terminal

Add a `useUI` flag (for example `importOpen`) that opens the photo `RecognitionDialog` (rendered in `src/components/backpack/BackpackOverlay.tsx`). Then `import` sets the flag. The dialog stays the only place a photo is chosen. Pause it during practice like `solve`.

### 5. Effects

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
  - always uses `gpt-5-nano` at minimal reasoning, with a 900-token reply cap;
  - is limited to 15 per 10 minutes and 100 a day per IP, but only once Redis is connected (otherwise the limits fail open);
  - is paused during practice.
- `purge all` only clears the terminal's own data. `purge desks` is separate on purpose.
