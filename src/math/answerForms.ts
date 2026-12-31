import { expect } from 'vitest';
import type { LessonDecision } from './lessons';

/**
 * For tests: a lesson question takes its answer however a student writes it, and doesn't take a
 * wrong one. "= 895.42", "8.9542 × 10^2" and "895.42 m" once came back as "Type a number".
 */
export function takesEveryForm(d: LessonDecision, where = '') {
  const v = d.answer.replace(/−/g, '-');
  if (d.input.kind !== 'number' || !/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/.test(v)) return;
  const x = Number(v);
  const label = d.input.label.replace(/[_{}]/g, '');
  const forms = [` ${v} `, `= ${v}`, `x = ${v}`, `≈ ${v}`, `(${v})`, v.replace('-', '−'), `${v} m`, `${v} m/s²`, `${v} ft^2`, `${v} units`, `${v} years`];
  if (label && !/[=\d+*/^().-]/.test(label)) forms.push(`${label} = ${v}`);
  if (Math.abs(x) >= 1000 || (x && Math.abs(x) < 0.01)) {
    const [m, e] = x.toExponential().split('e');
    forms.push(`${m}e${Number(e)}`, `${m} × 10^${Number(e)}`, `${m}*10^(${Number(e)})`);
  }
  for (const k of [2, 4, 8]) if (!Number.isInteger(x) && Number.isInteger(x * k)) forms.push(`${x * k}/${k}`);
  for (const f of forms) {
    const r = d.check(f);
    expect(r.ok, `${where} ${d.id}: "${d.prompt}" turns down "${f}": ${r.ok ? '' : r.feedback}`).toBe(true);
  }
  // Either order of subtraction can be fine for a slope, so a flipped sign isn't always wrong.
  if (x) expect(d.check(String(x * 10)).ok, `${where} ${d.id}: "${d.prompt}" is ${v}, but takes ${x * 10}`).toBe(false);
  for (const junk of ['', '?', '1/0', '()', '=', '√-4', 'constructor']) expect(() => d.check(junk), `${where} ${d.id}: ${junk}`).not.toThrow();
}
