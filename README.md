# UJI Workspace: web interface prototype

A whiteboard math workspace: floating, reusable tools you pull out of a backpack, thirteen problem instruments that do real, exact math (with Lesson mode and practice for each), three practice calculators, saved desks, and a little science. Optional delight is kept small and out of the way.

> The math is clean. The teaching feels human. Never hold the answer hostage.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests (Vitest): math, science, calculators, desks, da Ship
npm run build      # type-check + production build into dist/
```

Everything is saved to `localStorage` first (the live board under `uji.workspace`, saved desks under `uji.desks`), so UJI works without an account. Optional email-and-password accounts (Supabase, for students 13 and up) back it all up and sync it between devices; see *Accounts* below. The one server-side piece is `api/recognize.ts` (a Vercel serverless function) for reading photos of problems — it needs `OPENAI_API_KEY` set on the host; without it, everything still works except that one reader, which just fails over to typing the problem in by hand. `npm run dev` alone won't exercise it (no function runtime) — use `vercel dev`, or test against a deployed preview.

**Install it as an app:** UJI has a web app manifest and a service worker, so Edge and Chrome offer to install it (the install icon in the address bar, or the browser menu → Apps / Install). It then opens in its own window from the Start menu or dock, and opens offline too: built copies keep every file they need, and the board is in `localStorage` anyway. Only the photo reader and account sync need a connection. The worker (`src/pwa/sw.js`) is only registered in builds, so `npm run dev` never caches anything; try it with `npm run build && npx vite preview`. The PNG icons in `public/icons/` are drawn from the two SVGs beside them.

Shortcuts: **Ctrl/⌘ Z** undoes and **Ctrl/⌘ Y** (or Ctrl/⌘ Shift Z) redoes, anywhere · **Ctrl/⌘ K** opens Math tools search in the backpack · **Ctrl/⌘ B** toggles the backpack · **Esc** closes the backpack or leaves Draw mode · window title bars take **arrow keys** to move and **Shift+arrows** to resize · with the backpack button focused, **arrow keys** hop it between corners.

## What works

| Area | Status |
| --- | --- |
| Whiteboard with a single **backpack button** (just the backpack, no frame) as the only chrome: drag it anywhere and it snaps to the nearest edge (pulling into corners); position persists. A dot means "what next?", a number means tucked-away windows | Working |
| Floating windows: drag, resize (8 handles), focus/z-order, minimize, maximize, close, keyboard move/resize, smart placement, viewport clamping, persistence | Working |
| **Window arrangement** (Settings → Workspace → Window arrangement, all off by default): snap to a 12/24/48px grid (the board's dots move onto the snap points), snap to other windows (edges line up; side by side keeps a 12px gap; screen edges too), and periwinkle alignment guides while dragging or resizing. Works for windows and desk items, for moving, resizing and arrow-key nudges. Hold **Alt** to place freely. **Right-click the whiteboard** for Tidy up (rows in reading order, no overlaps, shrinking only if needed, with Undo) and quick toggles | Working |
| **Undo everywhere** (Ctrl/⌘ Z, Ctrl/⌘ Y): one history for the whole app (`src/state/history.ts`). With a window focused, undo works on that window first (what's in it, and its own moves), then the desk; with nothing focused, the desk: moving, resizing, nudging (a run of arrow presses is one step), opening, closing (a closed window comes back with its content and stickers), minimizing, maximizing, Tidy up, stickers, and clearing the drawing, stickers or desk from Settings. In Draw mode it's the board's ink. Inside windows: calculators (a quick run of keys is one step; AC and = are their own), every solver (inputs, solving, next problem, lessons), graph lines and settings (not panning), scratchpad strokes, sticky notes, the timer's reset and settings, the formula sheet, periodic table, ruler and clock. Text boxes keep the browser's own undo while you're typing in them. Desk undos say what they undid in a toast with Redo. Not undoable on purpose: Challenge answers and closing a set, Trip on da Ship and the fishbowl (tokens and catches are real), the timer starting and pausing, and resetting progress. Loading another desk, another tab's changes and signing out start the history fresh | Working |
| Close vs. clear: closing a window is quiet (no pop-up); one with content is kept under "On your desk → closed" in the bag to reopen. Clearing a page is a separate action with its own undo. Messages (toasts) follow light/dark | Working |
| Backpack = the whole menu. A top icon bar switches between the bag itself, Math tools, Desks, My stuff, Settings and the Arcade, and launches Challenge and Trip on da Ship, with the pen on the right. The bag opens toward the screen centre from wherever the button is. **A "type a problem" field** detects the tool ("x² − 5x + 6 = 0", "2x + 3y = 12, x − y = 1", "mean of 3, 7, 9", "legs 5 and 12", "angle 35°, hypotenuse 10", "3, 7, 11, …"), or you pick one. A line with nothing left to solve goes on a graph instead: one already in y = mx + b form (y = 3x + 9, y = 5, x = 3), or a curve or inequality no solver takes (y = sin(x), x² + y² = 25, y > 2x + 1). Click-to-place **and drag-to-place**, Cheat ↔ Lesson switch (no Challenge), tucked-away and recently closed windows, never consumed | Working |
| First visit opens the backpack once; after that every session starts on a blank board | Working |
| **Bring in a problem from a photo**: camera capture, file upload, clipboard paste (button or Ctrl+V anywhere in a problem tool), or type/paste text. A reader (OpenAI, via the `api/recognize` serverless function — never the browser directly, so the API key stays off the client) transcribes the problem as plain text and flags any characters it's unsure about, and turns word problems into the tool's form (a ladder's slope as the points (0, 0) and (3, 15)), saying how in a short setup line. Every photo goes to a quick reader first (`gpt-5-mini` at minimal reasoning effort, since most of a read's wait is thinking; `gpt-5-nano` was cheaper but kept misplacing lettered points on figures); when it misreads, **Not right? Read it more carefully** sends the same photo back at medium effort with its own tighter rate limit, keeping the first reading on screen until the new one arrives. The reply streams (OpenAI's Responses API, with `store: false`): a line on what the model is thinking while it reasons (from its reasoning summaries, which need a verified OpenAI organization and switch themselves off without one), then the reading as it's written. Models and efforts can be swapped with `RECOGNIZE_MODEL`, `RECOGNIZE_EFFORT`, `RECOGNIZE_MODEL_CAREFUL` and `RECOGNIZE_EFFORT_CAREFUL`. Values marked only on a figure (angles at corners, which side a point is on) come back as their own field and are added to the reading, so they aren't mistaken for made-up numbers. Its tool guess is re-checked against the real tool registry, and any number it worked out or made up is thrown away. When nothing is in doubt (a guess, no unclear characters, no number thrown away) the tool opens straight away, solved, with what it read in its fields to fix there and the setup line as a toast. Otherwise the import window shows the guess with one "Open in <tool>" button and names any field it couldn't be sure of, and "Fix it by hand instead" falls back to the plain-text reading, which still goes through the same deterministic `detect.ts` router every typed problem does (including right triangles named by their corners, like "right angle at F, EF = 12, ∠E = 42°"). If nothing recognizes it, the import window asks which tool it's for instead of guessing. The AI only ever reads; it never solves anything itself. Requires `OPENAI_API_KEY` set on the host; real per-IP rate limiting (20 / 10 min) kicks in once a Redis database is connected under the project's Storage tab, and fails open (skipped, not enforced some weaker way) until then — see `.env.example` and `api/recognize.ts` | Working |
| **Standard → slope-intercept**: any linear equation (`2y = 4x + 6`, `½x + y = 3`, `3(x − 2) + y = 0`), exact fractions, vertical/horizontal/degenerate cases, steps, copy answer/work, graph it | Working |
| **Slope from two points**: fractions/decimals/negatives, vertical (undefined) and horizontal lines, same-point error, bonus line equation, graph with points | Working |
| **Point-slope form**: from a point and a slope (or "undefined") or from two points; tidy signs (y + 4 = −⅔(x + 1)), plus slope-intercept and standard form, graph with the points | Working |
| **Systems of equations**: substitution when an equation already says y = … (or has one variable), elimination otherwise (it picks the cheaper variable; Lesson lets you pick either); exact fractions, parallel lines (no solution) and the same line twice (infinitely many), a check step, both lines graphed with the intersection | Working |
| **Quadratic formula**: any quadratic typed any way (x² = 3x + 10, x^2/2 + x − 4 = 0, or a = 1, b = −5, c = 6); clears fractions, discriminant, exact simplified radicals (x = {−3 ± √41}/4, x = ±2√2), double roots, complex roots with i, decimals, vertex and axis; graphs the parabola with its roots and vertex | Working |
| **Factoring**: GCF first (numbers and powers of x, and a leading minus), then the quick monic method or the AC method with split-and-group shown step by step; perfect squares and differences of squares named; honest "prime over the integers" with a jump to the quadratic formula; add "= 0" to also get the solutions | Working |
| **Pythagorean theorem**: either leg or the hypotenuse, exact roots (√74, 5√2) and decimals, the longest-side check, or all three sides to test for a right triangle; a live diagram drawn to scale. Multi-step too: two right triangles sharing a side (a rectangle's diagonal included) and right trapezoids, with the shared side kept exact between steps, answers in simplest radical form or to the nearest tenth, and photo reading for both | Working |
| **Area & perimeter**: rectangle, square, triangle, parallelogram, trapezoid and circle (radius or diameter), with units; circles stay exact in π (25π cm² ≈ 78.54 cm²); the shape is drawn with your measurements on it | Working |
| **Right-triangle trig**: an angle and a side, or two sides; SOH CAH TOA picks the ratio, inverse trig finds angles, the Pythagorean theorem finds the third side; a labelled diagram, both acute angles | Working |
| **Triangle midsegments**: every point keeps the problem's own letters (triangle RST, midpoints U, V, W), and a live diagram is drawn from the real angles. **Angles:** any angle in the figure, by name (∠RWU, ∠UWV, ∠W): corresponding angles where a midsegment runs parallel to a side, the inner (medial) triangle's angles, linear pairs, a missing corner from the 180° sum, and corners written with x (2x + 5, 3x, 4x − 5: the sum solves for x first). **Lengths:** half or double, x in expressions (DE = 2x + 3, BC = 5x − 4), half a side (AD), and perimeters of the big, inner or corner triangles. Friendly errors for a median (not drawn), an unplaced midpoint or angles that don't add up | Working |
| **Isosceles & equilateral triangles**: pick what the figure marks the same (two angles with matching arcs, two sides with matching ticks, or all three sides) and the tool uses the base angles theorem both ways: the side across from a marked angle matches the other one (the base is left alone, however tempting), base angles match, and the 180° sum gives the vertex angle or splits what's left between the base angles. x in any side or angle expression (set matching ones equal, or count a matching base angle twice in the sum), equilateral sides and 60° angles, and the perimeter. Steps, Lesson mode (which sides or angles match, the vertex, the equation, x, the value, with the usual slips caught), a guide with Khan Academy links, "another like this", a Challenge topic and sticker, a live diagram with the problem's own marks and letters, the typed-problem router ("∠M ≅ ∠O, MN = 23", "isosceles with AB = AC", "the vertex angle is 40°") and a photo-reader field guide that reads arcs and tick marks | Working |
| **Mean, median, mode** (plus range): exact means (repeating ones shown rounded with the exact fraction alongside), even-count medians, ties for mode or no mode; a dot plot with the mean and median marked | Working |
| **Sequences & series**: arithmetic or geometric from three or more terms; common difference or ratio, the explicit formula, next term, any nth term, the sum of n terms, and the infinite sum when \|r\| < 1; a term strip showing the step | Working |
| Reusable instruments: Solve → Next problem keeps the previous answer visible, recent history, re-solve from history, edited-since-solved notice | Working |
| **Lesson mode** for every problem tool, built on the usual classroom arc: an intro (the goal, the big idea, words to know, the plan, common slip-ups, and a Khan Academy video for anyone who'd rather watch first), then one decision at a time with a short explanation before each question and the reason after each answer (so the finished lesson reads as a worked solution), then a wrap-up: what you did, how to check the answer, **Another like this** (a fresh problem of the same kind), **Try it on your own** (a Challenge set on the topic), and Khan Academy videos, articles and practice. Also: specific corrective feedback, equivalent approaches accepted (e.g. subtracting in the other order), progressive hints, "Show me this step", optional calculator helper opened beside the work | Working |
| Cheat ↔ Lesson preserves the problem, the result, and lesson progress; each worked step has a **why?** link into the matching lesson step | Working |
| **Challenge** (from the menu only): generated sets for any of the thirteen topics, one topic per set (topic × difficulty × length), or bring your own problem of any recognised type (checked by the same solver), unlimited attempts, hints ending in the answer, skip with no penalty, modest **tokens** (10 for a first-try answer; your own problems earn none, so they can't be farmed), summary, then a subtle "What next?". **No cheating mid-set:** while a set is running (even minimized), both solvers show a "paused for practice" card, the bag's type-a-problem box disappears, and solver slots are paused. Calculator, graph paper, scratch paper and formulas stay usable. Closing a set ends it, with no undo | Working |
| Calculator: safe parser (no `eval`), keyboard + keypad, tape, exact fraction toggle, model picker using the shared inventory pattern | Working |
| **Exam calculator**: a two-line scientific like the ones allowed on tests, with a stacked n/d fraction key (6 ÷ 1⁄2 = 12), answers kept as fractions until f◂▸d, its own (−) key, 2nd functions, degrees by default | Working |
| **Lesson key guides**: when a lesson step offers the calculator, it opens (or reuses) your calculator and lights up the keys to press on *that* model: (−) on the exam model, 2nd chords for √ and π, = vs ENTER. It warns when the calculator is in radians for a degrees problem, and offers a better model when yours can't do it | Working |
| **Desks** (saved workspaces): save the whole board (windows and their contents, ink, stickers, help style) as a named desk, switch between desks, start a fresh desk, rename, duplicate, delete with undo. Switching always keeps the board you leave, so nothing is lost. Each desk shows a little map of its windows | Working |
| **Graph** (replaces the old graphing calculator): equations typed as real math (a live math field: `/` makes a fraction, `^` an exponent, `sqrt` a radical, plus an optional on-screen keypad; drag to select, even across fractions and exponents, double-click for a word or number, triple-click for the whole line, Shift-click to extend); `y = f(x)`, `x = g(y)`, any implicit curve (circles, ellipses, hyperbolas, `sin(xy) = 0.5`), inequalities with shading (dashed edges when strict), polar `r = f(θ)`, parametric `(cos t, sin t)`, points and lists of points, piecewise `{x < 0: −x, x}` and restrictions `{−2 < x < 3}`; functions `f(x) = …` and calls with `f'(x)`, `d/dx`, `∑`, `∏` and `∫` (a definite integral on its own line shades its area); limits `lim_(x→a)` (type `lim` and `->`; one-sided `a^+`/`a^-`, `x→∞`), worked out from both sides and snapped to values like ½, e or π, or told why they don't exist; inverses `f^(-1)(9)` (or why there's no single answer) and `y = f^(-1)(x)` drawn exactly as the reflection `x = f(y)`; **Take it further** on the Explain card adds a curve's derivative, its inverse (with the horizontal line test) or the area under it with sliders for the limits; sliders for any undefined letter (range, step, play), draggable points tied to sliders, tables that plot and feed regressions (`y_1 ~ a x_1 + b`, any model you type, or **Fit a curve** under a table for linear, quadratic, cubic, quartic, exponential, logarithmic, power, logistic or sinusoidal, each started from a guess worked out from the data; shows R² (r² and r for a line), and a **Residuals** table of actual, predicted and residual values; every regression's residuals are the list `e_1`, `e_2`…, and **Plot residuals** adds `(x_1, e_1)`); points of interest (roots, peaks, intercepts, where curves meet) and trace; per-line color, dash, thickness, opacity, labels; notes and folders; degrees/radians, π axis labels, polar grid, typed ranges, zoom to fit, copy as a picture, undo/redo. **Explain this curve** says what a curve is in plain words (slope and intercepts, vertex and roots, circle centre and radius, period…; polynomials up to degree 10 with exact rational and surd roots, a factored form, crossing vs touching roots and end behaviour from the leading term; rational functions with holes, vertical asymptotes, horizontal or slant asymptotes and the domain, read off the curve however it was typed and drawn on the paper as dashed lines and open circles when selected), with Khan links, and **Open in a solver** sends a line or parabola to the matching tool, already filled in (hidden during a Challenge set) | Working |
| Scratchpad (type or sketch, multiple instances), sticky notes (multiple, 4 papers), formula sheet (searchable), timer/stopwatch (survives reload), ruler | Working |
| **Saved notes**: Save in a scratchpad keeps the whole page (text and sketches) as a named note (its first line, or "Doodle 3"); the toolbar shows which note a pad is and a dot for unsaved changes. The backpack's **Notes** tab is a searchable grid of miniatures drawn like the real page (lined paper, text wrapped where it was written, ink on top), with open (focusing a pad already showing it), rename, duplicate and delete with undo. Syncs with accounts once `supabase/migrations/0002_notes.sql` has run | Working |
| **Periodic table:** all 118 elements in the standard layout (f-block rows below), colored by category. It always fits its window: tiles, text and gaps scale together from one measured size (`science/ptLayout.ts`), so it never scrolls; the details panel goes beside the table, under it, or (in a small window) folds into a strip whose Details open a card over the table, and in a narrow window the top bar's choices become menus; search, highlight a category, arrow-key navigation; click to pin an element for atomic number, mass ([brackets] for the longest-lived isotope), category, period/group/block and electron configuration (Aufbau with the usual exceptions; predicted for Z ≥ 104). "Electrons" (or clicking the configuration) opens the electron configuration solver, "Decay it" sends the element to the decay tool, and "Atom" (or the little moving atom beside the element's tile) opens it in the atom model | Working |
| **Atom model** (Science → Atom model, or "Atom" in the periodic table, or `open atom` in the terminal): any element, or one of its ions, as an animated Bohr model (point at it and it slows to a stop, so the electrons are easy to count). A charge stepper and a **Usual ion** button (Na → Na⁺, Cl → Cl⁻) take electrons off the outside or add them, with the ion's name (chloride ion, iron(III) ion) and which noble gas it now matches; the facts show **valence electrons** and **charge**: a nucleus of protons and neutrons with the counts, and each shell's electrons circling it (inner shells faster, the outer shell picked out). Shells come from the real ground state, so chromium is 2 · 8 · 13 · 1. Search by symbol, name or number as you type, step with ‹ ›, pause the motion; holds still with reduced motion, follows the theme, and links to the electron configuration solver and the periodic table | Working |
| **Nuclear decay:** alpha, beta-minus and positron emission with true nuclide notation (mass number above, atomic number below), balanced equation, conservation steps, why-links and a Lesson mode with targeted feedback. Reads input typed many ways ("Po-210", "210Po", "polonium-210", "84 Po 210"), and the bag's problem box recognizes "Po-210 alpha decay" | Working |
| **Electron configuration:** any atom or ion typed many ways ("Fe", "iron", "26", "Fe3+", "O²⁻", "iron(III)", "oxide") with a **Long / Short** switch for the full form (1s² 2s² 2p⁶ …) or the noble-gas form ([Ar] 4s² 3d⁶); the other form, by-shell order, outer-shell and unpaired counts come along. Steps cover counting electrons, Aufbau filling, the known exceptions (Cr, Cu, Pd…), cations losing from the highest shell first (Fe³⁺ = [Ar] 3d⁵), and the noble-gas core; an orbital-box diagram (Hund’s rule) and a Lesson mode with targeted feedback. A **mini periodic table** colored by s/p/d/f block lets you click to pick an element and shades the filling path. The bag recognizes "electron configuration of Fe3+" or "noble gas notation for Cl" | Working |
| **Scientific calculator** (calculator model, or Science → Scientific calculator): sin/cos/tan and inverses in DEG or RAD, ln, log, xʸ, e, π, x!, 1/x, EE (×10ⁿ), Ans. In exact mode (a/b), answers from functions, roots and π get their exact form too (sin 30 → 1/2, cos 30 → √3/2, asin ½ in RAD → π/6), and when there's no neat form it says so. The terminal's `calc` answers the same way | Working |
| **Terminal** (Instruments → Terminal, or ↑↑↓↓←→←→BA on the desk): a port of UJI Core (UJIFrame, MIT) as a desk window that drives the whole desk. `open` / `close` / `focus` / `min` / `max` / `move` / `size` / `tidy` / `reopen` / `ls` for windows (by number, tool name, `this`, `last`, `top`, `all`); `calc`, `graph`, `timer`, `stopwatch`, `sticky`, `pad`, `element` for tools; `solve` / `detect` / `mode` / `recent` / `similar` / `practice` for problems, and `import` to open the backpack's photo reader (both pause during practice, like the bag); `desks` / `desk save|open|new|rename|dup|rm` and `notes` / `scripts` / `note` / `edit` / `cat` for saved desks and notes; **`export <window>`** saves everything a window holds as JSON (`export desk` for every window, `--copy` or `--print` instead of a file, `--ink` to keep pen strokes; a graph also gets an outline of its folders and lines with each line's value, slider and regression results); `draw` / `ink` / `shapes` for the whiteboard pen; `tokens` (or `stats`), `fish` / `fish pick`, `decor` / `decor toggle`, `stickers` / `stickers place`, `bowl` and `ship` for the arcade (read-only, plus choosing among things you already own: unowned fish show as ???, and nothing in the terminal can give tokens, tickets, fish, decor or stickers); `whoami` / `login` / `signup` / `sync` / `logout` (sign-in itself always happens in the account window, never typed into the terminal) and `feedback`; `theme`, `grid`, `snap`, `scale`, `motion`, `tips`, `bag`, `undo` / `redo`; **`config`** lists the terminal's settings and the desk's together, and changes either (`config theme dark`, `config snapGrid on`; `purge config` resets only the terminal's); `calc 5 km to mi` converts units (`terminal/units.ts`), `graph ls|clear`, `pad code|append`. Keeps UJI Core's personality: tiered confirmations with their exact passphrases, `sudoseq`, aliases, history with `!n`, `loop`, `cowsay`, the logo and the jokes, plus UJI Core's animations: `matrix` (until any key or click) and **`config glitter lively|focus|static`** (or `glitter lively`). Lively shows matrix rain behind a label while something slow runs (a chain, `loop`, `sudoseq`, Python starting, `ai` thinking), lights the purge fire from the edges for a moment before any `purge` runs, and sets off fireworks when you switch to it. Static shows just the label, and focus (the default) shows nothing. With reduced motion, lively acts like static. The hidden `fire` and `fireworks` commands preview the two animations. Chains with `;` and `&&` (math keeps its `|x|` bars), Tab completes, Ctrl+C stops (or copies a selection). History and aliases stay on the device; what's on screen lives in memory, never in synced window data. **`py` / `python`** is real Python 3.13 (see *Python* below): a `>>>` prompt (`exit()` or Ctrl+D leaves), `py -c "<code>"`, `py pad` / `run` for a scratchpad's code, `py <name>` for a saved script, `py restart`; output streams in, `input()` asks on the same line, Ctrl+C stops. **`ai <question>`** asks a small GPT (always `gpt-5-nano`, minimal reasoning, through `api/ask.ts`) and streams a short plain-text answer; it's paused during practice sets like `solve` | Working |
| **Python** (Pyodide 0.29.4, CPython compiled to WebAssembly, in a Web Worker): runs in the browser with no server and no cost, shared by the Terminal and every scratchpad, one program at a time. Its files are served from this site (`/pyodide/0.29.4/`, copied there by `vite.config.ts`, so school filters that block CDNs don't matter), downloaded on first use (about 10 MB) and kept in their own service-worker cache that survives app updates. `input()` waits for typing in Chrome and Edge (JSPI); in any browser, answers can be typed in advance (the scratchpad's **Input** box, or `py --input "Ada\n15" …`), and running out of them says so. Stopping a program restarts Python (its variables are cleared). Only the standard library for now (`import numpy` says so) | Working |
| **Scratchpad Code mode** (the `</>` button): a Python editor (CodeMirror, loaded only when first used) with line numbers, its own undo, auto-indent and Tab to indent (Esc then Tab moves on); **Run** (Ctrl+Enter) / **Stop** (Esc), an output pane with an inline box for `input()`, an **Input** box (the keyboard button) for answers typed in advance, one per line, kept with the pad and used by `py pad` too, and **Run in Terminal**. The lined page keeps its text and ink while you code. Saving a pad with code saves a script: named from its first `# comment` or `def` (or "Script 3"), synced like any note, opened in Code mode, shown in Notes by its first lines, and runnable as `py <name>` | Working |
| Draw on the whiteboard: pen (pressure-aware), highlighter, line/rect/ellipse, eraser, 4 muted inks, undo/redo, **hold-to-straighten**, optional **shape assist**; windows step aside while drawing | Working |
| Stickers: sheet in the backpack, place/drag/rotate/scale/peel off, keyboard accessible, three earnable stickers. **Drop one on a window or item and it sticks there**, moving, minimizing and stacking with it (and coming back with Undo if the window is closed); drag it off to put it back on the board | Working |
| **Trip on da Ship** (from the boat icon): a pixel seaside ticket shop that follows your real clock. The ticket for the current time of day costs 50 tokens (about 5 practice answers) and the other one 100 (about 10). Board da Ship for 3 casts in the open sea: click to cast, wait, click when the bobber dips. Missing the bite loses the cast; clicking too early just reels in. Four rarities with slightly shorter bite windows for rarer fish, separate day and night fish, catch cards, rare decor drops, food and decor unlocks, a catch log, and a send-to-bowl button | First playable |
| **Items**: frameless, interactable objects that live on the desk, each with its own right-click menu (long-press on touch, or the menu key) sharing a compact Size / Tuck away row (`items/ItemMenu.tsx`). Tuck away puts it back in the bag; taking it out again brings back the same one, where it was and as it was. Right-click menus always fit on screen: they flip upward or inward near an edge and re-fit when they change size. Found under *Items* in the backpack | Working |
| **Clock item**: pixel-art desk clock with two looks, picked from its right-click menu: an **80s alarm clock** (all dark plastic with a snooze bar, red seven-segment LEDs with faint unlit segments, blinking colon, AM/PM lights) or a **modern** slab (slim digits, date, a bar that fills each minute; follows light/dark). 12- or 24-hour | Working |
| Fishbowl item (one per desk; "Put in bowl" and the backpack reuse it): a frameless floating object (no window) you drag from anywhere, with a corner resize that keeps proportions. **Right-click** (long-press on touch, or the menu key) opens tank options: say hi, feed, switch fish from your collection, bowl size, tuck away, put away. Pixel-art scene (generated bowl, seaweed, gravel, bubbles, book-stack decor) with the selected fish swimming in whole-pixel steps, tail flick and blink frames, one personality beat on click, reduced-motion safe | Placeholder art |
| **Appearance:** Light, Dark, or Dynamic (follows your clock: dark from 7pm to 6am, the same day/night as da Ship), in the bag's Settings. All colors are tokens in `styles/tokens.css`; paper (sticky notes, hints) stays paper in both themes | Working |
| Responsive: under 720px wide, windows go full-screen one at a time, the backpack becomes a bottom sheet listing every open window | Working |

## Accounts

Optional, email and password, for students 13 and up. Settings → Account signs in or creates an account; everything already on the device comes with it, and it all syncs from then on (progress, settings, the board, saved desks). Signing out clears the device, for shared computers.

- **Setup:** a Supabase project with `supabase/migrations/0001_accounts.sql` and then `0002_notes.sql` run in its SQL editor (without the second, notes stay on each device and everything else still syncs) (tables, row-level security so each student only reaches their own rows, and `delete_my_account()`). Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on Vercel (and in `.env.local` for `npm run dev`); `vite.config.ts` bakes in exactly those two names at build time, so redeploy after changing them. Without them, accounts stay hidden.
- **Email confirmation is off**, so accounts work immediately. The only email sent is the forgot-password link, which needs an email service with your own domain before real students can rely on it.
- **Tokens are still trusted from the browser,** as before accounts: fine while they only buy fishing tickets, but anything social built on them should award them server-side.

## Beta feedback (remove before launch)

A "Send feedback" card at the top of the backpack's Home opens the **Feedback** window, where testers write feedback at the top and read everyone's in a list that scrolls inside the window, no account needed. It's stored in the same Supabase project, in the `beta_feedback` table from `supabase/migrations/0003_beta_feedback.sql` (run it once in the SQL editor; until then the window says feedback isn't switched on yet). Anyone with the site can add and read feedback; edits and deletes happen only in the Supabase dashboard. To remove it, delete every piece marked `BETA ONLY` in the source (`grep -rn "BETA ONLY" src supabase`), that migration, and this section, then `drop table public.beta_feedback;`. Saved boards can hold an open Feedback window, so drop windows of type `feedback` in the store's migration at the same time.

## What is mocked (and says so in the UI)

- **Fish roster.** Five joke fish plus six clearly named placeholders (`placeholder: true` in `data/fish.tsx`) waiting for the real roster. The bowl starts empty; fish come from da Ship.
- **Arcade:** Trip on da Ship is playable; Lucky River Casino, Ikae and Room decor are placeholder cards. The casino copy states there is no cash value and nothing for sale.
- **Tokens for testing:** in dev builds, Settings has a "Give 100 tokens" button.

## Planned / not built

What's left for the Terminal and Python (Phase 3: cross-origin isolation, `input()` everywhere, arcade commands, `import`, effects), and how to work in this repo, is in [docs/HANDOFF.md](docs/HANDOFF.md).

Multiplayer, and the game-side ideas: fish dress-up, room decor, Lucky River Casino, Ikae and the wider points economy. The board deliberately stays one screen; there is no infinite canvas.

### Add later, when accounts

Ideas that only make sense once reads can be tied to a signed-in student (today the reader only knows an IP address):

- **Automatic careful reads.** After a quick read, check whether it fed a tool cleanly. Escalate to the careful reader by itself when it didn't: the read failed, nothing recognized the problem, the tool's guess can't be solved (blank values, an unplaced letter), or the guess and the reader's own written reading disagree (the same figure read two ways). Every escalation costs a pricier read, so it wants a per-account budget rather than the per-IP rate limit, which a whole classroom behind one school network shares. Until then, "Not right? Read it more carefully" is the manual version.

## Art direction (development placeholders)

- **Objects and tools** use a pixel-art icon set in the fish's style: 16×16 sprites with a dark 1px outline and flat colors with one light and one dark shade. Each icon is a small draw function in `components/ui/pixel-icons/PixelIcon.tsx` (lines, shaded boxes, discs, balls), outlined automatically and always drawn at whole-number scales (16/32/48/64px). In dev, open `/?icons` for a contact sheet.
- **Fish, stickers, the fishbowl and arcade art** are pixel art built from string rows (`data/pixel.tsx`). Fish share one 20×15 body with a tail-flick frame, a blink frame and per-fish accessory patches. Stickers get an automatic white die-cut edge.
- **UI controls** (close, chevrons, undo) stay as plain line icons, and math stays crisp.

## Component map

```
api/
  recognize.ts             Serverless function (Vercel): one of two holding the OpenAI
                           key. Reads a photo, transcribes it, optionally names a tool/fields
                           — re-checked against the real registry before being trusted
  ask.ts                   The Terminal's `ai`: moderation check, then gpt-5-nano streams a
                           short answer (15 / 10 min and 100 / day per IP with Redis)
  _lib.ts                  Shared: rate limits, origin check, client IP (not a function)
public/
  manifest.webmanifest     Install details: name, colors, icons (icons/: SVG sources + PNGs)
src/
  pwa/
    sw.js                  Service worker: opens offline; its file list and version are
                           filled in at build time by vite.config.ts (tested in sw.test.ts)
    register.ts            Registers it, in built copies only
  math/                    Pure TypeScript, no React. All deterministic, all tested.
    rational.ts            Exact bigint fractions; parses ints, decimals, fractions
    linear.ts              Safe linear-equation parser → Ax + By = C (friendly errors)
    expression.ts          Float expression parser/evaluator for the calculators and tools
    graph/                 The graph engine: parse.ts (text → AST), compile.ts (AST → closures, no eval),
                           program.ts (lines, sliders, tables, dependencies), analyze.ts (points of interest),
                           conics.ts, regression.ts, explain.ts (Explain this curve)
    standardToSlope.ts     Solver + worked steps (vertical/horizontal/degenerate)
    slopeFromPoints.ts     Solver + worked steps + bonus line
    lessons.ts             Lesson decisions (prompt, check → specific feedback, hints)
    challenge.ts           Seeded problem generator, checker, hints, tokens per answer
    detect.ts              Routes typed text to a tool (all thirteen problem types, decay too)
    markup.ts              Tiny math markup ({a/b}, x_1, x^2, √{2}, ±, "text") → nodes / plain text
    poly.ts                Exact one-variable polynomials: parse, add, multiply, format
    surd.ts                Exact square roots (5√2), forgiving number reading for answers
    pointSlope.ts, systems.ts, quadratic.ts, factoring.ts, pythagMulti.ts (two-step Pythagorean), geometry.ts (Pythagorean,
    area), trig.ts, midsegment.ts, isosceles.ts, stats.ts, sequences.ts
                           One solver + steps + lesson builder per tool
    challengeTopics.ts     Practice generators/checkers/hints for the newer topics
    calcExpr.ts            Numbers formatted as calculator input for key guides
    teaching.ts            Lesson guides per topic: goal, idea, vocab, plan, slip-ups, check
    similar.ts             "Another like this": a fresh solvable problem of the same kind
    tools.test.ts          Solvers, lessons (every step accepts its own answer),
                           detection, and every practice topic at every difficulty
    math.test.ts
  state/
    store.ts               Persisted workspace (zustand + localStorage): windows, mode,
                           strokes, stickers, recent problems, progress, settings
    ui.ts                  Ephemeral UI state: backpack, draw tool, toasts, focus
    placement.ts           Smart window placement + viewport clamping
    snap.ts, tidy.ts       Window snapping (grid, edges, guides) and Tidy up layout (tested)
    desks.ts               Saved desks (named board snapshots) behind a DeskStorage adapter
    types.ts
  data/
    tools.ts               Window type registry: sizes, chrome, initial data, hasContent
    recognitionSchema.ts   Which tools the photo reader may name, a guide to each field and
                           its allowed choices, and the checks on its answers (shared with
                           api/recognize.ts — pure data, no React, field names from TOOLS)
    catalog.tsx            Backpack contents, math catalog, calculator models
    stickers.tsx, fish.tsx, pixel.tsx   Pixel-art sprites (swap per sprite, keep grid size)
    decor.tsx              Bowl decor (fish unlocks and rare drops) and fish foods
    khan.ts                Khan Academy links per topic (found via search of khanacademy.org)
    arcade.tsx             Arcade entries
    pixelCanvas.ts         Drawing kit + 3×5 pixel font for scenes
  terminal/                UJI Core's engine (engine.ts, parse.ts: no DOM, tested), what it can
                           reach (env.ts, session.ts), names for tools and windows (address.ts),
                           its commands (commands/*.ts), and the AI client (ask.ts)
  python/                  Python: runtime.ts (the one shared worker, whose turn it is, Stop),
                           worker.ts (Pyodide, input(), the REPL), protocol.ts (messages),
                           padOutput.ts (a scratchpad's output, in memory)
  science/
    elements.ts            118 elements, layout, electron configurations
    decay.ts               Alpha/beta/positron solver, nuclide parsing (tested)
    decayLesson.ts         Lesson decisions for decay
    bohr.ts                Shells and nucleus for the Bohr model (tested)
    AtomCanvas.tsx         The animated Bohr model (canvas)
    PeriodicTableTool.tsx, NuclearDecayTool.tsx, AtomModelTool.tsx
  game/
    ship.ts                Trip rules: clock → day/night, ticket prices, casts, rarity
                           weights, bite windows, decor drops (tested in ship.test.ts)
    scenes.tsx             Pixel shop, sea, da Ship, bobber (drawn on a 160×100 grid)
    TripOnDaShip.tsx       Ticket shop, trip loop, catch card, catch log
  components/
    windows/FloatingWindow.tsx   Drag/resize/focus/minimize/maximize shell
    windows/BareObject.tsx       Frameless shell for items (drag, keep-ratio resize, keys)
  items/                       Items: ClockItem.tsx, sevenSeg.ts, shared ItemMenu.tsx
    ui/ContextMenu.tsx           Right-click menus
    windows/WindowLayer.tsx      Maps window types → tools; compact (mobile) mode
    backpack/BackpackButton.tsx  Draggable edge-snapping round button (geometry.ts)
    backpack/QuickProblem.tsx    Type-a-problem entry with tool detection (math/detect.ts)
    backpack/BackpackOverlay.tsx The bag: icon bar + views (backpack/views.tsx)
    ModeSwitch.tsx, Toasts.tsx, StickerLayer.tsx
    ui/pixel-icons/              Pixel icon set (dev contact sheet: /?icons)
    ui/InventoryGrid.tsx         One inventory pattern: slots/cards, search, chips,
                                 sections, arrow-key nav, drag-to-place
    ui/MathView.tsx              Crisp math rendering + inline $math$ prose
    ui/HandDrawn.tsx             Hand-drawn underline/circle/arrow/check (guidance only)
    tools/problem/ProblemShell.tsx   Shared instrument: input, solve, result, steps,
                                     lesson, next problem, history, import
    tools/problem/LessonPanel.tsx, StepsList.tsx, RecognitionDialog.tsx
    tools/*Tool.tsx, tools/HomeMenu.tsx
    tools/bridge.ts              Tool interop: send to graph, open helper beside work (with key guide)
    tools/problem/fields.tsx     Shared inputs for problem tools (expression, number, point, segmented)
    tools/problem/KhanLinks.tsx  Khan Academy links (video / article / practice), new tab
    tools/figures.tsx            Right triangle, shapes, dot plot, term strip (theme-aware SVG)
    tools/calc/                  Calculator models: examEngine.ts + ExamCalc.tsx (pure reducer, tested),
                                 guide.ts + useCalcGuide.tsx (lesson key highlighting)
    tools/graph/                 Graph paper: render.ts (canvas drawing, adaptive and implicit sampling),
                                 GraphCanvas, ExpressionRow, CurveCard, mathfield/ (live math field + keypad)
    backpack/DesksView.tsx       Desks: save, switch, rename, duplicate, delete
    drawing/                     Board ink layer, capture surface, toolbar, shape assist
```

## Extension points

- **New problem tool:** write a solver in `math/` that returns `Step[]` and a lesson builder returning `LessonDecision[]` (give each decision a `teach` line and a `why` line; the tests insist), plus a `LessonGuide` in `math/teaching.ts` and links in `data/khan.ts`. Then add a small `*Tool.tsx` that hands `solve`/`renderInputs` to `ProblemShell`, register it in `data/tools.ts` and `WindowLayer`, and add it to `MATH_CATALOG` / `BACKPACK_ITEMS`. History, Cheat/Lesson, why-links, import, copy and graphing come for free.
- **New calculator model:** write a pure `press(state, keyId) → state` engine and a keypad component in `tools/calc/`, add it to `CALCULATOR_MODELS`, branch on `data.model` in `CalculatorTool`, give it a size in `TOOLS.calculator.sizeFor`, and teach `guide.ts` which key ids its tokens map to so lesson key guides work on it.
- **Lesson key guides:** give a lesson decision a `calc` expression (`"(−5)² − 4 × 1 × 6"`, `"10 × sin(35)"`; `calcNum` formats exact numbers). The calculator does the rest for whichever model is selected.
- **Practice topics:** add a `TopicDef` to `math/challengeTopics.ts` (generate, prompt, fields, check, hints, answers). Storing problems as the tool's own inputs means typed "bring your own" problems work for free, and the test suite checks every generated problem against its own answers.
- **Art:** every icon is one draw function in `PixelIcon.tsx`, and every sprite is a string-row grid with a palette. Either can be replaced one at a time. A new fish only needs a palette and, optionally, an accessory patch.
- **Recognition:** the reader lives in `api/recognize.ts`; the tools and fields it may suggest come from `data/recognitionSchema.ts`, whose field names are read straight from the `TOOLS` registry. To make a new problem tool recognizable, add it to `BASE` there with a `when` line (which problems it's for, so the reader picks it over its neighbours) and a one-line guide per field (and `options` for any choice field, like a shape) — `recognitionSchema.test.ts` fails until every field has one. The model's response schema is built from that guide, so it can only name real tools, fields and choices, and `checkGuess` re-checks its answer on both the server and the client. Imports reachable from `api/` keep their `.js` endings: Vercel runs those files as plain ES modules.
- **New fish:** add an entry to `FISH` in `data/fish.tsx` with a rarity, a time (`day`/`night`/`any`), a palette, and optionally an accessory patch and `unlocks`. It appears in the trip pool, catch log and bowl automatically. Prices, casts and odds live at the top of `game/ship.ts`.
- **New item:** register a type in `data/tools.ts` with `chrome: 'bare'` and an `aspect`, render it as pixel art, add a right-click `ContextMenu` ending in `<ItemMenuFooter/>`, and add it to the *Items* section in `data/catalog.tsx`.
- **Persistence and sync:** `useWorkspace` uses zustand's `persist` for the live board, and saved desks go through `DeskStorage` in `state/desks.ts`; both stay the working copy. Account sync (`state/sync.ts`) mirrors them to Supabase in the background: each sync pulls the account, three-way merges it with this device using what was last in step (`uji.sync`, merge rules in `state/syncMerge.ts`), and saves only over the version it read, so devices combine instead of overwriting. A device that has never synced hands everything to the account it signs in to; signing out saves, then clears the device.
