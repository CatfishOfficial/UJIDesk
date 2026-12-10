import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Moon, Sun } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource/silkscreen';
import '@fontsource/stix-two-text/400.css';
import '@fontsource/stix-two-text/400-italic.css';
import '@fontsource/stix-two-text/600.css';
import './shell.css';
import { useWallet } from './wallet';
import { PixelIcon } from '../../src/components/ui/pixel-icons/PixelIcon';
import { PocketCabinet } from '../../src/game/lucky/Cabinet';
import { CasinoTitlebar } from './titlebar';

const NOTES = {
  name: 'Pocket Cabinet',
  pitch:
    'The casino’s look: red velvet, gold bulbs and an LED ticker at mini-game size. The casino draws its whole window itself. The lobby is the casino floor, and each game sits in a picture above a little felt where you bet with chips.',
  points: [
    'The lobby is the floor: slots at the back, roulette and cards in front. Point at a game to light it up, click to sit down',
    'Bet by clicking chips onto your pile; click the pile to take them back',
    'Your bet flies into the game, and winnings fly back to your token counter',
    'Leave mid-game: an unplayed bet comes back, otherwise it asks first',
    'New: Duck Derby, back right. Odds follow the last race (2.5× favourite to 10× long shot), all paying back 96%; a duck that wins three in a row is tired and drifts out',
    'Its own titlebar and colours edge to edge, with a lighter palette in light mode',
  ],
};

const SIZES = [
  { id: 'default', label: '340 × 520', w: 340, h: 520, hint: 'The default size' },
  { id: 'roomy', label: '440 × 600', w: 440, h: 600 },
  { id: 'short', label: '440 × 500', w: 440, h: 500 },
  { id: 'small', label: '340 × 440', w: 340, h: 440, hint: 'The smallest it can be' },
  { id: 'tall', label: '460 × 760', w: 460, h: 760 },
  { id: 'wide', label: '820 × 600', w: 820, h: 600 },
];

const readPref = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(`lucky-river-showcase.${k}`);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const writePref = (k: string, v: unknown) => {
  try {
    localStorage.setItem(`lucky-river-showcase.${k}`, JSON.stringify(v));
  } catch {
    /* fine */
  }
};

function App() {
  const wallet = useWallet();
  const [size, setSize] = useState(() => readPref('size', { w: 340, h: 520 }));
  // Follows the computer's theme until you pick one.
  const [dark, setDark] = useState(() => readPref('dark', window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false));
  const drag = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => writePref('size', size), [size]);
  useEffect(() => {
    writePref('dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);
  const c = NOTES;

  const onResize = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, w: size.w, h: size.h };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    setSize({ w: Math.max(340, Math.round(d.w + (e.clientX - d.x) * 2)), h: Math.max(440, Math.round(d.h + (e.clientY - d.y))) });
  };

  return (
    <div className="sc">
      <header className="sc-top">
        <div className="sc-brand">
          <PixelIcon name="casino" size={22} />
          <span>
            <b>Lucky River</b> · Pocket Cabinet
          </span>
        </div>
        <div className="sc-theme sc-seg" role="radiogroup" aria-label="Theme">
          <button type="button" role="radio" aria-checked={!dark} className={!dark ? 'is-on' : ''} onClick={() => setDark(false)}>
            <Sun size={14} /> Light
          </button>
          <button type="button" role="radio" aria-checked={dark} className={dark ? 'is-on' : ''} onClick={() => setDark(true)}>
            <Moon size={14} /> Dark
          </button>
        </div>
      </header>

      <div className="sc-main">
        <main className="sc-desk">
          <div className="sc-frame" style={{ width: size.w, height: size.h }}>
            <PocketCabinet wallet={wallet} titlebar={<CasinoTitlebar />} />
            <span className="sc-grip" onPointerDown={onResize} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} title="Drag to resize" />
          </div>
        </main>

        <aside className="sc-notes">
          <h1>{c.name}</h1>
          <p className="sc-pitch">{c.pitch}</p>
          <ul>
            {c.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
            <div className="sc-controls">
              <div className="sc-row">
                <span className="sc-label">Window</span>
                <div className="sc-seg">
                  {SIZES.map((s) => (
                    <button key={s.id} type="button" title={s.hint} className={size.w === s.w && size.h === s.h ? 'is-on' : ''} onClick={() => setSize({ w: s.w, h: s.h })}>
                      {s.label}
                    </button>
                  ))}
                </div>
                <span className="sc-sub">
                  Or drag the corner. Now {size.w} × {size.h}.
                </span>
              </div>
              <div className="sc-row">
                <span className="sc-label">Tokens</span>
                <div className="sc-seg">
                  <button type="button" onClick={() => wallet.set(500)}>
                    Reset to 500
                  </button>
                  <button type="button" onClick={() => wallet.set(0)}>
                    Go broke
                  </button>
                  <button type="button" onClick={() => wallet.set(123456)}>
                    123,456
                  </button>
                </div>
                <span className="sc-sub">Pretend tokens, kept in this browser. {wallet.tokens.toLocaleString()} now.</span>
              </div>
            </div>
        </aside>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
