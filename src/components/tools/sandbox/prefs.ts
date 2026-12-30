/**
 * The sandbox's own settings, shared by its top bar and the backpack's
 * Settings tab, and kept between visits.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SandboxPrefs {
  /** Snap things to a 5 cm grid while placing and dragging. */
  snap: boolean;
  /** Show faint paths of where things will go before you press Play. */
  paths: boolean;
  setSnap: (v: boolean) => void;
  setPaths: (v: boolean) => void;
}

export const useSandboxPrefs = create<SandboxPrefs>()(
  persist(
    (set) => ({
      snap: true,
      paths: true,
      setSnap: (snap) => set({ snap }),
      setPaths: (paths) => set({ paths }),
    }),
    { name: 'uji.sandbox.prefs', version: 1, partialize: (s) => ({ snap: s.snap, paths: s.paths }) },
  ),
);
