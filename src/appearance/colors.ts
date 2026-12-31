/** The colors a drawn background gets, and mixing them. No drawing in here: the server code loads the palettes too. */
export interface SceneColors {
  dark: boolean;
  board: string;
  surface: string;
  ink: string;
  line: string;
  accent: string;
  pop: string;
  tints: string[];
}

export const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** a mixed into b. */
export const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
};
