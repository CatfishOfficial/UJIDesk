/**
 * Every subject in src/kits: its window's name and the words that find it. Import-free, because the photo reader's server
 * code reads it too (through data/tools.ts). To add a kit: a line here, its
 * place in the backpack (data/shelves.ts), its loader (load.ts), its icon (ui/pixel-icons/kitIcons.ts), the way it's typed
 * (detect.ts), and its file.
 */
export type KitType =
  | 'inequality'
  | 'absValue'
  | 'exponents'
  | 'polynomials'
  | 'expModels'
  | 'complex'
  | 'functions'
  | 'logs'
  | 'transforms'
  | 'matrices'
  | 'unitCircle'
  | 'anyTriangle'
  | 'specialRight'
  | 'similar'
  | 'lawSines'
  | 'lawCosines'
  | 'triArea'
  | 'trigRatios'
  | 'sightings'
  | 'circles'
  | 'solids'
  | 'distance'
  | 'angles'
  | 'numbers'
  | 'percent'
  | 'spread'
  | 'counting'
  | 'probability'
  | 'distributions'
  | 'conics'
  | 'rational'
  | 'literal'
  | 'nonlinear'
  | 'vectors'
  | 'sigfigs'
  | 'electrostatics'
  | 'capacitors'
  | 'circuits'
  | 'rc'
  | 'magnetism'
  | 'induction'
  | 'waves'
  | 'sound'
  | 'optics'
  | 'interference'
  | 'heat'
  | 'thermo'
  | 'modern'
  | 'moles'
  | 'composition'
  | 'balance'
  | 'stoich'
  | 'gases'
  | 'solutions'
  | 'thermochem'
  | 'acids'
  | 'equilibrium'
  | 'punnett'
  | 'hardyWeinberg'
  | 'popGrowth'
  | 'dna'
  | 'dating'
  | 'limits'
  | 'derivatives'
  | 'integrals'
  | 'riemann'
  | 'motionCalc'
  | 'relatedRates'
  | 'optimization'
  | 'areaVolume'
  | 'diffEq'
  | 'confidence'
  | 'hypothesis'
  | 'chiSquare'
  | 'congruence'
  | 'triInequality'
  | 'quads'
  | 'variation'
  | 'radicalEq'
  | 'piecewise'
  | 'sinusoid'
  | 'trigEq'
  | 'polar'
  | 'wordProblems'
  | 'kinetics'
  | 'redox'
  | 'electrochem'
  | 'gibbs'
  | 'expansion'
  | 'nuclear'
  | 'microscope'
  | 'waterPotential'
  | 'dilution'
  | 'energyPyramid'
  | 'plates'
  | 'quakes'
  | 'weather'
  | 'sky'
  | 'maps'
  | 'relativity'
  | 'beer'
  | 'enzymes'
  | 'footprint'
  | 'sampling'
  | 'series';

export interface KitMeta {
  type: KitType;
  title: string;
  description: string;
  tip: string;
  /** What it's called in the terminal: the first is its command. */
  names: string[];
  keywords: string[];
  /** The math topic (data/mathTopics.ts) it's a mode of, if it shares a window. */
  topic?: string;
  size?: { w: number; h: number };
}

const kit = (type: KitType, title: string, description: string, tip: string, names: string, keywords: string, more: Partial<KitMeta> = {}): KitMeta => ({
  type,
  title,
  description,
  tip,
  names: names.split(' '),
  keywords: keywords.split(',').map((k) => k.trim()),
  ...more,
});

export const KITS: KitMeta[] = [
  // Algebra
  kit('inequality', 'Inequalities', 'Linear, compound and quadratic inequalities on a number line.', 'Divide by a negative and the sign flips out.', 'inequality ineq inequalities', 'inequality, inequalities, greater than, less than, compound inequality, number line, interval notation, sign chart', { topic: 'equations' }),
  kit('absValue', 'Absolute value', 'Absolute value equations and inequalities, split into their two cases.', 'Always looks on the positive side.', 'absvalue abs absolute', 'absolute value, modulus, bars, distance from zero, two cases', { topic: 'equations' }),
  kit('exponents', 'Exponents & radicals', 'Exponent rules, simplifying roots, adding radicals and clearing them from the bottom.', 'Small numbers up top doing all the heavy lifting.', 'exponents radicals surds', 'exponent, power, exponent rules, laws of exponents, radical, square root, cube root, simplify radicals, rationalize, denominator, surd, index laws, negative exponent, fraction exponent'),
  kit('polynomials', 'Polynomials', 'Simplify, add, multiply with the box method, divide, factor past x², and find every root.', 'Many terms, one happy family.', 'polynomials poly polynomial', 'polynomial, foil, box method, area model, long division, synthetic division, remainder, rational root theorem, zeros, roots, cubic, sum of cubes, difference of cubes, factor by grouping, expand, simplify, distribute, distributive property, open brackets, like terms, combine like terms'),
  kit('expModels', 'Exponential models', 'Growth and decay, compound interest, half-life and doubling time.', 'Starts slow. Then it really doesn’t.', 'growth interest halflife expmodels', 'exponential growth, exponential decay, compound interest, continuous compounding, half-life, doubling time, bank, savings, depreciation, percent growth, population, e'),
  kit('complex', 'Complex numbers', 'Arithmetic with i, powers, polar form and all the roots, drawn as arrows.', 'Imaginary, but still on the test.', 'complex imaginary', 'complex numbers, imaginary, i, conjugate, modulus, argument, polar form, argand, de moivre, roots of unity'),
  kit('functions', 'Functions', 'Put numbers in, put one inside another, find inverses and domains, and test whether it’s a function.', 'Something goes in. Something comes out. No refunds.', 'functions function inverse domain', 'function, f(x), evaluate, composition, compose, inverse function, domain, range, vertical line test, one-to-one, mapping'),
  kit('logs', 'Logarithms', 'Work out logs, expand and condense them, and solve for an x stuck in a power or a log.', 'Powers, but backwards.', 'logs log ln', 'logarithm, log, ln, natural log, change of base, exponential equation, log equation, expand, condense, log rules, log properties'),
  kit('transforms', 'Transformations', 'Slide, stretch and flip a graph with sliders, or move a shape on a grid.', 'Left is right and right is left, but only inside.', 'transform transforms', 'transformation, translate, translation, reflection, reflect, rotation, rotate, dilation, dilate, scale factor, shift, stretch, compress, parent function, vertex form'),
  kit('matrices', 'Matrices', 'Multiply, add, determinants, inverses, and systems of two or three equations.', 'Rows then columns. Always rows then columns.', 'matrix matrices det', 'matrix, matrices, determinant, inverse matrix, row reduction, gaussian elimination, augmented, three variables, 3x3 system, multiply matrices'),
  kit('unitCircle', 'Unit circle', 'Exact trig values, reference angles, radians, and every angle that fits.', 'Round and round it goes.', 'circle unitcircle radians', 'unit circle, radians, degrees, reference angle, exact value, sin, cos, tan, sec, csc, cot, quadrant, coterminal, trig equation'),
  // Geometry
  kit('anyTriangle', 'Any triangle', 'Three parts in, the rest out: the law of sines and the law of cosines.', 'No right angle needed.', 'anytriangle lawofsines lawofcosines', 'law of sines, law of cosines, sine rule, cosine rule, oblique triangle, sss, sas, asa, aas, ssa, ambiguous case, solve the triangle, triangle with x', { topic: 'triangleLaws' }),
  kit('lawSines', 'Law of sines', 'Sides and angles across from each other, even when two triangles fit.', 'Big sides face big angles.', 'lawsines sinerule', 'law of sines, sine rule, asa, aas, ssa, ambiguous case, oblique triangle, opposite angle', { topic: 'triangleLaws' }),
  kit('lawCosines', 'Law of cosines', 'The side across from an angle, or every angle from three sides.', 'Pythagoras, but it works everywhere.', 'lawcosines cosinerule', 'law of cosines, cosine rule, sas, sss, three sides, included angle, oblique triangle', { topic: 'triangleLaws' }),
  kit('triArea', 'Triangle area', 'Area with no height: ½ab sin C, Heron’s formula, and working back from the area.', 'Height not included. Height not needed.', 'triarea heron', 'triangle area, half ab sin c, heron, herons formula, area with sine, semiperimeter, area from three sides', { topic: 'triangleLaws' }),
  kit('trigRatios', 'Six trig ratios', 'sin, cos, tan, csc, sec and cot, exact, from two sides or from one ratio and a quadrant.', 'Three ratios, and the same three upside down.', 'ratios trigratios sixtrig', 'trig ratios, trigonometric ratios, csc, sec, cot, cosecant, secant, cotangent, reciprocal, quadrant, reference triangle, exact, find the other five', { topic: 'rightTrig' }),
  kit('sightings', 'Heights & bearings', 'Angles of elevation and depression, a height from two spots, and bearings on a trip.', 'How to measure a tree without climbing it.', 'elevation bearings sightings', 'angle of elevation, angle of depression, line of sight, height of a tree, tower, cliff, lighthouse, shadow, bearing, heading, navigation, two angles, indirect measurement, surveying', { topic: 'rightTrig' }),
  kit('specialRight', 'Special right triangles', '45-45-90 and 30-60-90, with exact answers.', 'Two triangles that skip trig class.', 'specialright 306090 454590', 'special right triangles, 45-45-90, 30-60-90, isosceles right triangle, half an equilateral, exact sides', { topic: 'rightTriangles' }),
  kit('similar', 'Similar triangles', 'The scale factor, missing sides, and what happens to area and volume.', 'Same shape, different size. Like a fun-size candy bar.', 'similar scalefactor', 'similar triangles, similarity, scale factor, proportional sides, area ratio, volume ratio, indirect measurement', { topic: 'similarity' }),
  kit('circles', 'Circles', 'Arcs, sectors, angles, chords and tangents, and the equation of a circle.', 'All curve, no corners.', 'circles sector arclength', 'circle, circumference, arc length, sector, central angle, inscribed angle, chord, secant, tangent, radius, diameter, equation of a circle, centre, center, standard form'),
  kit('solids', 'Volume & surface area', 'Boxes, cylinders, cones, pyramids and spheres you can turn, with missing sizes and joined solids.', 'How much fits in, how much wraps around.', 'volume solids surfacearea', 'volume, surface area, box, rectangular prism, cylinder, cone, pyramid, sphere, triangular prism, composite solid, hemisphere, slant height, 3d'),
  kit('distance', 'Distance & midpoint', 'How far apart two points are, the point halfway, and splitting a line in a ratio.', 'Pythagoras, on a grid.', 'distance midpoint', 'distance formula, midpoint, endpoint, partition, ratio, segment, coordinates, two points'),
  kit('angles', 'Angles', 'Parallel lines, complementary and supplementary pairs, and the angles of any polygon.', 'Either they match or they add up.', 'angles polygons parallel', 'angle, parallel lines, transversal, corresponding, alternate interior, alternate exterior, same-side interior, vertical angles, supplementary, complementary, polygon, interior angle, exterior angle, regular polygon, hexagon, octagon'),
  // Numbers, statistics and probability
  kit('numbers', 'Fractions & factors', 'Fractions with every step, GCF and LCM, prime factors, rounding, and binary and hex.', 'Pizza math, minus the pizza.', 'fractions fraction gcf lcm primes round binary hex', 'fraction, mixed number, improper fraction, simplify, reduce, lowest terms, common denominator, add fractions, divide fractions, decimal to fraction, greatest common factor, gcf, gcd, hcf, least common multiple, lcm, lcd, prime factorization, factor tree, factors, is it prime, rounding, round, nearest tenth, place value, binary, hexadecimal, hex, octal, base 2, base 16, number bases, convert to binary'),
  kit('percent', 'Ratios & percent', 'Percents, percent change, discounts and tax, proportions and unit rates.', '100% of the time, it works.', 'percent ratio proportion unitrate', 'percent, percentage, percent change, increase, decrease, discount, sale, tax, tip, markup, proportion, ratio, cross multiply, unit rate, better buy, per one'),
  kit('spread', 'Spread & box plots', 'Box plots, outliers, standard deviation, and the line of best fit.', 'The average doesn’t tell the whole story.', 'spread boxplot stdev iqr', 'standard deviation, variance, box plot, box and whisker, five number summary, quartile, iqr, interquartile range, outlier, spread, sample, population, best fit, trend line, regression, correlation, scatter plot, residual, least squares', { topic: 'data' }),
  kit('counting', 'Counting', 'Permutations, combinations, arranging letters, and the binomial theorem.', 'How many ways? This many ways.', 'counting permutations combinations binomialtheorem', 'permutation, combination, npr, ncr, choose, factorial, counting principle, arrangements, pascal’s triangle, binomial theorem, binomial expansion, order matters'),
  kit('probability', 'Probability', 'And, or, given: tables, trees and drawing from a bag.', 'Probably useful.', 'probability chance bayes', 'probability, chance, odds, independent, mutually exclusive, conditional probability, two-way table, venn diagram, tree diagram, bayes, without replacement, at least one, dice, cards, marbles'),
  kit('distributions', 'Distributions', 'The bell curve both ways, the binomial, and expected value.', 'For whom the bell curves.', 'normal binomial zscore expectedvalue', 'normal distribution, bell curve, z-score, percentile, normalcdf, invnorm, empirical rule, 68 95 99.7, binomial distribution, binompdf, binomcdf, expected value, random variable, fair game'),
  // More algebra 2
  kit('conics', 'Conics', 'Circles, ellipses, parabolas and hyperbolas: complete the square, find every part.', 'Four ways to slice a cone.', 'conics ellipse hyperbola foci', 'conic sections, ellipse, hyperbola, parabola, focus, foci, directrix, vertex, asymptotes, eccentricity, complete the square, standard form'),
  kit('rational', 'Rational expressions', 'Simplify, add and divide fractions with x in them, solve them, split them up, and find asymptotes.', 'Fractions, but with opinions.', 'rational asymptotes extraneous', 'rational expression, rational equation, algebraic fraction, common denominator, lcd, extraneous solution, asymptote, hole, slant asymptote, excluded values, simplify fraction, partial fractions, partial fraction decomposition', { topic: 'equations' }),
  kit('literal', 'Rearrange a formula', 'Get any letter of any formula on its own, one move at a time.', 'Alphabet soup, sorted.', 'rearrange literal makesubject', 'literal equation, rearrange, solve for a variable, make the subject, change the subject, isolate, formula, transpose', { topic: 'equations' }),
  kit('nonlinear', 'Curves meeting', 'Where a line crosses a parabola or circle, or two curves cross.', 'It takes two to intersect.', 'nonlinear curves', 'nonlinear system, quadratic system, line and parabola, line and circle, intersection, points of intersection, substitution, elimination', { topic: 'equations' }),
  // Physics
  kit('vectors', 'Vectors', 'Split an arrow into parts, add several tip to tail, find dot and cross products.', 'It has direction. Do you?', 'vectors vector components', 'vector, component, magnitude, direction, resultant, resolve, tip to tail, head to tail, dot product, cross product, displacement, bearing, unit vector'),
  kit('sigfigs', 'Units & sig figs', 'Convert any unit with the working, count and round significant figures, scientific notation.', 'The part everyone loses points on.', 'units convert sigfigs scinotation', 'unit conversion, convert, dimensional analysis, factor label, significant figures, sig figs, rounding, scientific notation, standard form, metric, prefix'),
  kit('electrostatics', 'Electric charges', 'Coulomb’s law, the field around charges, and two charges pulling at once.', 'Opposites attract. It’s the law.', 'charges coulomb electrostatics efield', 'electric charge, coulomb, coulomb’s law, electric field, electrostatic, force between charges, superposition, point charge, microcoulomb'),
  kit('capacitors', 'Voltage & capacitors', 'Voltage near a charge, parallel plates, stored energy, series and parallel.', 'Saves energy for later. Relatable.', 'capacitors capacitor potential', 'capacitor, capacitance, electric potential, voltage, parallel plate, dielectric, stored energy, farad, microfarad, series, parallel'),
  kit('circuits', 'Circuits', 'Ohm’s law, resistors you join up yourself, two batteries, and the cost of running things.', 'Go with the flow.', 'circuits ohm resistors kirchhoff', 'circuit, ohm’s law, voltage, current, resistance, power, resistor, series, parallel, kirchhoff, loop rule, junction rule, battery, electricity bill, kwh, kilowatt hour, watts, amps, equivalent resistance'),
  kit('rc', 'RC circuits', 'A capacitor filling up or emptying through a resistor, and how long it takes.', 'Patience, in ohms and farads.', 'rc timeconstant', 'rc circuit, time constant, charging, discharging, capacitor, tau, exponential'),
  kit('magnetism', 'Magnetism', 'Pushes on moving charges and wires, circling particles, and fields from wires and coils.', 'Always pushes sideways. Rude.', 'magnetism magnetic lorentz solenoid', 'magnetic field, magnetic force, lorentz force, qvb, bil, tesla, solenoid, right hand rule, cyclotron, radius, wire, coil, electromagnet, parallel wires'),
  kit('induction', 'Induction', 'Voltage from changing magnetism: coils, flux, sliding bars and transformers.', 'Change is good.', 'induction faraday flux transformer', 'electromagnetic induction, faraday’s law, lenz’s law, magnetic flux, emf, motional emf, generator, transformer, turns ratio, induced voltage, induced current, weber'),
  kit('waves', 'Waves', 'Speed, frequency and wavelength, waves on strings, and the notes strings and pipes can play.', 'Hello! Goodbye! Hello again!', 'waves wave harmonics', 'wave, wavelength, frequency, period, wave speed, standing wave, harmonic, fundamental, string, open pipe, closed pipe, resonance, node, tension'),
  kit('sound', 'Sound', 'The Doppler effect, loudness in decibels, and beats between two notes.', 'Eee-ooo, eee-ooo, ooo.', 'sound doppler decibels beats', 'sound, doppler effect, siren, decibel, loudness, intensity, beats, beat frequency, pitch, speed of sound'),
  kit('optics', 'Light rays', 'Snell’s law, trapped light, and ray diagrams for lenses and mirrors you can drag.', 'Bend it like Snell.', 'optics lens mirror snell refraction', 'refraction, snell’s law, index of refraction, critical angle, total internal reflection, lens, mirror, focal length, image distance, object distance, magnification, thin lens, ray diagram, converging, diverging, concave, convex'),
  kit('interference', 'Interference', 'Double slits, gratings, single slits and thin films, with the pattern on the screen.', 'Light plus light equals dark. Sometimes.', 'interference slits grating diffraction', 'interference, diffraction, double slit, young’s experiment, single slit, diffraction grating, thin film, soap bubble, fringe, path difference, bright fringe, dark fringe'),
  kit('heat', 'Heat', 'Warming, melting, boiling and mixing, with the whole heating curve from ice to steam.', 'A watched pot does boil. You just get bored.', 'heat calorimetry', 'heat, specific heat, calorimetry, latent heat, melting, boiling, heat of fusion, heat of vaporization, heating curve, thermal equilibrium, temperature change, q = mcΔt'),
  kit('thermo', 'Thermodynamics', 'The first law, work done by a gas, engines, entropy, and how fast molecules move.', 'You can’t win, you can’t break even, and you can’t quit.', 'thermo thermodynamics engine entropy', 'thermodynamics, first law, internal energy, work done by a gas, isothermal, isobaric, heat engine, efficiency, carnot, entropy, second law, kinetic theory, rms speed'),
  kit('modern', 'Quantum physics', 'Photons, the photoelectric effect, matter waves, and the hydrogen atom’s colors.', 'Everything is a bit wavy.', 'quantum photon photoelectric debroglie bohr', 'photon, planck, photoelectric effect, work function, threshold frequency, stopping voltage, de broglie, matter wave, wavelength, bohr model, hydrogen, energy level, spectrum, balmer, lyman'),
  kit('moles', 'Moles', 'Grams, moles, particles and liters of gas, molar mass, and density.', 'Not the furry kind.', 'moles molarmass density', 'mole, avogadro, molar mass, grams to moles, moles to grams, particles, molecules, atoms, stp, 22.4, formula mass, density, mass, volume'),
  kit('composition', 'Formulas & composition', 'Percent composition, empirical and molecular formulas, and hydrates.', 'You are 65% oxygen, by the way.', 'composition empirical hydrate', 'percent composition, empirical formula, molecular formula, hydrate, percent by mass, simplest formula, combustion analysis'),
  kit('balance', 'Balancing equations', 'Balances any reaction, shows how by hand, and writes net ionic equations.', 'Nothing gets left behind.', 'balance reaction', 'balance, balancing, chemical equation, coefficients, reaction type, synthesis, decomposition, combustion, single replacement, double replacement, conservation of mass, ionic equation, net ionic equation, spectator ions, precipitate, precipitation, solubility rules, activity series, predict the products'),
  kit('stoich', 'Stoichiometry', 'How much one thing makes of another, what runs out first, and percent yield.', 'A recipe with worse units.', 'stoichiometry stoich limiting yield', 'stoichiometry, mole ratio, mass to mass, limiting reactant, limiting reagent, excess, theoretical yield, actual yield, percent yield, reactant, product'),
  kit('gases', 'Gas laws', 'Ideal gas, Boyle, Charles and friends, mixtures, and which gas spreads faster.', 'Under pressure.', 'gases gaslaw boyle', 'gas laws, ideal gas, pv=nrt, boyle’s law, charles’s law, gay-lussac, combined gas law, dalton, partial pressure, graham, effusion, stp, pressure, volume'),
  kit('solutions', 'Solutions', 'Molarity, dilution, and how salt changes freezing and boiling.', 'Part of the solution. Literally.', 'solutions molarity dilution', 'molarity, concentration, dilution, m1v1, molality, solute, solvent, freezing point depression, boiling point elevation, colligative properties, van’t hoff'),
  kit('thermochem', 'Heat of reactions', 'ΔH from formation enthalpies, bond energies, Hess’s law or a cup of water.', 'Some reactions just need to vent.', 'enthalpy hess thermochemistry', 'enthalpy, δh, heat of reaction, heat of formation, hess’s law, bond energy, bond enthalpy, calorimetry, exothermic, endothermic, thermochemistry'),
  kit('acids', 'Acids & bases', 'pH and pOH, weak acids and bases, buffers, and titration curves.', 'All your base are belong to us.', 'ph acids buffer titration', 'ph, poh, acid, base, ka, kb, pka, weak acid, strong acid, buffer, henderson hasselbalch, titration, equivalence point, neutralization, hydronium, hydroxide'),
  kit('equilibrium', 'Equilibrium', 'K and Q, ICE tables, and which way a push shifts it.', 'Busy going nowhere.', 'equilibrium ice lechatelier', 'equilibrium, equilibrium constant, kc, kp, keq, reaction quotient, ice table, le chatelier, shift, reversible reaction'),
  kit('punnett', 'Punnett squares', 'Crosses with one to three genes, traits on the X, and blood types.', 'Family planning, with letters.', 'punnett cross genetics', 'punnett square, genetics, genotype, phenotype, monohybrid, dihybrid, cross, dominant, recessive, codominance, incomplete dominance, sex-linked, x-linked, carrier, hemophilia, color blindness, blood type, alleles, heredity, mendel'),
  kit('hardyWeinberg', 'Hardy–Weinberg', 'Allele and genotype frequencies, carriers, and whether a population fits.', 'p² + 2pq + q² = everybody.', 'hardyweinberg alleles', 'hardy weinberg, allele frequency, genotype frequency, carriers, p and q, population genetics, evolution, chi-square'),
  kit('dna', 'DNA to protein', 'Transcribe and translate a strand, see what a mutation does, and count base pairs.', 'The original source code.', 'dna codon translate', 'dna, rna, mrna, codon, amino acid, protein, transcription, translation, mutation, frameshift, missense, nonsense, silent, chargaff, base pairing, template strand, coding strand, genetic code'),
  kit('popGrowth', 'Population growth', 'Exponential and logistic growth, carrying capacity, and mark and recapture.', 'It starts with two rabbits.', 'population logistic', 'population growth, logistic growth, carrying capacity, exponential growth, dn/dt, per capita, birth rate, death rate, mark and recapture, lincoln index, ecology'),
  kit('energyPyramid', 'Energy pyramids', 'The 10% rule up a food chain, how efficient each step is, and what plants keep.', 'Why there aren’t many sharks.', 'pyramid foodchain trophic', 'energy pyramid, food chain, food web, trophic level, 10% rule, ten percent, biomass, producer, consumer, ecological efficiency, gpp, npp, primary productivity, respiration'),
  kit('microscope', 'Microscopes', 'Magnification, field of view, real sizes, and reading a scale bar.', 'Small world.', 'microscope magnification', 'microscope, magnification, field of view, eyepiece, ocular, objective, scale bar, actual size, micrometer, micron, cell size'),
  kit('waterPotential', 'Water potential', 'Solute and pressure potential, which way water moves, and the potato lab.', 'Ψ is said “sigh”.', 'waterpotential osmosis tonicity', 'water potential, osmosis, solute potential, pressure potential, turgor, hypotonic, hypertonic, isotonic, plasmolysis, icrt, bars, potato lab, tonicity'),
  kit('dilution', 'Dilutions & counts', 'Serial dilutions, colonies on a plate, and cells in a counting chamber.', 'One germ, two germs…', 'serial cfu hemocytometer', 'serial dilution, dilution factor, cfu, colony forming units, plate count, colonies, bacteria, hemocytometer, cell count, microbiology'),
  kit('dating', 'Radiometric dating', 'How old a rock or a bone is, from what’s left of a radioactive element.', 'It’s not that kind of dating.', 'dating carbondating radiocarbon', 'radiometric dating, carbon dating, radiocarbon, carbon-14, half-life, age of a rock, parent, daughter, potassium-argon, uranium-lead, fossils, geology'),
  kit('limits', 'Limits', 'What a function heads for: plugging in, factoring, conjugates, L’Hôpital, one side at a time, and infinity.', 'Getting very, very close and never arriving.', 'limits limit lim', 'limit, limits, lim, approaches, one-sided limit, left-hand limit, right-hand limit, l’hopital, lhopital, l’hospital, indeterminate, 0/0, infinity, continuity, hole, conjugate, end behavior'),
  kit('derivatives', 'Derivatives', 'Every rule with steps, tangent and normal lines, the limit definition, and implicit.', 'It’s all downhill from here. Or uphill.', 'derivative differentiate tangent implicit', 'derivative, differentiate, f prime, dy/dx, power rule, product rule, quotient rule, chain rule, tangent line, normal line, limit definition, first principles, implicit differentiation, slope of a curve, second derivative'),
  kit('integrals', 'Integrals', 'Antiderivatives with steps, areas, and the fundamental theorem.', 'Don’t forget the + C.', 'integral integrate antiderivative', 'integral, integrate, antiderivative, indefinite integral, definite integral, area under a curve, u-substitution, integration by parts, partial fractions, fundamental theorem of calculus, average value, initial condition'),
  kit('riemann', 'Riemann sums', 'Left, right, midpoint, trapezoid and Simpson, from a function or a table.', 'Slice, slice, slice.', 'riemann trapezoid simpson', 'riemann sum, left sum, right sum, midpoint sum, trapezoidal rule, simpson’s rule, approximate area, rectangles, numerical integration'),
  kit('motionCalc', 'Motion with calculus', 'Position, velocity and acceleration from each other, with a dot you can play.', 'Are we there yet? Integrate and see.', 'particle velocityfunction', 'particle motion, motion along a line, rectilinear motion, position function, velocity function, acceleration, speeding up, slowing down, displacement, total distance, at rest'),
  kit('relatedRates', 'Related rates', 'Ladders, tanks, balloons, shadows and cars: one rate from another.', 'The ladder always slips. Always.', 'relatedrates ladder', 'related rates, ladder problem, sliding ladder, cone tank, filling a tank, balloon, shadow, lamp post, two cars, how fast is it changing'),
  kit('optimization', 'Optimization', 'Highest and lowest points, the shape of a graph, and fence, box and can problems.', 'Finding the best of all possible boxes.', 'optimize optimization extrema', 'optimization, maximum, minimum, max, min, extrema, critical point, local maximum, absolute maximum, closed interval method, extreme value theorem, first derivative test, second derivative test, inflection point, concavity, increasing, decreasing, curve sketching, fence problem, open box, can'),
  kit('areaVolume', 'Area & volume', 'Area between curves, disks, washers, shells, slices and curve length, with a solid you spin.', 'Pottery class, but with integrals.', 'revolve washers shells curvelength', 'area between curves, volume of revolution, solid of revolution, disk method, washer method, shell method, cylindrical shells, cross sections, known cross section, arc length of a curve'),
  kit('diffEq', 'Differential equations', 'Separable equations, slope fields, Euler’s method, cooling and logistic growth.', 'It knows its slope. It just doesn’t know who it is.', 'diffeq slopefield euler cooling', 'differential equation, separable, separation of variables, slope field, direction field, euler’s method, newton’s law of cooling, logistic, initial value problem, particular solution, general solution'),
  // Statistics: from a sample to everyone
  kit('confidence', 'Confidence intervals', 'Estimate a proportion or mean with a margin of error, compare two groups, and plan a sample.', 'Give or take. Mostly take.', 'confidence margin samplesize', 'confidence interval, margin of error, standard error, critical value, t interval, z interval, proportion, sample size, poll, two sample, difference of means, difference of proportions, p-hat'),
  kit('hypothesis', 'Hypothesis tests', 'One and two sample z and t tests, with the p-value shaded and the conclusion in words.', 'Innocent until proven significant.', 'hypothesis ttest ztest pvalue', 'hypothesis test, significance test, null hypothesis, alternative hypothesis, p-value, t test, z test, two sample t test, significance level, alpha, reject, test statistic'),
  kit('chiSquare', 'Chi-square', 'Do your counts fit? Goodness of fit, genetics crosses and two-way tables.', 'Expected the unexpected.', 'chisquare chi', 'chi square, chi-square, χ², goodness of fit, test of independence, homogeneity, observed, expected, contingency table, genetics, mendel, 9:3:3:1, degrees of freedom, critical value'),
  // Wave 3: shapes, and how things vary
  kit('congruence', 'Congruent triangles', 'Tap what matches and see which rule proves it: SSS, SAS, ASA, AAS or HL.', 'Identical twins, with paperwork.', 'congruence congruent cpctc', 'congruent triangles, congruence, sss, sas, asa, aas, hl, hypotenuse leg, cpctc, corresponding parts, prove triangles, matching sides', { topic: 'similarity' }),
  kit('triInequality', 'Triangle inequality', 'Can three lengths close up? How long can the third side be? Which side is longest?', 'Some sides just can’t reach.', 'triinequality thirdside', 'triangle inequality, third side, possible triangle, range of third side, longest side, largest angle, order the sides, acute, obtuse', { topic: 'triangleBasics' }),
  kit('quads', 'Shapes on a grid', 'Name a quadrilateral or triangle from its corners. Drag them about, or type them.', 'Connect the dots, then judge them.', 'quads quadrilateral parallelogram', 'quadrilateral, coordinates, classify, square, rectangle, rhombus, parallelogram, trapezoid, kite, vertices, coordinate geometry, slopes, missing vertex, coordinate proof, shoelace, area from points'),
  kit('variation', 'Variation', 'Direct, inverse and joint variation: find k, then the missing number.', 'k is doing all the work here.', 'variation directvariation inversevariation', 'direct variation, inverse variation, joint variation, combined variation, varies directly, varies inversely, varies jointly, constant of variation, proportional, inversely proportional'),
  kit('radicalEq', 'Radical equations', 'Solve for an x stuck under a root, and catch the answers that don’t really work.', 'Trust no root. Check everything.', 'radicaleq', 'radical equation, square root equation, extraneous solution, cube root equation, rational exponent equation, isolate the radical, square both sides'),
  kit('piecewise', 'Piecewise functions', 'Find a value, graph the pieces, check they join up, and find the k that makes them.', 'Several functions in a trench coat.', 'piecewise', 'piecewise function, step function, continuity, continuous, jump, hole, open dot, closed dot, domain, find k'),
  kit('sinusoid', 'Sine waves', 'Read amplitude and period off an equation, build one from highs and lows, or ride a Ferris wheel.', 'What goes up comes down, on schedule.', 'sinusoid ferris amplitude', 'sinusoid, sine wave, cosine, amplitude, period, phase shift, midline, vertical shift, ferris wheel, tides, daylight, temperature model, sinusoidal model, frequency, periodic'),
  kit('trigEq', 'Trig equations & identities', 'Solve trig equations, test identities, and use the double, half and sum formulas.', 'It’s sin² + cos² all the way down.', 'trigeq identity identities', 'trig equation, trigonometric equation, identity, identities, verify, prove, double angle, half angle, sum formula, difference formula, pythagorean identity, general solution, sin 2x, cos 2x, sec, csc, cot'),
  kit('polar', 'Polar & parametric', 'Turn points and curves between x, y and r, θ, see what a polar equation draws, and get rid of the t.', 'Bears not included.', 'polar parametric', 'polar coordinates, polar form, polar curve, rose, cardioid, limaçon, spiral, lemniscate, parametric equations, eliminate the parameter, r and theta'),
  kit('wordProblems', 'Word problems', 'Two trains, two salt waters, two painters: turn the story into an equation and solve it.', 'A train leaves the station…', 'wordproblems trains mixture coins ages', 'word problem, story problem, distance rate time, travel, trains, catch up, round trip, upstream, downstream, mixture, percent solution, work rate, working together, coins, tickets, consecutive integers, ages, sum of two numbers, sum and product, length and width of a rectangle'),
  kit('kinetics', 'Reaction rates', 'Rate laws from experiments, how much is left over time, which order it is, and what temperature does.', 'Some reactions just need a minute.', 'kinetics ratelaw arrhenius', 'kinetics, rate law, reaction order, rate constant, integrated rate law, half-life, first order, second order, zero order, activation energy, arrhenius'),
  kit('redox', 'Redox', 'Oxidation numbers, who gets oxidized, and balancing by half-reactions in acid or base.', 'OIL RIG. That’s the whole joke.', 'redox oxidation', 'redox, oxidation number, oxidation state, reduction, oxidizing agent, reducing agent, half-reaction, balance in acid, balance in base'),
  kit('electrochem', 'Batteries & plating', 'The voltage of a cell, the Nernst equation, and how many grams a current makes.', 'Has potential.', 'electrochem battery nernst plating', 'electrochemistry, cell potential, galvanic cell, voltaic cell, electrolytic cell, anode, cathode, standard reduction potential, nernst equation, faraday’s law, electroplating, electrolysis'),
  kit('gibbs', 'Free energy', 'ΔG = ΔH − TΔS, when a reaction runs by itself, ΔG from tables, and ΔG° ↔ K.', 'Is it even worth it?', 'gibbs freeenergy', 'gibbs free energy, spontaneous, spontaneity, entropy, enthalpy, delta g, delta s, thermodynamics, equilibrium constant'),
  kit('expansion', 'Heat & materials', 'How much things grow when they warm up, heat getting through walls, and what glowing gives off.', 'Why bridges have gaps.', 'expansion conduction radiation', 'thermal expansion, linear expansion, volume expansion, coefficient, thermal conductivity, conduction, insulation, radiation, stefan-boltzmann, blackbody, wien’s law, heat loss'),
  kit('nuclear', 'Nuclear energy', 'E = mc², what holds a nucleus together, and the energy from fission, fusion and decay.', 'Tiny atom, big attitude.', 'nuclear fission fusion emc2', 'nuclear energy, e=mc2, mass energy, binding energy, mass defect, fission, fusion, q value, amu, mev, isotope'),
  kit('plates', 'Plate motion', 'How fast plates move, from ridges, rocks and chains of islands.', 'About as fast as your fingernails.', 'plates tectonics', 'plate tectonics, plate motion, spreading ridge, sea floor spreading, hot spot, hawaii, cm per year, rate, continental drift, geology'),
  kit('quakes', 'Earthquakes', 'How far, where and how strong, from P and S waves.', 'Shaky evidence.', 'quake earthquake epicenter', 'earthquake, epicenter, s-p time, p wave, s wave, seismic, seismograph, richter, magnitude, moment magnitude, seismogram, triangulate'),
  kit('weather', 'Weather', 'Humidity, dew point, where clouds start, wind chill and heat index.', 'It’s not the heat, it’s the humidity.', 'weather humidity dewpoint windchill', 'relative humidity, dew point, psychrometer, wet bulb, lapse rate, rain shadow, cloud base, wind chill, heat index, feels like, orographic, climate'),
  kit('maps', 'Maps', 'Map scale, how steep the land is, and reading contour lines.', 'Never fold it back the same way.', 'mapscale contour topo', 'map scale, topographic map, contour lines, contour interval, gradient, elevation, relief, 1:24000, distance on a map'),
  kit('sky', 'Stars & orbits', 'Kepler’s laws, brightness, light-years and scale models.', 'Mostly nothing, beautifully arranged.', 'astronomy stars lightyears', 'astronomy, space, kepler, orbit, period, au, light-year, parsec, parallax, luminosity, brightness, inverse square, scale model, solar system, planets, stars'),
  // The extras
  kit('sampling', 'Sampling', 'What thousands of samples would say, and coins and dice you can really throw.', 'Flip a coin a thousand times. No sore thumb.', 'sampling simulate coinflip diceroll', 'sampling distribution, central limit theorem, clt, standard error, sample proportion, sample mean, simulation, coin toss, coin flip, dice, roll, expected number'),
  kit('series', 'Series & Taylor', 'Convergence tests, Taylor polynomials, and where a power series works.', 'Add forever. Finish early.', 'series taylor converge maclaurin', 'infinite series, convergence, divergence, ratio test, p-series, alternating series, integral test, comparison test, taylor polynomial, maclaurin series, power series, radius of convergence, interval of convergence, bc calculus'),
  kit('relativity', 'Special relativity', 'Slow clocks, short ships, adding speeds, and energy near the speed of light.', 'Time flies. Slower, if you fly too.', 'relativity timedilation', 'special relativity, time dilation, length contraction, lorentz factor, gamma, speed of light, velocity addition, relativistic energy, einstein, twin paradox'),
  kit('beer', 'Light & concentration', 'Beer’s law, transmittance, and reading an unknown off a calibration line.', 'Not that kind of beer.', 'beerslaw absorbance spectro', 'beer’s law, beer-lambert, absorbance, transmittance, molar absorptivity, spectrophotometer, calibration curve, standards, cuvette, colorimetry'),
  kit('enzymes', 'Enzymes', 'Reaction rate from lab data, Vmax and Km, and what warming does.', 'Tiny workers with a dress code.', 'enzyme michaelis q10', 'enzyme, rate of reaction, initial rate, michaelis-menten, vmax, km, substrate, q10, temperature coefficient, catalase lab'),
  kit('footprint', 'Environmental math', 'What electricity and driving cost the planet, growing populations, and percent change.', 'Turn off the light when you leave.', 'footprint kwh carbon', 'environmental science, apes, kwh, kilowatt hour, electricity cost, carbon footprint, co2 emissions, mpg, rule of 70, doubling time, birth rate, death rate, growth rate, percent change'),
];

const TYPES = new Set<string>(KITS.map((k) => k.type));
export const isKitType = (t: string): t is KitType => TYPES.has(t);
