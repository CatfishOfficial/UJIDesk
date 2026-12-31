import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Copy, Download, Moon, StickyNote, Sun, X } from 'lucide-react';
import { appearanceOf, applyLook, LOOKS } from '../appearance/model';
import { setAppearance, useMode } from '../appearance/apply';
import { launchProblem } from '../state/problems';
import { useWorkspace } from '../state/store';
import type { Settings } from '../state/types';
import { useUI } from '../state/ui';
import { answered, feedbackText, type Verdict, type Verdicts } from './lookFeedback';
import './lookReview.css';

/**
 * Dev only (App.tsx leaves it out of a real build): wears each new look in turn
 * and collects a yes, a no and a note for it, then hands them over as text.
 * Opens from the backpack's Settings → Developer, or at /?looks. The desk's own
 * look comes back at the end. Kept in this browser, so a refresh carries on.
 */
/** All a yes by round 5 (2026-12-31). A new look not listed here is up for review. */
const DONE = ['primary', 'desktop', 'sand', 'deep', 'rain', 'snow', 'meadow', 'blueprint'];
const NEW_LOOKS = LOOKS.filter((l) => l.group !== 'first' && !DONE.includes(l.id));
const KEY = 'uji-dev-look-review-5';
const BEFORE = 'uji-dev-look-review-4';

interface Saved {
  open: boolean;
  /** Which look is on; one past the last is the summary. */
  at: number;
  verdicts: Verdicts;
  /** What to put back at the end. */
  before?: Partial<Pick<Settings, 'appearance' | 'font' | 'theme'>>;
  /** Windows put out so there was something to look at. */
  samples: string[];
}
const FRESH: Saved = { open: false, at: 0, verdicts: {}, samples: [] };

/** A tab left open through the change of rounds still holds the last round's answers. */
const lastRound = (s: Saved) => s.at > NEW_LOOKS.length || Object.keys(s.verdicts).some((id) => !NEW_LOOKS.some((l) => l.id === id));
/** Starts over, but remembers the look to put back at the end. */
const startOver = ({ open, before, samples }: Saved): Saved => ({ ...FRESH, open, before, samples });

function load(): Saved {
  try {
    const now = localStorage.getItem(KEY);
    const s: Saved = { ...FRESH, ...JSON.parse(now ?? localStorage.getItem(BEFORE) ?? '{}') };
    return !now || lastRound(s) ? startOver(s) : s;
  } catch {
    return FRESH;
  }
}

function wear(at: number) {
  const look = NEW_LOOKS[at];
  if (!look) return;
  setAppearance((a) => applyLook(a, look));
  useWorkspace.getState().setSettings({ font: look.font });
}

/** A look is hard to judge on a bare desk, so a bare one gets a few windows. */
function putOutSamples(): string[] {
  const ws = useWorkspace.getState();
  if (Object.values(ws.windows).some((w) => !w.minimized)) return [];
  const had = new Set(Object.keys(ws.windows));
  if (window.innerWidth > 900) {
    ws.openWindow('graph', { data: { equations: [{ id: 'look-1', text: 'y=x^2-3', color: '#6d74cf', visible: true }] } });
    ws.openWindow('sticky', { data: { text: 'Quiz on Friday', color: 'sun' } });
  }
  launchProblem('quadratic', { eq: 'x^2 - 5x + 6 = 0' });
  return Object.keys(useWorkspace.getState().windows).filter((id) => !had.has(id));
}

export default function LookReview() {
  const [s, setS] = useState(load);
  const [small, setSmall] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const note = useRef<HTMLTextAreaElement>(null);
  const mode = useMode();
  const toast = useUI((u) => u.toast);

  useEffect(() => {
    if (lastRound(s)) {
      if (s.open) wear(0);
      return setS(startOver(s));
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* Private window: it still works until the page closes. */
    }
  }, [s]);

  useEffect(() => {
    if (s.open) wear(s.at);
    const start = () => {
      const was = load();
      if (was.open) return;
      if (!NEW_LOOKS.length) return toast('Every look is decided.');
      const { appearance, font, theme } = useWorkspace.getState().settings;
      useUI.getState().setBackpack(false);
      const samples = putOutSamples();
      wear(was.at);
      setSmall(false);
      setS({ ...was, open: true, before: { appearance: appearanceOf(appearance), font: font ?? 'dreamdrunk', theme: theme ?? 'light' }, samples });
    };
    window.addEventListener('uji:review-looks', start);
    if (new URLSearchParams(location.search).has('looks')) {
      history.replaceState(null, '', location.pathname);
      start();
    }
    return () => window.removeEventListener('uji:review-looks', start);
  }, []);

  if (!s.open) return null;

  const look = NEW_LOOKS[s.at];
  const mine: Verdict = (look && s.verdicts[look.id]) || {};
  const go = (at: number, verdicts = s.verdicts) => {
    wear(at);
    setNoteOpen(false);
    setS({ ...s, at, verdicts });
  };
  const judge = (patch: Verdict) => ({ ...s.verdicts, [look.id]: { ...mine, ...patch } });
  const vote = (v: 'yes' | 'no') => {
    // Pressing it again takes it back.
    if (mine.vote === v) return setS({ ...s, verdicts: judge({ vote: undefined }) });
    const verdicts = judge({ vote: v });
    const open = (i: number) => !answered(verdicts[NEW_LOOKS[i].id]);
    const order = NEW_LOOKS.map((_, i) => (s.at + 1 + i) % NEW_LOOKS.length);
    go(order.find(open) ?? NEW_LOOKS.length, verdicts);
  };
  const close = () => {
    const ws = useWorkspace.getState();
    for (const id of s.samples) if (ws.windows[id]) ws.closeWindow(id);
    if (s.before) ws.setSettings(s.before);
    setS({ ...s, open: false, at: look ? s.at : 0, before: undefined, samples: [] });
  };
  const text = () => feedbackText(NEW_LOOKS, s.verdicts);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      toast('Copied. Paste it to Claude.');
    } catch {
      toast('Couldn’t copy. Use Save as a file.');
    }
  };
  const save = () => {
    const url = URL.createObjectURL(new Blob([text()], { type: 'text/markdown' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'uji-look-feedback.md' });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const count = NEW_LOOKS.filter((l) => answered(s.verdicts[l.id])).length;
  const showNote = noteOpen || !!mine.note;

  return (
    <section className="lkr" aria-label="Look review">
      <header className="lkr-head">
        <strong>{look ? look.label : NEW_LOOKS.length ? 'All your answers' : 'Every look is decided'}</strong>
        <span className="lkr-count">{!NEW_LOOKS.length ? '' : look ? `${s.at + 1} of ${NEW_LOOKS.length}` : `${count} of ${NEW_LOOKS.length}`}</span>
        <button type="button" className="lkr-icon" onClick={() => useWorkspace.getState().setSettings({ theme: mode === 'dark' ? 'light' : 'dark' })} aria-label={mode === 'dark' ? 'See it light' : 'See it dark'} title={mode === 'dark' ? 'See it light' : 'See it dark'}>
          {mode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button type="button" className="lkr-icon" onClick={() => setSmall(!small)} aria-expanded={!small} aria-label={small ? 'Show the review' : 'Shrink the review'} title={small ? 'Show' : 'Shrink'}>
          {small ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <button type="button" className="lkr-icon" onClick={close} aria-label="Close and put my look back" title="Close and put my look back">
          <X size={16} />
        </button>
      </header>

      {!small && look && (
        <>
          <p className="lkr-blurb">{look.blurb}</p>
          <div className="lkr-votes">
            <button type="button" className="lkr-vote lkr-yes" aria-pressed={mine.vote === 'yes'} onClick={() => vote('yes')}>
              <Check size={16} /> Yes, put it in
            </button>
            <button type="button" className="lkr-vote lkr-no" aria-pressed={mine.vote === 'no'} onClick={() => vote('no')}>
              <X size={16} /> No, scrap it
            </button>
            <button
              type="button"
              className="lkr-vote lkr-note"
              aria-pressed={!!mine.note}
              onClick={() => {
                setNoteOpen(true);
                window.setTimeout(() => note.current?.focus());
              }}
            >
              <StickyNote size={16} /> {mine.note ? 'Edit note' : 'Add a note'}
            </button>
          </div>
          {showNote && <textarea ref={note} className="lkr-text" rows={3} value={mine.note ?? ''} onChange={(e) => setS({ ...s, verdicts: judge({ note: e.target.value }) })} placeholder="What would you change?" aria-label={`Note about ${look.label}`} />}
          <footer className="lkr-foot">
            <button type="button" className="lkr-icon" disabled={s.at === 0} onClick={() => go(s.at - 1)} aria-label="Previous look" title="Previous">
              <ArrowLeft size={16} />
            </button>
            <div className="lkr-dots">
              {NEW_LOOKS.map((l, i) => (
                <button key={l.id} type="button" className="lkr-dot" data-v={colorOf(s.verdicts[l.id])} aria-current={i === s.at} onClick={() => go(i)} aria-label={l.label} title={l.label} />
              ))}
            </div>
            <button type="button" className="lkr-icon" onClick={() => go(s.at + 1)} aria-label={s.at === NEW_LOOKS.length - 1 ? 'See all your answers' : 'Next look'} title={s.at === NEW_LOOKS.length - 1 ? 'All your answers' : 'Next'}>
              <ArrowRight size={16} />
            </button>
          </footer>
          <button type="button" className="lkr-link" onClick={() => go(NEW_LOOKS.length)}>
            See all answers and export
          </button>
        </>
      )}

      {!small && !look && NEW_LOOKS.length > 0 && (
        <>
          <ul className="lkr-list">
            {NEW_LOOKS.map((l, i) => {
              const v = s.verdicts[l.id];
              return (
                <li key={l.id}>
                  <button type="button" onClick={() => go(i)}>
                    <i className="lkr-dot" data-v={colorOf(v)} />
                    <span>
                      {l.label} <em>{v?.vote === 'yes' ? 'Yes' : v?.vote === 'no' ? 'No' : v?.note?.trim() ? 'Note only' : 'Not answered'}</em>
                      {v?.note?.trim() && <small>{v.note}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="lkr-votes">
            <button type="button" className="lkr-vote lkr-main" onClick={copy}>
              <Copy size={16} /> Copy for Claude
            </button>
            <button type="button" className="lkr-vote" onClick={save}>
              <Download size={16} /> Save as a file
            </button>
          </div>
        </>
      )}
    </section>
  );
}

const colorOf = (v?: Verdict) => v?.vote ?? (v?.note?.trim() ? 'note' : undefined);
