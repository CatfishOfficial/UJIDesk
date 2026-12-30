/** 4:59, or 0:02.34 with `fine`. */
export function fmtTime(sec: number, fine = false) {
  const all = fine ? Math.max(0, Math.round(sec * 100)) / 100 : Math.max(0, Math.round(sec));
  const s = Math.floor(all);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return (h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`) + (fine ? `.${two(Math.round((all - s) * 100))}` : '');
}

/** Each lap by itself, to the hundredth, from where the stopwatch was at each one. */
export const lapTimes = (at: number[]) => at.map((t, i) => Math.round((t - (at[i - 1] ?? 0)) * 100) / 100);
