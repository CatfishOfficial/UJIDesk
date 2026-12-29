/**
 * The screensaver: after a while with no mouse or keys, the desk dims behind a grey veil
 * and a big clock, the weather and a tip show on the left. Moving the mouse brings the
 * desk back. Settings live in settings.screensaver (synced, like Customize).
 */

export type ScreensaverTitle = 'ascii' | 'dreamdrunk' | 'afterdark' | 'starfcked' | 'officebent';

export interface ScreensaverSettings {
  /** Minutes without input before it starts; 0 means never. */
  wait: number;
  /** What the title says it in: the UJI Core logo, or "UJI Desk" in one of UJI's fonts. */
  title: ScreensaverTitle;
  /** Local weather (asks for the location once, when turned on). */
  weather: boolean;
}

export const SCREENSAVER_DEFAULTS: ScreensaverSettings = { wait: 5, title: 'ascii', weather: false };

export const WAITS: { id: number; label: string }[] = [
  { id: 1, label: '1 min' },
  { id: 2, label: '2 min' },
  { id: 5, label: '5 min' },
  { id: 10, label: '10 min' },
  { id: 15, label: '15 min' },
  { id: 30, label: '30 min' },
  { id: 0, label: 'Never' },
];

export const TITLES: { id: ScreensaverTitle; label: string; font?: string }[] = [
  { id: 'ascii', label: 'UJI logo' },
  { id: 'dreamdrunk', label: 'Dreamdrunk', font: "'UJI Dreamdrunk'" },
  { id: 'afterdark', label: 'Afterdark', font: "'UJI Dreamdrunk Afterdark'" },
  { id: 'starfcked', label: 'Starf*cked', font: "'UJI Starf*cked'" },
  { id: 'officebent', label: 'Officebent', font: "'UJI Officebent'" },
];

/** Saved settings with the defaults filled in (and anything unknown put right). */
export function screensaverOf(s: Partial<ScreensaverSettings> | undefined): ScreensaverSettings {
  const wait = WAITS.some((w) => w.id === s?.wait) ? s!.wait! : SCREENSAVER_DEFAULTS.wait;
  const title = TITLES.some((t) => t.id === s?.title) ? s!.title! : SCREENSAVER_DEFAULTS.title;
  return { wait, title, weather: !!s?.weather };
}

/** The clock's parts: "3:07" and "PM" (or "15:07" and nothing, where the clock is 24-hour). */
export function clockParts(d: Date, locale?: string): { time: string; period: string } {
  const parts = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).formatToParts(d);
  const time = parts
    .filter((p) => p.type === 'hour' || p.type === 'minute' || (p.type === 'literal' && /[:.]/.test(p.value)))
    .map((p) => p.value)
    .join('');
  const period = parts.find((p) => p.type === 'dayPeriod')?.value ?? '';
  return { time, period };
}

/** "Monday, December 28". */
export const dateLine = (d: Date, locale?: string) => new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric' }).format(d);

/** Fahrenheit where people use it (the US and a few others), Celsius everywhere else. */
export function usesFahrenheit(locale: string | undefined): boolean {
  try {
    const region = new Intl.Locale(locale ?? 'en-US').maximize().region;
    return ['US', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW'].includes(region ?? '');
  } catch {
    return false;
  }
}

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

/** A WMO weather code (what Open-Meteo sends), as a kind of sky and a few words. */
export function skyOf(code: number): { sky: Sky; words: string } {
  if (code === 0) return { sky: 'clear', words: 'Clear' };
  if (code === 1) return { sky: 'partly', words: 'Mostly clear' };
  if (code === 2) return { sky: 'partly', words: 'Partly cloudy' };
  if (code === 3) return { sky: 'cloudy', words: 'Cloudy' };
  if (code === 45 || code === 48) return { sky: 'fog', words: 'Foggy' };
  if (code >= 51 && code <= 57) return { sky: 'drizzle', words: 'Drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { sky: 'rain', words: code >= 80 ? 'Showers' : 'Rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { sky: 'snow', words: 'Snow' };
  if (code >= 95) return { sky: 'storm', words: 'Thunderstorms' };
  return { sky: 'cloudy', words: 'Cloudy' };
}
