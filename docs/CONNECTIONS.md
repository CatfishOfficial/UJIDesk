# Connecting the tools: a plan

Every tool in UJI, what each one shares with a linked window, and what it
should share and take in. All 9 steps below are built.

**Progress (2026-12-30):** step 1 is done. `src/links/scan.test.ts` now solves
every example and fails if a number in an answer isn't shared, or has a unit
UJI doesn't know. Step 2 is done: points and shapes travel both ways between
solvers and the Graph. Step 3 is done: "Use this in…" on answers, and "now 14"
on boxes filled from a link. Step 4 is done: equations and functions travel
between algebra, functions, calculus, the Graph and Formula. Step 5 is done:
triangles and vectors travel whole. Step 6 is done: lists, tables, "mean, SD
and n", counts out of n and ratios travel too. Step 7 is done: substances with
their amounts and balanced reactions travel between the chemistry tools, the
periodic table, Atom model and Bonding. Step 8 is done: solved problems go into
the Physics Sandbox as scenes, and its readings go onto a Graph. Step 9 is done: Timer, Ruler, Terminal and
Scratchpad lists join in, and an answer can go on a sticky note. The "Shares
today" column is from before step 1. The 12 chains below were then clicked
through in a browser from start to end.

"Shares today" isn't a guess: every worked example in every solver was run,
and what it sent out was written down (2026-12-30).

## What already works

Link two windows and four kinds of things can move between them:

| What moves | Where it goes |
| --- | --- |
| **Numbers** ("v₀ = 12 m/s") | Chips under a number box, names in the Calculator, Scratchpad and Graph |
| **A curve** (y = x² − 9) | Drawn on the Graph by itself, and redrawn when you solve again |
| **Over time** (height as a ball falls) | Drawn on the Graph, with a dot that follows the animation |
| **Formulas** with their numbers | The Formula window, both ways |

## What's missing

- **Points and shapes don't travel** (done in step 2). This is why Distance linked to an empty
  Graph draws nothing. Distance only sends numbers, and the Graph only draws
  curves.
- **A quarter of all solver tabs (97 of 396) can't take anything in.** Their
  boxes hold an equation, a point, a list or a grid, or they only have menus,
  and chips only appear under number boxes.
- **84 of the 129 solvers send nothing a Graph can draw,** but UJI still lets
  you link them to one and doesn't say why it stays empty.
- **23 solver tabs share nothing,** because their answer is an equation, a
  ratio or a word.
- **Every link offers the same four partners** (Graph, Calculator, Formula,
  Scratchpad), whatever the tool is (done in step 3).

## Fix first: things shared wrong (done)

Small, and worth doing before anything new:

1. **The answer itself is missing.** Related rates shares the numbers you
   typed but not the rate it found. Optimization's can doesn't share r, h or
   the area, and its interval tab shares the ends but not the highest and
   lowest values. Coin and dice tosses share the average but not P.
2. **Letters read as units.** An imaginary root 2i is shared as 2 with the
   unit "i", and a simplified 9a²b³ as 9 with the unit "a²b³".
3. **Units dropped.** Molarity, [H⁺] and [A] go out as plain numbers, so they
   get offered in boxes they don't belong in.
4. **Confusing names.** Equilibrium amounts arrive as c₁ and c₂ instead of
   [N₂O₄] and [NO₂]. A balanced equation arrives as "Fe = 4". [H⁺] is just "H".
5. **Boxes that refuse their own kind.** A box marked °, °C, g, V or M only
   takes numbers with no unit, so an angle from SOH CAH TOA can't go into
   Vectors or Circles. 33 tabs have a box like this.
6. **Odd units.** A cell measured in µm is shared in meters, and an electric
   bill in joules. Send what's on the screen.

## New things that should travel

| Kind | What it is | Who needs it most |
| --- | --- | --- |
| **Points & shapes** | Dots, segments, corners, circles, arrows | Graph, and all the grid geometry |
| **Equation** | One line of math, ready for an equation box | All of algebra and calculus |
| **List or table** | Numbers in order, or pairs | Statistics, the Graph's fits, lab data |
| **Mean, SD and n** | One set that fills three boxes | Every statistics test |
| **Triangle** | All six parts at once | Every triangle tool |
| **Vector** | A size and a direction together | Vectors, Forces, Kinematics, bearings |
| **Substance** | A formula with its amount | Most of chemistry |
| **Reaction** | A balanced equation | Stoichiometry, heat, equilibrium, redox |

## How it should feel

- **Graph, Formula and Calculator update by themselves,** as they do now.
- **Solvers never change on their own** unless you link a box. You get a chip. A whole set (a
  triangle, or mean, SD and n) is one chip that fills every box it fits.
- **If the first tool changes later,** a box filled from it shows "now 14" to
  click. Nothing you typed gets replaced behind your back. The one exception is
  a box you chose to **Link** to a Scratchpad result: it and its answer follow
  on their own (see `CUSTOM-VARIABLES.md`).
- **"Use this in…"** on an answer lists the two to four tools that go well
  with it. Picking one opens it, linked and filled in.
- **"Fits these too"** in the same menu lists every other tool the answer
  fits, sorted by how much of it they can use (added the night of 2026-12-30).
  If that fills everything the tool needs, it's solved when it opens.
- **Match by meaning, not by letter.** V is volume in Gas laws and volts in
  Circuits. T is a temperature or a period.
- **Say so when there's nothing to share.** Linking to a Graph with nothing to
  draw should tell you, not sit there empty.
- **Practice stays locked.** Challenge problems share nothing, as now.

## Chains worth making smooth

These are homework problems that really do use several tools in a row:

1. **Shapes on a grid** → Distance → Slope → Graph: prove it's a rhombus.
2. **Factoring** → Quadratic → Graph, and Derivatives → Optimization → Graph.
3. **Curves meeting** → Area & volume: the crossing points become the limits.
4. **A list** → Spread → Distributions, Confidence or Hypothesis tests.
5. **Heights & bearings** → Vectors: a trip is just adding two arrows.
6. **Forces** → Kinematics → Energy → Physics Sandbox: one ramp, four looks.
7. **Capacitors + Circuits** → RC circuits → Graph.
8. **Balancing** → Stoichiometry → Gas laws or Solutions.
9. **Heat of reactions** → Free energy → Equilibrium or Batteries.
10. **Punnett squares** → Chi-square: does 9 : 3 : 3 : 1 fit the counts?
11. **Lab data** → Graph fit → Light & concentration, Enzymes or Reaction rates.
12. **Nuclear decay** → Radiometric dating → Graph.

## Suggested order

| Step | What | Size | Why then |
| --- | --- | --- | --- |
| 1 | The fixes above, better names, a message when a Graph has nothing to draw | Small | Everything later builds on these numbers |
| 2 | Points & shapes, starting with Distance ↔ Graph | Medium | Your screenshot. It also gives about 15 other tools something to draw |
| 3 | "Use this in…" and better partners in the link menu | Small | Makes links easy to find |
| 4 | Equations between tools | Medium | Opens up most of algebra and calculus |
| 5 | Triangles and vectors as one chip | Medium | The new triangle tools already share one engine |
| 6 | Lists, and mean, SD and n | Medium | Statistics and lab work |
| 7 | Substances and reactions | Medium | All of chemistry in one go |
| 8 | Physics Sandbox, both ways | Big | It links to nothing since its redesign, and is easier once vectors travel |
| 9 | Timer, Ruler, periodic table, sticky notes, Terminal | Small | Nice extras |

**Distance ↔ Graph, in detail** (step 2): Distance sends A, B, the segment and
the midpoint, each with its label. The Graph frames them and redraws when you
solve again. Going back, clicking a point on the Graph offers it to Distance's
point boxes, both coordinates at once.

## Decided

1. A box filled from another tool never changes by itself. It shows a small
   "now 14" to click. Graph, Formula and Calculator do update live.
2. "Use this in…" goes on answers.
3. The Physics Sandbox waits until step 8.
4. "Graph it" asks which graph: a new one, or one that's open. Then it's linked.

## Every tool

"Tabs" are the choices across the top of a tool. **Bold** is a real gap, where
the main thing a tool finds or draws can't be shared yet.

### Tools

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Calculator | its answer | Its answer, and any line of its history | Any number | Formula, Scratchpad, Any triangle |
| Graph | sliders, fitted and named numbers | A point you click, where two curves cross, a table's numbers, a fitted equation, one row as an equation | Curves, points, shapes, data lists | Distance & midpoint, Mean/median/mode, Derivatives, Systems of equations |
| Formula | numbers | Each letter it worked out, and the equation itself | Numbers with units, a rearranged equation | Rearrange a formula, Kinematics, Circuits |
| Scratchpad | numbers | Any value, equation or list written on the page, its named results, and lists made in Code mode | Numbers, frozen with `[v]` or live with `{v}` (`docs/SCRATCHPAD-SYNTAX.md`), steps, pictures | Calculator, Graph, Mean/median/mode |
| Sticky note | nothing | Nothing: it's a label | An answer or a few steps, dropped on it | Scratchpad |
| Formulas | nothing | The formula you're looking at | What's needed: Formulas could open at the page for the tool it's linked to | Formula, Rearrange a formula |
| Units & sig figs | numbers | The converted number with its new unit, and how many figures to keep | Any number with a unit | Calculator, Moles, Kinematics, Maps |
| Ruler | nothing | The length being measured | A length to mark on it, at true size | Maps, Microscopes, Stars & orbits, Light rays |
| Timer | nothing | The time on it, or a lap | A time to count down from | Kinematics, Oscillations, Reaction rates, RC circuits |
| Terminal | nothing | The last answer it worked out | Any linked number, by name | Calculator, Graph |

### Math

**Algebra**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Solve for x | numbers, curve, formulas | x, and both sides as lines | An equation | Graph, Rearrange a formula, Word problems |
| Systems of equations | numbers, curve | The two lines and where they cross | Two equations, two lines from other tools | Graph, Matrices, Word problems, Curves meeting |
| Quadratic formula | numbers, curve, formulas | The equation, its roots, the vertex as a point | An equation, a, b and c | Factoring, Graph, Kinematics, Radical equations |
| Factoring | curve | The factors as equations, the zeros as points | An expression | Quadratic formula, Polynomials, Rational expressions, Graph |
| Inequalities | curve | The shaded answer on a number line, the boundary points | An inequality, an expression | Graph, Absolute value, Functions |
| Absolute value | numbers, curve | Its two cases as equations, the vertex | An equation | Inequalities, Solve for x, Transformations |
| Rearrange a formula | nothing | The rearranged formula | A formula from Formulas or the Formula window | Formula, Formulas, Solve for x |
| Standard → slope-intercept | numbers, curve | Slope, intercepts, and the line as an equation | An equation | Graph, Point-slope form, Systems of equations, Slope from two points |
| Slope from two points | numbers, curve, formulas | Slope, both points, the line as an equation | Two points | Distance & midpoint, Point-slope form, Graph, Shapes on a grid |
| Point-slope form | numbers, curve, formulas | The line as an equation, its point | A point, a slope, two points | Graph, Derivatives, Systems of equations, Slope from two points |
| Word problems | numbers | The equation it set up, and the answer | Numbers | Solve for x, Systems of equations, Solutions, Kinematics |
| Ratios & percent | numbers | The percent, the whole and the part, named | Two numbers, a list with a total | Similar triangles, Exponential models, Formulas & composition, Environmental math |
| Variation | numbers, curve (2 of 4 tabs) | k, and the equation | A list of pairs, a point | Graph, Gas laws, Mean/median/mode, Waves |
| Exponents & radicals | numbers (4 of 5 tabs) | The simplified expression, and the exact root | An expression or a number | Radical equations, Pythagorean theorem, Polynomials, Logarithms |
| Polynomials | numbers (2 of 4 tabs), curve (3 of 4 tabs) | The result as an equation, the zeros as points | Expressions, a list of roots | Factoring, Graph, Derivatives, Quadratic formula |
| Functions | numbers (2 of 5 tabs), curve (4 of 5 tabs) | The function, its inverse, the domain's edges | Any curve as f(x), a number to put in | Graph, Transformations, Derivatives, Piecewise functions |

**Algebra 2**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Exponential models | numbers, over time, formulas | The curve for the whole time (not only up to t), k and the doubling time | Two points or data, numbers | Logarithms, Graph, Population growth, Radiometric dating, Differential equations |
| Logarithms | numbers, curve (3 of 4 tabs) | x, and the exponential it came from | An exponential equation, a number | Exponential models, Acids & bases, Sound, Earthquakes |
| Radical equations | numbers, curve | x, the curve, the quadratic in the middle | An equation | Quadratic formula, Exponents & radicals, Graph |
| Rational expressions | numbers (2 of 3 tabs), curve | The simplified expression, holes and asymptotes as points and lines | An expression | Graph, Factoring, Functions, Integrals |
| Curves meeting | numbers, curve | Where the curves meet, as points, and both curves | Two equations | Graph, Area & volume, Systems of equations, Conics |
| Transformations | numbers, curve (1 of 2 tabs) | The new function, and the shape's corners as points | A function, a shape's corners | Graph, Shapes on a grid, Functions, Matrices |
| Piecewise functions | numbers | The whole piecewise curve, with its open and closed dots | A function for each piece, a number | Graph, Functions, Derivatives |
| Conics | numbers, curve | Center, foci and vertices as points, the equation | An equation, points | Graph, Circles, Stars & orbits |
| Sequences & series | numbers | The terms as a list and as points, the rule | A list of terms | Graph, Series & Taylor, Mean/median/mode, Exponential models |
| Complex numbers | numbers | Its point on the plane, the size and angle as a vector | A vector, both roots of a quadratic | Quadratic formula, Vectors, Polar & parametric, Graph |
| Matrices | numbers (3 of 4 tabs), curve (1 of 4 tabs) | The answer grid, x and y as a point | A system's numbers, a vector, a shape's corners | Systems of equations, Transformations, Vectors |

**Geometry**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Angles | numbers | The angles and x | An angle, an expression | Triangle angles, Isosceles & equilateral, Circles |
| Triangle angles | numbers, formulas | All three angles as a triangle | Angles, a triangle | Any triangle, Isosceles & equilateral, Angles |
| Isosceles & equilateral | numbers | All sides and angles as a triangle | A triangle, a side, an angle | Triangle angles, Triangle area, Pythagorean theorem |
| Triangle inequality | numbers | The three sides as a triangle, the range for the third | Three sides | Any triangle, Congruent triangles |
| Pythagorean theorem | numbers, formulas (1 of 3 tabs) | The right triangle, exact sides | Two sides, the legs from two points | Right-triangle trig, Distance & midpoint, Special right triangles, Volume & surface area |
| Special right triangles | numbers | The right triangle, exact sides | One side | Pythagorean theorem, Six trig ratios, Unit circle |
| Similar triangles | numbers | The new triangle, the scale factor | A triangle, a scale | Congruent triangles, Maps, Volume & surface area, Any triangle |
| Congruent triangles | numbers (1 of 2 tabs) | x, the matching parts | Two triangles | Similar triangles, Triangle inequality, Any triangle |
| Triangle midsegments | numbers | Lengths, angles, the small triangle | A triangle | Similar triangles, Centroids |
| Centroids | numbers | The balance point, the corners and medians as a shape | Three corners as points | Graph, Distance & midpoint, Shapes on a grid, Momentum |
| Distance & midpoint | numbers | **Both points, the segment and the midpoint**, plus the distance | Two points: from the graph, a shape's corners, or Slope | Graph, Slope from two points, Pythagorean theorem, Shapes on a grid, Circles |
| Shapes on a grid | numbers | The shape with its corners, side lengths, slopes | Corners as points, a triangle's corners | Graph, Distance & midpoint, Transformations, Area & perimeter, Centroids |
| Area & perimeter | numbers, formulas | Area, perimeter, the shape and its sizes | Lengths, a triangle or shape | Volume & surface area, Shapes on a grid, Optimization, Area & volume |
| Circles | numbers, curve (1 of 4 tabs) | The circle, center, arc and sector | A radius, a center point, an angle (its angle boxes refuse them today) | Graph, Conics, Area & perimeter, Circular motion |
| Volume & surface area | numbers | Volume, surface area, the sizes | Lengths, a base area | Area & perimeter, Fluids, Optimization, Related rates |

**Trigonometry**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Right-triangle trig | numbers, formulas | The right triangle, with all its parts | Two parts, a triangle | Heights & bearings, Pythagorean theorem, Forces, Six trig ratios |
| Six trig ratios | numbers | The six ratios, the angle | A right triangle | Unit circle, Trig equations & identities, Right-triangle trig |
| Heights & bearings | numbers | The height or distance, the trip as a vector | An angle, distances, two trips | Right-triangle trig, Vectors, Maps |
| Any triangle | numbers | The whole triangle at once | A triangle, corners as points | Law of sines, Law of cosines, Triangle area, Congruent triangles |
| Law of sines | numbers | The whole triangle (both, when there are two) | A triangle | Any triangle, Law of cosines, Triangle area |
| Law of cosines | numbers | The whole triangle | A triangle, two vectors' sizes and angle | Law of sines, Any triangle, Vectors |
| Triangle area | numbers | The area, the whole triangle | A triangle, corners as points | Any triangle, Volume & surface area |
| Unit circle | numbers, curve (1 of 3 tabs) | The point on the circle, the angle both ways | An angle in degrees or radians | Sine waves, Six trig ratios, Graph, Polar & parametric |
| Sine waves | numbers, curve | The wave as an equation, its highs and lows as points | Highs and lows from data, an amplitude and period | Graph, Waves, Oscillations, Stars & orbits |
| Trig equations & identities | numbers (3 of 4 tabs), curve (2 of 4 tabs) | The answers as points on the curve, both sides | An equation, the ratios of an angle | Graph, Unit circle, Sine waves |
| Polar & parametric | numbers (2 of 3 tabs) | **The curve** (the graph can already draw it; nothing is sent), the point both ways | A point, a vector | Graph, Complex numbers, Vectors |

**Statistics**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Mean/median/mode | numbers | Mean, SD and n as a set, the list itself | A list of numbers | Spread & box plots, Distributions, Confidence intervals, Graph |
| Spread & box plots | numbers | The five numbers, mean, SD and n as a set, the list | A list of numbers | Mean/median/mode, Distributions, Confidence intervals, Hypothesis tests |
| Probability | numbers | The probability, the table | Counts from Counting, a table | Counting, Distributions, Chi-square, Punnett squares |
| Counting | numbers, curve (1 of 4 tabs) | The count | Numbers | Probability, Distributions |
| Distributions | numbers, curve (2 of 4 tabs) | μ, σ and the probability, bars for the binomial | Mean, SD and n as a set, a probability | Sampling, Confidence intervals, Spread & box plots, Graph |
| Sampling | numbers | The probability, the standard error, the tosses as a list | Mean, SD and n as a set, a probability | Distributions, Confidence intervals, Mean/median/mode |
| Confidence intervals | numbers | The interval and its middle, the margin | Mean, SD and n as a set, a count out of n | Hypothesis tests, Spread & box plots, Sampling |
| Hypothesis tests | numbers | The test number and p, the curve with its shaded tail | Mean, SD and n as a set | Confidence intervals, Spread & box plots, Distributions |
| Chi-square | numbers | χ² and p, the curve with its shaded tail | Counts as a list or table, an expected ratio | Punnett squares, Hardy–Weinberg, Probability |

### Calculus

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Derivatives | numbers (3 of 4 tabs), curve (3 of 4 tabs) | **f′ as its own function**, the tangent line, the point | A function, a point on a curve | Graph, Optimization, Motion with calculus, Point-slope form |
| Motion with calculus | numbers, curve | Position, velocity and acceleration over time, turning points | A function of t, a list of times and positions | Graph, Derivatives, Integrals, Kinematics |
| Related rates | numbers | **The rate it finds** (today it shares only what you typed) | Lengths, a rate | Pythagorean theorem, Volume & surface area, Derivatives |
| Optimization | numbers (4 of 5 tabs), curve | **The best sizes** (missing for the can), highs and lows as points | A function, an interval | Graph, Derivatives, Volume & surface area, Area & perimeter |
| Integrals | numbers, curve (2 of 3 tabs) | The antiderivative, the shaded area | A function, limits, two crossing points | Graph, Area & volume, Riemann sums, Motion with calculus |
| Riemann sums | numbers, curve (1 of 2 tabs) | The rectangles, each estimate | A function, a list of pairs | Integrals, Graph, Motion with calculus |
| Area & volume | numbers, curve | The region between the curves, the crossing points | Two functions, crossing points | Curves meeting, Integrals, Graph, Volume & surface area |
| Differential equations | numbers, curve (3 of 5 tabs) | The slope field, the solution, Euler's steps as points | A starting point, an equation, k | Graph, Exponential models, Population growth, Heat |
| Series & Taylor | numbers, curve (1 of 3 tabs) | The partial sums as points, the Taylor polynomial | A rule from Sequences, a function | Sequences & series, Graph, Derivatives |

### Physics

**Motion & forces**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Physics Sandbox | nothing | Any object's speed, height or force over time, a gate's reading | A solver's masses, speeds, angles, springs as a ready scene | Kinematics, Momentum, Oscillations, Graph |
| Kinematics | numbers, curve (1 of 4 tabs), over time, formulas | Launch and landing speed as vectors, the flight's points | A velocity vector, a height, an acceleration, a time | Graph, Energy, Vectors, Physics Sandbox |
| Vectors | numbers | The answer as a vector, the arrows as a drawing | Vectors: a force, a velocity, a trip, a field | Forces, Kinematics, Heights & bearings, Graph |
| Forces | numbers, over time (4 of 5 tabs), formulas | Net force and acceleration, forces as vectors | A force vector, a mass, an angle | Kinematics, Vectors, Energy, Physics Sandbox |
| Energy | numbers, over time (1 of 6 tabs), formulas | Speed and energy, over time where it moves | Mass, speed, height, force | Kinematics, Momentum, Oscillations, Thermodynamics |
| Momentum | numbers, formulas | Speeds after a crash, the change in KE | Masses and speeds | Energy, Forces, Physics Sandbox |
| Circular motion | numbers, over time (2 of 5 tabs), formulas | Speed, period, the force | Mass, speed, radius | Rotation, Stars & orbits, Magnetism, Oscillations |
| Rotation | numbers, over time (1 of 5 tabs), formulas | Torque, spin, the angle turned | A force, a radius, mass | Circular motion, Energy, Physics Sandbox |
| Oscillations | numbers, over time, formulas | The motion as a sine wave, period, top speed | Mass, a spring's k, a length, a timed period | Sine waves, Waves, Energy, Physics Sandbox |
| Fluids | numbers, formulas | Pressure, force, speed | A volume, an area, a density | Volume & surface area, Moles, Water potential, Gas laws |

**Electricity & magnetism**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Electric charges | numbers, formulas | Force and field as vectors, E | Charges, distances | Voltage & capacitors, Vectors, Forces |
| Voltage & capacitors | numbers, formulas | C, Q, V and energy | E, a distance, an area, a voltage | RC circuits, Circuits, Electric charges |
| Circuits | numbers | R, V, I and power, with the parts list | A resistor list, a battery's voltage | RC circuits, Voltage & capacitors, Batteries & plating, Environmental math |
| RC circuits | numbers, over time, formulas | τ, the charging curve | R from Circuits, C from Capacitors | Circuits, Voltage & capacitors, Graph, Exponential models |
| Magnetism | numbers, formulas | B, force, the circle's radius | Current, charge, speed | Induction, Circular motion, Circuits |
| Induction | numbers, formulas | The voltage and current | B, an area, a speed | Magnetism, Circuits |

**Waves & light**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Waves | numbers, over time (2 of 3 tabs), formulas | v, f and λ, the wave as a sine wave | A frequency, a wavelength, a tension | Sound, Sine waves, Interference, Graph |
| Sound | numbers, formulas | The heard frequency, decibels, beats over time | v and f from Waves, a speed, a power | Waves, Logarithms, Kinematics |
| Light rays | numbers, formulas | Where the image is, the angle | Distances, an angle, a wavelength | Interference, Right-triangle trig, Microscopes |
| Interference | numbers, formulas | λ, the angle, the spacing | λ, a distance | Waves, Light rays, Quantum physics |

**Heat & modern physics**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Heat | numbers, formulas | The heat, the final temperature, the heating curve as points | Mass, a substance, temperatures | Heat of reactions, Heat & materials, Thermodynamics, Graph |
| Heat & materials | numbers, formulas | The new length, power lost | A length, temperatures | Heat, Fluids, Thermodynamics |
| Thermodynamics | numbers, formulas | Work, heat, efficiency, entropy | Gas numbers, heat | Gas laws, Heat, Energy, Free energy |
| Quantum physics | numbers, formulas | Photon energy, λ | λ or f, an electron's jump | Interference, Electron configuration, Nuclear energy, Waves |
| Nuclear energy | numbers | Energy, mass lost | A reaction from Nuclear decay, an isotope | Nuclear decay, Quantum physics, Special relativity, Periodic table |
| Special relativity | numbers | The stretched time, energy | A speed, a distance | Nuclear energy, Stars & orbits, Quantum physics |

### Chemistry

**Atoms & bonds**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Periodic table | nothing | The element you picked: mass, number, charge | An element from any chemistry tool, to light up | Atom model, Moles, Electron configuration, Formulas & composition |
| Atom model | nothing | Its electrons, charge and the element | An element or ion | Periodic table, Electron configuration, Bonding |
| Electron configuration | numbers | Its valence electrons and charge | An element or ion | Periodic table, Atom model, Redox |
| Bonding | nothing | The substance: formula, molar mass, polar or not | A formula | Formulas & composition, Moles, Heat of reactions, Periodic table |
| Nuclear decay | numbers | The equation, the new isotope | An isotope | Radiometric dating, Nuclear energy, Periodic table |

**Moles & mixtures**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Moles | numbers | The substance with its amount: grams, moles, liters | A formula, an amount | Stoichiometry, Solutions, Gas laws, Formulas & composition |
| Formulas & composition | numbers | The formula it found, the percents by name | A formula, masses | Moles, Bonding, Stoichiometry |
| Balancing equations | numbers | **The balanced reaction** (today: loose numbers named Fe, O2) | A reaction, formulas | Stoichiometry, Heat of reactions, Equilibrium, Redox |
| Stoichiometry | numbers | Grams and moles made, what's left over | A balanced reaction, an amount | Balancing equations, Moles, Gas laws, Solutions |
| Gas laws | numbers | P, V, n and T | Moles of a gas, a temperature | Stoichiometry, Moles, Thermodynamics, Variation |
| Solutions | numbers | Molarity, liters, grams | Moles, a formula | Moles, Acids & bases, Dilutions & counts, Light & concentration |
| Light & concentration | numbers, curve (1 of 3 tabs) | The concentration, the calibration line and its points | A list of pairs, a concentration | Graph, Solutions, Mean/median/mode, Reaction rates |

**Reactions**

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Heat of reactions | numbers | ΔH for the reaction | A balanced reaction, a temperature change | Free energy, Heat, Balancing equations |
| Reaction rates | numbers | k, the order, concentration over time | A list of times and amounts, a temperature | Graph, Logarithms, Radiometric dating, Enzymes |
| Equilibrium | numbers (2 of 3 tabs) | K, and each amount under its own name | A balanced reaction, starting amounts | Free energy, Acids & bases, Balancing equations |
| Acids & bases | numbers | pH and [H⁺], the titration curve | A molarity, Ka, a volume | Solutions, Logarithms, Equilibrium, Graph |
| Free energy | numbers | ΔG, K, the crossover temperature | ΔH, ΔS, K, a temperature | Heat of reactions, Equilibrium, Batteries & plating |
| Redox | numbers | The balanced reaction, electrons moved | A reaction | Batteries & plating, Balancing equations, Electron configuration |
| Batteries & plating | numbers | E°, electrons moved, grams plated | A redox reaction, a current and time | Free energy, Redox, Circuits |

### Biology

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Microscopes | numbers | The real size, in µm | A magnification, a measured length | Dilutions & counts, Volume & surface area, Maps |
| Enzymes | numbers, curve (1 of 3 tabs) | Vmax and Km, the curve, the data line | A list of pairs, a temperature | Graph, Reaction rates, Mean/median/mode |
| Water potential | numbers | Ψ, which way water moves | A molarity, a temperature | Solutions, Fluids |
| Dilutions & counts | numbers | The concentration, cells per mL | A starting concentration, a count | Solutions, Microscopes, Population growth |
| DNA to protein | numbers (1 of 3 tabs) | The protein, base counts, the mutation | A DNA or RNA sequence | Punnett squares, Bonding |
| Punnett squares | nothing | **The ratio as a list** (nothing is shared today), each chance | Parents, allele frequencies | Chi-square, Probability, Hardy–Weinberg |
| Hardy–Weinberg | numbers | p and q, the expected counts as a list | Counts of each genotype | Chi-square, Punnett squares, Probability |
| Population growth | numbers, over time (2 of 5 tabs), formulas | The curve past today, r and K | A list of years and counts, r | Graph, Exponential models, Differential equations, Dilutions & counts |
| Energy pyramids | numbers | Each level as a list | The bottom level, a percent | Environmental math, Ratios & percent |
| Environmental math | numbers | kWh, kg of CO₂, dollars | Power, hours, a distance | Circuits, Ratios & percent, Energy pyramids |

### Earth & space

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Maps | numbers | The real distance, the slope | A measured length, a height | Heights & bearings, Similar triangles, Slope from two points, Plate motion |
| Weather | numbers | Dew point, humidity, each height as points | A temperature, a height | Heat, Graph, Gas laws |
| Plate motion | numbers | Speed, distance | A distance, an age | Maps, Radiometric dating, Earthquakes |
| Earthquakes | numbers | The epicenter, the three circles | A distance, a speed | Maps, Graph, Logarithms, Circles |
| Radiometric dating | numbers | The age, the decay curve | A half-life, a percent left, an isotope | Nuclear decay, Exponential models, Plate motion, Graph |
| Stars & orbits | numbers | The orbit, distance, brightness | A distance, an orbit's size, an angle | Circular motion, Conics, Special relativity, Interference |

### Your desk

| Tool | Shares today | Should also share | Could take in | Goes well with |
| --- | --- | --- | --- | --- |
| Customize | nothing | Nothing | Nothing | — |
| Clock | nothing | The time (nobody needs it: leave it alone) | Nothing | — |
| Fishbowl | nothing | Nothing. The fish are off duty | Nothing | — |

---

For later: the linking code is in `src/links/` (what each window sends is a
`Feed` in `types.ts`, who can link is in `ports.ts`, drawing on a Graph is in
`sync.ts`, chips are in `offers.tsx`). A new kind means a new field on `Feed`,
the boxes or windows that read it, and a test that runs every example, like the
scan behind this page.
