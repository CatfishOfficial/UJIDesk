import { Pixel } from '../../src/data/pixel';
import { PixelIcon } from '../../src/components/ui/pixel-icons/PixelIcon';

/**
 * The casino's own titlebar: black lacquer with a gold rim, the name in
 * marquee letters, and the window buttons set into it as little gold-rimmed
 * keys. In the app the window's own bar (chrome: 'casino') is painted to match;
 * this one is for the showcase page.
 */

const GLYPH: Record<'min' | 'max' | 'close', string[]> = {
  min: ['.......', '.......', '.......', '.......', 'xxxxxxx', 'xxxxxxx', '.......'],
  max: ['xxxxxxx', 'xxxxxxx', 'x.....x', 'x.....x', 'x.....x', 'x.....x', 'xxxxxxx'],
  close: ['xx...xx', '.xx.xx.', '..xxx..', '...x...', '..xxx..', '.xx.xx.', 'xx...xx'],
};

export function CasinoTitlebar({ title = 'Lucky River' }: { title?: string }) {
  return (
    <div className="cb-bar">
      <PixelIcon name="casino" size={18} />
      <span className="cb-name">{title}</span>
      <span className="cb-btns">
        {(['min', 'max', 'close'] as const).map((k) => (
          <button key={k} type="button" className={`cb-btn is-${k}`} aria-label={k === 'min' ? 'Minimise' : k === 'max' ? 'Maximise' : 'Close'} tabIndex={-1}>
            <Pixel rows={GLYPH[k]} palette={{ x: 'currentColor' }} size={9} />
          </button>
        ))}
      </span>
    </div>
  );
}
