import { drafting } from './blueprint';
import { shapes } from './flat';
import { sand } from './garden';
import { hills, pines } from './land';
import { meadow } from './meadow';
import { reef } from './reef';
import { city } from './city';
import type { Scene } from './kit';

export const SCENES = { drafting, shapes, sand, city, meadow, reef, pines, hills } satisfies Record<string, Scene>;
export type SceneId = keyof typeof SCENES;
