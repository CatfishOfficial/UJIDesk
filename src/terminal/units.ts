/**
 * Unit conversion for `calc 5 km to mi`: everyday school units, each as a
 * factor to its kind's base unit (temperature has offsets of its own). Pure,
 * so it's tested on its own.
 */

type Kind = 'length' | 'mass' | 'volume' | 'time' | 'speed' | 'area' | 'temperature' | 'energy' | 'pressure' | 'angle';

interface Unit {
  kind: Kind;
  /** How many base units one of these is (temperature: see toBase). */
  factor: number;
  /** The name it's shown by. */
  label: string;
}

const U: Record<string, Unit> = {};
const add = (kind: Kind, factor: number, label: string, ...names: string[]) => {
  for (const n of [label, ...names]) U[n.toLowerCase()] = { kind, factor, label };
};

// Length (meters)
add('length', 1, 'm', 'meter', 'meters', 'metre', 'metres');
add('length', 1000, 'km', 'kilometer', 'kilometers', 'kilometre', 'kilometres');
add('length', 0.01, 'cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres');
add('length', 0.001, 'mm', 'millimeter', 'millimeters', 'millimetre', 'millimetres');
add('length', 1e-6, 'µm', 'um', 'micrometer', 'micrometers', 'micron', 'microns');
add('length', 1e-9, 'nm', 'nanometer', 'nanometers');
add('length', 0.0254, 'in', 'inch', 'inches');
add('length', 0.3048, 'ft', 'foot', 'feet');
add('length', 0.9144, 'yd', 'yard', 'yards');
add('length', 1609.344, 'mi', 'mile', 'miles');
add('length', 1852, 'nmi', 'nautical mile', 'nautical miles');
add('length', 9.4607e15, 'ly', 'light year', 'light years', 'lightyear', 'lightyears');
add('length', 1.495978707e11, 'AU', 'au', 'astronomical unit');
// Mass (kilograms)
add('mass', 1, 'kg', 'kilogram', 'kilograms', 'kilo', 'kilos');
add('mass', 0.001, 'g', 'gram', 'grams');
add('mass', 1e-6, 'mg', 'milligram', 'milligrams');
add('mass', 0.45359237, 'lb', 'lbs', 'pound', 'pounds');
add('mass', 0.028349523125, 'oz', 'ounce', 'ounces');
add('mass', 1000, 't', 'tonne', 'tonnes', 'metric ton', 'metric tons');
add('mass', 907.18474, 'ton', 'tons', 'short ton');
add('mass', 1.66053906660e-27, 'u', 'amu', 'dalton');
// Volume (liters)
add('volume', 1, 'L', 'l', 'liter', 'liters', 'litre', 'litres');
add('volume', 0.001, 'mL', 'ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres', 'cc', 'cm3', 'cm^3', 'cm³');
add('volume', 1000, 'm³', 'm3', 'm^3', 'cubic meter', 'cubic meters');
add('volume', 3.785411784, 'gal', 'gallon', 'gallons');
add('volume', 0.946352946, 'qt', 'quart', 'quarts');
add('volume', 0.473176473, 'pt', 'pint', 'pints');
add('volume', 0.2365882365, 'cup', 'cups');
add('volume', 0.0295735295625, 'fl oz', 'floz', 'fluid ounce', 'fluid ounces');
add('volume', 0.01478676478125, 'tbsp', 'tablespoon', 'tablespoons');
add('volume', 0.00492892159375, 'tsp', 'teaspoon', 'teaspoons');
add('volume', 0.016387064, 'in³', 'in3', 'in^3', 'cubic inch', 'cubic inches');
add('volume', 28.316846592, 'ft³', 'ft3', 'ft^3', 'cubic foot', 'cubic feet');
// Time (seconds)
add('time', 1, 's', 'sec', 'secs', 'second', 'seconds');
add('time', 0.001, 'ms', 'millisecond', 'milliseconds');
add('time', 60, 'min', 'mins', 'minute', 'minutes');
add('time', 3600, 'h', 'hr', 'hrs', 'hour', 'hours');
add('time', 86400, 'day', 'days', 'd');
add('time', 604800, 'week', 'weeks', 'wk');
add('time', 31557600, 'year', 'years', 'yr', 'yrs');
// Speed (meters per second)
add('speed', 1, 'm/s', 'mps');
add('speed', 1000 / 3600, 'km/h', 'kph', 'kmh', 'km/hr');
add('speed', 1609.344 / 3600, 'mph', 'mi/h', 'mi/hr');
add('speed', 0.3048, 'ft/s', 'fps');
add('speed', 1852 / 3600, 'knot', 'knots', 'kn', 'kt');
add('speed', 299792458, 'c-light', 'speed of light');
// Area (square meters)
add('area', 1, 'm²', 'm2', 'm^2', 'sq m', 'square meter', 'square meters');
add('area', 1e-4, 'cm²', 'cm2', 'cm^2', 'square centimeter', 'square centimeters');
add('area', 1e6, 'km²', 'km2', 'km^2', 'square kilometer', 'square kilometers');
add('area', 0.09290304, 'ft²', 'ft2', 'ft^2', 'sq ft', 'square foot', 'square feet');
add('area', 0.00064516, 'in²', 'in2', 'in^2', 'sq in', 'square inch', 'square inches');
add('area', 2589988.110336, 'mi²', 'mi2', 'mi^2', 'sq mi', 'square mile', 'square miles');
add('area', 4046.8564224, 'acre', 'acres');
add('area', 10000, 'ha', 'hectare', 'hectares');
// Temperature (kelvin; factor unused)
add('temperature', 1, '°C', 'c', '°c', 'celsius', 'degc');
add('temperature', 1, '°F', 'f', '°f', 'fahrenheit', 'degf');
add('temperature', 1, 'K', 'k', 'kelvin', 'kelvins');
// Energy (joules)
add('energy', 1, 'J', 'j', 'joule', 'joules');
add('energy', 1000, 'kJ', 'kj', 'kilojoule', 'kilojoules');
add('energy', 4.184, 'cal', 'calorie', 'calories');
add('energy', 4184, 'kcal', 'kilocalorie', 'kilocalories', 'food calorie', 'food calories');
add('energy', 3.6e6, 'kWh', 'kwh', 'kilowatt hour', 'kilowatt hours');
add('energy', 1.602176634e-19, 'eV', 'ev', 'electronvolt', 'electronvolts');
// Pressure (pascals)
add('pressure', 1, 'Pa', 'pa', 'pascal', 'pascals');
add('pressure', 1000, 'kPa', 'kpa', 'kilopascal', 'kilopascals');
add('pressure', 101325, 'atm', 'atmosphere', 'atmospheres');
add('pressure', 6894.757293168, 'psi');
add('pressure', 133.322387415, 'mmHg', 'mmhg', 'torr');
add('pressure', 100000, 'bar', 'bars');
// Angle (degrees)
add('angle', 1, '°', 'deg', 'degree', 'degrees');
add('angle', 180 / Math.PI, 'rad', 'radian', 'radians');
add('angle', 0.9, 'grad', 'gradian', 'gradians');
add('angle', 360, 'rev', 'revolution', 'revolutions', 'turn', 'turns');

export function findUnit(name: string): Unit | null {
  const n = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return U[n] ?? U[n.replace(/^°/, '')] ?? null;
}

const toKelvin = (v: number, label: string) => (label === '°C' ? v + 273.15 : label === '°F' ? ((v - 32) * 5) / 9 + 273.15 : v);
const fromKelvin = (k: number, label: string) => (label === '°C' ? k - 273.15 : label === '°F' ? ((k - 273.15) * 9) / 5 + 32 : k);

export type Conversion = { ok: true; value: number; from: string; to: string } | { ok: false; error: string };

export function convert(value: number, from: string, to: string): Conversion {
  const a = findUnit(from);
  const b = findUnit(to);
  if (!a || !b) return { ok: false, error: `I don't know the unit "${!a ? from : to}".` };
  if (a.kind !== b.kind) return { ok: false, error: `Can't turn ${a.kind} (${a.label}) into ${b.kind} (${b.label}).` };
  if (a.kind === 'temperature') {
    const k = toKelvin(value, a.label);
    if (k < -1e-9) return { ok: false, error: 'That’s colder than absolute zero.' };
    return { ok: true, value: fromKelvin(k, b.label), from: a.label, to: b.label };
  }
  return { ok: true, value: (value * a.factor) / b.factor, from: a.label, to: b.label };
}

/**
 * "5 km to mi", "2.5kg in lb", "60 km/h -> mph", "1/3 cup to ml": the amount (as
 * text, for the calculator to work out), and the two units. Null when the line
 * doesn't name at least one unit this knows, so ordinary math isn't mistaken
 * for a conversion.
 */
export function parseConversion(line: string): { amount: string; from: string; to: string } | null {
  const m = /^(.*?)\s*((?:°\s*)?[a-zA-Zµ°][a-zA-Zµ°0-9/²³^]*(?:\s+[a-zA-Z]+)?)\s+(?:to|in|into|as|->|→)\s+((?:°\s*)?[a-zA-Zµ°][a-zA-Zµ°0-9/²³^]*(?:\s+[a-zA-Z]+)?)\s*$/.exec(line.trim());
  if (!m) return null;
  let [, amount, from, to] = m;
  // "5 square feet" takes two words; "5 ft" one. Prefer the longest name this knows.
  const fit = (s: string) => {
    if (findUnit(s)) return { unit: s, extra: '' };
    const words = s.split(/\s+/);
    if (words.length === 2 && findUnit(words[1])) return { unit: words[1], extra: words[0] };
    return { unit: s, extra: '' };
  };
  const f = fit(from);
  if (f.extra) amount = `${amount} ${f.extra}`.trim();
  from = f.unit;
  to = fit(to).unit;
  if (!findUnit(from) && !findUnit(to)) return null;
  return { amount: amount.trim() || '1', from, to };
}
