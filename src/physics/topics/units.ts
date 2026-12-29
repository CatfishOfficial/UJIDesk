/** Unit menus for physics boxes; the first is the default. Every one is a unit the formula engine reads. */
export const U = {
  mass: ['kg', 'g'],
  bigMass: ['kg'],
  force: ['N', 'kN', 'lbf'],
  accel: ['m/s^2'],
  speed: ['m/s', 'km/h', 'mph'],
  length: ['m', 'cm', 'km', 'ft'],
  radius: ['m', 'cm', 'km'],
  time: ['s', 'min', 'h'],
  angle: ['°'],
  none: [''],
  energy: ['J', 'kJ', 'cal'],
  power: ['W', 'kW', 'hp'],
  spring: ['N/m'],
  pressure: ['Pa', 'kPa', 'atm'],
  density: ['kg/m^3', 'g/cm^3'],
  volume: ['m^3', 'L', 'cm^3'],
  momentum: ['kg m/s'],
  impulse: ['N s'],
  torque: ['N m'],
  inertia: ['kg m^2'],
  angVel: ['rad/s', 'rpm'],
  angAcc: ['rad/s^2'],
  turn: ['rad', 'rev', '°'],
  freq: ['Hz'],
} as const satisfies Record<string, readonly string[]>;

export const list = (u: readonly string[]) => [...u];
