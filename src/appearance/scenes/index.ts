import { drafting, sand, shapes } from './flat';
import { hills, meadow, pines } from './land';
import { reef } from './reef';
import { city } from './city';
import type { Scene } from './kit';

export const SCENES = { drafting, shapes, sand, city, meadow, reef, pines, hills } satisfies Record<string, Scene>;
export type SceneId = keyof typeof SCENES;
