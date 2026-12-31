import { expect, it } from 'vitest';
import { findElement } from '../science/elements';
import { wordTable } from './wordTable';

it('has only the words it was given', () => {
  const t = wordTable({ red: 1 });
  expect([t.red, t.constructor, t.toString, t.__proto__]).toEqual([1, undefined, undefined, undefined]);
  expect(findElement('constructor')).toBeNull();
  expect(findElement('__proto__')).toBeNull();
});
