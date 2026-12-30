# UJI Desk / Custom variables
**Frictionless • Scratchpad • Design proposal 01**

> **Where it stands (2026-12-30):** each part below is marked **Built** or
> **Later**. The code is in `src/links/pad/` and `src/links/`, and "How it was
> built" at the end covers what changed from the draft and what it left open.
> The rest of the bracket syntax is in `SCRATCHPAD-SYNTAX.md`.

**Angle brackets define. Square brackets remember. Curly braces follow.**

A student can name a value in a sentence, use it later in the same note and send it to another app. A name is a label. Every definition gets its own permanent identity.

## 01 / The first minute

**Built.**

Link Waves to Scratchpad, give the window the nickname `wave`, then type the following at 490 Hz and a wavelength of 2 m.

```text
<start=[wave.v]>
<speed={wave.v}>
<change={speed-start}>

We started at {start}. We’re now at {speed}, a change of {change}.
```

Change the frequency to 600 Hz. The sentence now reads “We started at 980 m/s. We’re now at 1,200 m/s, a change of 220 m/s.” Reopen the note tomorrow and the starting value is still 980 m/s.

Drag **change** onto a compatible input to copy 220 m/s once. Choose **Link** to keep that input updated. The receiving app can show where the number came from.

## 02 / How to define things

**Built.**

| Type | Meaning |
|---|---|
| `<a=5>` | Set an editable number. Live references follow later edits. |
| `<mass=75 kg>` | Store a quantity with units. |
| `<start=[v]>` | Capture the chosen speed when the declaration is confirmed. |
| `<speed={Waves.v}>` | Give an incoming value a local name. Editing the alias never writes back to Waves. |
| `<area={width*height}>` | Recalculate when either input changes. |
| `<delta={v-[v]}>` | Freeze the inner value once and keep the outer calculation live. |
| `<x>` or `<x=?>` | Leave an empty slot. Offer **Enter value** and **Link source**. |
| `<gravity=9.81 m/s^2>` | Render the exponent as a superscript. Preserve the editable source. |

Use `{area}` anywhere a live value belongs and `[area]` for a copy. Existing Scratchpad formatting and conversion rules apply, as in `{speed->km/h:1}`.

**One deliberate choice.** Require brackets or braces around references in a definition. For `<a=v*2>`, offer **Capture once** and **Keep live** with previews. Never guess. Plain numbers, quantities and built-in constants such as `pi` need no wrapper.

This proposal replaces the earlier draft’s `[start:=v]` and `{area:=width*height}` spellings with `<start=[v]>` and `<area={width*height}>`. If older notes already use those forms, preserve their original bindings and captured values.

## 03 / What happens when names collide?

**Built.**

Names are local to a note. Only connected apps participate in its suggestions. Two unrelated notes can both define `v` without a warning.

| Situation | What Scratchpad does |
|---|---|
| One linked source offers `v` | Preview the value, unit and source. Tab accepts. |
| Several sources offer `v` | Show a picker. Wait for a choice before binding. |
| A local definition and a linked app both offer `v` | Suggest the nearest preceding local definition first and show the linked alternatives. Explicit `{wave.v}` always targets the chosen app. |
| A new app joins after a reference was saved | Add it to future suggestions. Leave existing references alone. |
| No match exists | Offer to define the name, pick a source or keep typing. Never substitute zero. |

### A linked app already owns that spelling

Typing `<v=50 m/s>` while Waves supplies `v` opens a small inline prompt.

> **Waves also has v · 980 m/s**  
> **Create local v** · Use Waves.v · Rename

Default to **Create local v**. The new value is 50 m/s. Earlier references to Waves keep working. **Use Waves.v** previews `<v={Waves.v}>` and asks before discarding the typed value. **Rename** keeps the right-hand side intact.

### This note already defines v

Show the existing value, line and number of live uses. Offer three actions.

- **Start a new definition** creates a fresh identity here. Suggest it for new references below this line until another definition takes precedence.
- **Update original** edits the selected definition in place. Preview affected notes and app inputs. All live uses of that identity update together. Snapshots stay fixed.
- **Keep both under different names** suggests a free name such as `v2` and lets the student edit it.

For example, choose **Start a new definition** on the third line.

```text
<v=10 m/s>
Trial one used {v}.
<v=20 m/s>
Trial two used {v}.
```

The first sentence shows 10 m/s and the second shows 20 m/s. Editing the first declaration to 12 changes only trial one. Inserting a declaration above an existing sentence never changes what that sentence references. Document order guides new choices only. To switch an existing use, choose **Change source**.

## 04 / Make the source easy to see

**Built.**

- Let users nickname linked windows `rocket`, `car` or `wave`. Suggest unique nicknames within the note. If two windows share a title, show both values and let the user highlight the corresponding window.
- Type `{rocket.v/car.v}` to compare two speeds. Renaming a window updates its displayed name everywhere. Store the underlying app and variable IDs.
- Hover, focus or tap a reference to see **v · 980 m/s · Waves / Speed · Live · 4 uses**. Offer **Show source**, **Change source**, **Freeze** and **Copy value**.
- A declaration becomes a compact editable label. Select it to recover the expression. Accept with Tab or a tap. Escape leaves ordinary text. Keep `a < b > c` as prose. Parse `<fast={v>20 m/s}>` through the closing brace before looking for the final angle bracket.

## 05 / Let Scratchpad supply other apps

**Built.**

Open Scratchpad’s link menu and select the names to share. Preview the destination field and unit. Send only the selected variables. Keep the rest of the note private.

| Gesture | Outcome |
|---|---|
| Click the value’s copy control | Copy the displayed value and unit. |
| Drag onto an input | Transfer one full-precision copy, converting compatible units. |
| Choose Link or Shift-drag | Preview a persistent one-way link and confirm the destination. |
| Change a linked input by hand | Offer **Edit source** or **Detach and edit**. |

If two trials export `v`, show each line, value and optional nickname. Each destination remembers its exact trial. A new trial never redirects an existing link.

## 06 / Failure and recovery

**Built.**

**Disconnected.** Keep the last good value visible with a disconnected badge. Clicking still switches between letter and value. Mark dependents stale and pause affected app updates. A restored connection with the same identity can resume. A matching letter from a different source requires confirmation.

**Revival declined.** Convert a direct dead reference to its last static value and unit. For a dead input inside a formula, freeze only that operand so other inputs stay live. Without a saved value, keep the slot unresolved. Support Undo.

**Bad math.** Flag division by zero, missing inputs and incompatible units at the affected expression. Retain the last good display with a warning. Never send it downstream as a fresh result.

**Loops.** Check dependencies across windows before saving a link. Show the path, such as “Scratchpad.speed → Motion.initialSpeed → Motion.finalSpeed → Scratchpad.speed”. Offer **Use a snapshot instead** or **Cancel**. Preserve the previous valid connection.

## 07 / Extensions after the core works

**Built,** except Alt + hover, which is for **Later.**

| Type | Proposed behavior |
|---|---|
| `<a=5,0..10,0.5>` | Slider starting at 5 with half-unit steps. |
| `<fast={v>20 m/s}>` | Store a true/false value for conditions. |
| `<status={if(fast,"Fast","Slow")}>` | Generate live text. |
| `<kinetic(m,v)=0.5*m*v^2>` | Define a note-local function. Parameters take priority inside the function. |
| `{kinetic(2 kg,3 m/s)->J}` | Display 9 J. |
| Alt + hover | Highlight uses of this exact identity across the desk. |

## 08 / Implementation checklist

**Done.**

- Store a stable definition ID, owner ID, display name, parsed expression, bound source IDs, captured quantities, last good result and status. Preserve them across saves. Never rebuild bindings by searching for a matching letter on load.
- Use the same restricted math parser as Scratchpad. Keep calculations at full precision. Apply display rounding last.
- Recalculate affected dependents in dependency order. Publish one consistent result per edit. Make replacement, detachment and revival undoable.
- Test duplicate names, renamed sources, moved paragraphs, save/reopen, offline sources, rejected revival, incompatible units and loops. Run the Waves example and both trials before shipping.

**Suggested first release** · Numbers, units, snapshots, live formulas, source selection, safe redefinition and one-way app links. Sliders, custom functions and Alt previews can follow independently.

## 09 / How it was built

What Solomon decided on 2026-12-30:

- **A definition shows its name and value,** `start = 980 m/s`. Gray is frozen, the accent color is live. A click opens it for editing.
- **A linked box updates on its own, and so does its answer.** Every other box keeps the "now 14" chip.
- **Everything on the page is shared,** as before, with an off switch for each name in the pad's link menu. The draft had students pick names to share first.
- **Sliders, functions, true/false and `if()`** came along now. Alt + hover didn't.

What changed from the draft, or what it left open:

- **No confirmation before linking.** Shift-drag links right away. The box says what it follows. After a drop, the window it landed on is the active one, so one Ctrl+Z takes the link back.
- **"Detach and edit"** is called **Unlink and edit** on screen.
- **`<x>` waits for Enter or Tab,** not Space, so `<b>` in writing is safe.
- **`{v}` is the closest v above it.** The other choices are listed under it. Once it's in, it never switches by itself.
- **A nickname belongs to the window,** not to one note, so every linked note sees the same one. Two windows can't have the same nickname: the second becomes `wave 2`.
- **A broken result** keeps its last good value, faded, with ⚠. The reason is on its card, and it isn't sent on.
- **A dropped copy is just a number,** the way `ans` is. It doesn't say "now 14" later. A Link chip stays by the box for a few seconds in case you meant to tie it.
- **Linking one box shares only that value.** The other window's values don't show up in the notes unless the two windows are linked by hand.
- **Answers in every other window drag the same way** (see "Picking up a value" in `HOW-UJI-WORKS.md`).
- **A linked box that can't solve** keeps the last answer and says so.
- **`~` means within 1%.** `near(a,b,0.5)` sets how close.
- **Only numbers are shared.** True/false, words and functions stay in the note.
- **A function can't use itself.**
- **Cutting and pasting** keeps a definition's identity. Copying makes a new one.
- **`[start:=v]` still works** and old notes look the same, but the cheat sheet teaches `<start=[v]>`.
- **From the keyboard,** Alt+Enter opens the card of the result by the caret, and Send to… does what dragging does.
