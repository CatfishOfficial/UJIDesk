# How UJI Desk works

The whole app in one place: every feature, how it works underneath, and what
that means when you sit down to do a task. It's for the owner and for anyone,
person or AI agent, who works on UJI next.

The README's *What works* table lists features in one line each. This document
goes a level deeper. `docs/HANDOFF.md` covers the owner's working rules and the
Terminal/Python roadmap; `docs/IN-PROGRESS.md` (when it exists) is the bookmark
for unfinished work.

---

## Contents

1. [What UJI is](#1-what-uji-is)
2. [The screen, layer by layer](#2-the-screen-layer-by-layer)
3. [The codebase at a glance](#3-the-codebase-at-a-glance)
4. [State: where everything lives](#4-state-where-everything-lives)
5. [Windows and items](#5-windows-and-items)
6. [The backpack](#6-the-backpack)
7. [Undo and redo](#7-undo-and-redo)
8. [Problem tools (the solvers)](#8-problem-tools-the-solvers)
9. [Lesson mode](#9-lesson-mode)
10. [Typing a problem, and reading one from a photo](#10-typing-a-problem-and-reading-one-from-a-photo)
11. [Challenge practice, tokens and the practice lock](#11-challenge-practice-tokens-and-the-practice-lock)
12. [Calculators and lesson key guides](#12-calculators-and-lesson-key-guides)
13. [The graph](#13-the-graph)
14. [Paper: scratchpad, notes, Code mode, sticky notes, formulas](#14-paper-scratchpad-notes-code-mode-sticky-notes-formulas)
15. [Small instruments: timer, ruler, clock](#15-small-instruments-timer-ruler-clock)
16. [Science tools](#16-science-tools)
17. [Drawing on the whiteboard](#17-drawing-on-the-whiteboard)
18. [Stickers](#18-stickers)
19. [The arcade: tokens, da Ship, the fishbowl](#19-the-arcade-tokens-da-ship-the-fishbowl)
20. [Desks (saved workspaces)](#20-desks-saved-workspaces)
21. [Accounts and sync](#21-accounts-and-sync)
22. [The Terminal](#22-the-terminal)
23. [Python](#23-python)
24. [The AI command](#24-the-ai-command)
25. [Server functions and environment variables](#25-server-functions-and-environment-variables)
26. [Installing and working offline](#26-installing-and-working-offline)
27. [Look, feel and accessibility](#27-look-feel-and-accessibility)
28. [Beta feedback](#28-beta-feedback)
29. [Tests, builds and tooling](#29-tests-builds-and-tooling)
30. [Doing common tasks](#30-doing-common-tasks)
31. [Known gaps and traps](#31-known-gaps-and-traps)
32. [The formula engine and physics](#32-the-formula-engine-and-physics)
33. [The Physics Sandbox](#33-the-physics-sandbox)
34. [Subject tools (kits)](#34-subject-tools-kits)

---

## 1. What UJI is

UJI Desk is a whiteboard for math (and a little science) that runs in the
browser. A student pulls tools out of a backpack, like a graph, a calculator,
a quadratic solver or scratch paper. The tools float as windows on the board,
and they can arrange them, draw over them and save the whole setup as a desk.

The house rules, from the README:

> The math is clean. The teaching feels human. Never hold the answer hostage.

What that means in practice:

- **Every solver does exact math by hand-written code.** Fractions are exact
  bigint rationals, roots stay as surds (5√2), and nothing uses `eval`. The AI
  never solves anything: it only reads photos and answers the Terminal's `ai`
  command.
- **The answer is always available.** Cheat mode shows it straight away. Lesson
  mode has "show me" on every step. Practice hints end in the answer.
- **Fun stays small and optional.** The fishbowl, stickers and da Ship are
  rewards for practice, never in the way of the math.
- **Copy is short, plain and written for high schoolers.** Errors are friendly
  sentences, not codes.
- **Everything works without an account.** The browser copy is the working
  copy; accounts only back it up and sync it.

It's a React 18 + TypeScript app built with Vite, with zustand for state,
Vitest for tests, Supabase for accounts, two small Vercel functions for the AI
parts, and Pyodide for Python. It deploys to Vercel from `main`. The site
is moving from uji.cail.website to **desk.uji.website** on 2026-12-07 (see
§31 for the notice that warns everyone).

---

## 2. The screen, layer by layer

`src/App.tsx` stacks these, bottom to top, inside one `.stage` element that the
Text size setting scales as a whole:

| Layer | Component | What it is |
| --- | --- | --- |
| Board | `.board` div in `App.tsx` | The whiteboard (with an optional dot grid). Clicking it clears focus and sticker selection; right-clicking it opens the board menu (Tidy up, arrangement toggles). |
| Ink | `InkLayer` (`components/drawing/DrawingLayer.tsx`) | Strokes drawn on the board. Under every window. |
| Stickers | `StickerLayer` | Stickers placed on the board. Also under every window, so they never cover math. Stickers stuck *to* a window are drawn inside that window instead. |
| Windows | `WindowLayer` + `GuideLayer` | Every open tool and item, and the periwinkle alignment guides while dragging. |
| Board menu | `BoardMenu` | The right-click menu. |
| Drawing surface | `DrawingSurface` | Only in Draw mode: a capture layer above the (ghosted) windows, with the drawing toolbar. |
| Backpack button | `BackpackButton` | The single piece of chrome: a round button that snaps to screen edges. |
| Backpack | `BackpackOverlay` | The bag itself: the whole menu. |
| Account dialog | `AuthDialog` | Sign in, sign up, forgot password, new password. |
| Toasts | `Toasts` | Short messages at the bottom, some with an action (Undo, Redo). Also renders `MoveNotice`, the "UJI is moving" banner. |

Global keys live in `App.tsx`:

- **Undo and redo:** Ctrl/⌘ Z, Ctrl/⌘ Y and Ctrl/⌘ Shift Z go to `handleUndoKey`.
- On a phone the backpack rides in the open window's title bar (`BagButton`), so it never covers the work; on an empty desk it's back in its corner.
- **Ctrl/⌘ K** opens All tools in the bag.
- **Ctrl/⌘ B** toggles the bag.
- **Escape** closes the bag, then leaves Draw mode, then deselects a sticker.
- **↑↑↓↓←→←→BA** on the desk (not while typing) opens the Terminal.

**On small screens** (narrower than 720px or shorter than 520px), the app is
in *compact* mode:

- Only the front-most window shows, at full screen.
- The bag lists every open window.
- The board's right-click menu is off.
- Items (fishbowl, clock) still float.

The first visit opens the backpack once. After that every session starts on a
blank-looking board; whatever windows were open are still there.

---

## 3. The codebase at a glance

```
api/                 Vercel serverless functions: the photo reader and the Terminal's ai
supabase/migrations/ SQL to run once in the Supabase project (accounts, notes, beta feedback)
public/              Install manifest and icons
docs/                This file, HANDOFF.md, and IN-PROGRESS.md when work is paused
src/
  main.tsx, App.tsx  Start-up and the screen's layers
  state/             Stores and the rules around them (no UI)
  data/              Registries and content: tools, catalog, stickers, fish, decor, tips, Khan links
  math/              Pure, tested math: one solver per tool, lessons, practice, detection, the graph engine
  science/           Elements, decay, electrons, the Bohr atom, bonding (chem/), and their tools
  components/        React UI: windows, backpack, tools, drawing, stickers, account
  items/             Desk items (clock) and their shared menu
  game/              Trip on da Ship (ship.ts, scenes) and Lucky River Casino (casino.ts)
  terminal/          The Terminal's engine, commands and bridge to the app
  python/            The Python runtime and its worker
  pwa/               Service worker and its registration
  styles/            tokens.css (colours), global.css, workspace.css, tools.css
  dev/IconSheet.tsx  /?icons contact sheet in dev
  dev/LookReview.tsx /?looks goes through the new looks for a yes, a no or a note, in dev
```

The one rule that shapes everything: **math and logic are pure TypeScript with
no React.** That covers `src/math`, `src/science/*.ts` and `science/chem/`, `src/game/ship.ts`,
`src/terminal/engine.ts` and `parse.ts`, and `state/syncMerge.ts`, `snap.ts`
and `tidy.ts`. They're tested in Node, and the UI is a thin layer on top.

---

## 4. State: where everything lives

There are five zustand stores, and each has a different job.

| Store | File | Saved where | Holds |
| --- | --- | --- | --- |
| `useWorkspace` | `state/store.ts` | localStorage `uji.workspace` (persist v2), and synced | The live board: `windows`, `zTop`, `strokes` (ink), `stickers`, `recentlyClosed`, `deskId`. Also `mode` (Cheat/Lesson), `recent` problems, `progress`, `settings`, and flags (`seenWelcome`, `nextTip`, `introSeen`, `guideSeen`, `nudge`). |
| `useUI` | `state/ui.ts` | Nowhere (memory only) | The bag (open and which view), draw mode, tool and ink, shape assist, toasts, focused window, selected sticker, window pulses, alignment guides, the "arranging" flag. |
| `useDesks` | `state/desks.ts` | localStorage `uji.desks`, and synced | Saved desks. |
| `useNotes` | `state/notes.ts` | localStorage `uji.notes`, and synced | Saved scratchpad notes and scripts. |
| `useAccount` | `state/account.ts` | Supabase session | Sign-in status, email, sync status, `notesBackedUp`, which account dialog is open. |

Other saved keys:

| Key | What it holds |
| --- | --- |
| `uji.sync` | The sync record: the last version that was in step with the account. |
| `uji.terminal` | Terminal history, aliases and config. Device-only on purpose. |
| `uji.moveNotice` | Set once the student clicks Got it on the "UJI is moving" notice. |

Undo history (`state/history.ts`) lives in memory only.

**Window data.** Each window has a `data` object, and each tool decides its
shape. `initialData()` in `data/tools.ts` gives the starting shape. Tools read
and write it with `useWindowData(winId)`, which returns `[data, update]`.
Because window data is saved and synced on every change:

- **Never put fast-changing or large in-memory stuff in window data.** Terminal
  scrollback, Python output and graph pan drafts all live outside it.
- **Old saves must keep loading.** When a tool's data shape changes, read old
  shapes too. For example, the calculator turns a saved `model: 'graphing'`
  into Scientific when it reads the data.
- `updateData(id, patch, { record:false })` changes data without an undo step.
  Use it for bookkeeping the student didn't do: a timer ticking, a walkthrough
  advancing, the view panning.

**Two tabs.** When another tab saves `uji.workspace` (or the notes or desks
keys), this tab reloads from it rather than overwriting it, and its undo
history is cleared.

**Pixels.** Settings → Text size scales the whole `.stage` with a CSS
transform (`--ui-scale`). Window positions are *logical* pixels. Pointer
coordinates and `window.innerWidth` are *real* pixels, so divide them by
`currentScale()` (`state/scale.ts`) before mixing the two. `viewport()` in
`state/placement.ts` already does this. Forgetting it makes things drift from
the pointer at Small, Big or Giant text.

**Persist migrations.** `useWorkspace` is at persist version 2 (points became
tokens, and the old menu window was dropped). Its `merge` fills in defaults
for any `progress` or `settings` fields added since a save was written. A new
progress or settings field therefore needs only a default in
`initialProgress` or `initialSettings`. Sync's `fromRow` does the same for
account data.

---

## 5. Windows and items

**The tool registry** (`data/tools.ts`, `TOOLS`) is the source of truth for
every window type. Each entry has:

- **Basics:** title, description, tooltip, starting `size` (or `sizeFor(data)`),
  `min` size and `resizable`.
- **`singleton`:** only one of it; opening it again focuses the existing one.
- **`isTask`:** counts as real work for the "what next?" nudge.
- **`chrome`:**
  - `default`
  - `sticky` (a coloured header)
  - `clear` (the see-through ruler)
  - `bare` (an *item*: no frame, drawn as itself)
- **`aspect`:** locked proportions for items.
- **`initialData()`** and **`hasContent(data)`**. `hasContent` decides whether
  a closed window is kept in "recently closed".
- **`undo: false`:** changes inside the window aren't undoable (games, tests,
  the Terminal, Feedback).
- **`closeIsFinal: true`:** closing can't be undone (a Challenge set).

`WindowLayer.tsx` maps each type to its component (`body(win)`).
`FloatingWindow.tsx` is the framed shell and `BareObject.tsx` the frameless
one.

**Opening** (`openWindow(type, { data, near, at, focus })` in the store):

- **A singleton** that's already open is brought back, on screen, with any new
  data merged in.
- **An item** that was tucked into the bag comes back where it was, as it was.
- **Anything else** gets a new window:
  - The size is `fitSize` of what it wants.
  - Its position comes from `findPlacement`: near the window you were working
    in, or at the drop point, and away from other windows.
  - It's focused, and an undo step "Opened X" is recorded.

**Closing** takes the window off the desk. If `hasContent` says it held
something, it's kept in `recentlyClosed` (the last 8), so the bag shows it
under *On your desk → closed* and `reopenClosed` brings it back. Stickers on it
go with it, and come back with it. Ctrl+Z also brings it back. There are no
"are you sure" pop-ups, on purpose.

**Moving and sizing:**

- Drag the title bar; resize from any of 8 handles.
- With the title bar focused, arrow keys move a window and Shift+arrows resize
  it. A run of presses is one undo step.
- Double-clicking maximizes. Minimize "tucks it away" into the bag.
- `clampAll()` keeps every window reachable when the screen changes size.

**Arranging** (Settings → Workspace → Window arrangement, all off by default):

- Snap to a 12, 24 or 48px grid; the board's dots move to the snap points.
- Snap to other windows' edges, keeping a 12px gap side by side.
- Show alignment guides.
- `state/snap.ts` is pure: "where the pointer put it" in, "where it lands, and
  which guides to draw" out. Hold **Alt** to place freely.
- **Tidy up** (board right-click, or `tidy` in the Terminal) lays windows out
  in reading order with no overlaps (`state/tidy.ts`). It only shrinks windows
  if they won't fit, and it can be undone.

**Items** are frameless desk objects: the fishbowl and the clock.

- Each has its own right-click menu (long-press on touch, or the menu key).
- That menu ends with a shared footer (`items/ItemMenu.tsx`): a Size row and
  **Tuck away**, which puts the item back in the bag.
- Dragging starts once the pointer has moved a few pixels, so clicks still
  reach the item.
- The one resize handle keeps proportions.

**What that means for tasks:**

- **Default sizes** were measured in a browser so every window opens big
  enough to show what it holds (worked steps still scroll). On a small screen
  `fitSize` caps them.
- A new window type needs these pieces:
  - an entry in `WindowType` (`state/types.ts`);
  - a `TOOLS` entry;
  - a case in `WindowLayer.body`;
  - an icon (`components/ui/icons.tsx`, `TOOL_ICONS`, often a `PixelIcon`);
  - an entry in the bag (`data/catalog.tsx`).
- `hasContent` matters: get it wrong and closing either loses work silently or
  clutters the closed list.
- Use `openWindow(..., { near: someWindowId })` to place helpers beside the
  window they help, which is what every tool does.

---

## 6. The backpack

`components/backpack/BackpackOverlay.tsx` plus `views.tsx`. It opens toward the
middle of the screen from wherever the button sits. The icon bar along the top
switches views (`BagView` in `state/ui.ts`):

- **Home** (the bag itself):
  - a greeting ("let's get started", or "nice work. what next?" after a task);
  - the **type-a-problem box** (`QuickProblem`), which also finds tools by
    name (§10);
  - a small row with Feedback and What's new;
  - "Pick up where you left off" (the latest recent problem);
  - the **Help style** Cheat ↔ Lesson switch;
  - **On your desk**: tucked-away windows and the last 3 closed ones, which
    reopen with their contents;
  - the tool grid in sections (Everyday tools, Algebra, Geometry, Motion &
    forces…, from `src/data/shelves.ts`), with subject chips on top. The bag
    remembers the picked subject until the page reloads.

  Click a tool to place it, or drag it onto the board. Taking things out never
  empties the bag.
- **All tools:** a searchable library (`MATH_CATALOG`). Chips pick a subject, then a topic in it (`src/data/shelves.ts`, which also sorts the backpack). A whole problem typed into the search gets a "Solve it in …" card first (`state/quickAnswer.ts`, shared with the "Type a problem" box).
  Entries without `opens` are planned, not built.
- **Desks:** see §20.
- **Notes:** a grid of saved notes drawn like the real page. Open, rename,
  duplicate, or delete with undo. A coral line says when notes aren't backed
  up to the account (§21).
- **My stuff:**
  - tokens, tickets and practice solved;
  - fish caught (silhouettes for the ones not caught yet);
  - bowl decor;
  - earned stickers.
- **Settings:**
  - Account;
  - Appearance (Light, Dark, Dynamic), dot grid, reduce motion, launch tips;
  - Text size (Small 85%, Normal 100%, Big 125%, Giant 150%; the exact
    percent shows when it matches none, after `sudoconfig scale`);
  - Window arrangement;
  - Clear & reset: Clear whiteboard drawing, Peel off all stickers, Close
    every window, Reset tokens and collection, Reset everything. Each asks
    twice; the first three can be undone.
  - In dev builds only, a "Give 100 tokens" button.
- **Stickers:** the sticker sheet.
- **Arcade:** Trip on da Ship and Lucky River Casino.

The pen on the right of the icon bar enters Draw mode.

During a Challenge set the solvers are paused:

- Their cards show "Paused".
- The type-a-problem box is still visible but paused.
- Clicking a paused tool explains why.

---

## 7. Undo and redo

There's one history for the whole app (`state/history.ts`). Choosing what
Ctrl+Z means is in `state/undo.ts`.

- **Lanes:** every step belongs to one.
  - `desk`: windows moving, opening, closing; stickers; tidy; clearing things.
  - `ink`: the board drawing.
  - `win:<id>`: what's inside one window.
- **Which lane Ctrl+Z uses:**
  - In Draw mode, the ink.
  - With a window focused, that window's own lane first (its content, then
    desk steps *about* it), then the desk or ink.
  - With nothing focused, the desk or ink. A selected sticker counts as the
    desk.
- **Merging:** steps with the same merge key within 1.3 s fold into one, so a
  burst of typing or arrow-key nudges is one step. The history keeps 200
  steps. A new step clears the redo steps in its lane.
- **Text boxes** keep the browser's own undo while you're typing in them. The
  exceptions are the graph's math field and boxes marked `data-app-undo` (the
  calculator display): those use the app's history.
- **Desk undos show a toast:** "Undone: moved Calculator." with Redo. Repeated
  presses replace one toast rather than stacking (toast tags). With nothing to
  undo, it says so.
- **Recorded automatically:**
  - `updateData` records the changed keys.
  - `setRect`, `minimize`, `restore`, `toggleMaximize`, `openWindow`,
    `closeWindow` and `reopenClosed` are recorded.
  - So are the sticker actions, `setStrokes`, `tidyUp` and
    `reset('drawing' | 'stickers' | 'windows')`.
  - A geometry step stores only the fields that changed, so undoing a move
    doesn't undo a resize the app made since.
- **Not undoable on purpose:**
  - Challenge answers, and closing a set.
  - Trip on da Ship, Lucky River Casino and the fishbowl (tokens and catches
    are real).
  - The Terminal and Feedback windows' insides.
  - Starting and pausing the timer, and graph panning.
  - Resetting progress or everything.
- **The history is wiped** by loading another desk, another tab's changes,
  signing out, and Reset everything.

**What that means for tasks:** new tool features get undo for free if they go
through `updateData`. Add `{ record: false }` for changes the student didn't
make, and `{ merge: false }` for a change that should always be its own step
(AC on the calculator, Clear on a pad). For a "Cleared X" toast with Undo,
record the step and call `undoEntry(lastId())` or `undoEntry(step)`. Tests
are in `state/history.test.ts` and `state/undoFocus.test.ts`.

---

## 8. Problem tools (the solvers)

There are 17 problem tools: 15 math and 2 science.

- **Lines:**
  - Standard → slope-intercept
  - Slope from two points
  - Point-slope form
  - Systems of equations
- **Algebra:**
  - Solve for x (one-variable linear equations, `math/linearEq.ts`)
  - Quadratic formula
  - Factoring
  - Sequences & series
  - Mean/median/mode
- **Geometry:**
  - Pythagorean theorem, including two-step problems: two right triangles
    sharing a side, and right trapezoids (`math/pythagMulti.ts`)
  - Area & perimeter
  - Right-triangle trig
  - Triangle midsegments
  - Isosceles & equilateral
  - Triangle angles: the angle sum and the exterior angle theorem, with
    numbers or x-expressions (`math/triangleAngles.ts`; the x algebra reuses
    `linearEq.ts`)
  - Centroids (`math/centroid.ts`): on a grid, the centroid as the average
    of the corners, a missing corner from the centroid and two corners, or a
    check of a given centroid; along a median, the 2 : 1 split
    (AG = 2·GD, AD = 3·GD) from one length, or x from two expressions (the
    algebra reuses `linearEq.ts`). Coordinates are typed in `PointField`s
    under a plot of the triangle and its medians (`CentroidPlot`); median
    lengths and letters are typed on the figure (`MedianFigure`). With all
    three corners given, half a centroid counts as blank, so a photo reading
    that kept one worked-out coordinate still solves.
- **Science:**
  - Nuclear decay
  - Electron configuration

These are `SOLVER_TYPES` in `state/store.ts`. The README's table says what
each one handles.

**How one is built.** Each is a small `*Tool.tsx` that hands three things to
the shared `ProblemShell` (`components/tools/problem/ProblemShell.tsx`):

- `renderInputs`: its fields, built from the shared field pieces in
  `problem/fields.tsx`, such as `ExprField` with its live "reads as" line,
  `NumField`, `PointField` and `Seg` toggles.
  - **The shape solvers** (Pythagorean, Trig, Area, Midsegment, Isosceles,
    Triangle angles) have no grid of boxes: each label on the figure *is* the
    box. A figure label with `edit` becomes an HTML input on a layer over the
    SVG (`FigInput` in `figures.tsx`, placed in percent so it stays put at any
    size). One compact row holds what isn't on the drawing: shape, units,
    answer form.
  - **The line solvers** (Standard → slope-intercept, Slope from two points,
    Point-slope, Systems) show a `LivePlot` of what's typed so far: the
    points, the line once it can be drawn, and where two lines cross. It
    can't be typed on; clicking it puts the cursor in the first empty box.
- `solve(inputs) → SolvedView`, which calls the pure solver in
  `src/math/<tool>.ts`. That returns either a friendly error (and which field
  it's about) or the answer as markup, steps, extras, a figure, something to
  graph, and lesson decisions.
- `examples`, the recognition kind, and `fromRecognized(text)` for the photo
  reader.

**What the shell gives every tool for free:**

- **Solving:** Solve (Enter) and the answer.
- **Steps:**
  - "Show work" lists the steps (`StepsList`).
  - Each step has a **why?** link that jumps to the matching lesson step.
  - Copy answer and copy work.
- **Graph it:** asks which graph (`links/GraphChoice.tsx`), then links it and
  draws the answer (`graphIt` in `links/sync.ts`), so it redraws on every
  solve. The list slides out of the window's side: New graph, then each open
  graph with a number, and the graphs wear the same numbers
  (`links/pick.ts`). With no graph open, it just opens one. On a phone it's
  a small menu. "Over time" asks the same way when nothing is linked yet.
- **Use this in…** (`links/UseIn.tsx`), on every answer, at the end of a lesson
  and in the chain menu: up to four tools that go well with this one
  (`links/partners.ts`). Picking one opens it linked and filled in, for the
  student to check and solve. It reuses an empty window, never one with work.
  `links/fill.ts` decides what goes where, and only fills a box when it's
  clear: the same letter or name and the same kind of unit. The rest are
  offered as chips. A tool isn't listed if the tab it opens on would get
  neither (`hasUseFor`), since it would only look empty. The chain menu's "Goes well with" still
  lists them all. "Sticky note · just the answer" at the end of the menu puts
  the answer on a note.
- **"now 14":** a box filled from a link remembers where its value came from
  (`fills` in the window's data). If that number changes, a small chip shows
  the new one. Nothing changes until it's clicked. Fields need `name` (their
  input key) for this.
- **Picking up a value** (`links/grab.ts`): any answer can be clicked to copy it
  or dragged into a box. There's one drag for the whole desk, so answers, the
  Linked tray and Scratchpad results all look and act the same.
  - Anything that shows a value joins in with `grabbable(text)`, or the `Grab`
    and `GrabMath` components. `links/grabText.ts` reads the text: which part is
    the number, its unit, and where one answer ends and the next begins.
  - `links/ValueDrag.tsx` draws it: a spring in one animation frame loop, never
    a render per move. Lite and reduced motion skip the spring.
  - A drop works like `ans`: a number, in where it lands, with nothing tied.
  - An editor of its own (the Scratchpad, the Graph's math) says how it takes a
    value with `registerArea`. Every other text box works already.
  - `links/Clip.tsx` is the "Copied" tag and the paste offer. It only knows what
    was copied inside UJI: the clipboard is never read. For a minute after, a
    box offers it in its own unit, and Ctrl+V converts too.
  - A calculator's answer sits over its text box after "=", so it can be picked
    up too. Typing or editing turns it back into math.
  - An answer is matched to a number its window shares (`heldBy`) by size and
    kind of unit, never by size alone, so 7.5 cm can't turn into 7.5 km.
    `sameAmount` in `links/units.ts` is the test. It has no fixed allowance, so
    a mass of 9.11e-31 kg isn't mistaken for 0.
  - None of it works while a Challenge is running.
- **A link for one value** (`linkForValue` in `links/links.ts`): linking one box
  links its two windows, but only that way. The window giving the value lists
  the other in `linksOut` and gets nothing back, so its Linked list stays
  empty. The link goes once nothing uses it (`tidyLinks`), and comes back with
  undo. Linking the windows by hand makes it an ordinary link.
- **Linked boxes:** a result from the Scratchpad (or any shared answer) can be
  dragged onto a box, or sent from its card. That copies it once. Shift, or the Link chip after,
  makes it stay tied (`live` on its `fills` entry). Then the box and the answer
  follow by themselves, with no history entry and no undo step. If the new
  number can't be solved, the last answer stays and says so.
  - `links/send.ts` knows every box on screen and what fits in it.
    `links/BoxLinks.tsx` draws the chips under a box.
  - `links/loops.ts` is asked before anything is tied, and refuses a circle
    (Scratchpad → Kinematics → Scratchpad) with the path spelled out.
- **Nicknames** (`links/nick.ts`): `nick` in any window's data, set in its link
  menu. It shows by the title and works in `{wave.v}`.
- **A whole triangle, vector, table or "mean, SD and n"** is one chip above the boxes ("Triangle from
  Right-triangle trig") that fills all of them at once. `links/sets.ts` has a
  table of which tools take one and which boxes it goes in; "Use this in…"
  uses the same table. The chip hides once the boxes match. A table of
  readings is drawn on a linked Graph as a table, so a line can be fitted.
  A standard error (`ofSamples`) only goes to Distributions.
- **`ans` goes in once** (`links/ans.ts`). In any box of a window linked to a
  Calculator, typing `ans` and then Enter or Space puts in its last answer as
  a plain number. So does going on with the math, Tab, or leaving the box. The
  box (or, in notes, just the number) lights up in the accent and fades, and
  nothing stays tied: no "now" chip, no live name. That Enter doesn't solve;
  the next one does. One listener on the page covers every text box, so a new
  tool gets it for free. The Graph's math field does the same through `takeAns`.
- **Next problem** clears the inputs but keeps the last answer visible, and
  keeps the tool's settings (shape, answer form, units, modes). An "edited
  since solved" notice appears when the inputs change after solving.
- **History:** the last 15 problems in the window, re-solvable. App-wide
  `recent` keeps 12 for "Pick up where you left off" and the Terminal's
  `recent`.
- **Lesson mode:** §9.
- **Practice links:**
  - **Another like this** (`math/similar.ts`): a fresh solvable problem of
    the same kind, from the practice generators.
  - **Try it on your own**: opens Challenge on that topic.
- **Photo import:** a camera button, or paste an image anywhere in the tool
  (§10).
- **Auto-solve:** a problem arriving from the bag, the Terminal's `solve`, or
  the photo reader sets `autoSolve`, and the shell solves it on arrival.
- **Practice lock:** during a Challenge set, the tool shows a "paused for
  practice" card instead.

The window data shape for problem tools is:
`{ inputs, solved, history, showWork, lesson, previous, autoSolve? }`.

**The math underneath:**

- `math/rational.ts`: exact bigint fractions.
- `linear.ts`: linear equation parsing to Ax + By = C.
- `poly.ts`: exact polynomials.
- `surd.ts`: exact square roots, plus forgiving number reading for answers
  ("5√2", "√50" and "7.07" can all be right).
- `markup.ts`: the tiny markup every step uses, such as `{a/b}`, `x^2`, `√{2}`
  and `"text"`. `MathView` and `RichText` in `components/ui/MathView.tsx` draw
  it.
- `steps.ts`: the `Step` type.

Each solver is deterministic and tested (`math/*.test.ts`). The quiet,
theme-aware diagrams are in `components/tools/figures.tsx`: right triangle
(also used by the trig kits, through `Fig` and `Tag`), two triangles, right trapezoid, shapes, dot plot, term strip, line plots,
midsegment, isosceles and angle-sum figures.

---

## 9. Lesson mode

The help style is either **Cheat** (answer straight away) or **Lesson** (walk
through it). It's app-wide (`useWorkspace.mode`), and switching keeps the
problem, the result and lesson progress. Challenge isn't a help style; it's an
activity.

A lesson (`components/tools/problem/LessonPanel.tsx`) has three parts.

1. **The intro**, which opens by itself only the first time for each tool
   (`introSeen`). It comes from a `LessonGuide` in `math/teaching.ts`:
   - the goal;
   - the big idea;
   - words to know;
   - the plan;
   - common slip-ups;
   - a Khan Academy video (`data/khan.ts`).
2. **One decision at a time.** These come from `LessonDecision[]`, built by
   the solver's lesson builder. Each decision has:
   - a `teach` line before the question;
   - the question, with an optional crisp equation;
   - a check that returns *specific* corrective feedback;
   - progressive hints, and "Show me this step";
   - a `why` line after the answer, so the finished lesson reads as a worked
     solution;
   - optionally, a calculator expression (§12) or a helper tool to open
     beside the work.

   Decisions are rebuilt from the problem every time, so only the step index
   and the accepted answers are stored (`LessonState`). Equivalent approaches
   are accepted, such as subtracting in the other order.
3. **The wrap-up:**
   - what you did;
   - how to check it;
   - **Another like this**;
   - **Try it on your own** (Challenge);
   - Khan links for videos, articles and practice.

The tests insist that every decision has `teach` and `why` lines, and that
every step accepts its own canonical answer.

---

## 10. Typing a problem, and reading one from a photo

**The type-a-problem box** (`QuickProblem`, at the top of the bag) runs
`detectProblem(text)` in `math/detect.ts`. That's a deterministic router from
free text to a tool and its inputs. It knows all the problem types, including:

- "3(x − 2) + 4 = 2x − 7" (Solve for x)
- "x² − 5x + 6 = 0"
- "2x + 3y = 12, x − y = 1"
- "mean of 3, 7, 9"
- "legs 5 and 12"
- "right angle at F, EF = 12, ∠E = 42°"
- "Po-210 alpha decay"
- "electron configuration of Fe3+"

**Ways to get to the box:**

- Open the backpack: the cursor is already in it.
- Type or paste anywhere on the desk while nothing is selected
  (`state/deskKeys.ts`). The bag opens with what you typed. Keys that already
  do something on the desk keep doing it.
- Double-click an empty bit of desk, or right-click it and pick "Type a
  problem".
- Drop a photo on the page: the photo reader opens with it.

What you type is kept as a draft if you close the bag. While you type, the
line under the box shows the answer (`state/peek.ts` solves it quietly, without
opening a window), and tools whose names match are listed below. Names are
matched loosely, so "pythagorus" finds Pythagorean theorem.

**A line with nothing left to solve goes on a graph instead.** That's a line
already in final form (`y = 3x + 9`, `y = 5`, `x = 3`), or a curve or
inequality no solver takes (`y = sin(x)`, `x² + y² = 25`, `y > 2x + 1`). The
hint says "Nothing to solve: Enter graphs it" (`math/graph/quickGraph.ts`).
Anything a solver has work to do on keeps its solver.

**Everyday wording** (`kits/detectEveryday.ts`) is the last reader to run,
after every tool has had its try: "15% of 80", "momentum of a 2 kg ball at
3 m/s", "parallel to y = 2x + 1 through (3, 4)", "a car starts from rest…".
It only speaks up when it's sure, because it comes last and nothing checks it
afterwards.

**When no tool fits** (`math/quickRoute.ts`, tested), two more checks run,
in this order:

1. **Formulas UJI can work out** open in the Formula window, already worked
   out: "F = m a, m = 5 kg, a = 2 m/s^2", "KE = 1/2 m v^2 with m = 2 kg and
   v = 3 m/s", "2^x = 32". Commas, semicolons and "and/with/where" before
   `letter =` start a new line. The hint shows the answer ("Enter works it
   out in Formulas: F = 10 N"). A formula still missing values ("v = d/t")
   opens with its letters to fill in. Typos, unit clashes, math errors and
   more than 4 unknown letters ("hello = world") don't count.
2. **Word problems** (15+ characters, 4+ words, a number) go to the AI:
   Enter opens the Terminal and runs `ai <the problem>`. The AI hands the
   math back to UJI's formula engine or a tool (section 24), so UJI still
   does the arithmetic. A word problem a tool recognizes ("a ball is dropped
   from 20 m") still goes to the tool, with no AI call.

**How word problems are read** (no AI). `detectProblem` in `math/detect.ts`
tries `kits/detectStory.ts` first. Each story in it (motion, collisions,
chemistry, dice and cards, two numbers…) needs its own words *and* every
number the story calls for. One missing, or a twist it can't count ("given
that…", "and then a blue one"), and it stays out of the way, so the question
goes on to the AI instead of getting the wrong answer. Next come the tools'
own rules (`kits/detect.ts`), then one-line formulas (`kits/detectEveryday.ts`,
`shapesBack.ts` for shapes asked backwards, `algebraStory.ts` for ages and
shared work). `kits/odds.ts` counts dice and cards. "On the moon" and "use
g = 10" are read once, in `kits/units.ts`, for every tool where things fall.
`links/homework.test.ts` has over 500 questions with their answers: add the
question there whenever one goes wrong.

Before any of that, `kits/detectTidy.ts` writes hurried typing out properly
("120v" → "120V", "0 to 60 mph" → "from 0 mph to 60 mph"). It only changes how
something is written, and the AI still gets the words as typed. Questions with
hardly any words are in `kits/detectShort.ts`. `state/asked.ts` finds the row a
question names, so the preview can say "Vertex: (2, −3)".

You can also pick a tool yourself. `launchProblem(type, inputs)` in
`state/problems.ts` puts it in the front-most window of that type (restoring
it if tucked away) or opens one, and solves it. The Terminal's `solve` uses
the same function.

**The photo reader** copies a problem off a photo. Code, not the model, picks
the tool. The pieces live in `data/reader/` (plain data and functions, no
React, shared with `api/`), `api/_reader.ts`, `api/recognize.ts` and
`components/tools/problem/RecognitionDialog.tsx`.

- **Ways in:** the camera, a file, clipboard paste (the button, or Ctrl+V in
  any problem tool), or typed text.
- **Where it goes:** the browser sends the image to `api/recognize.ts`, never
  to OpenAI directly, so the API key stays on the server.
- **What the model does:** it only **copies** (`data/reader/reading.ts`):
  - the problem's words, on one line;
  - the figure as a list of facts in a fixed vocabulary: shapes, side
    lengths, angle values, right angles, points on segments, equal marks,
    parallel sides, coordinates, centroids, heights and exterior angles;
  - what's asked (`find`), letters it made up for an unlabelled figure, and
    how many other problems the photo shows (and whether this one was
    circled);
  - for problems with no figure, which of the 11 "named" tools it is, with
    the fields the problem gives (`tool` and `fields`);
  - characters it isn't sure of.

  It never solves anything and never picks a shape tool.
- **Routing** (`data/reader/route.ts`, `routeReading`). The first match wins:
  1. **Figure:** `figure.ts` rebuilds the figure from the facts, and code that
     knows each shape tool's conventions fills it in: which side is the
     hypotenuse, which midpoint is which, the apex of an isosceles triangle.
     The seven shape tools are pythag, trig, area, midsegment, isosceles,
     triangle angles and centroid.
  2. **Tool:** the model's tool and fields, checked against the real tool
     by `checkGuess` (`check.ts`).
  3. **Text:** `describe(reading)` writes the reading as plain sentences, and
     they go through the same `detect.ts` router a typed problem does.
- **Checks:** `checkFigure` flags what doesn't add up (angles past 180°, a
  hypotenuse that isn't the longest side, a point on no shape). Numbers the
  problem never shows are thrown away, and a shape tool's inputs are solved
  to make sure they work. Anything off is a **doubt**. A route with no doubts
  is **sure**.
- **Models** (`tierSettings` in `api/_reader.ts`): the quick read is
  `gpt-6.1-terra` at low effort, and the careful read is the same model at
  medium. `RECOGNIZE_MODEL`, `RECOGNIZE_EFFORT` and their `_CAREFUL` twins
  swap them. Effort is `none`, `low`, `medium` or `high`; an old `minimal`
  counts as `none`. (The gpt-5 models these replaced were shut down on
  2026-12-11.)
- **The prompt** (`data/reader/prompt.ts`) is the same on every read, so
  OpenAI caches it. The tool the student opened, and a careful read's
  doubts, go in the message.
- **Streaming:** the reply is one JSON object per line
  (`problem/readReply.ts`): the words as they're written
  (`{ type: 'partial' }`), then `{ type: 'done', reading, text }`. `text` is
  `describe()`'s sentences, for app versions cached from before readings.
- **Answers within 30 seconds:** about 20 s for a quick read and 28 s for a
  careful one, with no retries and a 30 s watchdog in the browser. A read
  cut short keeps the words it had.
- **The import window** (`RecognitionDialog.tsx`, one `useReducer`; the
  decisions are plain functions in `data/reader/client.ts`):
  - A **sure** reading opens the tool solved.
  - A reading with **doubts**, or a figure that fits no tool, gets one
    careful read on its own ("Taking a closer look…"). The student can skip
    it. If the careful read is out of limit or fails, the quick reading
    shows with its doubts.
  - **Worksheets:** when the photo shows other problems and none is circled,
    the student confirms it's the right one, or uses **Crop to one problem**
    to drag a box. Crops come from the full-size photo.
  - The review shows the words, the facts as short lines and the doubts,
    with **Open in ‹tool›**, a tool picker, **Not right? Read it more
    carefully**, and fixing it by hand.
- **The photo stays with the tool** (`state/importPhoto.ts`, in memory only,
  never saved or synced). A "From your photo" chip in the tool's top bar
  shows it, with what UJI read. **Next problem**, closing the window or a
  new import forgets it.
- **Misread reports:** "Wrong? Send this photo to help fix the reader" sits
  in the review and in the photo chip (`ReportMisread.tsx`,
  `state/readerReports.ts`).
  - It sends the photo, what UJI read and the student's note. Sent from the
    chip, it also sends the tool's inputs as the student fixed them.
  - Reports go to `reader_reports` (`supabase/migrations/0004_reader_reports.sql`).
    The table is send-only and anonymous, and only the dashboard can read
    it. It takes at most 100 reports an hour and 1,000 in all.
  - Until that migration has been run, sending says "Sending photos isn't
    switched on yet". In a build with no accounts, the button doesn't show.
  - `eval/reader/import-reports.ts` turns a CSV export of the table into
    eval cases (see `eval/reader/README.md`).
- **Limits** (once Redis is connected; without it they're skipped):
  - Signed in: 30 reads per 10 minutes and 200 a day per student, plus 10
    careful reads per 10 minutes. A network backstop of 300 reads per 10
    minutes also applies, because sign-up needs no email confirmation.
  - Signed out: 20 reads and 6 careful reads per 10 minutes per IP.
  - The browser sends the student's token (`authHeaders()` in
    `state/supabase.ts`); `caller()` in `api/_lib.ts` checks it.
- **One log line per read** on Vercel: model, effort, time to first text,
  total time and tokens.
- **The eval** (`eval/reader/`, `npm run eval:reader`) draws about 90
  worksheet pages from the practice generators, reads them with the real
  reader, and checks that the tool opens with the right answer. Its
  `--dry` run is free and checks the answer key. Change the prompt or the
  router only with the eval's numbers in hand.

**To make a tool readable from photos:**

- **A tool with no figure:** add it to `BASE` in `data/reader/tools.ts` with
  `named: true`, a `when` line (which problems it's for), an example, and a
  `hint` for every field (`options` for a choice field). `tools.test.ts`
  fails until every field has a hint, and checks that the example routes to
  the same tool through `detect.ts`.
- **A shape tool:** add it to `BASE` without `named`, then teach
  `route.ts` how its facts fill the tool. Add round-trip cases in
  `fixtures.ts` (perfect readings of practice problems, in shuffled names
  and orders) and a drawing in `eval/reader/cases.ts`.

---

## 11. Challenge practice, tokens and the practice lock

**Challenge** (`ChallengeTool.tsx`, `math/challenge.ts`,
`math/challengeTopics.ts`) is opened from the bag or with the Terminal's
`practice` command.

- **Setup:**
  - one topic per set (any of the 15 math topics);
  - a difficulty: `gentle`, `regular` or `spicy` (the Terminal also accepts
    words like easy and hard);
  - a length of 5 or 10.

  Or **bring your own** problem of any recognised type.
- **Generated sets are seeded** (mulberry32), so a set can be rebuilt from its
  seed. Each problem is stored as the tool's own inputs, so checking reuses
  the real solver. The tests check every generated problem at every
  difficulty against its own answers.
- **Playing:**
  - attempts are unlimited;
  - hints step down to the answer;
  - skipping costs nothing.
- **Tokens per question** (`pointsFor`):

  | How it went | Tokens |
  | --- | --- |
  | Right first try, no hints | 10 |
  | One hint (or a retry) | 6 |
  | Two hints | 3 |
  | Otherwise | 1 |
  | Answer shown, or your own problem | 0 (so they can't be farmed) |

- **Stickers:**
  - Earned over time, spaced out on purpose so they land one at a time early
    on, not all in the first set (the numbers are in `data/stickers.tsx`):
    - Matcha: 10 problems solved.
    - Gold star: 3 sets finished.
    - Trophy bass: 300 tokens earned in total.
  - Subject stickers (15, one per topic): a full generated set with every
    answer right first time, no skips and no shown answers. Hints are fine.
- **Ending:** the set ends with a summary and a subtle "what next?" nudge.
  **Closing a set ends it for good**: no undo, no reopen.

**The practice lock** prevents cheating mid-set. While any Challenge window is
in `phase: 'playing'`, even minimized, `isPracticeRunning` is true. Then:

- every solver window shows a paused card;
- the bag's solver cards and the type-a-problem box pause;
- the graph's "Open in a solver" is hidden;
- Terminal commands marked `practice: 'block'` refuse: `solve`, `similar`,
  `import`, `bond`, `molar` and `ai`. `focus` and `restore` also refuse for solver windows.

The calculator, graph, scratch paper and formulas stay usable.

**Tokens are pretend.** They buy da Ship tickets and nothing else, and the
copy says so. They're trusted from the browser (see §21), which is fine for
now. Anything social or valuable would need them awarded on a server.

---

## 12. Calculators and lesson key guides

One Calculator window (`CalculatorTool.tsx`) has three models, picked from an
inventory-style model picker:

- **Basic:** expression entry with a tape, and an exact-fraction toggle. In
  exact mode, answers from functions, roots and π get their exact form too
  (sin 30 → 1/2, cos 30 → √3/2, asin ½ in RAD → π/6), or it says there's no
  neat form.
- **Scientific:**
  - trig and inverse trig in DEG or RAD;
  - ln, log, xʸ, e, π, x!, 1/x, EE and Ans.
- **Exam:** a two-line scientific like the ones allowed on tests
  (`calc/examEngine.ts`, a pure reducer `pressE(state, key)`):
  - stacked n/d fractions;
  - answers kept as fractions until f◂▸d;
  - its own (−) key and 2nd functions;
  - degrees by default.

The arithmetic is `math/expression.ts`, a safe parser with no `eval`. One line
of it is `math/calcCompute.ts`, which the Terminal's `calc` shares, so both
answer the same way, exact forms included. The window refits itself after
switching models.

The old **graphing calculator was retired**; the graph does that job now.
Saved calculators with `model: 'graphing'` open as Scientific (`calcModelOf`).

**Lesson key guides** (`calc/guide.ts`, `calc/useCalcGuide.tsx`) work like
this:

1. A lesson decision can carry `calc: "10 × sin(35)"`.
2. The step offers the calculator, which opens beside the work (or reuses
   yours) through `openHelper` in `tools/bridge.ts`.
3. The calculator lights up the exact keys to press *on the selected model*:
   - 2nd chords for √ and π;
   - (−) versus minus on the exam model;
   - = versus ENTER.
4. It warns when the calculator is in radians for a degrees problem.
5. It offers a better model when yours can't do the job.

The key-by-key walkthrough runs once per model; after that it just says what
to work out, and walks the keys only when asked.

To add a model, write a pure engine and keypad in `tools/calc/`, then:

- add it to `CALCULATOR_MODELS`;
- branch on it in `CalculatorTool`;
- give it a size in `TOOLS.calculator.sizeFor`;
- teach `guide.ts` its key ids.

---

## 13. The graph

The graph is a full grapher in `GraphTool.tsx` and `components/tools/graph/`,
with its engine in `src/math/graph/`. It replaced the graphing calculator.

**What students can do:**

- **Equations:**
  - typed as real math in a live math field, with a keypad (including an
    f(x) row); drag to select, even across fractions and exponents,
    double-click for a word or number, triple-click for the line,
    Shift-click to extend;
  - `y = f(x)` and `x = g(y)`;
  - any implicit curve (circles, conics, `sin(xy) = 0.5`);
  - inequalities with shading (dashed edges when strict);
  - polar, parametric, points and lists;
  - shapes: `segment(A, B)` (more points make a path), `polygon(A, B, C)`
    and `vector(from, to)`, on a line of their own;
  - piecewise `{x<0: −x, x}` and restrictions `{−2<x<3}`.
- **Functions and calculus:**
  - user functions `f(x) = …`;
  - `f'(x)`, `d/dx`, `∑`, `∏` and `∫`; a definite integral on its own line
    shades its area;
  - limits `lim_(x→a)` (type `lim` and `->`), one-sided (`a^+`, `a^-`) and
    at ∞, worked out from both sides and snapped to values like ½, e or π,
    or told why they don't exist;
  - inverses: `f^(-1)(9)` (or why there's no single answer), and
    `y = f^(-1)(x)` drawn exactly as the reflection `x = f(y)`.
- **Sliders:**
  - offered for any undefined letter;
  - range, step and play;
  - points you can drag that are tied to sliders.
- **Tables and fitting:**
  - tables that plot;
  - regressions you type, `y_1 ~ a x_1 + b`, or any model;
  - **Fit a curve** under a table: linear, quadratic, cubic, quartic,
    exponential, logarithmic, power, logistic or sinusoidal, each started
    from a guess worked out from the data;
  - R² (r² and r for a line), a **Residuals** table, the residual list
    `e_1`, `e_2`…, and **Plot residuals**.
- **Reading the graph:**
  - points of interest: roots, peaks, intercepts, where curves meet;
  - trace along a curve;
  - click a crossing to label it. Linked solvers offer labeled points, and
    rows like `A = (1, 2)`, under their point boxes.
- **Styling and organising:** per-line colour, dash, thickness, opacity and
  labels; notes and folders.
- **Settings and view:**
  - degrees or radians, π axis labels, a polar grid;
  - typed ranges and zoom to fit;
  - copy as a picture;
  - undo and redo, through the shared history; the toolbar buttons too.
- **Explain this curve and Open in a solver:**
  - Explain this curve says what a curve is in plain words, with Khan links.
    Polynomials up to degree 10 get exact roots, a factored form, crossing
    vs touching roots and end behaviour. Rational functions get holes,
    vertical, horizontal or slant asymptotes and the domain, drawn on the
    paper as dashed lines and open circles.
  - **Take it further** on the Explain card adds the curve's derivative, its
    inverse (with the horizontal line test), or the area under it with
    sliders for the limits.
  - Open in a solver sends a line or parabola to the matching tool, already
    filled in, or two lines to Systems. It's hidden during practice.
- **Easter egg:** typing `desmos` gets "nuh uh".

**How it works:**

- **Stored form is plain text.** The window data is
  `{ equations: GraphEquation[], view, settings }`. Each equation's `text` is
  what was typed, as plain text. The math field's box tree
  (`mathfield/model.ts`) exists only while editing; `fromText` and `toText`
  convert both ways. That's why old saves, desks, sync and `sendToGraph` all
  just work with strings.
- **The engine:**
  - `parse.ts`: text to a syntax tree (hand-written, implicit multiplication).
  - `compile.ts`: tree to a tree of closures (fast, no eval; lists
    broadcast).
  - `program.ts`: the whole list at once: dependencies, sliders, tables, what
    each line draws.
  - `analyze.ts`: points of interest.
  - `conics.ts`: fits and names second-degree curves.
  - `regression.ts`: Levenberg–Marquardt least squares; `regModels.ts`: the
    nine Fit-a-curve models and their starting guesses.
  - `polyfit.ts`: exact polynomial and rational analysis (roots, factoring,
    asymptotes, holes) for Explain.
  - `calculusLines.ts`: the lines Take it further adds.
  - `explain.ts`: the plain-words explanation.
  - `quickGraph.ts`: decides when a typed problem should just be graphed
    (§10).
- **Rendering** (`graph/render.ts`) uses a canvas:
  - adaptive sampling for y = f(x), with no vertical lines joined across
    asymptotes;
  - marching squares for implicit curves and shading;
  - parametric and polar sampling.

  `GraphCanvas.tsx` turns pointer input into pan, zoom, pick, trace and drag.
  The view while panning isn't recorded as undo steps.
- **Points and shapes from solvers:** a solver's view can send `things`
  (`links/things.ts`): named points, segments, polygons and arrows, beside its
  numbers. `drawnRow` turns each into a graph line, `drawCurve` in
  `links/sync.ts` keeps those lines up to date in the "From ‹tool›" folder,
  and `boxFor` (`math/graph/lookAt.ts`) frames them, with the same scale both
  ways for shapes. `asText` writes a thing the way a box reads it. A kit box
  whose placeholder is a point, or a list of points, takes them without being
  told to (`wantsOf` in `kits/kit.ts`). `links/scan.test.ts` checks that
  everything solvers send can be drawn, in view.
- **Equations and functions** travel as `things` too. `thingsOf` in
  `links/equations.ts` picks them out of any solved problem: what was found,
  what was typed, and the curve. A solver can list its own instead
  (Derivatives lists f and f′; an empty list means none). A box says what it
  takes with `wants`: a `function` (a rule in x), an `equation` (one letter to
  solve for), a `curve` (x and y), or for chemistry a `reaction`, a `formula`,
  an `ion` or a `gas`. Before UJI offers a line it tries it in
  that solver (`canUse` in `links/offers.tsx`), so every chip works. The Graph
  and the Formula window share the lines typed into them.
- **Chemistry** travels as a `substance` (formula, charge, molar mass, and
  moles when they're known) or a `reaction` (balanced, with its half-reactions
  when it has them). Solvers make them with `shareFormula` and `shareReaction`
  (`kits/science/chem.tsx`). The periodic table, Atom model and Bonding aren't
  solvers, so they share and take them through `science/share.ts` and
  `science/ShareChem.tsx`.
- **A linked graph with nothing drawn says why** in one line (`links/LinkNote.tsx`).
- **The backpack and the Terminal send to it** through
  `sendToGraph(fromWindowId, text, points?)` in `tools/bridge.ts`. Solvers link
  instead (see "Graph it" above). `sendToGraph` sends to the front-most graph, or opens one beside the
  tool. `GRAPH_COLORS` are the muted default line colours.

---

## 14. Paper: scratchpad, notes, Code mode, sticky notes, formulas

**Scratchpad** (`ScratchpadTool.tsx`):

- Lined paper to type on or sketch on, in pen mode with an eraser.
- You can have as many as you like.
- Its data is `{ text, tokens, strokes, mode, code?, noteId?, brackets, hidden? }`.
  `hidden` lists the names its link menu has switched off.
- Clearing the page is separate from closing it, and has its own undo.
- It opens big enough for Code mode's toolbar.
- It shares values written on it (`v = 12 m/s`) and lists (`x = 3, 5, 8`) with
  linked windows (`listsFromNotes` in `links/quantities.ts`).
- **`[v]` puts in a linked value and freezes it. `{v}` keeps it live.** Both
  take math, units, comparisons, names and formats. Everything they understand
  is in `docs/SCRATCHPAD-SYNTAX.md`. The `{ }` button opens a short version
  (`links/pad/PadHelp.tsx`).

**How the brackets work** (`links/pad/`):

- The result is real text in the pad, so search, saving, printing and the
  Terminal need to know nothing. A `PadToken` (`links/padTokens.ts`) marks where
  it is and holds what was typed, which values it used, and when.
- `expr.ts` reads what's in the brackets. It's a fixed grammar with a list of
  allowed functions, and nothing typed is ever run as code.
- `work.ts` works it out: calculate, convert, then format. Units and their
  messages come from the Formula engine. Full precision is kept underneath.
- `names.ts` finds which window a name means. `page.ts` has every change to a
  page (put in, flip, open, freeze, reconnect…) as plain functions, tested in
  `pad.test.ts`.
- `usePadLinks.tsx` joins that to the text box: keys, clicks, the line under
  the caret (`PadPreview.tsx`), and `settle`, which brings live results up to
  date without making undo steps.
- **Text and tokens always change together.** Save both in one `updateData`
  with `whole: true`, or undo can put back one without the other.
- **`<a=5>` gives a value a name,** and the definition gets a permanent id
  (`def: { id, name }` on its token). Whatever uses it stores the id, never the
  spelling, so a second `a`, a rename or a moved paragraph can't switch it.
  `names.ts` only decides what a *new* `{a}` means: the closest one above.
  The rules are in `docs/CUSTOM-VARIABLES.md`, tested in `vars.test.ts`.
- **The card** (`PadCard.tsx`) says what a result is and where it came from. It
  opens on hover, a tap, or Alt+Enter.
- **A slider** (`PadSliders.tsx`) sits over a fixed gap of blank characters in
  the text. One drag is one undo.
- A pad from before the brackets has no `brackets` flag. `upgrade` turns its
  lit-up letters into live results once, when it opens.

**Saved notes** (`state/notes.ts`):

- **Save** in a pad keeps the whole page as a named note (its first line, or
  "Doodle 3") and links the pad to it (`noteId`).
- The toolbar shows which note the pad is, and a dot for unsaved changes. A
  live number moving isn't one: `samePage` compares what was typed.
- What the brackets stand for goes with the note (`links`), so a live number is
  live again when its window is.
- The bag's **Notes** tab shows miniatures drawn like the real page, with
  search, open, rename, duplicate, and delete with Undo.
- Opening a note focuses a pad already showing it, or opens a new pad: Code
  mode for scripts, pen mode for pure sketches.
- Notes sync to the account through their own `notes` table. **This only
  works once `supabase/migrations/0002_notes.sql` has been run on the
  project.** Without it, notes stay on each device, and the Notes tab and
  Settings say so (see §21).
- A note's `extra` keeps fields that a newer UJI added, so an older copy never
  strips them.

**Code mode** (the `</>` button; `code/PadCode.tsx` and `code/CodeEditor.tsx`):

- **The editor:**
  - a CodeMirror Python editor, loaded only on first use;
  - line numbers, its own undo, auto-indent;
  - Tab indents; Esc then Tab moves on.
- **Running:**
  - **Run** (Ctrl+Enter) and **Stop** (Esc);
  - an output pane with an inline box for `input()`;
  - an **Input** box (the keyboard button) for answers typed in advance, one
    per line, saved as `stdin` in the pad's data and used by `py pad` too;
  - **Run in Terminal**.
- **Output** lives in memory (`python/padOutput.ts`), never in window data.
- **The page keeps its text and ink** while you code.
- **Saving a pad with code saves a script:** it's named from its first
  `# comment` or `def` (or "Script 3"), and `py <name>` runs it from the
  Terminal.

**Sticky notes:**

- As many as you like, in 4 paper colours.
- The note is a plain textarea, so it uses the browser's own undo.
- The note's first line becomes its label in the bag.

**Formulas** (`ReferenceTool.tsx`): a searchable cheat sheet by topic.
Formulas the engine can run have a **Use it** button that opens them in the
Formula window (section 32). The Physics topic is built from the engine's
built-in library.

---

## 15. Small instruments: timer, ruler, clock

**Timer** (`TimerTool.tsx`) has countdown and stopwatch modes.

- It stores end and start times as epoch milliseconds, so it survives a reload.
- At zero it plays a soft two-note chime, with no alarm or pop-up.
- Starting and pausing it can't be undone. Reset can, and resetting after 10
  seconds or more shows a toast with Undo.
- **Lap** marks a time without stopping. A paused stopwatch shows hundredths.
- It shares the time on it and its laps (`tools/timer.ts`); the laps also go
  out as a list, so Spread or a Graph can take them.
- A linked time shows as a chip that sets the countdown.

**Ruler:** a see-through ruler in screen centimeters or inches.

- Click or drag along it to put a slider down and read a length. Arrow keys
  nudge it, Delete takes it off. The reading is shared.
- Up to 4 linked lengths are marked at true size (`tools/ruler.ts`). One that's
  too long for the ruler is named in a line instead.

These small tools share through one hook, `useShare` in `links/shareWindow.ts`.

**Clock** (an item, `items/ClockItem.tsx`):

- **Looks,** chosen from its right-click menu:
  - an 80s LED alarm clock (seven-segment digits, `items/sevenSeg.ts`);
  - a modern slab that follows light and dark.
- **Hours:** 12 or 24.

---

## 16. Science tools

All the science data and logic is in `src/science/`.

**Periodic table** (`PeriodicTableTool.tsx`, data in `elements.ts`):

- **Layout:** all 118 elements in the standard layout, coloured by category.
  It always fits its window and never scrolls: `ptLayout.ts` (tested) works
  out one cell size from the width *and* height. The details panel goes
  beside the table, under it, or (in a small window) folds into a strip
  whose Details open a card. In a narrow window the top bar's choices become
  menus.
- **Finding elements:** search, highlight a category, and arrow-key navigation.
- **Pin or compare:** pin one or several elements.
  - A single element shows its mass, period, group, block, electron
    configuration and **Lewis dots**: the symbol with one dot per valence
    electron (`AtomLewis` in `bonding/LewisDiagram.tsx`, drawn like Bonding's
    atoms before they bond; helium's two as a pair). The count comes from
    `valenceOf` in `bohr.ts`, so transition and f-block metals show their
    outer-shell electrons with a note.
  - Several elements compare by trend (radius, electronegativity, ionization
    energy; `trends.ts`), with a reason for each ranking.
- **Compounds:** type a formula in the search box (H2O, NaCl; case matters,
  so CO is carbon monoxide and Co is cobalt) to pick its elements and see a
  compound card with its name and molar mass. Several picked elements
  suggest the compounds they make.
- **Links to the other science tools:** "Electrons" opens the electron tool,
  "Decay it" sends the element to the decay tool, "Atom" (or the little
  moving atom on the element card) opens the Atom model, and **Bond** opens
  Bonding for one element, several, or a typed compound.

**Atom model** (`AtomModelTool.tsx`, `AtomCanvas.tsx`, shells from `bohr.ts`):

- Any element, or one of its ions, as an animated Bohr model: a nucleus with
  proton and neutron counts, and each shell's electrons circling it (inner
  shells faster, the outer shell picked out). Shells come from the real
  ground state, so chromium is 2 · 8 · 13 · 1.
- Pointing at it slows it to a stop, so the electrons are easy to count. It
  holds still with reduced motion.
- A charge stepper and a **Usual ion** button (Na → Na⁺, Cl → Cl⁻), with the
  ion's name (`chem/names.ts`: chloride ion, iron(III) ion) and the noble gas
  it now matches. The facts include valence electrons and charge
  (`bohr.ts`: `ionFacts`, `valenceOf`, `commonCharge`).
- Search by symbol, name or number; step with ‹ ›; links to Electron
  configuration and the periodic table.

**Bonding** (`BondingTool.tsx`, `bonding/LewisDiagram.tsx` in SVG,
`bonding/MoleculeCanvas.tsx` in 3D):

- **Input:** a formula (H2O, Ca(OH)2, CuSO4·5H2O) or some elements. It shows
  the molar mass and composition.
- **Ionic** (a metal and a nonmetal): Lewis dots before and after, with the
  metal's electrons in colour on the nonmetal; the formula from crossing the
  charges (Al₂O₃); the name; a charge picker for transition metals.
- **Covalent:** the Lewis structure (bonds, lone pairs, formal charges), a 3D
  ball-and-stick model you drag to turn (matte pastel balls; bonds fade
  behind their own ball as it turns) with bond and overall dipole arrows,
  the VSEPR shape and angles of each central atom, and polar or nonpolar
  with the reason.
- **The engine** is pure and tested, in `science/chem/`:
  - `formula.ts` parses formulas;
  - `ionic.ts` handles ionic compounds;
  - `lewis.ts` finds the skeleton by trying trees and scoring them;
  - `vsepr.ts` gives shapes and 3D positions, with templates up to seven
    electron groups (pentagonal bipyramid, so XeF₆ is pentagonal pyramidal);
  - `polarity.ts`, `compounds.ts`, `names.ts`, `atoms.ts`;
  - `analyze.ts` ties them together.
- **Limits, on purpose:**
  - Lewis structures go up to 5 backbone atoms (anything but H and
    halogens) and 16 atoms in all. Bigger molecules, polyatomic ions, and
    metals together get just the facts (molar mass and composition), with
    the reason.
  - H₂SO₄-style acids are drawn with octets (S +2), not expanded double
    bonds, to keep to the octet rule as taught.
  - Polarity ignores bonds with ΔEN < 0.4, the usual classroom cut-off, so
    O₃ comes out nonpolar.

**Nuclear decay** (`decay.ts`, `decayLesson.ts`) is a problem tool.

- It handles alpha, beta-minus and positron emission, in true nuclide
  notation.
- Input can be "Po-210", "210Po", "polonium-210" or "84 Po 210".
- The steps show conservation of mass number and atomic number.

**Electron configuration** (`electrons.ts`, `electronLesson.ts`) is a problem
tool.

- **Input:** atoms and ions typed many ways ("Fe3+", "iron(III)", "oxide").
- **Forms:** long, or noble-gas short.
- **Rules it follows:** Aufbau filling with the known exceptions, and cations
  losing electrons from the highest shell first.
- **Diagrams:** orbital boxes (Hund's rule), and a mini periodic table to pick
  from.

---

## 17. Drawing on the whiteboard

Draw mode comes from the bag's pen, `draw` in the Terminal, or the drawing
toolbar.

**Tools:**

- pen (pressure-aware, via `perfect-freehand`)
- highlighter
- line, rectangle, ellipse
- eraser

**Options:**

- **Ink:** 4 muted inks.
- **Hold to straighten:** pause at the end of a stroke and it snaps straight.
- **Shape assist** (`drawing/recognize.ts`): clearly drawn lines, ellipses
  and rectangles come out neat. Handwriting is left alone.

**How it behaves:**

- Windows ghost and step aside while you draw. Esc leaves Draw mode.
- Strokes are saved in `useWorkspace.strokes` and sit under every window.
- Each stroke, and each eraser sweep, is one undo step in the `ink` lane. The
  toolbar's Undo and Redo use the same history.

---

## 18. Stickers

Stickers are pixel art with a white die-cut edge (`data/stickers.tsx`).

**Kinds:**

- **The starter sheet:** nice., Doodle star, π, Q.E.D. stamp, Pixel fish and
  Desk coffee.
- **Earned:** Matcha, Gold star and Trophy bass (§11), plus 15 subject
  stickers.

**Placing them:**

- Drag them from the sheet, or click to place them at a free spot.
- Move, rotate and scale them; delete or Backspace peels one off, with Undo.
- They're keyboard accessible.

**Stuck to windows:** drop a sticker on a window or item and it **sticks
there**, moving, minimizing and stacking with it. It comes back with Undo if
the window is closed. Drag it off to return it to the board.

**In the data:** a placed sticker is
`{ id, kind, x, y, rot, scale, on? }`. When `on` is set, x and y are relative
to that window.

---

## 19. The arcade: tokens, da Ship, the fishbowl

**The economy is deliberately tiny.** Tokens come only from Challenge
practice. They buy tickets for da Ship, and they can be bet at Lucky River
Casino.

**Trip on da Ship** (`game/TripOnDaShip.tsx`; rules in `game/ship.ts`; pixel
scenes in `game/scenes.tsx`):

- **Day and night** follow the player's clock: day is 6:00–18:59.
- **Tickets:** the one for the current time of day costs 50 tokens (about 5
  answers). The other time of day costs 100, and that ticket is "lucky": it
  keeps better odds for rare fish until it's used, whenever that is (rare,
  legendary or wacky goes from 14 in 100 casts to 22; `luckyWeight` in
  `RARITY`).
  Lucky tickets are counted in `progress.lucky` and used first; sync never
  lets there be more of them than tickets.
- **A trip is 3 casts.**
  1. Click to cast, then wait.
  2. Click when the bobber dips.
  3. Missing the bite loses the cast. Clicking too early just reels in.
- **Rarity:** five levels, out of 100 casts: common 59, uncommon 27, rare 10,
  legendary 3 and wacky 1. Rarer fish have shorter bite windows, and there
  are separate day and night fish. A wacky catch gets a colour-cycling frame
  on its catch card.
- **After a catch:** you get a catch card. Rare decor drops can come too, and
  new fish can unlock decor and food. There's a catch log, and a send-to-bowl
  button.

**The fish** (`data/fish.tsx`): there are 71 to catch, plus three secret
fish found other ways (below). `docs/FISH-IDEAS.md` is the owner's pick list,
with the decisions made so far.

- **Day, night and any time:** 32 day, 32 night and 5 any-time fish, each
  with a description and a one-line quip.
- **Seasonal fish (batch 5)** only bite part of the year, by the student's
  own calendar (`season` on a fish, dates in `data/seasons.ts`, which a
  district can change). `fishPool(time, now)` leaves them out of season.
  - **Finals Fish** (common, highlighter stripes): December 10–20 and
    May 25 to June 15.
  - **Winter Break Fish** (uncommon, in a beanie): December 15 to January 5.
  - In season, the ticket shop says "A seasonal fish is biting right now."
    The catch log, the bowl's picker and My stuff give them their own
    Seasonal group, and an uncaught one says when it bites.
  - Their rarities keep the odds test passing with both in at once
    (December 15–20); the test checks several dates.
- **Secret fish** (`secret: true`) never bite on da Ship and stay out of
  every list until they're found (`visibleFish`, `findSecretFish`). The bowl's
  picker puts them under Found.
  - **Squished Fish:** the backpack slam (below).
  - **Perfect Set Fish** (legendary, lined paper with a gold star): all ten
    of a ten-question Challenge set right on the first try, with no answer
    shown, from generated practice (`findsPerfectSetFish` in
    `math/challenge.ts`, the same rule as the subject stickers).
  - **Insomniac Fish** (rare, red eyes and bags): starting a da Ship trip
    between 2 and 4 AM (`isInsomniacHour` in `game/ship.ts`). In the bowl,
    from 11 PM to 5 AM, it puts up a little "GO TO BED" sign in the sand
    (`behavior.bedtime`, `isBedtime` in `data/fishBehavior.ts`).
- **Ids are forever.** A fish that replaces another keeps its id, so catches
  carry over: the Koi, Eel and Anglerfish slots began as placeholders and are
  now Old Money Koi, Midwest Emo and Screen Light Anglerfish.
- **Gimmicks** (`behavior` on a fish, pure helpers in `data/fishBehavior.ts`,
  drawn by `FishbowlTool`): a pace or path (circle, along the bottom,
  jumping, off-beat, guarding one spot), rotating or scrolling quips, a look
  (fading, flickering, neon, RGB, vibrating, a dark bowl with its own light,
  there-or-not for Schrödinger's fish), a click action (flip with confetti,
  speedrun timer, sinking, microwave turntable, vanishing, music notes, a
  spinning record, a bouncing ball, a REC light, red string between the decor,
  a ramen timer, turning its back) and a feed reaction (ignores, complains,
  charges up, eats only one food, smokes, an energy boost then a crash). Art
  Kid leaves charcoal smudges on the glass. Timed parts only run after a
  click or a feed, and reduced motion stops them like the swim.
- **Thrift Fish outfits:** it changes outfits every two minutes, in a puff of
  smoke (`behavior.outfits`, `outfitFor` and `OUTFIT_MS` in
  `fishBehavior.ts`). An outfit can be several pieces worn together (an
  `Outfit` is one accessory or a list, drawn in order): tote, vest, cap,
  fringe, beret, beanie, goggles and a monocle, never more than one thing on
  its head. The two-minute stretches are counted from the same moment
  everywhere, so every device shows the same outfit, and every icon of it
  (collection, picker, catch card) keeps up (`useOutfitSlot` in `fish.tsx`).
  A click (`click: 'restyle'`) makes it change early into the next one; the
  next two-minute change, switching fish or reloading starts it over, and
  nothing is saved.
- **Batch 3 specials:** the Fractal Fish (its own shape: fish outlines
  nested inside each other, four colour rings) zooms into itself on a click.
  For 3 seconds the ring colours step outward (`zoomPalette` in
  `fishBehavior.ts`), so new fish seem to grow from the middle. The Cryptid Fish is blurry and shaky
  everywhere, even its icon, until a click brings it into focus for a second;
  its catch card is a grainy photo. The Graphing Calculator Fish (legendary,
  its own shape) opens a real game of snake (`data/snake.ts`, `CalcScreen.tsx`):
  arrow keys steer while the bowl has focus instead of moving it, Escape
  snaps the screen to "y = mx + b", and the high score stays on the device.
  The Hall Pass Fish leaves the bowl every minute or two (`HallPassRoam.tsx`)
  and wanders the desk dragging a giant wooden pass, leaving a "back in 5"
  note; clicking it sends it racing back. It never leaves while the bowl is
  tucked away, the tab is hidden, or motion is reduced.
- **Wacky fish (batch 4):** the tier above legendary (labelled Mythical; the code still calls it `wacky`), four in each time of
  day (the Hydra counts for both), so each is about 1 cast in 400. Each has
  its own format and does something big on a click:
  - **School Bus Fish** (day) is a boxy bus that floats slowly around the
    bowl, drifting up and down (`swim: 'drift'`). A click flashes its
    warning lights with a little pixel "honk!" (no sound). Its one line is
    "With the frizz? No way!".
  - **Big Fish** (day) is too big for the bowl and can't swim. In the bowl
    it's the same fish as its icon, drawn four times bigger
    (`data/bigFishArt.tsx`): its nose is against the right glass, the left
    glass cuts off the tip of its tail, and its back fin sticks up out of the
    water (it's clipped to the inside of the glass, not to the water). Its
    tail flicks and it blinks; now and then it tries to turn around and gives
    up. A click makes it wiggle. Its icon is too big for its own picture too.
  - **Crockpot Fish** (day) is a crockpot that slides slowly along the
    bottom, steaming. A click lifts the lid and lets out a puff of steam.
  - **Black Hole Fish** (night) isn't fish-shaped any more: it's a black hole
    with a glowing disk (`data/blackHoleArt.tsx`). The back of the disk bends
    up over the top, the side spinning towards you is brighter, and streaks
    run round it (8 frames, faster while it eats, still with reduced motion).
    It hovers in the middle of the water (`swim: 'hover'`), wandering a
    pixel or two and rumbling a quarter pixel at a time, never turns round,
    and pulls the flakes in when fed.
    A click offers "Let it eat the desk", which asks
    twice (ArmedButton). Then every window spirals into the bowl, the bowl
    falls in last (`blackHole.ts`), and the desk is cleared exactly like the
    bag's Close every window, with Undo in the toast. With reduced motion it
    just clears.
  - **4D Fish** (night) is drawn in lines (`data/fourD.tsx`) and built like
    a tesseract: its outline is pulled out along z (thickness) and again
    along w (the fourth direction), so there are four copies joined by
    struts (dashed along w). It turns in the x–w plane, with a wobble in z–w,
    and is drawn in perspective twice (4D to 3D to the page): the far copies
    grow and pass through the near ones, it turns inside out and comes back
    facing the other way. Each copy's colour shows where it is along w. It's
    scaled once from a whole turn so it always fits its picture. A click
    spins it faster.
  - **Hatsune Mikoi** (night) is an homage (pun name, teal twin-tail fins,
    a leek), not the official character art. It sways to a beat. A click
    puts on a 10-second concert: the bowl goes dark, with spotlights,
    glowsticks and notes. It unlocks Leek (food, its favourite: a flip) and
    a Glowstick (decor).
  - **Hydra Fish** (any time) has three heads. Tucking its bowl away or
    closing it grows two more bowls beside it (`growHeads` in `store.ts`, up
    to 6 on the desk; bowls it grew are marked `data.head` and say hi).
    Picking any other fish takes them away: the bowl you picked in stays
    (`selectFish(id, fromWin)`). It's the only thing that breaks the
    one-bowl rule. A click pops out two more of it for a moment.
- **Rarity stays in order:** a test fails if any tier gets easier to catch,
  fish by fish, than the tier below it.
- **How they're drawn:** fish share one 20×15 canvas, with tail-flick and
  blink frames, and per-fish palettes and accessories. Fish with their own
  shape (`SHAPES` in `fish.tsx`) can put their "tail" frames anywhere (the
  bus's exhaust, the crockpot's steam) and have any number of eyes. A test
  checks every shape fits the canvas and every pixel has a colour.

**Decor** (`data/decor.tsx`): Women's literature (the book stack), Tiny
castle, Pink coral, Treasure chest, Sea lantern, Marble fountain, Kettle
grill, Pickleball paddle, Podcast mic, Rare pressing, Corkboard, Tiny palm
tree, Energy drink can and Glowstick, plus foods (flakes, matcha, caviar,
energy drink, noodles, leek).

**Fishbowl** (an item, `FishbowlTool.tsx`):

- **One per desk** (except while the Hydra Fish is in it).
- **What it shows:** the selected fish swims in whole-pixel steps in a
  generated pixel bowl, with your decor.
- **Right-click options:** say hi, feed, switch fish, bowl size, tuck away and
  put away.
- **Reduced motion:** the bowl respects it.

`progress` (`state/types.ts`) holds all of this:

| Field | What it is |
| --- | --- |
| `tokens` | Tokens to spend. |
| `tokensEarned` | Lifetime tokens earned (spending doesn't lower it). |
| `solved`, `setsFinished` | Practice counts. |
| `stickersEarned` | Stickers earned so far. |
| `fishOwned`, `fishSelected`, `catches` | Fish owned (caught, or a secret one found), the fish in the bowl, and catch counts. |
| `decorOwned`, `decorShown` | Decor owned, and decor placed in the bowl. |
| `foods` | Fish foods unlocked. |
| `tickets` | Unused tickets: `{ day, night }`. |
| `trips` | Trips taken on da Ship. |

Store actions:

- `addTokens`, `buyTicket`, `redeemTicket`, `recordCatch`;
- `toggleDecor`, `selectFish`;
- `earnSticker` and `earnStickers`;
- `recordSolve` and `finishSet`.

**From the Terminal** (`terminal/commands/arcade.ts`): `tokens`/`stats`,
`fish` and `fish pick`, `decor` and `decor toggle`, `stickers` and
`stickers place`, `bowl` (open or focus the fishbowl) and `ship` (open da
Ship; it never buys tickets) and `casino` (opens Lucky River; it never bets). They only read, or choose among things already
owned; unowned fish show as `???`. Ownership is checked in the command and
again in `DeskEnv.arcadeOps`.

**The backpack easter egg** (keep it out of student-facing copy):

- Dragging the bag's scroll bar hard into its top or bottom shakes the bag.
  Only the scroll bar counts: the wheel, a trackpad, touch and the keyboard
  never do. `BackpackOverlay.tsx` notes when a press lands on the scroll bar
  (past `clientWidth`, or a mouse at the right edge for overlay scroll bars)
  until the pointer comes up, and feeds each scroll to the detector in thumb
  pixels. The detector (`state/slam.ts`, pure and tested) wants the thumb to
  cover 140px (or half its track) on the way in, at 4.5px/ms at its fastest; a
  normal drag is well under 1. The shake uses the Web Animations API on the
  `translate` property, skipped with reduced motion.
- The fifth slam in a visit finds the **Squished Fish** (`findSecretFish`),
  with a toast. It's `secret: true` in `data/fish.tsx`: it never bites on da
  Ship (`CATCHABLE` in `game/ship.ts`), and `visibleFish(owned)` keeps it out
  of My stuff, the bowl and the terminal's `fish` until it's owned. Its flat
  body is `shape: 'squished'`.
- Owning it shows two buttons at the bottom of the bag's Home:
  **Invert colours** and **Black & white** (`settings.invert`,
  `settings.grayscale`, applied as a CSS filter on `<html>` in `App.tsx`).
  They're settings, so they stay on and sync until turned off. They only
  apply while the fish is owned, so resetting the collection (which hides
  the buttons) can't leave a page stuck inverted.

**Lucky River Casino** (`game/LuckyRiver.tsx`; odds and payouts in
`game/casino.ts`, tested in `casino.test.ts`). Three small games bet in
tokens; the lobby says plainly that they're pretend (no real money, no cash
value, nothing to buy or cash out). Payouts are the total returned, bet
included, rounded down to whole tokens.

The look is pixel art in the classic casino colours (red and black, gold
trim, dark oak), shared from `game/casinoPixels.ts`. Each game draws its whole
body on a small canvas scaled up crisp: the roulette wheel, the slot machine
(`game/slotMachine.ts`: cabinet, bulbs, lever, screen, coin tray) and the card
table (`game/cardTable.ts`: oak rail, felt, shoe, discards, lamps, betting
circle). What moves smoothly sits on top as sprites: the slot reels (moved
every frame), and the cards and chips (CSS transitions, with 3D flips).


- **Roulette:** 25 colour-only pockets (12 red, 12 black, 1 green), a fair
  spin. A right red or black returns 1.5× the bet; green returns 5×.
- **Slots:** three reels of eight symbols. The outcome is rolled first (70%
  miss, 25% a pair for 1.5×, 5% three of a kind for 5×), then reels are
  picked to show it.
- **High card, low card:** your card up, the dealer's down; call whether the
  dealer's card is higher, the same or lower than yours. Three right calls
  return 2× the bet, and each right "same" adds 2× more. One wrong call loses the bet; a tie you didn't call is a
  push (new cards, same round).

Bets come off with `placeBet` the moment a spin or hand starts (closing the
window mid-hand forfeits it; the window asks first while `busy`). Winnings
come back with `payOut`, which **doesn't** add to `tokensEarned`, so the
casino can never earn the token sticker. Every game favours the house, so it
drains tokens over time rather than making them. The Terminal's `casino`
just opens the window.

**Rule for any new feature:** nothing outside practice and da Ship may grant
tokens, stickers, fish or decor. (The casino's payouts are the owner's
exception: they only ever pay back on a bet placed.) The deliberate exceptions are the secret
fish, which the owner asked for: the Squished Fish above, and the Perfect Set
and Insomniac Fish (above), which come from practice and da Ship anyway. The
Terminal must never grant them.

---

## 20. Desks (saved workspaces)

A desk is a named snapshot of the board: windows and their contents, ink,
stickers and help style. It also keeps the screen size it was saved at, so
the bag can draw a little map of it. The code is in `state/desks.ts`, and the
UI is the bag's Desks view (`DesksView.tsx`).

- **The board is always live.** `deskId` says which desk it is.
- **Save** writes the board into its desk, or into a new one ("Desk 3").
- **Switching never loses work.** Opening another desk or starting a fresh
  one first keeps the current board: saved into its desk, or as a new desk if
  it had content. The toast says which.
- **Other actions:**
  - rename, duplicate;
  - delete with Undo (the board stays; it's just not that desk any more);
  - the Terminal's `purge desks` deletes them all, with one Undo.
- **Loading a desk** replaces every window, refits them to the screen, and
  clears undo history.
- **Storage** goes through a `DeskStorage` adapter (localStorage today).
  Desks sync like notes.

---

## 21. Accounts and sync

**Accounts** (`state/account.ts`, `components/account/`) are optional.

- **Sign-up:**
  - email and password;
  - for students 13 and older (a checkbox at sign-up);
  - email confirmation is off, so accounts work straight away.
- **Password resets:** the only email sent is the forgot-password link, which
  needs a mail service on your own domain before real use.
- **Delete my account** runs `delete_my_account()` in the database.
- **The Supabase project** comes from `SUPABASE_URL` and
  `SUPABASE_PUBLISHABLE_KEY`, baked in at build time by `vite.config.ts`.
  Without them, accounts are hidden and everything stays on the device.

**Sync** (`state/sync.ts` plus the pure `state/syncMerge.ts`) is
*local-first*. The browser copy is the working copy, and Supabase mirrors it.

- **When it runs:**
  - 2 s after changes go quiet, or at most every 15 s while busy;
  - on sign-in;
  - on coming back online;
  - on returning to the tab after 30 s or more.
- **One sync at a time across tabs,** using Web Locks, so tokens aren't
  counted twice.
- **Each sync:**
  1. Reloads the latest local copy.
  2. Reads the account: the `user_state` row, `desks` rows and `notes` rows.
  3. Makes a **three-way merge** of base (the last in-step version, from
     `uji.sync`), local and cloud.
  4. Writes back only over the version it read (`rev`), retrying if another
     device saved in between.
- **Merge rules:**

  | Data | Rule |
  | --- | --- |
  | Counters (tokens, solved, tickets, trips, catches) | cloud + what this device added since base, never below 0 |
  | Owned things (stickers, fish, decor, foods) | union of both sides |
  | Choices (fish in bowl, decor shown) | whichever side changed it |
  | Settings | field by field: a field this device changed wins |
  | Flags | seen anywhere = seen; tips move forward |
  | The live board | if only one side changed, that side; if both did, the account's, and this device's is kept as a desk ("From this device · Dec 2") |
  | Desks and notes, item by item | if both sides have it, the newer `updatedAt` wins; if only one side has it, it's kept when it's new since the last sync and dropped when the other side deleted it |

- **A device that has never synced** hands everything it has to the account
  it signs in to ("Everything on this device is now saved to your account").
- **Signing out** saves first, then **clears the device**: board, desks,
  notes and undo history. That way the next student on a shared computer
  starts fresh. If the save can't happen (offline), it doesn't sign out. If
  the notes table is missing and there are saved notes, it doesn't sign out
  either, because clearing the device would delete them.
- **A missing notes table** (`0002_notes.sql` not run) answers `PGRST205` or
  `42P01`. Notes then stay on the device while everything else syncs, and
  `useAccount.notesBackedUp` turns false: Settings → Account says "Everything
  is saved to your account except your notes", and the Notes tab says
  they're only on this device. Sync asks for the table again every 3
  minutes (`NOTES_RECHECK_MS`, with a timer even if nothing changes) and
  right before signing out, so running the SQL starts notes syncing without
  a reload. Tested in `state/syncNotesTable.test.ts` against a pretend
  project.
- **Someone else's leftover data** (the sync record belongs to another user)
  is cleared before syncing.

**The database** (`supabase/migrations/`, run once each in the SQL editor):

| File | Creates |
| --- | --- |
| `0001_accounts.sql` | `user_state` (progress, settings, board, flags, rev), `desks`, row-level security (each student reaches only their own rows), `delete_my_account()` |
| `0002_notes.sql` | `notes` (saved notes and scripts). Safe to run again; it ends by asking the API to reload its schema |
| `0003_beta_feedback.sql` | `beta_feedback` (open to everyone, beta only) |
| `0004_reader_reports.sql` | `reader_reports`: photos the reader misread. Send-only and anonymous; only the dashboard reads them. Capped at 100 an hour and 1,000 in all |
| `0005_formulas.sql` | `formulas` (saved Formula sheets). Copied from 0002 with notes → formulas. Until it's run, saved formulas stay on the device (`useAccount.formulasBackedUp` false), handled exactly like a missing notes table |

**What that means for tasks:**

- **New saved data** needs three decisions: does it go on the board
  (`user_state.board`), in progress, in settings, or in its own table? What's
  its merge rule? And does `fromRow` give it a default? Add a test in
  `state/*.test.ts`.
- **A new table** needs a migration file, RLS policies like the others, and
  missing-table handling in `sync.ts`. Use notes as the model.
- **If notes don't reach accounts on the live site,** check that
  `0002_notes.sql` has been run (Supabase → SQL Editor). The app now says
  so to students while the table is missing.
- **Tokens are trusted from the browser.** Fine while they only buy tickets;
  not fine for anything competitive.

---

## 22. The Terminal

**UJI Core** is a port of the owner's UJIFrame terminal (MIT). It runs as a
desk window and can drive the whole desk. Open it from Instruments → Terminal,
the Konami code, or `openTerminal()`.

**The engine and the window are separate:**

- **The engine** (`terminal/engine.ts`, `parse.ts`) has no DOM and is fully
  tested. It handles:
  - the command registry and help;
  - history with `!n`;
  - aliases;
  - chains with `;` and `&&` (`|` also chains);
  - `loop`, capped at 50, or 500 with `config maxLoop freedom`;
  - `wait`, `sudoseq` and `config`;
  - `state.loading` and `state.fireworks`, which say *when* slow work is
    running, so the window can decide how it looks (glitter, below);
  - the confirmation tiers;
  - a queue, where a command typed while one runs waits its turn;
  - Ctrl+C;
  - `readLine`, so a running program can ask for a line;
  - effects.

  Output is structured spans, never HTML, so nothing typed can inject markup.
- **The window** (`TerminalTool.tsx`) only draws the output and passes keys.
  The engine lives in `terminal/session.ts`, outside React, so closing,
  minimizing or switching desks never loses scrollback.

**Commands reach the app only through `DeskEnv`** (`terminal/env.ts`), which
is bound to the real stores in `session.ts`. Tests use a recording fake
(`fakeEnv.ts`, `rig()`). Windows are named in `address.ts` by any of:

- their number in `ls`;
- a tool name (meaning the front-most of that kind);
- a quoted title;
- `this` (the last window you worked in);
- `last`, `top` or `all`.

**Commands, by group:**

- **Shell:**
  - `help`/`?`/`man`, `clear`/`cls`, `echo`, `history`;
  - `alias`/`unalias`, `wait`, `loop`, `sudoseq`;
  - `config`: the terminal's own settings (color, timestamps,
    confirmTimeout, maxLoop, angle, glitter) and the desk's (theme, grid,
    motion, tips, scale, snapping) in one list, from one table in
    `terminal/appSettings.ts` that the `theme` and `scale` commands share.
    `config theme dark`, `config snapGrid on`;
  - `purge history|aliases|config|all|desks` (`purge config` resets only
    the terminal's settings);
  - `find`, `copy` (the last command's output), `settings`;
  - `log` (or `export log`): the whole scrollback as a .txt file;
  - `date`, `time`, `version`, `exit`/`q`.
- **Windows:**
  - `ls`/`windows`, `tools`;
  - `open <tool> [--bg]`, `close`, `reopen`;
  - `focus`, `min`, `max`, `restore`;
  - `move`, `size`, `info`, `undo`, `redo`, `tidy`.
- **Settings:** `theme`, `grid`, `bag`, `snap`, `scale` (small, normal,
  big, giant, or 80%–150%), `motion` (system, reduced, or full: animate even
  when the device asks for reduced motion, since school computers can force
  it on) and `tips`.
- **Tools:**
  - `calc <expr>`, which also converts units: `calc 5 km to mi` (`units.ts`).
    It can use the names of linked numbers (`calc h / t`), and says which ones
    it used. Its answer is shared as `ans`;
  - `linked` lists the numbers coming in from linked windows;
  - `graph <eq> | ls | clear`;
  - `timer`, `stopwatch`, `sticky`;
  - `pad [text] | code | append`;
  - `element`, `py`/`python` (`py --input "Ada\n15" -c "…"` types answers
    in advance), `run`;
  - `bond <formula|elements>` explains how a compound bonds and opens
    Bonding; `molar <formula>` gives molar mass and composition (both
    paused during practice).
- **Problems:**
  - `solve` and `similar` (both paused during practice);
  - `detect`, `mode`, `recent`;
  - `practice [topic] [difficulty] [5|10]`;
  - `import` opens the backpack's photo reader (`useUI.importOpen`); the
    dialog stays the only place a photo is chosen. Paused during practice.
- **Desks and notes:**
  - `desks`, `desk save|saveas|open|new|rename|dup|rm`;
  - `notes`, `scripts`, `note open|rename|dup|rm`;
  - `edit`, `cat`;
  - `export <window|desk|list> [--copy|--print] [--ink]`: everything a
    window holds as JSON (`terminal/commands/export.ts`). A graph also gets
    an outline of its folders and lines, with each line's results. Pen
    strokes are left out unless `--ink`.
- **Arcade:** `tokens`/`stats`, `fish`, `decor`, `stickers`, `bowl`, `ship`,
  `casino` (§19).
- **Drawing:** `draw`, `ink`, `shapes`.
- **Account:**
  - `whoami`, `sync`, `logout`;
  - `login`, `signup` and `forgot`. These open the account window; passwords
    are never typed into the terminal.
  - `feedback` (beta).
- **AI:** `ai`/`ask`.
- **Fun:** `cowsay`, `fortune`, `matrix` (until any key or click; a fixed 45
  steps a second).
- **Glitter** (`config glitter lively|focus|static`, or `glitter lively`),
  as in UJI Core: how slow work looks.
  - **lively:** matrix rain (no rainbow) behind a label while a chain,
    `loop`, `sudoseq`, Python starting or `ai` thinking takes more than a
    moment; the purge fire for 0.9 s before any `purge` runs; fireworks for
    1.5 s when switched on.
  - **static:** a small boxed label, holding still.
  - **focus** (the default): nothing over the output.
  - Reduced motion turns lively into static, unless `motion full`. The
    animations are in `components/tools/terminal/Effects.tsx`.
- **Hidden:** `sudohelp` lists these: `uji`/`logo`, `sudo`, `blub`,
  `desmos`, `sudoconfig` (`sudoconfig scale <percent>` sets the desk's size
  exactly, 50%–200%), and `fire` and `fireworks` (previews of the glitter
  animations).

**Confirmations** keep UJI Core's tiers and exact passphrases:

| Tier | What you type |
| --- | --- |
| 1 | `yes` |
| 2 | `IKnowWhatImDoing!` |
| 3 | `ISwearIKnowWhatImDoing!!` |
| 4 | `ISwearIReallyKnowWhatImDoing!!!` |
| 5 | The tier-2 phrase, then the tier-3 phrase |

`sudoseq` (tier 4) auto-answers every confirmation in a chain.

**Rules for adding a command** (also in HANDOFF.md):

1. Put it in a `commands/*.ts` list, which is registered in `session.ts`.
2. If it needs the app, add a `DeskEnv` method, bind it in `session.ts`, and
   add a recording default in `fakeEnv.ts`.
3. Follow the command rules:
   - `raw: true` keeps `|` for math; `raw: 'line'` takes the whole line.
   - `practice: 'block'` pauses it during sets.
   - Destructive actions use `ctx.confirm(tier)` plus the store's Undo toast.
   - Error paths must `return 1` after printing. `return void ctx.print(...)`
     reports success and breaks `&&` chains.
   - Never grant tokens, stickers, fish or decor.

---

## 23. Python

**What runs it:**

- Real CPython 3.13 via **Pyodide 0.29.4**, pinned exactly, in a Web Worker
  (`python/worker.ts`).
- One shared runtime (`python/runtime.ts`) for the Terminal and every
  scratchpad. One program runs at a time; asking while another runs says who
  has it.

**Where the files come from:**

- Pyodide's files are served from this site at `/pyodide/<version>/`.
  `vite.config.ts` copies them there; this matters because school filters
  block code CDNs.
- They're downloaded on first use (about 10 MB) and kept in their own
  service-worker cache that survives app updates.

**How it behaves:**

- **Output** streams in batches. Anything past 400,000 characters per run is
  cut off.
- **`input()`** waits for typing where JSPI exists (Chrome and Edge 137+,
  ChromeOS).
- **Answers typed in advance** work in any browser: the scratchpad's
  **Input** box, or `py --input "Ada\n15" …`. They travel as `prefilled` in
  the `run` and `repl` messages. Without JSPI, running out of them raises
  an EOFError that says so.
- **Stopping a program waiting at `input()`** interrupts it there
  (KeyboardInterrupt) and keeps Python loaded, with the `>>>` prompt's
  variables. A program that catches the interrupt and asks again is stopped
  for real after `INTERRUPT_GRACE` (1.5 s). **A busy program** (no
  `input()`) can only be stopped by ending the worker, which loses REPL
  variables.
- **Starting messages:** the worker says "Downloading Python (about 10 MB,
  just this once)" only when its files aren't kept yet, and "Starting
  Python" otherwise. After a stop, the pad and Terminal say "Restarting
  Python".
- **Only the standard library** is available. `import numpy` says so.
- **The REPL** (`py` on its own) keeps variables between lines. A blank line
  ends a block, as in real Python.

**Tests:** `python/fakeWorker.ts` is a scripted pretend Python, so the
runtime and commands are tested without Pyodide.

**What's next** (Phase 3.1 in HANDOFF.md): cross-origin isolation
(`SharedArrayBuffer`), so `input()` waits in every browser and even a busy
program can be interrupted without losing variables. It waits on a test on
a managed school Chromebook, from a preview deploy, because the headers
apply to the whole site.

---

## 24. The AI command

`ai <question>` (`terminal/commands/ai.ts`, client in `terminal/ask.ts`,
server in `api/ask.ts`, the pure parts in `data/ask/`) asks a small model,
but only when UJI can't answer it itself.

- **Code first, no AI call** (`terminal/aiRoute.ts`): plain arithmetic goes
  to the calculator; a problem `detectProblem` recognises opens its solver;
  formula lines ("v = v_0 + a t; v_0 = 3 m/s; …") run in the formula
  engine. Questions asking why, how or what something means go to the
  model. `ai --ask …` always asks the model.
- **The model never does the math.** It has two tools (`data/ask/tools.ts`,
  checked with zod): `run_formula` (a procedure for the engine) and
  `open_tool` (a UJI solver and its fields). The loop (`data/ask/loop.ts`)
  allows 3 tool rounds and 2 corrections when the engine rejects a
  procedure. Tested with a fake model in `data/ask/ask.test.ts`.
- **UJI's result is shown apart from the AI's words.** The server streams
  `{type:'formula'}` and `{type:'tool'}` lines. The terminal re-runs a
  procedure on the device and prints it under "Worked out by UJI", with the
  note that UJI computed what was given and didn't judge whether it's the
  right formula. `formula open` shows every step. Old clients ignore the
  new lines.

- **Moderation first.** Every question goes through OpenAI's free moderation
  check. If moderation itself fails, the request is refused with a 503.
- **The model:** always `gpt-6-luna` with no reasoning (effort `none`), with
  a 900-token answer cap and plain text, streamed back as NDJSON. It took over
  from `gpt-5-nano`, which OpenAI shut down on 2026-12-11.
- **Nothing is kept:** `store: false`, and nothing is logged.
- **A 30 s deadline** on the server keeps what was said so far, marked as
  cut short; the browser has a 32 s backstop.
- **Limits:** questions are capped at 2,000 characters. Once Redis is
  connected, each student (signed in) or IP (signed out) gets 15 questions
  per 10 minutes and 100 a day, and a network gets 200 per 10 minutes. With
  no Redis, there's no limit.
- **Paused during practice.**

---

## 25. Server functions and environment variables

There are two Vercel functions in `api/`; `api/_lib.ts` holds shared helpers
(rate limits, the origin check, client IP).

- **Running them locally:** neither runs under `npm run dev`. Use
  `vercel dev` or a deployed preview.
- **Import paths:** files reachable from `api/` import with `.js` endings,
  because Vercel runs them as plain ES modules.
- **Type checks:** `api/` has its own tsconfig: `tsc -p api --noEmit`.

| Variable | Where | What |
| --- | --- | --- |
| `OPENAI_API_KEY` | Vercel (server only) | Required for the photo reader and `ai` |
| `RECOGNIZE_MODEL`, `RECOGNIZE_EFFORT`, `…_CAREFUL` | Vercel | Swap the reader's models and efforts |
| `KV_REST_API_URL`/`TOKEN` or `UPSTASH_REDIS_REST_URL`/`TOKEN` | Vercel (Storage tab) | Turns rate limits on |
| `ALLOWED_ORIGIN` | Vercel | Rejects calls from other sites |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Vercel and `.env.local` | Accounts. Baked into the page at build time, so redeploy after changing them. The functions also read them to give signed-in students limits of their own |

`vercel.json` gives the functions 60 s and caches `/pyodide/*` forever
(the path is versioned).

---

## 26. Installing and working offline

UJI is a PWA:

- `public/manifest.webmanifest` and icons;
- a service worker at `src/pwa/sw.js`, registered only in built copies
  (`pwa/register.ts`).

How the worker behaves:

- **Opening the app** asks the network first and falls back to the kept copy.
- **Scripts, styles, fonts and icons** come from the kept copy. A new build
  ships a new worker version, because `vite.config.ts` hashes every file into
  it.
- **Supabase and `/api`** always go to the network.
- **Python** has its own `uji-py-<version>` cache.

`pwa/precache.ts` decides what's precached: not source maps, only `.woff2`
fonts, and not Python. Try it with `npm run build && npx vite preview`.

---

## 27. Look, feel and accessibility

**Colours and themes:**

- **Every colour is a token** in `styles/tokens.css`.
- **Themes:** Light, Dark, and Dynamic (dark from 7pm to 6am on the device's
  clock; `state/theme.ts`).
- **Paper stays paper** in both themes: sticky notes and hints.
- **Filters:** the easter egg's Invert colours and Black & white (§19) are
  a CSS `filter` on `<html>`, over everything, themes included. On the root
  element a filter doesn't change how `position: fixed` works.

**Customize** (`src/appearance/`, `components/tools/CustomizeTool.tsx`):

- **What can be picked** is all listed in `model.ts`: palettes, backgrounds,
  window styles (`FINISHES`), button feels, title fonts and effects, motion,
  clicks and cursor. A **look** (`LOOKS`) is one pick of each, with a name.
  Looks come in groups (`LOOK_GROUPS`).
- **Palettes** each have a light and a dark half, and never force a mode. The
  8 newest are in `palettes.ts`, built from a few seed colors each.
- **`apply.tsx`** turns the saved picks into `data-` attributes and CSS
  variables on `<html>`, and draws the background behind the desk.
- **The styles** are in `styles/appearance.css` (the first looks) and
  `styles/looks.css` (the 8 that came with the drawn backgrounds).
- **Drawn backgrounds** are in `appearance/scenes/`. A scene paints everything
  that holds still once, then draws only what moves. `paint.ts` does it the way
  the Stars sky does: 3-pixel dots, noise, real light, and dithered color steps.
  The Reef is the exception: flat pixel art with dark outlines, to match the
  fish, which are the ones the student has caught (`fish.ts`). Pixel scenes are
  painted small and scaled up. Rainy city keeps every window as its own light,
  Raked sand remembers where it was pushed, Meadow is a height map walked into the
  distance, and Snowfall's lights are in `aurora.ts`. `SceneView` plays one, keeps it still on Lite or with
  reduced motion, and stops it when the page is hidden. `SceneThumb` draws the
  small pictures on the Customize cards.
- **Tests** (`model.test.ts`) check that every look only uses things that
  exist, and that text is readable in every palette, light and dark.

**Art:**

- **The pixel-art icon set** is in `components/ui/pixel-icons/PixelIcon.tsx`:
  16×16 sprites, each one a small draw function, outlined automatically and
  drawn at whole-number scales. See `/?icons` in dev.
- **Sprites** (fish, stickers, the bowl, scenes) are string-row grids with a
  palette (`data/pixel.tsx`, `data/pixelCanvas.ts`). Any one can be swapped
  for real art at the same grid size.
- **Plain line icons** (lucide) are used for UI controls. Math stays crisp
  (`MathView`).
- **Hand-drawn marks** (`ui/HandDrawn.tsx`) are only for guidance: hints,
  mistakes and emphasis.

**Accessibility:**

- **Text size:** Small, Normal, Big or Giant (`state/uiScale.ts`).
  Everything scales together.
- **Reduced motion:** `settings.motion` is `system`, `reduced` or `full`,
  mirrored as `data-motion` on `<html>`.
  - Every canvas animation (Matrix rain, glitter, the atom model, the
    fishing trip) asks one function, `reducedMotion()` in `state/motion.ts`.
  - Every `@media (prefers-reduced-motion: reduce)` rule is scoped to
    `:root:not([data-motion='full'])`, so `full` brings CSS animations back
    too. Follow both patterns for anything new that moves.
  - Settings shows a line under Reduce motion while `full` is on (it's only
    set from the Terminal).
- **Keyboard and screen readers:**
  - keyboard moving and resizing for windows, items, stickers and the
    backpack button;
  - arrow-key grids;
  - `aria` labels throughout.

**Launch tips** (`data/tips.ts`, `LaunchTip.tsx`): one tip along the bottom
when UJI opens, the next one each visit. They can be turned off.

**Shared UI patterns:**

- `InventoryGrid`: every collection.
- `ContextMenu`: right-click menus that always fit on screen.
- `ArmedButton`: click twice to confirm.

---

## 28. Beta feedback

Testers can write feedback with no account, in the **Feedback** window
(`FeedbackTool.tsx`), opened from the card at the top of the bag or with the
`feedback` command.

- **Where it's stored:** Supabase `beta_feedback`, from migration 0003.
- **Who can do what:** anyone can add and read feedback. Edits and deletes
  happen only in the dashboard.
- **To remove it before launch:**
  1. Delete every piece marked `BETA ONLY`
     (`grep -rn "BETA ONLY" src supabase`), plus migration 0003 and the
     README section.
  2. Drop the table.
  3. Make the store's migration drop windows of type `feedback`.

---

## 29. Tests, builds and tooling

| Command | What it does |
| --- | --- |
| `npm run dev` | The dev server (no `/api`). |
| `npm test` | Vitest, about 620 tests across 61 files, in Node. |
| `npm run typecheck` | `tsc -b --noEmit`. `api/` is checked separately: `tsc -p api --noEmit`. |
| `npm run build` | Type-checks, then builds into `dist/`, with the service worker and Pyodide copied in. |

What's tested:

- every solver, lesson and practice topic;
- detection and recognition, including the photo prompt's size budget;
- the graph engine: regressions, polynomial and rational analysis,
  calculus lines, quick graphing;
- the chemistry engine, the Bohr model and the periodic table's layout;
- sync merges, notes sync, desks;
- undo, including focus;
- the Terminal engine, parsing and commands;
- the Python runtime (with the fake worker);
- the service worker, precache, and da Ship rules.

Quirks, from HANDOFF.md:

- On the owner's school laptop there's no Node on PATH. Run tools through VS
  Code's Electron (`ELECTRON_RUN_AS_NODE=1`). On the owner's Kali Linux
  machine and their Windows PC, plain `npx tsc`, `npx vitest` and `npx vite`
  work.
- **Screenshots** are possible where browser automation isn't blocked (not
  the school laptop): drive headless Chromium over CDP from a scratch script
  against `vite` on a local port, kept out of the repo. If the script
  imports the stores (`import('/src/state/store.ts')`), restart `vite`
  after editing anything the store imports, or the script ends up with a
  second store that nothing renders.
- `npm install` strips `libc` fields from `package-lock.json`. Don't commit
  that change; restore with `git checkout -- package-lock.json`.
- Don't run `npm dedupe`.
- C: is nearly full, so build into a temp folder.
- `prettier` isn't installed. Match the existing formatting by hand.
- New dependencies must be at least two weeks old.

Git: work goes straight to `main`, which deploys to Vercel. Commit locally,
and push only when the owner says so.

**What loads first.** The page starts with one file, about 490 kB compressed.
Everything else (each solver, the Terminal, practice sets, the photo reader,
Customize, moving backgrounds) is fetched when it's first opened, through
`later()` in `components/ui/later.tsx`. A single plain `import` from a file
that loads at the start can pull all of it back in, so `src/pwa/firstLoad.test.ts`
follows the imports from `main.tsx` and fails with the path if one does. Small
helpers shared by both sides live in files of their own (`kits/fail.ts`,
`math/rng.ts`, `math/challengeNames.ts`, `terminal/open.ts`,
`appearance/colors.ts`).

---

## 30. Doing common tasks

**Add a subject tool.** Most new tools are kits, which take far less code than
the steps below: see §34.

**Add a look.**

1. A palette in `appearance/palettes.ts`: seed colors for light and dark.
2. A background, if it needs a new one: a scene in `appearance/scenes/`
   (`setup(w, h, colors, rand)` paints the still parts and returns a function
   that draws a frame), added to `SCENES`, and its id and name in
   `BACKGROUNDS`. Use the palette's colors, not your own, so it works with all
   of them, light and dark.
3. A window style or button feel, if it needs one: its id in `model.ts` and
   its rules in `styles/looks.css` under `[data-finish='…']` or
   `[data-buttons='…']`.
4. The look itself in `LOOKS`, with a group.
5. Run `npx vitest run src/appearance`, then look at it light, dark, on a
   phone width and with Lite on.

**Add a math problem tool with its own window code.**

1. Write the solver in `math/<tool>.ts` (returning `Step[]`) and its lesson
   builder (`LessonDecision[]` with `teach` and `why` lines).
2. Add the supporting pieces:
   - a `LessonGuide` in `teaching.ts`;
   - Khan links in `khan.ts`;
   - a practice `TopicDef` in `challengeTopics.ts`, which gives it a
     Challenge topic and "Another like this" for free;
   - detection in `detect.ts`;
   - a `BASE` entry in `data/reader/tools.ts` (and, for a shape tool, its
     route in `route.ts`; see §10).
3. Write `components/tools/<Tool>Tool.tsx` using `ProblemShell`. If it has
   a figure, put the inputs on it (labels with `edit`) rather than in a grid
   below, like the shape solvers.
4. Register it:
   - `WindowType`;
   - `TOOLS` (use `problemTool(...)`);
   - `WindowLayer`;
   - `SOLVER_TYPES` (so practice pauses it);
   - `BACKPACK_ITEMS` and `MATH_CATALOG`;
   - an icon;
   - a short name in the Terminal's `PRIMARY` map (`session.ts`);
   - a subject sticker in `SUBJECT_STICKERS` (`data/stickers.tsx`);
   - an entry in the formula sheet if it has formulas.
5. Tests: the existing suites loop over topics and tools, so they'll catch
   most gaps.

**Add a Terminal command.** See §22's rules. Test with `rig()` from
`fakeEnv.ts`.

**Add a window type that isn't a solver** (an instrument or item):

- the `TOOLS` entry, with the right `hasContent`, `undo` and `singleton`
  settings;
- a `WindowLayer` case, an icon, and a catalog entry.

For an item, also set `chrome: 'bare'` and `aspect`, and give it a right-click
`ContextMenu` ending in `<ItemMenuFooter/>`.

**Add a setting:**

1. Add the field to `Settings` (`state/types.ts`) and a default in
   `initialSettings`.
2. Add a control in `SettingsView`, and a row in `terminal/appSettings.ts`
   so the Terminal's `config` lists and changes it (optionally a command of
   its own in `commands/desk.ts`).

Sync handles it field by field automatically.

**Add something to progress** (a new collectible):

1. Add a `Progress` field and a default in `initialProgress`.
2. Add a merge rule in `mergeProgress`: a counter or a union.
3. Add a store action.
4. Never grant it from anywhere but its proper source.

**Add a fish, decor or sticker:**

- **Fish:** an entry in `FISH` (rarity, time, palette, optional accessory and
  `unlocks`). It shows up in trips, the log and the bowl.
- **Decor:** an entry in `DECOR`.
- **Sticker:** an entry in `STICKERS` (with `earn` if it's earned), plus
  where it's awarded.

**Change what a window saves:**

- Keep reading old shapes, because saves, desks and the account all hold old
  data.
- Normalize on read rather than migrating storage.
- If it's large or changes constantly, keep it out of window data.

**Make something undoable (or not):**

- Route it through `updateData`, `setRect` and the other store actions.
- Use `{ record: false }` for bookkeeping, and `undo: false` on the tool for
  games and tests.

**Add saved data that syncs:** see §21, *What that means for tasks*.

**Touch the AI or photo reader:**

- Server code is in `api/`, with `.js` import endings.
- Shared data is in `data/ai.ts` and `data/reader/`, with no React
  imports. Add any new file from `data/reader/` that `api/` reaches to the
  `include` list in `api/tsconfig.json`.
- Keep the prompt identical on every read (it's cached). Before changing
  the prompt, the router or the models, run the eval (`npm run eval:reader`)
  and compare against the last numbers in HANDOFF.
- Test on a deploy, and read the one log line per read for timings and
  tokens.

**Ship something risky site-wide** (headers, caching): use a preview deploy
first. A branch pushed to GitHub gets a Vercel preview URL. Ask the owner
before pushing.

---

## 31. Known gaps and traps

- **Notes sync needs `0002_notes.sql`, and saved formulas need
  `0005_formulas.sql`.** Without them, they stay on the device. Students
  are told, and sync picks a table up within 3 minutes of it being added.
- **The move to desk.uji.website** (2026-12-07): `components/MoveNotice.tsx`
  warns everyone on the old address until they click Got it
  (`localStorage['uji.moveNotice']`). It never shows on the new address.
  Local data lives under the site's address, so it won't follow the move by
  itself. Delete the notice (and its line in `Toasts.tsx` and its
  `.move-notice` CSS) once the old address is gone.
- **Rate limits are off until Redis is connected.**
- **Python:**
  - `input()` waits for typing only with JSPI (Chrome or Edge); elsewhere
    answers must be typed in advance.
  - Stopping a busy program (not at `input()`) loses variables.
  - There are no packages beyond the standard library.
  - Ctrl+C at an idle `>>>` leaves the REPL.
- **Tokens are trusted from the browser.**
- **The forgot-password email** needs a mail service on your own domain
  before real students rely on it.
- **Real and logical pixels:** anything new that mixes pointer coordinates
  with window positions must divide by `currentScale()`.
- **Two tabs are safe** because of the storage listeners and the sync lock.
  Anything new kept in localStorage needs the same `storage`-event reload,
  or tabs will overwrite each other.
- **The board is deliberately one screen.** There is no infinite canvas, and
  no multiplayer yet.

---

## 32. The formula engine and physics

**The rule:** the AI (or the student) writes the procedure; UJI runs and
checks it. Nothing typed is ever run as code.

**The engine** (`math/formula/`, pure TypeScript, `.js` imports so `api/`
can use it):

- `units.ts`: every quantity is an SI value plus a dimension (m, kg, s, A,
  K, mol, cd). Prefixes, `m/s^2`, `kg·m/s²`, km/h, N, J, W, Pa, Ω, V, Hz,
  ° and rad. Temperatures are absolute only.
- `parse.ts`: a fixed grammar. Numbers, `+ − × ÷ ^`, brackets, √, π, e,
  sqrt, cbrt, abs, trig and inverse trig, ln, log, exp. `2ad` is 2·a·d,
  but a declared name like `KE` stays whole (longest declared name first).
  Limits: 4,000 characters, 60 statements, 800 nodes, depth 40.
- `evaluate.ts`: works out a tree with units and records each step. Domain
  and unit errors name the part that failed ("square root of a negative in
  …", "can't add m to s").
- `solve.ts`: orders the equations, solves each one for its single
  unknown. Symbolically when the unknown appears once (the rearranged
  formula is shown); otherwise numerically, listing every root found and
  marking it "found numerically". Constraints like `t >= 0` pick between
  roots. Two unknowns in one equation is reported as a system UJI can't
  untangle yet.
- `format.ts`: significant figures (auto = fewest among the givens, or
  fixed), output units, steps as UJI markup. Exact whole numbers print
  without padding ("16 m").
- `procedure.ts`: `runProcedure(proc)` never throws; `procedureFromText`
  reads typed lines and remembers which line each piece came from.
- `sheet.ts`: the Formula window's sheet (lines, a value table, what to
  find, rounding, angle mode) and `runSheet`, which pins each problem to
  its line or letter.
- `library.ts`: 15 named formulas (suvat, free fall, projectile, Newton,
  energy, work, power, momentum, Ohm, density) with meanings, units and
  assumptions.

**The Formula window** (`components/tools/FormulaTool.tsx`): type formulas,
fill in the letters, tick Find, press Work it out. Library holds saved and
built-in formulas. Saved formulas live in `state/formulas.ts`
(`localStorage['uji.formulas']`) and sync through the `formulas` table.
Terminal: `formula v = d / t; d = 10 m; t = 2 s`, `formula open`.

**Kinematics** (`components/tools/KinematicsTool.tsx`, maths in
`physics/kinematics.ts`, lessons in `physics/lesson.ts`): a ProblemShell
solver like the maths tools, with four modes (constant acceleration, free
fall, projectile, river crossing). It writes a procedure and lets the
engine run it, so the steps match the Formula window's. Number boxes take
a unit from a menu (`UnitField` in `problem/fields.tsx`). The projectile
figure is sampled from the same numbers as the answer. Typed problems
("dropped from 20 m", "launched at 15 m/s at 30°", a boat crossing a river)
are found by `detectKinematics` in `math/detect.ts`.

**Adding a physics subject** (one window per subject):

1. Pure solver in `physics/<subject>.ts` that builds a procedure and calls
   `runProcedure`. Tests with hand-worked textbook answers next to it.
2. `buildXLesson` and `guideX` in `physics/lesson.ts` (or a sibling file).
3. The window, using `ProblemShell` and `UnitField`, like
   `KinematicsTool.tsx`.
4. Register it as for a maths tool (section 30): `WindowType`, `TOOLS`,
   `WindowLayer`, icons, catalog, `SOLVER_TYPES`, terminal names, and
   `ProblemType` plus a `similar.ts` case.
5. Typed-problem patterns in `math/detect.ts`, and Khan links in
   `data/khan.ts` (check each link exists).

**Smooth pieces** (`components/ui/Smooth.tsx`): answers roll in (React Bits
Counter), Find boxes spring (SpringCheck), results get a self-drawing
check or cross (StatusMark), the Formula result card glows under the
pointer (SpotlightCard), and the formula box ripples as you type
(ReactDrops Fluid Ripples, loaded on first focus). Every one falls back to
the plain control on Lite or with reduced motion. The sources and changes
are listed in `src/vendor/SOURCE.md`.

**Known limits:** real roots only, within the scanned range; no
simultaneous systems (the Systems tool still covers 2×2 linear); no
calculus; temperatures absolute only. Kinematics has no photo reading or
Challenge practice yet, and 1D relative motion isn't in.

---

## 33. The Physics Sandbox

A window on the desk like any other tool; there's one of it at a time. You
drop things in and play with them **while time runs**. There's no start to
go back to: freezing time only stops the physics, and everything can still be
moved, added and changed.

**Playing:**

- **Time:** Space freezes and unfreezes, G is slow motion, `.` steps 0.05 s
  on while frozen.
- **Things** (Tab), its own small bag, holds everything. Drag a thing out, or click it and
  click the stage. E drops another of the last one at the pointer.
- **The hand** drags, throws and turns (A and D) whatever's there. Tools 1 to
  9 join things with one drag (spring, rope, rod, pulley) and measure.
- **Right-click** (or press and hold) opens a thing's card with its numbers.
  Changes apply at once, without restarting anything.
- **Machines:** thruster, motor, fan and magnet, switched with F. Balloons and
  conveyors are in the bag's first group.
- **Carts** bounce off each other and off walls with their ends, never off the
  floor with their wheels.
- **Materials:** Wood, Steel, Rubber and Ice set a ball's or block's mass
  (from its size and density), bounciness and friction.
- **The Room** is the only place: 30 m wide and 15 m high, with walls and a
  ceiling. Right-clicking empty space changes gravity, air drag and friction.
  A save from anywhere else opens in it (`intoRoom` in `session.ts`).

**How it's built:**

- `physics/sandbox/model.ts`: what a setup is, and reading old saves.
- `physics/sandbox/world.ts`: runs a setup in Planck (Box2D). `add`, `remove`
  and `patch` change the live world without rebuilding it.
- `physics/sandbox/session.ts`: the one going on now: freeze, speed, undo
  steps, readings and saving.
- `components/tools/sandbox/`: `Sandbox.tsx` (keys, picking, the bag's
  things), `Stage.tsx` (drawing and the pointer), `ObjectCard.tsx` (the card),
  `SandboxBag.tsx` (the bag).
- Its keys only work while its window is the one in use. While it's put away
  or out of sight, time waits.
- It saves itself every couple of seconds, on freezing, and when its window
  closes or the desk is saved (`state/sandboxSave.ts`), and opens at the same
  moment.

**The rules machines follow:**

| Thing | Force |
| --- | --- |
| Balloon | Lift, straight up |
| Thruster | F at its spot, turning with the body |
| Motor | A pin that turns at ω, with at most τ |
| Fan | F on a body while its middle is in the stream |
| Magnet | S/d² on steel and other magnets, and as much back on itself; no stronger inside 0.25 m |
| Conveyor | Friction toward the belt's speed. Carts roll, so they feel none |

Two bodies touching use the average of their frictions. A body against the
ground or a ramp uses that surface's own friction, unless the body is made of
a material, which brings its own.

**Accuracy:** `consistency.test.ts` runs the same problems through the
sandbox and the solvers and compares them. If it fails, the physics is wrong,
not the test. `machines.test.ts` checks each machine against its formula.

**Touching where it's drawn:** Planck rests things on a thin skin round their
shapes, so `world.ts` builds shapes smaller by it (`SKIN`), and `keptIn` in
`model.ts` keeps a whole thing, not just its middle, out of the floor and
walls. Every joint needs `collideConnected`: fixed points belong to the
ground's body, so without it a held or tied thing falls through the floor.
`rest.test.ts` checks all of this.

**Nothing goes through anything:** quick things are followed along their whole
path (`watchFast`), so they can't skip past something thin. When things sink
into each other, `watchSquashed` has Planck work harder on just that cluster
until it holds. A held thing dragged while time runs slides there at a real
speed (`slide`) instead of jumping, and stops rather than crush what's in its
way. `solid.test.ts` checks all of this.

**Adding a thing:** its shape in `model.ts` (`El`, `makeEl`, `readEl`), its
physics in `world.ts`, a drawing in `draw.tsx`, its numbers in `FIELDS`
(`ObjectCard.tsx`), a line in `kinds.ts`, and a pixel icon.

**From a solver:** "Use this in… Physics Sandbox" on a throw or a drop
(Kinematics), a ramp or a pulley (Forces), a spring or a pendulum
(Oscillations) and a crash (Momentum).
- `scene.ts` builds it from the solver's numbers with a probe already on it,
  checks the whole motion fits in the Room (if not, the menu says it's too
  big), and finds a clear spot. Nothing there is moved or replaced.
- It comes in frozen, and Ctrl Z takes it all out again. Only an empty sandbox
  takes on the problem's gravity; otherwise it says when the two differ.
- A linked solver with a new answer gets a "Bring in…" button at the bottom.
- `links/scenes.ts` lists which tabs have a scene, for menus.
  `links/sandbox.test.ts` runs every kind live in the Room and checks it does
  what the solver said.

**To other windows** (`links/sandboxFeed.ts`), once a second and only while
something is linked:
- Each probe's last motion draws on a linked Graph as a table: up to 10 s,
  with t = 0 where it set off.
- While time is frozen, what the probes read and the body's mass are offered
  to boxes. Photogate and stopwatch times are offered any time.
- A right-click on a probe has "Draw its readings on a Graph".

**Not back yet:** experiments, and rewriting its laws in a Formula window.
Their code and tests are kept (`presets.ts`, `laws.ts`, `links/sandboxLaws.ts`).

---

## 34. Subject tools (kits)

98 of the solvers (Logarithms, Circuits, Moles, Punnett squares,
Weather…) are **kits**: one subject, described as data, in one file under
`src/kits/math`, `science` or `calculus`. One component, `KitTool.tsx`, draws
all of them on the usual `ProblemShell`, so lessons, Recent, photo import,
copying, undo and links work the same everywhere.

**One window per topic.** A kit has up to about five modes across its top
(Circuits: Ohm's law, a network, two batteries, the bill). Don't add a new
window for something that fits as a mode.

**Triangles are split by subject**, and share their insides:

- `math/triangle.tsx` is the engine (SSS, SAS, ASA, AAS and the two-answer
  SSA) behind Any triangle, Law of sines, Law of cosines and Triangle area.
- `triPicture.tsx` is the triangle you type on. It redraws to match the
  numbers.
- `math/triangleX.ts` and `math/rightX.ts` let a side or angle be an
  expression like `x + 45`. They find x, put it back, and throw out any x
  that makes a side or angle zero or less.

**Two shapes** (`kit.ts`):

- `KitDef { modes, khan }`. A mode has its boxes (`fields`), `solve`, worked
  `examples`, `make` (another problem like this one) and sometimes `live`, a
  picture above the boxes while typing.
  - `picture` draws the boxes on the drawing itself: a field marked `inPicture`
    must have its box there (a test checks). `pairs` lays boxes out two by two.
- `TopicKit { topic, examples, figure, series }`, for subjects that are
  formulas to plug into. The formula engine (§32) does the working.

**What `solve` gives back:** the answer as markup and as plain text to copy,
`steps`, a `caption` saying what it means, `details`, a `figure`, the lesson
(`asks` and `guide`) and `quantities` for links. When the student needs to
fix something it calls `fail(message, box)`; it never shows a crash.

**The files:**

| File | What's in it |
| --- | --- |
| `meta.ts` | The list: title, tip, search words, terminal names. Small, because it's in the main bundle. |
| `load.ts` | One lazy import per kit. A kit's code is fetched the first time its window opens. |
| `detect.ts` | Recognising a typed or photographed problem. The first rule that fits wins, so **order matters**. Unsure means null. |
| `kit.ts` | Reading numbers and grids, writing steps, `askNum` and `askPick` for lessons, `fail`. |
| `figures.tsx` | `Plot`, `NumberLine`, `Bars`, `Scene` and friends. `Plot` moves its labels off the curves. |
| `toys.tsx` | Things to play with: `Wave` (the slider made of bars), `Dial`, `Flip`, `Liquid`, `Chips`, `Scrub`, `Flaps`. Each has a still version for reduced motion. |
| `math/geo.tsx`, `science/sci.tsx`, `science/chem.tsx`, `science/bits.ts` | Shared pieces for geometry, science drawings, units and formulas. |
| `ui/pixel-icons/kitIcons.ts` | The icons. |

**Engines worth knowing:** `math/expr.ts` (rational expressions),
`math/trigPoly.ts` (trig identities), `math/dist.ts` (normal, t, χ² and
binomial), `science/reaction.ts` (reading and balancing equations),
`science/oxidation.ts` (half-reactions), `calculus/integrate.ts`
(antiderivatives with steps) and `calculus/seriesTests.ts` (convergence).

**Add a kit:**

1. Its name in `KitType` and a `kit(…)` line in `meta.ts`.
2. A line in `load.ts`.
3. An icon in `kitIcons.ts`.
4. The file itself. Copy a neighbour that's close to it.
5. A rule in `detect.ts`, if its problems have words or shapes of their own.
6. Tests: a few problems with **answers you worked out another way** in
   `answers.test.ts`, and typed problems in `detect.test.ts`, including ones
   it should leave alone.

`kits.test.ts` then checks every kit by itself: each example solves, "another
one like this" always gives a problem that works, lesson questions accept
their own answers, terminal names don't clash, and nothing prints NaN.

**Traps:**

- A step's text is markup, so words go in double quotes: `= 3 "m"`.
- Rounded numbers get ≈, never =. `rel()` and `eqn()` pick the right one.
- A setting's key starts with `c_`, so it doesn't count as a typed problem.
- Pictures that move have to stay readable with motion turned off.
