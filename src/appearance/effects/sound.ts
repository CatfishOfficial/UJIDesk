// Customize → Sound: a little sound pack for button presses (React Bits sound recipes).
import { useEffect } from 'react';
import { playSound, preloadSound, type Recipe } from '../../vendor/react-bits/sounds/react-bits-sound';
import coin from '../../vendor/react-bits/sounds/coin';
import pixel from '../../vendor/react-bits/sounds/pixel';
import bitflip from '../../vendor/react-bits/sounds/bitflip';
import blop from '../../vendor/react-bits/sounds/blop';
import boop from '../../vendor/react-bits/sounds/boop';
import confetti from '../../vendor/react-bits/sounds/confetti';
import stamp from '../../vendor/react-bits/sounds/stamp';
import nib from '../../vendor/react-bits/sounds/nib';
import pebble from '../../vendor/react-bits/sounds/pebble';
import glint from '../../vendor/react-bits/sounds/glint';
import bubble from '../../vendor/react-bits/sounds/bubble';
import dew from '../../vendor/react-bits/sounds/dew';
import halo from '../../vendor/react-bits/sounds/halo';
import tink from '../../vendor/react-bits/sounds/tink';
import wink from '../../vendor/react-bits/sounds/wink';
import type { SoundId } from '../model';

type Pack = { primary: Recipe; key: Recipe; tap: Recipe };
export const PACKS: Record<Exclude<SoundId, 'off'>, Pack> = {
  candy: { primary: confetti, key: boop, tap: blop },
  arcade: { primary: coin, key: pixel, tap: bitflip },
  paper: { primary: stamp, key: nib, tap: pebble },
  bubble: { primary: glint, key: bubble, tap: dew },
  night: { primary: halo, key: tink, tap: wink },
};

let current: SoundId = 'off';
/** Whether a pack is on (the title decode plays its own sound only then). */
export const sfxOn = () => current !== 'off';

const play = (r: Recipe, volume: number, variation = 0) => void playSound(r, { volume, variation }).catch(() => {});

/** Plays one pack's three sounds in a row: Customize's preview. */
export function previewPack(id: SoundId) {
  if (id === 'off') return;
  const p = PACKS[id];
  play(p.tap, -10);
  window.setTimeout(() => play(p.key, -8), 180);
  window.setTimeout(() => play(p.primary, -6), 380);
}

/** Plays the pack's sound for whatever button was pressed. */
export function useSoundPack(id: SoundId) {
  useEffect(() => {
    current = id;
    if (id === 'off') return;
    const pack = PACKS[id];
    Object.values(pack).forEach((r) => preloadSound(r));
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      // Customize plays its own previews.
      if (!t || t.closest('[data-no-sfx]')) return;
      if (t.closest('.btn-primary, .key-eq')) play(pack.primary, -6);
      else if (t.closest('.calc-key')) play(pack.key, -8, 0.4);
      else if (t.closest('button, [role="radio"], [role="tab"]')) play(pack.tap, -10, 0.3);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      current = 'off';
    };
  }, [id]);
}
