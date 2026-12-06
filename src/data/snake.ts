/**
 * Snake, for the Graphing Calculator Fish's screen. Pure: FishbowlTool keeps
 * the state, ticks it and draws it. The walls are solid, like on a real
 * calculator.
 */

export const SNAKE_W = 16;
export const SNAKE_H = 9;

export type Dir = 'up' | 'down' | 'left' | 'right';
export type Cell = [number, number];

export interface SnakeGame {
  /** Head first. */
  body: Cell[];
  dir: Dir;
  /** The turn asked for since the last step (applied on the next one). */
  next: Dir;
  food: Cell;
  score: number;
  over: boolean;
}

const MOVE: Record<Dir, Cell> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** Somewhere free for the next snack, or null when the snake fills the screen. */
export function placeFood(body: Cell[], rand: () => number): Cell | null {
  const free: Cell[] = [];
  for (let y = 0; y < SNAKE_H; y++) for (let x = 0; x < SNAKE_W; x++) if (!body.some((c) => c[0] === x && c[1] === y)) free.push([x, y]);
  return free.length ? free[Math.floor(rand() * free.length)] : null;
}

export function newSnake(rand: () => number): SnakeGame {
  const body: Cell[] = [
    [5, 4],
    [4, 4],
    [3, 4],
  ];
  return { body, dir: 'right', next: 'right', food: placeFood(body, rand)!, score: 0, over: false };
}

/** Asks for a turn. Turning straight back into yourself is ignored. */
export function steer(g: SnakeGame, d: Dir): SnakeGame {
  if (g.over || d === OPPOSITE[g.dir]) return g;
  return { ...g, next: d };
}

/** One tick: move, maybe eat and grow, maybe crash. */
export function stepSnake(g: SnakeGame, rand: () => number): SnakeGame {
  if (g.over) return g;
  const dir = g.next;
  const [dx, dy] = MOVE[dir];
  const head: Cell = [g.body[0][0] + dx, g.body[0][1] + dy];
  const eats = same(head, g.food);
  // The tail moves out of the way this tick unless the snake is growing.
  const rest = eats ? g.body : g.body.slice(0, -1);
  const hitsWall = head[0] < 0 || head[1] < 0 || head[0] >= SNAKE_W || head[1] >= SNAKE_H;
  if (hitsWall || rest.some((c) => same(c, head))) return { ...g, dir, over: true };
  const body = [head, ...rest];
  if (!eats) return { ...g, body, dir };
  const food = placeFood(body, rand);
  return { ...g, body, dir, score: g.score + 1, food: food ?? g.food, over: !food };
}
