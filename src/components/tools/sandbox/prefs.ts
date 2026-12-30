/** The sandbox's own settings, kept between visits. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SandboxPrefs {
  /** Always snap to a 5 cm grid and 15° (Alt does it for one drag). */
  snap: boolean;
  /** Show velocity, net force and speed on everything. */
  details: boolean;
  setSnap: (v: boolean) => void;
  setDetails: (v: boolean) => void;
}

export const useSandboxPrefs = create<SandboxPrefs>()(
  persist(
    (set) => ({
      snap: false,
      details: false,
      setSnap: (snap) => set({ snap }),
      setDetails: (details) => set({ details }),
    }),
    // Version 2: snapping starts off (Alt snaps), and path previews are gone.
    { name: 'uji.sandbox.prefs', version: 2, migrate: () => ({ snap: false, details: false }), partialize: (s) => ({ snap: s.snap, details: s.details }) },
  ),
);
