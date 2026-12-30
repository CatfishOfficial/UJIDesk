import type { Win } from '../../state/types';
import { TOOLS } from '../../data/tools';
import { topicOfType } from '../../data/mathTopics';
import { nickOf } from '../../links/nick';

/** Short label for tray chips and switchers, using content where helpful. */
export function windowLabel(w: Win): string {
  const d = w.data;
  if (nickOf(w)) return nickOf(w);
  if (w.type === 'sticky' && typeof d.text === 'string' && d.text.trim()) return truncate(d.text.trim().split('\n')[0], 18);
  if (w.type === 'timer' && typeof d.endAt === 'number') {
    const left = Math.max(0, Math.round((d.endAt - Date.now()) / 1000));
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }
  // A math topic window goes by its topic and mode: "Lines · Two points".
  const topic = topicOfType(w.type);
  if (topic) return topic.modes.length > 1 ? `${topic.title} · ${topic.modes.find((m) => m.type === w.type)!.label}` : topic.title;
  return TOOLS[w.type].title;
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
