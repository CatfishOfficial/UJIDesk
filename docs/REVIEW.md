# Review: formula engine branch (2026-12-29)

For Solomon. What changed on the `formula` branch, what was checked, and what
needs your eyes before anything goes to `main`. Nothing here is approved until
you say so: mark the **OK?** column (✅, ❌ or a note) as you go.

---

## 1. Photo reader prompt

| What | Status | OK? |
| --- | --- | --- |
| `instructions()` is now a format spec: the fields in order, what goes in each, the fact list. The geometry lessons and the four teaching examples are gone, and one format example is left. 8,228 → about 5,370 characters. | Done | |
| The model still picks a tool for problems without a figure (you asked to keep that). The UJI conventions for word problems stay, because they're about UJI's fields, not general knowledge: two moments are two points, a fee plus a rate is point-slope with point (0, fee), "twice" is 2, 15% is 0.15. | Done | |
| **Not measured live.** There's no `OPENAI_API_KEY` on this machine. The dry eval passes. To compare: `npm run eval:reader -- --prompt previous`, then `npm run eval:reader`. Targets from HANDOFF: geometry answer-right 90% or more, and quick-read p50 ≤ 4 s. | Needs a key | |

## 2. Visual audit of the 17 problem tools

Each tool was solved from a typed problem in headless Chromium: at its
default size, at its minimum size, and in dark mode. Edge inputs were run
through the real windows too. No console errors anywhere.

**Fixed (clear bugs):**

| Tool | What was wrong | Fix | OK? |
| --- | --- | --- | --- |
| Centroids | "Medians end at" ran 100 px past the window at the **default** size: the third median was hidden. | Lists of values in answers, details and steps may now wrap between values (never inside one). A detail's value drops under its label when there's no room beside it. | |
| Triangle trig (narrow) | "All three sides" hid hyp ≈ 16.15 behind a sideways scroll. | Same fix. | |
| Solve for x (narrow) | The check step ("… = −17 and … = −17") was cut off on the right. | Same fix. | |
| Area (narrow) | "A = 25π cm² ≈ 78.54 cm²" was cut off. | It may break before "≈" when an "=" comes first. "opp ≈ 10.8" never breaks. | |
| Triangle angles, Electron config (narrow) | The detail row was cut off. | Same fix. | |

How it works: `splitMarkupList` in `math/markup.ts` (tested) splits only at
the list separators the solvers already use (`",  "`, `"  or  "`,
`'  "and"  '`), outside brackets and quotes. `MathView` takes a `wrap` prop,
and `ProblemShell` and `StepsList` turn it on.

**Proposed, not built (your call):**

| Tool | Finding | Proposal | OK? |
| --- | --- | --- | --- |
| Isosceles, Triangle angles | The figure is a fixed template. With ∠B = 50° the base angles look about 45°, and the apex about 90° when it's 80°. It says "not to scale", but after solving it still looks authoritative. | After solving, redraw the triangle to the solved angles (to scale), keeping the template while typing. | |
| Centroids | The "G(2, 3)" label sits on a dashed median. | Nudge the label off the medians. | |
| Typed problems | "3, 7, 11, 15" (four bare numbers) opens Slope from two points, as (3, 7) and (11, 15). With "…" it's a sequence. | When four numbers have a steady difference or ratio, ask "points or a sequence?", or prefer Sequences. It's ambiguous, so you decide. | |
| Pythagorean | "1e200" gets "should be a number, like 5 or 2.5", which is wrong: it is a number. | Say "that's too big to work with" instead. | |

**Checked and fine:** impossible triangles, hypotenuse shorter than a leg,
the same point twice, vertical lines, all real numbers or no solution,
dependent systems, a = 0 in the quadratic formula, no real roots, one-number
statistics, huge geometric n, alpha decay of hydrogen-1, oganesson's
configuration. Each gets a clear sentence, not a crash.

## 3. The `ai` command

| What | Status | OK? |
| --- | --- | --- |
| UJI answers on the device first, with no AI call: arithmetic → calculator, a problem it recognises → its solver, formula lines → the engine. It says "No AI needed: UJI worked this out itself." `ai --ask …` asks the AI anyway. | Done, tested | |
| The AI can't do math. It can only ask UJI to run a formula (`run_formula`) or open a tool (`open_tool`). The terminal re-runs the formula on the device and prints it under "Worked out by UJI", apart from the AI's words. | Done, tested with a fake model | |
| The backpack's type-a-problem box: when no tool fits, formulas go to the Formula window (the hint shows the answer), and word problems go to `ai` in the Terminal. Tools and the graph still come first. | Done, tested | |
| **Not tried live** (no key here). Before pushing, try a few `ai` questions on a preview deploy. | Needs a key | |

## 4. The Formula window and saved formulas

| What | Status | OK? |
| --- | --- | --- |
| Its own window (Instruments, and Formulas in the math catalog). Type formulas, fill the letters, tick Find, Work it out. Errors point to their line or letter. Every step is shown. | Done | |
| Library: your saved formulas plus 15 built-in ones (motion, forces, energy, power, momentum, Ohm, density). The formula sheet's runnable formulas got a **Use it** button. | Done | |
| Every result says: "UJI worked out these formulas exactly as given. Whether they are the right formulas for the problem is a separate question." Wording is yours to change. | Done | |
| Saved formulas sync to accounts **after you run `supabase/migrations/0005_formulas.sql`**. Until then they stay on the device, and the app says so (like notes before 0002). | Needs the SQL | |

## 5. Kinematics (first physics window)

| What | Status | OK? |
| --- | --- | --- |
| Four modes: constant acceleration (any 3 of v₀, v, a, t, d), free fall (g = 9.8, 9.81 or 10), projectile (speed, angle, height), river crossing. Every answer lists its assumptions. | Done, 19 textbook tests | |
| The projectile path is drawn from the computed numbers, the same scale on both axes. | Done, tested | |
| Lesson mode: pick the equation (with feedback on wrong picks), then the number. | Done | |
| Typed problems open it: "dropped from 20 m", "kicked at 15 m/s at 30°", "a boat crosses a 100 m river". | Done, tested | |
| Fixed today: the "Velocity parts" line showed 17.321 m/s (3 decimals, always m/s). Now 17.3, in the launch speed's unit. | Fixed, tested | |
| **Left out:** a separate PhysicsShell (ProblemShell plus the new `UnitField` was enough), 1D relative motion, photo reading, Challenge practice. | Your call what's next | |

## 6. Look and feel (new pieces, only in the new windows)

These are design choices, so they need your OK. All of them turn off on Lite
and with reduced motion, and work in light and dark.

| What | Where | OK? |
| --- | --- | --- |
| **Target cursor** (React Bits TargetCursor): Customize → Motion → Cursor → Target. Brackets lock onto buttons, now including right-click menus (they used to freeze it). Mouse only. Your browser's own right-click menu is drawn by the computer, so no web page can put a cursor on it. | Everywhere, when picked | |
| **Rolling digits** (React Bits Counter): answers roll into place. | Formula, Kinematics | |
| **Spring checkboxes** (React Bits SpringCheck). | Formula's Find column | |
| **Self-drawing check / cross** (React Bits StatusMark) on "Worked out by UJI" and errors. | Formula | |
| **Spotlight card** (React Bits SpotlightCard): a soft accent glow follows the pointer over the result. | Formula | |
| **Ripples behind the formula box** (ReactDrops Fluid Ripples): a ripple at the caret for each key. Loads on first click into the box; still between keys. | Formula | |
| **Desk card** (React Bits TiltedCard) at the top of Customize's look pages: a little desk in your live picks that floats, tilts toward the mouse and glints when you change something. Click it to turn it over and swap light and dark. Scroll down and a tiny copy sits in the title bar. Holds still on Lite or with less motion. | Customize | |
| **Light or dark switch** beside every Customize page title. Settings that matter on more than one page now show on each (corners on Colour and Finish, text size on Fonts, effects on Background and Finish, click effect and shine on Buttons, window motion on Windows, less motion on Motion). | Customize | |
| **No more page-switch jank** in Customize: picked cards only pop when clicked, pages just fade in, and the scrollbar's room is kept so nothing changes width. | Customize | |
| **Flying ball**: the projectile path draws itself, then a ball flies it at the real pace (steady across, slowing at the top). | Kinematics | |
| Not used: RubberSegment. UJI's own segmented control already stretches and squashes the same way, and swapping it would make two windows look different from the other 17. | | |

## 7. Physics Sandbox, redesigned

| What | OK? |
| --- | --- |
| Time just goes on. Freezing (Space) only stops the physics: you can still move, add and change things. No start, Reset, time slider or 120 s limit. | |
| It's a normal window on the desk again, not the whole screen. Its keys only work while you're in it, and time waits while it's put away. | |
| Things (or Tab) opens its own small bag: drag something out, or click and place it. It closes by itself. | |
| Nine tools down the right (1 to 9). Joining two things is one drag, even while they move. | |
| Right-click opens a small card with a thing's numbers. The big side panels are gone. | |
| New: balloon, conveyor, thruster, motor, fan and magnet, each tested against its formula. | |
| Wood, Steel, Rubber and Ice for balls and blocks. | |
| One place, the Room: 30 m wide and 15 m high, with walls and a ceiling. | |
| **Taken out for now:** experiments, a solver's "Try it in the Physics Sandbox", and links to other windows. The code is kept. | |

How it works is in `HOW-UJI-WORKS.md`, section 33.

## 8. The solver catalog, built (night of 2026-12-29)

| What | OK? |
| --- | --- |
| Everything in `SOLVER-CATALOG.md` is built: 98 new subject windows on top of the 10 mechanics ones. How they work is in `HOW-UJI-WORKS.md`, section 34. | |
| Answers are tested against ones worked out by hand or read from tables (weather service charts, z/t/χ² tables, standard cell potentials, nuclear masses). | |
| They count as one window per topic, with the kinds of problem across the top. | |
| The backpack gained shelves for Calculus and for Biology & Earth. | |
| Root signs now stretch over tall fractions, and numbers of five or more digits get commas. | |
| **Khan Academy links:** their site turns away scripts, so links were checked by web search. The ones that couldn't be confirmed are listed below. | |
| **Spelling:** the app mixed British ("centre", "metre") and American words. Text on screen is now American; typing or searching "metre" still works. OK? | |
| **All tools** (was "Math tools"): chips pick a subject, then a topic in it. Search puts names first, and typing a whole problem offers to solve it. | |
| **Phone:** the backpack rides in the open window's title bar. It used to cover a calculator key, the graph's typing row and the Terminal's prompt. | |
| **Graphs:** linking or sending a curve now moves the graph to it when it can't be seen. Twelve more solvers send a curve. | |
| **Terminal:** a tool's name on its own opens it (`moles`), and a problem on its own gets solved (`2x + 3 = 7`). | |
| If a tool breaks, only its window shows a message with "Try again" and "Start it over". The rest of the desk keeps going. | |
| **Bugs found and fixed:** a very big number could freeze a picture; the area under 1/x across 0 said 0; `1/x^2` sent to a graph read as (1/x)² in its box, so editing that line changed the curve. | |

**Left out, your call:** Challenge practice for the new subjects. Each solver can already make up its own next problem, but Challenge needs a written question for each kind.

Khan links to click once: `/math/precalculus`, `/math/algebra`,
`/science/chemistry/oxidation-reduction`, `/science/physics/quantum-physics`,
`/science/physics/thermodynamics`, `/science/physics/magnetic-forces-and-magnetic-fields`,
`/science/physics/mechanical-waves-and-sound`, `/science/physics/geometric-optics`,
`/science/physics/light-waves`, AP Chemistry kinetics, and the units for
vectors, conics, rational functions and the unit circle.

## 9. Second night (2026-12-30)

| What | OK? |
| --- | --- |
| **Bugs:** every tool was fed odd input at many window sizes. The biggest find: "1 1/2" was read as 11/2 in about 800 boxes. It's 1.5 now. | |
| **Right answers marked wrong:** practice refused "36 ft²", and physics lessons read "8.95 × 10²" as 8.95 and "7/2" as 7. Very small wrong answers could pass. Every lesson question (about 5,700) is now tested with its answer written a dozen ways. | |
| **Math typed without brackets:** "sin 2x", "3 tan 2x" and "ln 2x" were quietly read as sin(2) times x and so on, so the answer was wrong. "2cos²x" and "log₂x = 5" were misread or refused. They're read like a textbook now, everywhere. | |
| **Word problems in the type box:** 600 homework questions were typed in the way they're worded. Some used to get a wrong answer: 6 heads in 10 flips, a triangle from its three sides, anything on the moon, the price before a discount. 512 now get an answer that was read over one by one, and they're a permanent test. The rest go to Ask UJI. | |
| **New tab in Word problems:** Two numbers, for a sum and a comparison, or a rectangle's sides from its perimeter. | |
| **Four new tabs and choices:** Polynomials → Simplify (brackets and like terms) and Factor (cubes, grouping, higher powers); Derivatives → second and third; DNA → Copy (the other strand, or the mRNA). | |
| **Short, hurried questions:** 350 more were typed the way people really type ("0 to 60 mph", "sin 30 degrees", "balance al + o2 -> al2o3"). About 100 used to do nothing. | |
| **The answer under the type box says what was asked:** "vertex of…" gives the vertex, not the whole parabola. | |
| **Made-up units:** "area of a circle with **diameter** 10" came out in m², because UJI saw "meter" inside "diameter". Perimeter did it too. | |
| **The type box grows** to show a long problem, and you can paste a screenshot right into it. | |
| **Wrong answers found by reading 500 typed questions one by one**, now right: simple interest was worked as compound; the y-intercept of a parabola came out as (0, 0); a sodium ion had 11 electrons; the area of a semicircle was the whole circle; a square's diagonal came out as its half; x⁴ = 16 lost −2; 6x²/2x was 3x³; a very thin acid was called "Basic"; an average speed over two parts of a trip was a plain average. | |
| **Naming compounds, both ways** ("name CuSO4", "formula of calcium phosphate"). Every metal with every common ion was turned into a formula and back, over 2,000 of them. Every tool that takes a formula takes a name too. | |
| **Sequences** knows patterns whose gaps grow (1, 4, 9, 16) and ones that add the last two (1, 1, 2, 3, 5). | |
| **Best-fit line** (Data, Spread): slope, intercept, r, r² and a prediction, checked against hand-worked answers. | |
| **Range** next to the domain in Functions, when UJI is sure of it. | |
| **π means radians.** sin(π/3) used to come out as 0.018 in the type box and the Formula tool, which read it as degrees. The calculator offers to switch. | |
| **Short questions from algebra 2 to statistics** go to the right tool: remainders, vertex form, tests and intervals by their letters, chords, compositions, series. "t test mean 52 mu 50…" used to be averaged like a list. | |
| **Net ionic tab** in Balancing equations: type `Pb(NO3)2 + KI`. It works out the products, what dissolves, and crosses out the ions that only watch. Checked on 4,900 random mixtures: atoms and charge always match. | |
| **Binary tab** in Fractions & factors: binary, octal, decimal and hex, any way round. `25 to binary` works in the type box. | |
| **Perpendicular bisector** used to answer with the plain slope between the points. Now it gives the line. | |
| **Radians in Arcs:** "radius 5 angle 2 radians" was read as 2 degrees. The Angle box now takes `2 rad` and `π/3` too. | |
| **Loans and interest** go to the cent. `monthly payment 20000 loan 6% 5 years` works in the type box. | |
| **Three more wrong answers fixed:** the diagonal of a square with side 5, the orbital period of Earth (it goes around the sun), and `sqrt(-4)`, which now says 2i. | |
| **Partial fractions** (Rational expressions → Split up): `(3x+5)/((x+1)(x+2))`, repeated factors and quadratics too. | |
| **Factoring with several letters** (Polynomials → Factor): `3x^2y + 6xy^2`, `x^2 - 4y^2`, `ax + ay + bx + by`. | |
| **"graph …"** in the type box: `graph y = x^2 and y = 2x + 1`. Before tonight the word "graph" got nothing. | |
| **Short science questions by their units**: "gravity between 1000 kg and 2000 kg 5 m apart", "mass of 10 cm^3 of gold". End a formula with `KE in kJ` to pick the unit. | |
| **When nothing fits** what was typed, the hint offers to ask the AI. | |
| **Copied answers:** 1/(2√5) lost its brackets as plain text, so it meant something else when dragged into another box. | |
| **Equation solvers:** about 500,000 random equations were solved and each answer put back in. Absolute values with bars anywhere, logs with e left in the answer, and quartics that factor work now. √(−x) no longer turns into √x. | |
| Labels in pictures stay off each other, long box names wrap, and the calculator and timer fit small windows. | |
| **Two new tools:** Fractions & factors, and Limits. | |
| **Type or paste anywhere on the desk** and the type box opens with it. The answer shows while you type, and the box finds tools by name. | |
| **The Feedback card moved** from the top of the backpack to a small row under the type box, next to What's new. | |
| **"Fits these too"** under an answer lists every tool that can use it, and solves it there if nothing is left to type. | |
| Right-click the desk to put a tool there. Double-click it to type a problem. | |
| **8 new looks** in Customize. 15 were made; 7 were scrapped on 2026-12-31 and 7 redrawn from Solomon’s notes (Sand Garden, Rainy Day, Snow Day, Blueprint, Meadow, Deep End, Desktop ’98). Desktop ’98 and Primary are a yes. The other six were redrawn again; round 3 of the review is at `/?looks`. | |
| **A separate redesign demo** is in `~/Projects/uji-sheet`: homework as one page instead of windows. Its plan is in `docs/PLAN.md` there. Nothing from it is in UJI. | |

## 10. Checks run

- All 4,877 unit tests pass (they include odd input for every solver, and
  checks that steps read tidily and calculator lines work out), and
  the 8 solver-consistency checks. Both type checks (`tsc -b`, `tsc -p api`) are clean.
- `npm run eval:reader -- --dry`: all 90 cases check out.
- Production build works. The first file is 1,132 kB (393 kB compressed), down
  from 2,079 kB (714 kB): every solver now loads when first opened, and the rules
  that read a typed problem load right after the desk appears. On a
  simulated slow laptop UJI opens in 0.95 s instead of 1.19 s.
- Headless Chromium: Formula and Kinematics in light and dark, at default
  and minimum size, on Max and Lite. No console errors.

## 11. What only you can do

1. Run `supabase/migrations/0005_formulas.sql` in the Supabase SQL editor.
2. With an `OPENAI_API_KEY` (preview deploy or `.env.local` with `vercel dev`):
   try `ai` with a few physics questions, and run the live reader eval.
3. Fill in the **OK?** columns above.
4. Say when to push `formula` (main deploys straight to the live site).
