import { MathView } from '../components/ui/MathView';
import type { Markup } from '../math/markup';

/** One side of a flip card: some math with a word under it. */
export function Face({ m, cap }: { m: Markup; cap: string }) {
  return (
    <span className="kit-face">
      <MathView m={m} size="lg" />
      <small>{cap}</small>
    </span>
  );
}
