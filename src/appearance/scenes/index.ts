import { chalk, court, drafting } from './drawn';
import { sand, shapes, transit } from './flat';
import { city, lanterns, meadow, pencils, pines, reef } from './pixels';
import type { Scene } from './kit';

export const SCENES = { drafting, chalk, court, transit, shapes, sand, city, meadow, reef, pines, lanterns, pencils } satisfies Record<string, Scene>;
export type SceneId = keyof typeof SCENES;
