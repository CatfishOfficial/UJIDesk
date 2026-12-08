import { Pixel, type Palette } from '../data/pixel';
import type { SlotSymbol } from './casino';

/** The slot machine's eight pixel symbols, 8×8 each (also the lobby's river). */

export const LILY_PAL: Palette = { g: '#5cb84a', G: '#2f7f25', p: '#f4a3b5', P: '#e0708a' };
export const DUCK_PAL: Palette = { y: '#f6cf4a', Y: '#c9961a', o: '#f39a3c', k: '#2a2932' };

export const SYMBOL_ART: Record<SlotSymbol, { palette: Palette; rows: string[] }> = {
  fish: {
    palette: { o: '#f39a3c', O: '#bf6015', k: '#2a2932', w: '#fff3e0' },
    rows: ['........', '..ooo..O', '.oooooOO', 'okwooooO', 'oooooooO', '.oooooOO', '..ooo..O', '........'],
  },
  shell: {
    palette: { P: '#f4a3b5', p: '#fbd3dc', d: '#d9788f' },
    rows: ['........', '...PP...', '..PpPp..', '.PpPpPp.', 'PpPpPpPp', 'dddddddd', '..dddd..', '........'],
  },
  star: {
    palette: { y: '#f6cf4a', Y: '#c9961a' },
    rows: ['...yy...', '...yy...', 'yyyyyyyy', '.yyyyyy.', '..yyyy..', '.yyYYyy.', 'yy....yy', '........'],
  },
  token: {
    palette: { y: '#f6cf4a', Y: '#c9961a', u: '#fff2b0' },
    rows: ['..YYYY..', '.YyyyyY.', 'YyuyyyyY', 'YyuYYyyY', 'YyyYYyyY', 'YyyyyyyY', '.YyyyyY.', '..YYYY..'],
  },
  bubble: {
    palette: { b: '#5b8fe0', l: '#a9c8f5', w: '#ffffff' },
    rows: ['..bbbb..', '.bllllb.', 'blwwlllb', 'blwllllb', 'bllllllb', 'bllllllb', '.bllllb.', '..bbbb..'],
  },
  lily: { palette: LILY_PAL, rows: ['........', '...pp...', '..pPPp..', '...pp...', '.gggggg.', 'gggg.ggg', 'gGGGGGGg', '.gggggg.'] },
  duck: { palette: DUCK_PAL, rows: ['..yyy...', '.yykyoo.', '.yyyy...', '..yyy...', 'yyyyyyy.', 'yyyyyyyy', '.YYYYYY.', '........'] },
  clover: {
    palette: { g: '#5cb84a', G: '#2f7f25' },
    rows: ['.gg..gg.', 'gggggggg', 'gggGgggg', '.gggggg.', 'gggggggg', 'gggGgggg', '.gg..gg.', '....G...'],
  },
};

export const SYMBOL_NAME: Record<SlotSymbol, string> = { fish: 'fish', shell: 'shell', star: 'star', token: 'token', bubble: 'bubble', lily: 'lily pad', duck: 'duck', clover: 'clover' };

export function SlotIcon({ id, size = 44, decorative }: { id: SlotSymbol; size?: number; decorative?: boolean }) {
  const a = SYMBOL_ART[id];
  return <Pixel size={size} palette={a.palette} rows={a.rows} title={decorative ? undefined : SYMBOL_NAME[id]} />;
}
