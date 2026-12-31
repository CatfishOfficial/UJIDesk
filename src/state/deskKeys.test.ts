import { describe, expect, it } from 'vitest';
import { oneLine, startsProblem } from './deskKeys';

const key = (k: string, more = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, defaultPrevented: false, ...more });

describe('typing on the bare desk', () => {
  it('starts with anything a problem can start with', () => {
    for (const k of ['3', 'x', '(', '-', '√', '/']) expect(startsProblem(key(k)), k).toBe(true);
  });
  it('leaves shortcuts, spaces and named keys alone', () => {
    for (const k of [' ', 'Enter', 'Escape', 'ArrowUp', 'F5', 'Tab', 'Dead']) expect(startsProblem(key(k)), k).toBe(false);
    expect(startsProblem(key('c', { ctrlKey: true }))).toBe(false);
    expect(startsProblem(key('v', { metaKey: true }))).toBe(false);
    expect(startsProblem(key('a', { defaultPrevented: true }))).toBe(false);
  });
});

describe('pasted text', () => {
  it('becomes one line, with a system keeping its two equations apart', () => {
    expect(oneLine('  x + y = 5\n x − y = 1 \n')).toBe('x + y = 5, x − y = 1');
    expect(oneLine('A train leaves at 60 mph\nand drives 3 hours.\n\nHow far does it go?')).toBe('A train leaves at 60 mph and drives 3 hours. How far does it go?');
    expect(oneLine(' \n ')).toBe('');
  });
});
