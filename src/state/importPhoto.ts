import { create } from 'zustand';
import { useWorkspace } from './store';
import type { Reading } from '../data/reader/reading';

/**
 * The photo a problem came from, kept beside the tool it went into, so the
 * student can check the reading against it. Memory only: never synced, never
 * saved, gone on reload. A tool's photo goes when its window is gone for good
 * (closed past undo, or its desk left), on Next problem, or when another import
 * replaces it.
 */
export interface ImportedPhoto {
  /** What the reader was sent: a JPEG data URL, cropped if the student cropped it. */
  image: string;
  /** What it read, as sentences. */
  words: string;
  reading: Reading | null;
  model?: string;
  tier?: 'quick' | 'careful';
}

const usePhotos = create<Record<string, ImportedPhoto>>(() => ({}));

export const useImportedPhoto = (windowId: string): ImportedPhoto | null => usePhotos((s) => s[windowId] ?? null);

export function keepPhoto(windowId: string, photo: ImportedPhoto) {
  watchClosing();
  usePhotos.setState({ [windowId]: photo });
}

export function dropPhoto(windowId: string) {
  const all = usePhotos.getState();
  if (!all[windowId]) return;
  const rest = { ...all };
  delete rest[windowId];
  usePhotos.setState(rest, true);
}

let watching = false;
function watchClosing() {
  if (watching) return;
  watching = true;
  useWorkspace.subscribe((s) => {
    for (const id of Object.keys(usePhotos.getState())) {
      // A closed window that Undo or the bag can bring back keeps its photo until it can't.
      if (!s.windows[id] && !s.recentlyClosed.some((w) => w.id === id)) dropPhoto(id);
    }
  });
}
