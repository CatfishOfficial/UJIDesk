import { describe, expect, it } from 'vitest';
import { clockParts, screensaverOf, skyOf, usesFahrenheit } from './model';

describe('screensaver settings', () => {
  it('fills in the defaults: 5 minutes, the UJI logo, no weather', () => {
    expect(screensaverOf(undefined)).toEqual({ wait: 5, title: 'ascii', weather: false });
  });
  it('keeps what was picked and puts unknown values right', () => {
    expect(screensaverOf({ wait: 0, title: 'officebent', weather: true })).toEqual({ wait: 0, title: 'officebent', weather: true });
    expect(screensaverOf({ wait: 7, title: 'comic' as never })).toEqual({ wait: 5, title: 'ascii', weather: false });
  });
});

describe('clock', () => {
  const d = new Date(2026, 11, 28, 15, 7);
  it('splits a 12-hour time from its AM/PM', () => {
    expect(clockParts(d, 'en-US')).toEqual({ time: '3:07', period: 'PM' });
  });
  it('has no period on a 24-hour clock', () => {
    expect(clockParts(d, 'en-GB')).toEqual({ time: '15:07', period: '' });
  });
});

describe('weather', () => {
  it('uses Fahrenheit in the US and Celsius elsewhere', () => {
    expect(usesFahrenheit('en-US')).toBe(true);
    expect(usesFahrenheit('en-GB')).toBe(false);
    expect(usesFahrenheit('de')).toBe(false);
  });
  it('reads WMO codes', () => {
    expect(skyOf(0).sky).toBe('clear');
    expect(skyOf(2).words).toBe('Partly cloudy');
    expect(skyOf(63).sky).toBe('rain');
    expect(skyOf(81).words).toBe('Showers');
    expect(skyOf(73).sky).toBe('snow');
    expect(skyOf(95).sky).toBe('storm');
  });
});
