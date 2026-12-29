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
