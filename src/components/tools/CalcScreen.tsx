import { useEffect, useRef, useState, type RefObject } from 'react';
import { newSnake, SNAKE_H, SNAKE_W, steer, stepSnake, type Dir } from '../../data/snake';

const BEST_KEY = 'uji.calcSnakeBest';
const TICK_MS = 170;
const KEYS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};

/**
 * The Graphing Calculator Fish's screen, blown up over the bowl: a real game of
 * snake. Arrow keys steer while the bowl has focus (they don't move the bowl
 * meanwhile). Escape snaps the screen to "y = mx + b", because a teacher just
 * walked by; an arrow key picks the game back up. The high score stays on
 * this device.
 */
export function CalcScreen({ keysFrom, onClose }: { keysFrom: RefObject<HTMLElement>; onClose: () => void }) {
  const [game, setGame] = useState(() => newSnake(Math.random));
  const [teacher, setTeacher] = useState(false);
  const [best, setBest] = useState(readBest);
  const started = useRef(false);

  // The bowl keeps focus, so its keys come here first, before the bowl's own handlers can move it.
  useEffect(() => {
    const el = keysFrom.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      const d = KEYS[e.key];
      if (e.key === 'Escape') {
        setTeacher(true);
      } else if (d) {
        setTeacher(false);
        started.current = true;
        setGame((g) => (g.over ? newSnake(Math.random) : steer(g, d)));
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [keysFrom]);

  // Runs once the first arrow key is pressed, and stops for the teacher.
  const running = !teacher && !game.over;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      if (started.current) setGame((g) => stepSnake(g, Math.random));
    }, TICK_MS);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (game.score <= best) return;
    setBest(game.score);
    try {
      localStorage.setItem(BEST_KEY, String(game.score));
    } catch {
      /* private mode: the score just isn't kept */
    }
  }, [game.score, best]);

  return (
    <div
      className="calc-screen"
      role="application"
      aria-label={`Snake on the calculator. Score ${game.score}, best ${best}. Arrow keys steer, Escape hides it.`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="calc-lcd">
        {teacher ? (
          <p className="calc-math">y = mx + b</p>
        ) : (
          <>
            <div className="calc-top">
              <span>{game.score}</span>
              <span>HI {best}</span>
            </div>
            <svg viewBox={`0 0 ${SNAKE_W} ${SNAKE_H}`} shapeRendering="crispEdges" className="calc-grid" aria-hidden="true">
              <rect x={game.food[0] + 0.2} y={game.food[1] + 0.2} width={0.6} height={0.6} />
              {game.body.map(([x, y], i) => (
                <rect key={i} x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} />
              ))}
            </svg>
            {!started.current && <p className="calc-msg">arrow keys to play</p>}
            {game.over && <p className="calc-msg">game over · arrow keys again</p>}
          </>
        )}
      </div>
      <button type="button" className="calc-off" onClick={onClose} aria-label="Put the calculator away">
        OFF
      </button>
    </div>
  );
}
