import { usesFahrenheit } from './model';

/**
 * Local weather for the screensaver, from Open-Meteo (free, no key, no account). The
 * location comes from the browser, only once weather is turned on, rounded to about a
 * kilometre before it leaves the device. One reading lasts half an hour.
 */

export interface Reading {
  temp: number;
  unit: 'F' | 'C';
  code: number;
  day: boolean;
  at: number;
}

const KEY = 'uji.weather';
const FRESH_MS = 30 * 60 * 1000;
const round = (n: number) => Math.round(n * 100) / 100;

/** Ask for the location (the browser shows its own prompt the first time). */
export function locate(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: round(p.coords.latitude), lon: round(p.coords.longitude) }),
      reject,
      { enableHighAccuracy: false, maximumAge: 6 * 60 * 60 * 1000, timeout: 10000 },
    );
  });
}

/** Whether the browser already lets UJI have the location (so no prompt pops up). */
export async function locationAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
}

function cached(): Reading | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Reading | null;
    return r && Date.now() - r.at < FRESH_MS ? r : null;
  } catch {
    return null;
  }
}

/** The weather here now: from the last half hour if there is one, else fetched. Null if it can't be had. */
export async function weatherNow(): Promise<Reading | null> {
  const keep = cached();
  if (keep) return keep;
  if (!(await locationAllowed())) return null;
  try {
    const { lat, lon } = await locate();
    const unit = usesFahrenheit(navigator.language) ? 'F' : 'C';
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day${unit === 'F' ? '&temperature_unit=fahrenheit' : ''}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number; is_day?: number } };
    const c = j.current;
    if (typeof c?.temperature_2m !== 'number' || typeof c.weather_code !== 'number') return null;
    const r: Reading = { temp: Math.round(c.temperature_2m), unit, code: c.weather_code, day: c.is_day !== 0, at: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(r));
    return r;
  } catch {
    return null;
  }
}
