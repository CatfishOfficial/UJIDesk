# UJI solver catalog

Every solver and tool UJI Desk could have, covering what US high schoolers meet in math, physics,
chemistry, biology and earth science. **Everything on this list was built by 2026-12-30.**
New ideas go in the table they belong to, marked 💡; when a tool ships, change its status.

**Status:** ✅ exists · 💡 idea, not built. Most of these are kits (`src/kits`, HOW-UJI-WORKS §34);
some share a window, like the binomial theorem in Counting or the three kinds of slopes in Lines.

**Links** (the chain button in a window's title bar) say what a tool can share its work with. This column was the plan; what each one really
sends is in `src/links`:
- **Graph:** a curve, or values over time, drawn live.
- **Calc:** values to drop into the calculator.
- **Formula:** givens and results, both ways.
- **Sim:** the Simulation window (parameters in, measurements out).
- **Solver ↔ solver:** a result from one fills a box in another.

**Sources** (checked 2026-12-29):
- College Board course outlines:
  - AP Physics 1 has 8 units since fall 2024, with Fluids moved in from AP Physics 2.
  - AP Physics 2 has units 9 to 15: thermodynamics, electric force, field and potential, circuits, magnetism, geometric optics, waves and physical optics, modern physics.
  - AP Chemistry has 9 units.
  - Also the AP Precalculus, Calculus AB/BC, Statistics, Biology and Environmental Science outlines.
- NGSS high school standards: HS-PS1 to PS4 (physical science), HS-LS (life science), HS-ESS (earth and space).
- Common Core high school math: Number & Quantity, Algebra, Functions, Geometry, Statistics & Probability, with modeling throughout.

---

## Physics: mechanics (AP Physics 1, regular physics)

| Tool | Takes → finds | Visual / simulation | Links | Status |
|---|---|---|---|---|
| **Kinematics** | Constant acceleration (suvat), free fall, projectile, river crossing | Animated path, draggable launch arrow, river vectors | Graph (x, y, v over time), Sim, Calc, Formula | ✅ (✅: animation, graphs over time) |
| **Forces**: net force | Forces at angles → components, net force, acceleration | Free-body diagram you can drag, vector sum | Graph, Kinematics (a), Calc | ✅ |
| **Forces**: incline | Mass, angle, μ → normal force, friction, acceleration, whether it slides | Block on a ramp that slides, force arrows | Graph, Sim (ramp), Kinematics | ✅ |
| **Forces**: connected masses | Atwood machine, block on a table pulled by a hanging mass → a, T | Pulley animation | Graph, Calc | ✅ |
| **Forces**: elevator | Mass, acceleration → apparent weight | Scale reading changes as the elevator moves | Calc | ✅ |
| **Energy**: KE & PE | Mass, speed, height, spring stretch → energies | Energy bar chart | Calc, Formula | ✅ |
| **Energy**: work & power | Force, distance, angle, time → work, power | Force and distance arrows | Calc | ✅ |
| **Energy**: conservation | Height, speed, friction loss → speed or height at another point | Coaster or ramp with moving bar chart | Graph (KE, PE, total over time), Sim | ✅ |
| **Momentum**: impulse | F, Δt, Δv → impulse, average force | Force-time area | Graph | ✅ |
| **Momentum**: 1D collisions | Masses, velocities, elastic, inelastic or sticky → final velocities, KE lost | Collision animation | Graph (positions over time), Sim | ✅ |
| **Momentum**: 2D collisions & explosions | Masses, angles → final speeds and directions | Vector diagram before and after | Calc | ✅ |
| **Momentum**: centre of mass | Masses and positions → CM | Balance point on a rod or a plane | Calc | ✅ |
| **Circular & gravity**: centripetal | m, v, r, period → a꜀, F꜀, rpm | Spinning object with velocity and force arrows | Graph, Calc | ✅ |
| **Circular & gravity**: banked curve & loop | Angle, radius, μ → design speed; minimum speed at the top of a loop | Car on a bank, loop-the-loop | Calc | ✅ |
| **Circular & gravity**: gravitation & orbits | Masses, distance → force, g at altitude, orbital speed and period, Kepler's third law | Orbit animation drawn to scale | Graph, Calc | ✅ |
| **Rotation**: torque & equilibrium | Forces, lever arms, angles → torque, a balancing mass or position | Seesaw or beam with draggable masses | Calc | ✅ |
| **Rotation**: moment of inertia | Shape, mass, size → I (rod, disk, ring, sphere, parallel axis) | Shape picture | Calc | ✅ |
| **Rotation**: rotational kinematics | ω, α, θ, t (suvat in rotation) | Spinning wheel | Graph | ✅ |
| **Rotation**: rolling & angular momentum | Rolling down a ramp, L = Iω, spinning skater | Race of shapes down a ramp | Graph, Sim | ✅ |
| **Oscillations**: spring-mass | k, m, amplitude → period, frequency, energy, x(t), v(t), a(t) | Bouncing spring | Graph (x, v, a at once), Sim | ✅ |
| **Oscillations**: pendulum | L, g, amplitude → period, speed at the bottom | Swinging pendulum | Graph, Sim | ✅ |
| **Fluids**: density & pressure | ρ, depth, P₀ → pressure, gauge pressure; hydraulic lift | Tank with a depth gauge | Calc | ✅ |
| **Fluids**: buoyancy | Object and fluid density, volume → floats or sinks, fraction submerged, apparent weight | Object settling in water | Calc | ✅ |
| **Fluids**: flow | Continuity (A₁v₁ = A₂v₂), Bernoulli | Pipe narrowing, with streamlines | Calc | ✅ |
| **Simulation** window | Scenes: projectile, ramp, spring and pendulum. Measure anything, record channels | The sim itself: drag, play, slow motion, ruler, stopwatch | Graph, every mechanics solver | ✅ |

## Physics: the rest (AP Physics 2, regular physics)

| Tool | Takes → finds | Visual / simulation | Links | Status |
|---|---|---|---|---|
| **Vectors** | Add, subtract, resolve; magnitude and direction; unit vectors | Tip-to-tail drawing you can drag | Graph, Forces | ✅ |
| **Units & sig figs** | Dimensional analysis, prefixes, sig figs, scientific notation | Conversion chain | Calc, Formula | ✅ |
| **Electrostatics** | Coulomb's law, field from point charges, superposition | Field lines and arrows, draggable charges | Calc | ✅ |
| **Electric potential & capacitors** | V, U, Q = CV, parallel-plate C, energy | Plates and field | Calc | ✅ |
| **DC circuits** | Ohm's law, series and parallel builder, Kirchhoff's loop and junction rules, power | Circuit you build, with flowing current | Graph, Calc | ✅ |
| **RC circuits** | Charge and discharge, time constant | Capacitor filling up | Graph (V and I over time) | ✅ |
| **Magnetism** | F = qvB, F = BIL, field of a wire or solenoid, right-hand rules | Charge circling in a field | Calc | ✅ |
| **Induction** | Faraday, Lenz, motional EMF, transformers | Magnet through a coil | Graph | ✅ |
| **Waves** | v = fλ, period, wave on a string, standing waves (strings and pipes), harmonics | Moving wave, standing-wave nodes | Graph | ✅ |
| **Sound** | Doppler, decibels and intensity, beats, resonance | Wavefronts squashing in front of a source | Graph | ✅ |
| **Interference** | Double slit, diffraction grating, thin film | Fringe pattern | Graph | ✅ |
| **Geometric optics** | Reflection, Snell's law, critical angle, mirror and lens equation, magnification | Ray diagram with a draggable object | Calc | ✅ |
| **Thermal energy** | Q = mcΔT, phase changes (latent heat), calorimetry mixes | Heating curve | Graph | ✅ |
| **Gases & thermodynamics** | PV = nRT, kinetic theory, PV work, the first law, heat engine efficiency, entropy | PV diagram | Graph | ✅ |
| **Thermal expansion & conduction** | ΔL = αLΔT, conduction rate | Bar growing | Calc | ✅ |
| **Modern physics** | Photon energy, photoelectric effect, de Broglie, Bohr energy levels and spectra | Energy-level ladder, spectrum lines | Calc | ✅ |
| **Nuclear** | E = mc², binding energy, fission and fusion energy | Nucleus diagram | Decay, Calc | ✅ |
| **Special relativity** (enrichment) | Time dilation, length contraction | Moving clocks | Calc | ✅ |

## Math: Algebra 1

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| Solve for x (linear) | One-variable linear equations | Balance scale | Graph | ✅ |
| Standard → slope-intercept, slope from two points, point-slope | Lines | Live plot | Graph | ✅ |
| Systems (2×2) | Elimination and substitution | Lines crossing | Graph | ✅ |
| Quadratic formula, factoring | Quadratics | Parabola | Graph | ✅ |
| Sequences & series | Arithmetic and geometric | Term strip | Graph | ✅ |
| **Inequalities** | Linear and compound inequalities, flipping the sign | Number line with open or closed dots | Graph (shaded) | ✅ |
| **Absolute value** | Equations and inequalities | Number line, V-graph | Graph | ✅ |
| **Number bases** | Binary, octal, decimal, hex, both ways (a tab in Fractions & factors) | Digits under their places | Calc | ✅ |
| **Exponents & radicals** | Simplify with exponent rules, simplify radicals, rationalize | Rule cards | Calc | ✅ |
| **Polynomials** | Add, subtract, multiply (box method), long and synthetic division | Area model / box | Graph | ✅ |
| **Literal equations** | Rearrange any formula for a letter | Steps | Formula | ✅ |
| **Ratios & percent** | Proportions, percent change, markup and discount, unit rates | Double number line | Calc | ✅ |
| **Variation** | Direct, inverse and joint variation → k and the missing value | Graph of the relationship | Graph | ✅ |
| **Exponential models** | Growth and decay, compound and continuous interest, half-life, doubling time | Curve with marked points | Graph (over time) | ✅ |
| **Functions** | Evaluate f(x), domain and range, is it a function? | Mapping, vertical line test | Graph | ✅ |
| **Fractions & factors** | Add, subtract, multiply and divide fractions and mixed numbers; GCF, LCM and prime factors; rounding | Fraction bars, factor tree, number line | Calc | ✅ |
| **Word problem setups** | Rate, mixture and work problems → an equation, then solved | Table set-up | Solve for x, Systems | ✅ |

## Math: Algebra 2 & Precalculus

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| **Logarithms** | Properties, change of base, exponential and log equations | Curve and its inverse | Graph, Calc | ✅ |
| **Rational expressions & equations** | Simplify, add, solve, extraneous roots, partial fractions | Asymptotes and holes | Graph | ✅ |
| **Radical equations** | Solve, check for extraneous roots | Curves meeting | Graph | ✅ |
| **Complex numbers** | Arithmetic, conjugates, modulus, polar form | Argand plane | Calc | ✅ |
| **Polynomial roots** | Rational root theorem, synthetic division, all roots | Graph with roots | Graph, Factoring | ✅ |
| **Transformations of functions** | Parent function plus shifts, stretches and flips | Before and after, with sliders | Graph | ✅ |
| **Inverses & composition** | f⁻¹, f(g(x)), domain | Reflection in y = x | Graph | ✅ |
| **Piecewise functions** | Evaluate, graph, continuity | Pieces with open and closed dots | Graph | ✅ |
| **Systems: 3×3 & nonlinear** | Three equations, a line with a parabola | Planes / curves meeting | Graph, Matrices | ✅ |
| **Matrices** | Add, multiply, determinant, inverse, solving AX = B | Grid with each step lit up | Systems | ✅ |
| **Conics** | Complete the square → standard form, centre, foci, vertices | Conic with its parts labelled | Graph | ✅ |
| **Binomial theorem** | Expand (a + b)ⁿ, a given term | Pascal's triangle | — | ✅ |
| **Unit circle** | Exact trig values, reference angles, radians ↔ degrees | Interactive unit circle | Graph, Trig | ✅ |
| **Trig equations & identities** | Solve on an interval, verify identities | Graph crossings | Graph | ✅ |
| **Law of sines & cosines** | Any triangle (SSA ambiguous case too), or each law on its own; parts can have x in them | Triangle to type on, drawn to scale | Trig | ✅ |
| **Triangle area** | ½ab sin C, Heron, and a side or angle from the area | Triangle to type on | Trig | ✅ |
| **Six trig ratios** | All six, exact, from two sides or one ratio and a quadrant | Triangle in its quadrant | Unit circle | ✅ |
| **Heights & bearings** | Elevation and depression, a height from two spots, two-leg trips | Scenes to type on, a map | Vectors | ✅ |
| **Polar & parametric** | Convert, graph, eliminate the parameter | Polar grid | Graph | ✅ |
| **Vectors (math)** | Magnitude, direction, dot product, angle between | Arrows | Graph, Vectors | ✅ |
| **Sinusoid modeling** | Amplitude, period, phase, midline from a description or data | Curve with its parts marked | Graph | ✅ |

## Math: Geometry

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| Pythagorean theorem, area & perimeter, right-triangle trig, midsegments, isosceles, triangle angles, centroids | (exists) | Type on the figure | Graph, Calc | ✅ |
| **Distance & midpoint** | Two points → distance, midpoint, slope | Points on a grid | Graph | ✅ |
| **Circles** | Arc length, sector area, inscribed and central angles, chords, secants and tangents | Circle with the parts you type on | Calc | ✅ |
| **Circle equations** | Centre and radius ↔ equation, completing the square | Circle on a grid | Graph, Conics | ✅ |
| **Volume & surface area** | Prisms, cylinders, cones, pyramids, spheres, composite shapes | 3D shape you can turn | Calc | ✅ |
| **Similar triangles** | Scale factor, missing sides, area and volume ratios | Two triangles | Calc | ✅ |
| **Congruence** | SSS, SAS, ASA, AAS, HL: which applies? | Marked triangles | — | ✅ |
| **Transformations** | Translate, reflect, rotate, dilate on a grid; rules | Before and after on a grid | Graph | ✅ |
| **Polygon angles** | Interior and exterior angle sums, regular polygons | Polygon | — | ✅ |
| **Quadrilaterals by coordinates** | Classify (square, rhombus…) with slopes and lengths | Shape on a grid | Graph | ✅ |
| **Special right triangles** | 45-45-90 and 30-60-90 | Triangle with exact sides | Trig | ✅ |
| **Parallel lines & transversals** | Angle pairs, solve for x | Two lines cut by a transversal | Solve for x | ✅ |
| **Triangle inequality** | Can these sides make a triangle? Range for the third side | Sides that do or don't close | — | ✅ |

## Math: Statistics & probability

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| Mean/median/mode | (exists) | Dot plot | Graph | ✅ |
| **Probability** | Simple, compound (and/or), conditional, independence, two-way tables | Tree diagram, Venn diagram | Calc | ✅ |
| **Counting** | Permutations, combinations, the counting principle | Slots | Calc | ✅ |
| **Spread & box plots** | Standard deviation, IQR, five-number summary, outliers | Box plot | Graph | ✅ |
| **Normal distribution** | z-scores, area between, percentiles, inverse normal | Shaded bell curve | Graph | ✅ |
| **Binomial distribution** | P(X = k), at least / at most, mean and SD | Bar chart | Graph | ✅ |
| **Expected value** | Games, insurance, fair price | Table | Calc | ✅ |
| **Regression** | Fitting is in the graph; this explains r, r² and residuals | Scatter with fit | Data | ✅ (Spread, Best-fit line; curves in Graph) |
| **Confidence intervals** | Proportion and mean, margin of error, sample size | Interval on a number line | Calc | ✅ |
| **Hypothesis tests** | One- and two-sample z and t, p-values, conclusion in words | Shaded tail | Graph | ✅ |
| **Chi-square** | Goodness of fit, independence | Observed vs expected bars | Biology | ✅ |
| **Simulation & sampling** | Coin and dice runs, sampling distributions | Live histogram | Graph | ✅ |

## Math: Calculus (AP Calculus AB/BC)

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| Limits, derivatives and integrals on the graph | (exists in Graph) | Graph | — | ✅ |
| **Limits** | At a point, from one side, and at infinity: plugging in, factoring, conjugates, L'Hôpital | Curve closing in on the point | Graph | ✅ |
| **Derivatives with steps** | Power, product, quotient and chain rules; trig, exponential and log | Tangent line sliding along the curve | Graph | ✅ |
| **Tangent & normal lines** | Equation at a point | Line touching the curve | Graph | ✅ |
| **Related rates** | Ladders, cones, shadows | Animated set-up | Calc | ✅ |
| **Optimization** | Max and min word problems, the closed interval method | Curve with the best point | Graph | ✅ |
| **Implicit differentiation** | dy/dx for an implicit curve | Curve with a tangent | Graph | ✅ |
| **Antiderivatives** | Basic rules, u-substitution, initial conditions | Family of curves | Graph | ✅ |
| **Riemann sums** | Left, right, midpoint, trapezoid | Rectangles that refine | Graph | ✅ |
| **Area & volume** | Area between curves, disks, washers and shells | Shaded region, solid you can spin | Graph | ✅ |
| **Differential equations** | Separable equations, slope fields, exponential and logistic growth | Slope field | Graph | ✅ |
| **Motion along a line** | Position, velocity and acceleration from functions | Moving dot plus graphs | Kinematics, Graph | ✅ |
| **Series** (BC) | Convergence tests, Taylor polynomials | Partial sums approaching | Graph | ✅ |

## Chemistry (regular chemistry, AP Chemistry)

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| Periodic table, atom model, bonding, nuclear decay, electron configuration | (exists) | — | — | ✅ |
| **Dimensional analysis & density** | Unit chains, sig figs, density | Conversion chain | Calc | ✅ |
| **Moles** | Grams ↔ moles ↔ particles ↔ litres at STP | Mole map | Periodic table, Calc | ✅ |
| **Composition & formulas** | Percent composition, empirical and molecular formula, hydrates | Pie chart | Bonding | ✅ |
| **Balancing equations** | Balance any equation; reaction type | Atom counts on both sides | Stoichiometry | ✅ |
| **Net ionic equations** | Predict the products, solubility rules, complete and net ionic equations, spectators, activity series (a tab in Balancing equations) | Every ion before and after, spectators crossed out | Balancing, Stoichiometry | ✅ |
| **Stoichiometry** | Mass to mass, limiting reagent, theoretical and percent yield | Before and after particle view | Balancing, Calc | ✅ |
| **Gas laws** | Boyle, Charles, Gay-Lussac, combined, ideal, Dalton, Graham | Piston and particles | Graph | ✅ |
| **Solutions** | Molarity, dilution (M₁V₁ = M₂V₂), molality, colligative properties | Beakers | Calc | ✅ |
| **Thermochemistry** | Calorimetry, Hess's law, bond energies, ΔH of formation | Energy diagram | Thermal energy | ✅ |
| **Kinetics** | Rate laws from data, orders, integrated rate laws, half-life | Concentration over time | Graph | ✅ |
| **Equilibrium** | K expressions, ICE tables, Q vs K, Le Chatelier | ICE table, shifting balance | Graph | ✅ |
| **Acids & bases** | pH, pOH, [H⁺], Ka and Kb, buffers (Henderson–Hasselbalch), titration curves | pH scale, titration curve | Graph | ✅ |
| **Electrochemistry** | Cell potential, galvanic and electrolytic cells, Faraday's law, ΔG = −nFE | Cell diagram | Calc | ✅ |
| **Redox** | Oxidation numbers, half-reactions, balancing | Electrons moving | Balancing | ✅ |
| **Thermodynamics** | ΔG = ΔH − TΔS, spontaneity | Sign chart | Calc | ✅ |
| **Spectroscopy & light** | Beer's law, E = hf for electron transitions | Spectrum | Modern physics | ✅ |

## Biology (biology, AP Biology)

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| **Punnett squares** | Mono- and dihybrid crosses, sex-linked traits, ratios | The square, coloured by trait | Probability | ✅ |
| **Hardy–Weinberg** | p, q, genotype frequencies, carriers | Population bars | Calc | ✅ |
| **Population growth** | Exponential and logistic, carrying capacity, doubling time | Growth curve | Graph (over time) | ✅ |
| **Chi-square (bio)** | Expected vs observed for crosses, p-value table | Bars | Chi-square | ✅ |
| **DNA → protein** | Complement, transcription, translation with the codon table, mutations | Strand with codons | — | ✅ |
| **Microscope & cell size** | Magnification, field of view, actual size, scale bars | Scale bar | Calc | ✅ |
| **Energy pyramid** | The 10% rule, biomass at each level | Pyramid | Calc | ✅ |
| **Water potential** | Ψ = Ψs + Ψp, solute potential | Cell in solutions | Calc | ✅ |
| **Dilution series** | Serial dilution factors, colony counts | Test tubes | Solutions | ✅ |
| **Enzyme & rate data** | Rate from data, Q10 | Rate curve | Graph | ✅ |

## Earth & space (earth science, AP Environmental Science)

| Tool | Takes → finds | Visual | Links | Status |
|---|---|---|---|---|
| **Radiometric dating** | Half-lives, the age of a sample | Decay curve | Decay, Exponential models | ✅ |
| **Plate motion** | Rate from distance and age, how far in a given time | Spreading ridge | Calc | ✅ |
| **Earthquakes** | Epicentre from S−P times (three stations), magnitude comparisons | Circles meeting on a map | Calc | ✅ |
| **Weather** | Relative humidity, dew point, lapse rates | Air parcel rising | Calc | ✅ |
| **Astronomy** | Kepler's laws, luminosity and the inverse-square law, scale models, light-years | Orbit, scale strip | Circular & gravity | ✅ |
| **Maps** | Topographic gradient, map scale | Contour lines | Calc | ✅ |
| **Environmental math** | Population and energy use, carbon footprint, half-life of pollutants | Bars and curves | Graph | ✅ |

---

**Every new tool:**
- is a kit (HOW-UJI-WORKS §34), or built on the compact `ProblemShell` (§8, §30);
- is checked against answers worked out by hand or taken from a textbook or table;
- publishes its quantities and series so it can link;
- gets a picture, and something to play with when that helps;
- is recognised when its problem is typed or photographed.
