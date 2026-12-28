/** The characters to draw for a number, right-aligned so columns keep their place as it grows. */
export function rollColumns(value: number | string): { key: string; ch: string }[] {
  const s = String(value);
  return [...s].map((ch, i) => ({ key: `p${s.length - i}`, ch }));
}

/**
 * A number whose digits roll to each new value, like an odometer (Counter). Each digit is
 * a column of 0–9 that slides (CSS, controls.css); other characters (− , .) just sit there.
 * Screen readers get the plain number.
 */
export function RollingNumber({ value, className = '' }: { value: number | string; className?: string }) {
  return (
    <span className={`roll ${className}`}>
      <span className="sr-only">{value}</span>
      <span className="roll-digits" aria-hidden="true">
        {rollColumns(value).map(({ key, ch }) =>
          /\d/.test(ch) ? (
            <span key={key} className="roll-col">
              <span className="roll-strip" style={{ translate: `0 ${-Number(ch) * 10}%` }}>
                0 1 2 3 4 5 6 7 8 9
              </span>
            </span>
          ) : (
            <span key={key} className="roll-ch">
              {ch}
            </span>
          ),
        )}
      </span>
    </span>
  );
}
