/** What was said about one look (dev/LookReview.tsx). A note can stand alone or go with a yes or no. */
export interface Verdict {
  vote?: 'yes' | 'no';
  note?: string;
}
export type Verdicts = Record<string, Verdict | undefined>;

export const answered = (v?: Verdict) => !!v?.vote || !!v?.note?.trim();

/** Everything said, as text to paste into a chat. Every look is listed, answered or not. */
export function feedbackText(looks: { id: string; label: string }[], verdicts: Verdicts, now = new Date()): string {
  const groups: [string, (v?: Verdict) => boolean][] = [
    ['Yes, put it in', (v) => v?.vote === 'yes'],
    ['No, scrap it', (v) => v?.vote === 'no'],
    ['Note only, no yes or no yet', (v) => !v?.vote && answered(v)],
    ['Not answered', (v) => !answered(v)],
  ];
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const out = [`# UJI look feedback, ${day}`];
  for (const [title, fits] of groups) {
    const here = looks.filter((l) => fits(verdicts[l.id]));
    if (!here.length) continue;
    out.push('', `## ${title} (${here.length})`);
    for (const l of here) {
      const note = verdicts[l.id]?.note?.trim();
      out.push(`- ${l.label} [${l.id}]${note ? `: ${note.replace(/\s*\n\s*/g, ' / ')}` : ''}`);
    }
  }
  return `${out.join('\n')}\n`;
}
