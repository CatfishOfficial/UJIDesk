# UJI Desk / Scratchpad syntax
**Design draft 01** · Frictionless linking

> **Where it stands (2026-12-30):** each part below is marked **Built** or
> **Later**. The code is in `src/links/pad/`, and "How it was built" at the end
> covers what the draft left open. Naming values with `<name=value>`, sliders,
> functions and sending results to other tools are in `CUSTOM-VARIABLES.md`.

**Square brackets remember. Curly braces follow.** Type the same math inside either pair.

> The starting frequency was `[f]`. It’s now `{f}`, a change of `{f-[f]}`.

Insert the whole line at 490 Hz, then change the source to 600 Hz. The note reads “The starting frequency was 490 Hz. It’s now 600 Hz, a change of 110 Hz.” Each snapshot captures its own insertion time. To reuse one starting value later, see named snapshots below.

## 01 / Already demonstrated

**Built.** Any linked letter typed on its own gets the suggestion, not only a word like `speed`.

| Type | Result |
|---|---|
| `ans` | Insert the calculator’s latest answer. Earlier inserts keep their values. |
| `speed` + Tab | Accept a linked suggestion such as `v = 980 m/s` from Waves. Check the source and unit in the suggestion. |

## 02 / Planned core

**Built.**

Each row works in both modes. Here, `a` is a linked variable and `x` is the operand or threshold you enter.

| Snapshot | Live | Result |
|---|---|---|
| `[a]` | `{a}` | Value with its unit |
| `[a+x]` | `{a+x}` | Add |
| `[a-x]` | `{a-x}` | Subtract |
| `[a*x]` | `{a*x}` | Multiply |
| `[a/x]` | `{a/x}` | Divide |
| `[a^x]` | `{a^x}` | Raise to a power |
| `[a>x]` | `{a>x}` | Green above, yellow equal, red below |
| `[a<x]` | `{a<x}` | Green below, yellow equal, red above |
| `[a>=x]` | `{a>=x}` | Green at or above, red below |
| `[a<=x]` | `{a<=x}` | Green at or below, red above |

Comparisons keep the value visible. A snapshot freezes the value and its highlight. A live comparison updates both. Pair colors with a symbol and accessible text for pass, boundary and fail.

**Disconnected variables.** Keep the last value and mark it disconnected. Clicking still toggles symbol and value. If a new link offers the same symbol, show the source before reconnecting. Declining turns the old reference into plain static text with its last value and unit. Never silently substitute a different source.

## 03 / Suggested extensions

Everything below is proposed. Examples use live braces unless a snapshot is part of the example.

### Combine, capture and reuse

**Built.**

| Type | Result |
|---|---|
| `{a+b}` · `{(a+b)/2}` | Combine variables or group operations |
| `{Waves.v}` · `{Motion.v}` | Choose between sources with the same symbol |
| `{f*λ}` · `{frequency*wavelength}` | Use symbols or names resolved by autocomplete |
| `{v-[v]}` | Live change since this expression was inserted |
| `<start=[v]>` | Capture and name a fixed starting value for later use |
| `{v-start}` | Change from that named starting value |
| `<speedNow={f*λ}>` | Define a live name inside this note |
| `{speedNow*3 s}` | Distance traveled in three seconds at that speed |
| `{a-[b]}` | Compare live a with a frozen b |
| `{(v-start)/start:percent}` | Percentage change from a nonzero baseline |

The draft spelled these `[start:=v]` and `{speedNow:=f*λ}`. Both still work.

Names belong to the current note. Reject circular definitions and ask before replacing an existing name. Capture inner snapshots once, preserve them on save and reopen, and offer an explicit **Recapture** action.

### Display, units and precision

**Built.**

| Type | Result |
|---|---|
| `{a:2}` | Two decimal places |
| `{a:sig(3)}` | Three significant figures |
| `{a:sci}` | Scientific notation |
| `{a:frac}` | Fraction, with an approximation mark if needed |
| `{a:percent}` | Display 0.75 as 75% |
| `{v->mph}` · `{v->km/h:1}` | Convert speed, then optionally format |
| `{T->ms:3}` | Period in milliseconds to three decimals |
| `{unit(v)}` · `{symbol(v)}` | Unit or variable symbol alone |
| `{source(v)}` · `{formula(v)}` | Source name or formula if available |
| `{round(a,2)}` | Round the actual result for later arithmetic |

Apply calculation, conversion, then display formatting. Keep full precision under the display. Convert compatible units before adding or comparing. Require explicit units for dimensional thresholds such as `{v>20 m/s}`. Show a unit mismatch instead of guessing.

### Conditions and custom text

**Built.** `~` means within 1%, and the result's card says so.

| Type | Result |
|---|---|
| `{a==b}` · `{a!=b}` | Equal or unequal |
| `{a~b}` | Approximately equal using a visible, configurable tolerance |
| `{near(a,b,0.01)}` | Within 0.01 inclusive, using an explicit absolute tolerance |
| `{0<a<100}` · `{0<=a<=100}` | Open or inclusive range |
| `{a>0 and b>0}` · `{a<0 or b<0}` | Require both or either |
| `{not(a==b)}` | Invert a condition |
| `{if(a>10,"High","Low")}` | Insert one of two phrases |
| `{if(I>5 A,"above limit","within limit")}` | Write a live sentence using a unit-aware test |
| `{if(start==0,"No baseline",(v-start)/start)}` | Evaluate only the chosen branch |

Inside a condition, comparisons yield true or false. Yellow equality is a display cue for strict comparisons. For example, at 10, `{a>10}` is yellow and `{if(a>10,"Yes","No")}` returns “No”.

### Math and data

**Partly built:** `abs`, `sqrt`, `cbrt`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `ln`, `log` (base 10), `exp`, `π` and `e`, because the Formula engine already had them. **Later:** `root`, a base for `log`, `floor`, `ceil`, `mod`, `min`, `max`, `clamp`, and everything for lists.

| Type | Result |
|---|---|
| `{abs(a)}` · `{sqrt(a)}` · `{root(a,3)}` | Magnitude, square root, cube root |
| `{sin(30 deg)}` · `{cos(π rad)}` · `{tan(45 deg)}` | Explicit angle units |
| `{asin(a)}` · `{acos(a)}` · `{atan(a)}` | Inverse trig with angle unit shown |
| `{ln(a)}` · `{log(a,10)}` · `{exp(a)}` | Natural log, specified base, exponential |
| `{floor(a)}` · `{ceil(a)}` · `{mod(a,3)}` | Round down, round up, remainder for positive inputs |
| `{min(a,b)}` · `{max(a,b)}` · `{clamp(a,0,100)}` | Choose or bound a value |
| `{sum(data)}` · `{mean(data)}` · `{median(data)}` | Summarize a linked list |
| `{count(data)}` · `{last(data)}` · `{at(data,1)}` | Count, newest item, first item using one-based indexing |
| `{π}` · `{pi}` · `{e}` | Mathematical constants. Qualify a same-named linked variable by source. |

### Optional shortcuts

**Later,** except `[ans]` and `{ans}`, which are built.

Offer these through autocomplete and Tab so ordinary prose stays intact.

| Type | Insert |
|---|---|
| `ans2` · `ans3` | Second or third most recent calculator answer |
| `ans(3)` | Latest answer displayed to three decimals |
| `[ans]` · `{ans}` · `live(ans)` | Frozen answer, live latest answer, alternate spelling for live |
| `expr` · `work` | Last expression, or expression with answer |
| `formula` · `steps` · `graph` | Linked formula, worked solution or graph when available |
| `speed in mph` | Friendly autocomplete for `{v->mph}` |
| `speed * 3 seconds =` | Offer to insert the calculated distance as a snapshot |

## 04 / Editing rules worth keeping

**Built.**

- Confirm an expression before capture. Let Escape leave ordinary text untouched. Use `\[` and `\{` for literal openers.
- Bind live references to stable app and variable IDs. If two windows have the same name, show a picker with each value and unit.
- Show the original expression on edit. Let users freeze a live result. Keep existing snapshots fixed when surrounding prose changes.
- Flag missing sources, invalid units and division by zero inline. Never turn an error into a zero or a passing comparison.
- A normal drag copies the value at drop time, like a snapshot. A persistent link requires a deliberate action.
- Use a math parser with an allowlist of functions. Treat quoted strings as text and never execute arbitrary code.

**Quick test.** With Waves at 490 Hz and 2 m, `[v]` and `{v}` both show 980 m/s. Change frequency to 600 Hz while holding wavelength fixed. The snapshot remains 980 m/s, the live value becomes 1,200 m/s, and `{v>1000 m/s}` turns green. At 500 Hz that strict comparison is yellow, while `{v>=1000 m/s}` is green.

## 05 / How it was built

What Solomon decided on 2026-12-30:

- **Enter, Space or Tab** puts a finished expression in. **Escape** leaves it as writing. A line under it shows the result first.
- **The number shows by default.** A click flips it to its symbols and back. A double-click (or Backspace right after it) opens the expression.
- **Plain letters don't link by themselves.** Typing a linked letter on its own offers it, and Tab or a click takes it. Ignoring the offer leaves a letter.

What the draft left open:

- **Frozen and live look different.** Live is the accent color with a dotted underline. Frozen is a quiet gray.
- **Editing a frozen result** without changing it keeps the value it had. **Recapture** takes it again. **Make live** and **Freeze** switch between the two.
- **A number alone is writing.** `[3]`, `{1, 2}` and `[see page 4]` stay as typed. Math with no linked name in it (`{2+3}`) goes in on Tab or Enter, not Space.
- **A plain number in `sin()` is in degrees,** like everywhere in UJI, unless it has π in it.
- **A live result that breaks** says so where it is ("⚠ divided by 0") and mends itself when it can.
- **Taking over a name** asks first. The old one keeps its value and loses the name.
- **A pasted line** offers to fill in every expression at once.
- **Undo is UJI's own** in the pad, not the browser's, which loses its place when a result changes.
- **Two pads linked to each other** don't chase each other: a value is never offered back to a window it came from.
