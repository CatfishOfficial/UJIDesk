/**
 * Khan Academy pages for each topic, for "learn more" and extra practice in
 * Lesson mode. Each URL was found through a search of khanacademy.org; Khan
 * moves pages now and then, so if one stops working, replace it here.
 */
export interface KhanLink {
  title: string;
  url: string;
  kind: 'video' | 'article' | 'practice' | 'unit';
}

const K = (kind: KhanLink['kind'], title: string, url: string): KhanLink => ({ kind, title, url });

export const KHAN = {
  kinematics: [
    K('article', 'The kinematic equations', 'https://www.khanacademy.org/science/physics/one-dimensional-motion/kinematic-formulas/a/what-are-the-kinematic-formulas'),
    K('article', 'Motion with constant acceleration review', 'https://en.khanacademy.org/science/ap-physics-1/ap-one-dimensional-motion/motion-with-constant-acceleration/a/1d-kinematics-review-article'),
  ],
  freeFall: [
    K('article', 'Free fall', 'https://en.khanacademy.org/science/ap-college-physics-1/xf557a762645cccc5:kinematics/xf557a762645cccc5:mathematical-models-of-motion/a/free-fall'),
    K('article', 'The kinematic equations', 'https://www.khanacademy.org/science/physics/one-dimensional-motion/kinematic-formulas/a/what-are-the-kinematic-formulas'),
  ],
  projectile: [
    K('article', 'Projectile motion', 'https://en.khanacademy.org/science/ap-physics-1/two-dimensional-motion/two-dimensional-projectile-mot/a/what-is-2d-projectile-motion'),
    K('practice', 'Projectile motion', 'https://www.khanacademy.org/science/ap-college-physics-1/xf557a762645cccc5:kinematics/xf557a762645cccc5:motion-in-2d/e/2d-projectile-motion-concepts-quiz'),
  ],
  forces: [
    K('article', "What is Newton's second law?", 'https://www.khanacademy.org/science/physics/forces-newtons-laws/newtons-laws-of-motion/a/what-is-newtons-second-law'),
    K('unit', 'Forces and Newton’s laws', 'https://www.khanacademy.org/science/physics/forces-newtons-laws'),
  ],
  inclines: [
    K('article', 'What are inclines?', 'https://www.khanacademy.org/science/physics/forces-newtons-laws/inclined-planes-friction/a/what-are-inclines'),
    K('article', 'What is friction?', 'https://www.khanacademy.org/science/physics/forces-newtons-laws/inclined-planes-friction/a/what-is-friction'),
  ],
  energy: [
    K('article', 'What is kinetic energy?', 'https://www.khanacademy.org/science/physics/work-and-energy/work-and-energy-tutorial/a/what-is-kinetic-energy'),
    K('article', 'What is gravitational potential energy?', 'https://www.khanacademy.org/science/physics/work-and-energy/work-and-energy-tutorial/a/what-is-gravitational-potential-energy'),
    K('article', 'What is conservation of energy?', 'https://www.khanacademy.org/science/physics/work-and-energy/work-and-energy-tutorial/a/what-is-conservation-of-energy'),
  ],
  momentum: [
    K('article', 'What is momentum?', 'https://www.khanacademy.org/science/physics/linear-momentum/momentum-tutorial/a/what-is-momentum'),
    K('article', 'Elastic and inelastic collisions', 'https://www.khanacademy.org/science/physics/linear-momentum/elastic-and-inelastic-collisions/a/what-are-elastic-and-inelastic-collisions'),
  ],
  circular: [
    K('article', 'What is centripetal force?', 'https://www.khanacademy.org/science/physics/centripetal-force-and-gravitation/centripetal-forces/a/what-is-centripetal-force'),
    K('unit', 'Centripetal force and gravitation', 'https://www.khanacademy.org/science/physics/centripetal-force-and-gravitation'),
  ],
  rotation: [
    K('article', 'What is torque?', 'https://www.khanacademy.org/science/physics/torque-angular-momentum/torque-tutorial/a/torque'),
    K('unit', 'Torque and angular momentum', 'https://www.khanacademy.org/science/physics/torque-angular-momentum'),
  ],
  oscillations: [
    K('unit', 'Simple harmonic motion', 'https://www.khanacademy.org/science/physics/simple-harmonic-motion'),
  ],
  fluids: [
    K('article', 'What is pressure?', 'https://www.khanacademy.org/science/physics/fluids/density-and-pressure/a/what-is-pressure'),
    K('article', 'Buoyant force and Archimedes’ principle', 'https://www.khanacademy.org/science/physics/fluids/buoyant-force-and-archimedes-principle/a/buoyant-force-and-archimedes-principle-article'),
    K('article', 'What is Bernoulli’s equation?', 'https://www.khanacademy.org/science/physics/fluids/fluid-dynamics/a/what-is-bernoullis-equation'),
  ],
  relativeVelocity: [
    K('video', 'Vector word problem: resultant velocity', 'https://www.khanacademy.org/math/precalculus/x9e81a4f98389efdf:vectors/x9e81a4f98389efdf:vec-models/v/vector-word-problem-resultant-velocity'),
  ],
  slope: [
    K('video', 'Worked example: slope from two points', 'https://www.khanacademy.org/math/cc-eighth-grade-math/cc-8th-linear-equations-functions/8th-slope/v/slope-of-a-line-2'),
    K('practice', 'Slope from two points', 'https://www.khanacademy.org/math/algebra-basics/alg-basics-graphing-lines-and-slope/alg-basics-slope/e/slope-from-two-points'),
    K('video', 'Slope of a horizontal line', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:linear-equations-graphs/x2f8bb11595b61c86:horizontal-vertical-lines/v/slope-of-a-line-3'),
  ],
  standard: [
    K('video', 'Converting to slope-intercept form', 'https://en.khanacademy.org/math/pre-algebra/xb4832e56:two-variable-equations/xb4832e56:slope/v/converting-to-slope-intercept-form'),
    K('video', 'Intro to linear equation standard form', 'https://www.khanacademy.org/math/algebra-1-illustrative-math/x6418b49dfbc9d0c9:linear-equations/x6418b49dfbc9d0c9:connecting-equations-graphs/v/standard-form-for-linear-equations'),
    K('article', 'Forms of linear equations review', 'https://www.khanacademy.org/math/math1/x89d82521517266d4:linear-forms/x89d82521517266d4:all-linear-forms/a/forms-of-linear-equations-review'),
  ],
  pointSlope: [
    K('article', 'Point-slope form review', 'https://en.khanacademy.org/math/algebra-home/alg-linear-eq-func/alg-point-slope/a/point-slope-form-review'),
    K('video', 'Point-slope & slope-intercept from two points', 'https://en.khanacademy.org/math/algebra-home/alg-linear-eq-func/alg-point-slope/v/point-slope-and-slope-intercept-form-from-two-points'),
    K('article', 'Forms of linear equations review', 'https://www.khanacademy.org/math/math1/x89d82521517266d4:linear-forms/x89d82521517266d4:all-linear-forms/a/forms-of-linear-equations-review'),
  ],
  substitution: [
    K('video', 'Systems with substitution: worked example', 'https://www.khanacademy.org/math/algebra-basics/alg-basics-systems-of-equations/alg-basics-solving-systems-with-substitution/v/practice-using-substitution-for-systems'),
    K('practice', 'Systems of equations with substitution', 'https://www.khanacademy.org/math/8th-engage-ny/engage-8th-module-4/8th-module-4-topic-d/e/systems_of_equations_with_substitution'),
    K('unit', 'Systems of equations (Algebra 1)', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:systems-of-equations'),
  ],
  elimination: [
    K('video', 'Systems with elimination: King’s cupcakes', 'https://www.khanacademy.org/math/algebra-basics/alg-basics-systems-of-equations/alg-basics-elimination-method-systems/v/king-s-cupcakes-solving-systems-by-elimination'),
    K('unit', 'Systems of equations (Algebra 1)', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:systems-of-equations'),
  ],
  quadratic: [
    K('video', 'The quadratic formula', 'https://www.khanacademy.org/math/algebra/quadratics/solving-quadratics-using-the-quadratic-formula/v/using-the-quadratic-formula'),
    K('article', 'Discriminant review', 'https://www.khanacademy.org/math/algebra/quadratics/solving-quadratics-using-the-quadratic-formula/a/discriminant-review'),
    K('practice', 'Solve with the quadratic formula', 'https://www.khanacademy.org/math/get-ready-for-algebra-ii/x6e4201668896ef07:get-ready-for-equations/x6e4201668896ef07:the-quadratic-formula/e/quadratic_equation'),
  ],
  factoring: [
    K('video', 'Intro to factoring by grouping', 'https://www.khanacademy.org/math/algebra2/polynomial-functions/factoring-polynomials-quadratic-forms-alg2/v/factor-by-grouping-and-factoring-completely'),
    K('video', 'Solving quadratics by factoring', 'https://www.khanacademy.org/v/example-1-solving-a-quadratic-equation-by-factoring'),
    K('practice', 'Quadratics by factoring (intro)', 'https://www.khanacademy.org/math/algebra/quadratics/solving-quadratic-equations-by-factoring/e/solving_quadratics_by_factoring'),
  ],
  pythag: [
    K('video', 'Intro to the Pythagorean theorem', 'https://www.khanacademy.org/math/geometry/hs-geo-trig/hs-geo-pythagorean-theorem/v/pythagorean-theorem'),
    K('video', 'Pythagorean theorem: finding a leg', 'https://www.khanacademy.org/test-prep/get-ready-for-sat-prep-math/x9eb58585c728c6ea:get-ready-geometry-and-trigonometry/x9eb58585c728c6ea:get-ready-right-triangle-trigonometry/v/pythagorean-theorem-2'),
  ],
  areaRectangle: [
    K('video', 'Perimeter & area basics', 'https://www.khanacademy.org/v/perimeter-and-area-basics'),
    K('practice', 'Area of squares and rectangles', 'https://www.khanacademy.org/math/basic-geo/basic-geo-area-and-perimeter/x7fa91416:multiply-to-find-area/e/area-of-squares-and-rectangles'),
  ],
  areaTriangle: [
    K('video', 'Area of a triangle', 'https://www.khanacademy.org/v/intuition-for-area-of-a-triangle'),
    K('video', 'Perimeter & area basics', 'https://www.khanacademy.org/v/perimeter-and-area-basics'),
  ],
  areaParallelogram: [
    K('video', 'Area of a parallelogram', 'https://www.khanacademy.org/math/geometry-home/geometry-area-perimeter/geometry-parallelogram-area/v/intuition-for-area-of-a-parallelogram'),
    K('video', 'Area of a triangle', 'https://www.khanacademy.org/v/intuition-for-area-of-a-triangle'),
  ],
  areaTrapezoid: [
    K('video', 'Area of trapezoids', 'https://www.khanacademy.org/v/area-of-a-trapezoid-1'),
    K('video', 'Area of a parallelogram', 'https://www.khanacademy.org/math/geometry-home/geometry-area-perimeter/geometry-parallelogram-area/v/intuition-for-area-of-a-parallelogram'),
  ],
  areaCircle: [
    K('video', 'Area of a circle', 'https://www.khanacademy.org/math/get-ready-for-geometry/x8a652ce72bd83eb2:get-ready-for-circles-and-solid-geometry/x8a652ce72bd83eb2:area-and-circumference-of-circles/v/area-of-a-circle'),
    K('article', 'Area of circles review', 'https://www.khanacademy.org/math/basic-geo/x7fa91416:circles-cylinders-cones-and-spheres/x7fa91416:area-and-circumference-of-circles/a/area-of-circles-review'),
  ],
  trigSide: [
    K('video', 'Trigonometric ratios in right triangles', 'https://www.khanacademy.org/math/geometry-home/right-triangles-topic/intro-to-the-trig-ratios-geo/v/basic-trigonometry-ii'),
    K('video', 'Solving for sides with trigonometry', 'https://www.khanacademy.org/math/get-ready-for-algebra-ii/x6e4201668896ef07:get-ready-for-trigonometry/x6e4201668896ef07:solving-for-sides-and-angles-in-right-triangles-using-the-trigonometric-ratios/v/example-trig-to-solve-the-sides-and-angles-of-a-right-triangle'),
  ],
  trigAngle: [
    K('article', 'Intro to inverse trig functions', 'https://www.khanacademy.org/math/trigonometry/trigonometry-right-triangles/modal/a/inverse-trig-functions-intro'),
    K('video', 'Trigonometric ratios in right triangles', 'https://www.khanacademy.org/math/geometry-home/right-triangles-topic/intro-to-the-trig-ratios-geo/v/basic-trigonometry-ii'),
  ],
  stats: [
    K('video', 'Statistics intro: mean, median & mode', 'https://www.khanacademy.org/v/statistics-intro-mean-median-and-mode'),
    K('article', 'Mean, median, and mode review', 'https://www.khanacademy.org/math/statistics-probability/summarizing-quantitative-data/mean-median-basics/a/mean-median-and-mode-review'),
    K('practice', 'Mean, median, and mode', 'https://www.khanacademy.org/math/statistics-probability/summarizing-quantitative-data/mean-median-basics/e/mean_median_and_mode'),
  ],
  arithmetic: [
    K('article', 'Arithmetic sequences review', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:sequences/x2f8bb11595b61c86:introduction-to-arithmetic-sequences/a/arithmetic-sequences-review'),
    K('video', 'Using arithmetic sequence formulas', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:sequences/x2f8bb11595b61c86:introduction-to-arithmetic-sequences/v/using-arithmetic-sequences-formulas'),
    K('practice', 'Use arithmetic sequence formulas', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:sequences/x2f8bb11595b61c86:introduction-to-arithmetic-sequences/e/arithmetic_sequences_2'),
  ],
  geometric: [
    K('video', 'Intro to geometric sequences', 'https://www.khanacademy.org/math/algebra2/x2-2-sequences/x2-2-2-geometric-sequences/v/geometric-sequences'),
  ],
  midsegment: [
    K('video', 'Exploring medial triangles', 'https://www.khanacademy.org/math/geometry-tx/x790e3ac3e338c450:similarity-in-triangles/x790e3ac3e338c450:special-segments-in-triangles/v/exploring-medial-triangles'),
    K('article', 'Angles of a triangle (review)', 'https://www.khanacademy.org/math/8th-grade-illustrative-math/unit-1-rigid-transformations-and-congruence/lesson-15-adding-the-angles-in-a-triangle/a/triangle-angles-review'),
  ],
  midsegmentAngles: [
    K('video', 'Exploring medial triangles', 'https://www.khanacademy.org/math/geometry-tx/x790e3ac3e338c450:similarity-in-triangles/x790e3ac3e338c450:special-segments-in-triangles/v/exploring-medial-triangles'),
    K('video', 'Angles formed between transversals and parallel lines', 'https://www.khanacademy.org/math/geometry-home/geometry-angles/old-angles/v/angles-formed-between-transversals-and-parallel-lines'),
    K('article', 'Angles of a triangle (review)', 'https://www.khanacademy.org/math/8th-grade-illustrative-math/unit-1-rigid-transformations-and-congruence/lesson-15-adding-the-angles-in-a-triangle/a/triangle-angles-review'),
    K('practice', 'Finding angle measures using triangles', 'https://www.khanacademy.org/math/geometry/hs-geo-foundations/hs-geo-polygons/e/angles_2'),
  ],
  isosceles: [
    K('video', 'Isosceles & equilateral triangles problems', 'https://www.khanacademy.org/math/math1/x89d82521517266d4:congruence/x89d82521517266d4:working-with-triangles/v/equilateral-and-isosceles-example-problems'),
    K('video', 'Finding angles in isosceles triangles', 'https://www.khanacademy.org/math/geometry/hs-geo-congruence/hs-geo-working-with-triangles/v/another-isosceles-example-problem'),
    K('practice', 'Find angles in isosceles triangles', 'https://www.khanacademy.org/e/find-angles-in-isosceles-triangles'),
  ],
  linearEq: [
    K('video', 'Intro to equations with variables on both sides', 'https://www.khanacademy.org/math/pre-algebra/xb4832e56:multi-step-equations/xb4832e56:equations-with-variables-on-both-sides/v/equations-3'),
    K('video', 'Equation with variables on both sides: fractions', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:solve-equations-inequalities/x2f8bb11595b61c86:linear-equations-variables-both-sides/v/solving-equations-with-the-distributive-property-2'),
    K('article', 'Multi-step equations review', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:solve-equations-inequalities/x2f8bb11595b61c86:linear-equations-parentheses/a/multi-step-equations-review'),
    K('practice', 'Equations with variables on both sides', 'https://www.khanacademy.org/math/math1/x89d82521517266d4:eq-ineq/x89d82521517266d4:both-sides/e/linear_equations_3'),
  ],
  triangleAngles: [
    K('video', 'Angles in a triangle sum to 180° proof', 'https://www.khanacademy.org/math/geometry-home/congruence/theorems-concerning-triangle-properties/v/proof-sum-of-measures-of-angles-in-a-triangle-are-180'),
    K('article', 'Angles of a triangle (review)', 'https://en.khanacademy.org/math/grade-8-math/x37b9516354b6ae1a:geometry/x37b9516354b6ae1a:triangle-angles/a/triangle-angles-review'),
    K('video', 'Triangle exterior angle example', 'https://en.khanacademy.org/math/mr-class-9/xdc44757038a09aa4:triangles/xdc44757038a09aa4:theorems-of-angles-of-triangles/v/triangle-angle-example-1'),
    K('practice', 'Finding angle measures using triangles', 'https://www.khanacademy.org/math/geometry/hs-geo-foundations/hs-geo-polygons/e/angles_2'),
  ],
  centroid: [
    K('video', 'Triangle medians & centroids', 'https://en.khanacademy.org/math/geometry-home/triangle-properties/medians-centroids/v/triangle-medians-and-centroids'),
    K('video', 'Triangle medians and centroids (2D proof)', 'https://www.khanacademy.org/math/engageny-geo/geo-1/geo-1e/v/triangle-medians-and-centroids-2d-proof'),
    K('video', 'Median, centroid example', 'https://en.khanacademy.org/math/geometry-fl-best/xba45aeb1cf923a80:lines-angles-and-geometric-figures/xba45aeb1cf923a80:medians-and-centroids/v/median-centroid-right-triangle-example'),
  ],
  decay: [
    K('video', 'Writing nuclear equations for alpha, beta & gamma decay', 'https://en.khanacademy.org/science/physics/quantum-physics/in-in-nuclei/v/alpha-beta-and-gamma-decay'),
    K('video', 'Types of decay (incl. positron emission)', 'https://www.khanacademy.org/science/in-in-class-12th-physics-india/nuclei/in-in-nuclear-physics/v/types-of-decay'),
    K('video', 'Nuclear stability and nuclear equations', 'https://www.khanacademy.org/v/nuclear-stability-and-nuclear-equations'),
  ],
  electrons: [
    K('video', 'Introduction to electron configurations', 'https://www.khanacademy.org/science/ap-chemistry-beta/x2eef969c74e0d802:atomic-structure-and-properties/x2eef969c74e0d802:atomic-structure-and-electron-configuration/v/introduction-to-electron-configurations'),
    K('video', 'Electron configurations with the periodic table', 'https://www.khanacademy.org/science/hs-chemistry/x2613d8165d88df5e:atomic-models-and-periodicity/x2613d8165d88df5e:the-quantum-model/v/electron-configurations-with-the-periodic-table'),
    K('video', 'Electron configurations of ions', 'https://www.khanacademy.org/science/hs-chemistry/x2613d8165d88df5e:atomic-models-and-periodicity/x2613d8165d88df5e:the-quantum-model/v/electron-configurations-of-ions'),
    K('video', 'Electron configurations of the 3d transition metals', 'https://www.khanacademy.org/science/chemistry/atomic-structure-and-properties/electron-configurations-jay-sal/v/electron-configurations-in-the-3d-orbitals'),
    K('practice', 'Electron configurations', 'https://www.khanacademy.org/science/physical-chemistry-essentials/x98cdf762ed888601:structure-of-atom/x98cdf762ed888601:electronic-configuration-of-atom/e/electron-configurations-exercise'),
  ],
} satisfies Record<string, KhanLink[]>;
