import { useEffect, useState } from 'react';

/**
 * Reading a typed problem takes a lot of rules (state/quickAnswer.ts), and the
 * desk doesn't need any of them to appear. So they're fetched right after it
 * does, or as soon as something wants them, and kept from then on.
 */
type Reader = typeof import('./quickAnswer');

let got: Reader | null = null;
let going: Promise<Reader> | null = null;

export const loadReader = (): Promise<Reader> =>
  got
    ? Promise.resolve(got)
    : (going ??= import('./quickAnswer').then(
        (m) => (got = m),
        (e) => {
          // No internet just now: the next one asks again.
          going = null;
          throw e;
        },
      ));

/** The reader if it's here already. */
export const readerNow = () => got;

/** The reader, or null for the moment it takes to arrive. */
export function useQuickReader(): Reader | null {
  const [reader, setReader] = useState(got);
  useEffect(() => {
    if (reader) return;
    let live = true;
    loadReader().then((m) => live && setReader(() => m), () => {});
    return () => {
      live = false;
    };
  }, [reader]);
  return reader;
}
