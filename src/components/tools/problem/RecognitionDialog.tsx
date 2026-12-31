import { Lattice } from '../../ui/Lattice';
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Camera, X, ArrowLeft, ArrowRight, Info, Sparkles, Crop } from 'lucide-react';
import { PixelIcon } from '../../ui/pixel-icons/PixelIcon';
import { HandCircle } from '../../ui/HandDrawn';
import { TOOL_ICONS } from '../../ui/icons';
import { useUI } from '../../../state/ui';
import { TOOLS } from '../../../data/tools';
import { RECOGNIZABLE_BY_KIND, RECOGNIZABLE_TOOLS, UI_EXAMPLES, type RecognitionKind } from '../../../data/reader/tools';
import { handPickedInputs, locateUncertain, type UncertainSpan } from '../../../data/reader/check';
import { describe, factText, findText } from '../../../data/reader/reading';
import type { Route } from '../../../data/reader/route';
import { asksWhichOne, better, doubtsFor, guessOf, needsSecondLook, opensStraightAway, resultFrom, resultFromWords, type ReadResult, type ReadTier, type ToolGuess } from '../../../data/reader/client';
import type { ImportedPhoto } from '../../../state/importPhoto';
import { authHeaders } from '../../../state/supabase';
import { readReply } from './readReply';
import { encodeImage, normalizeBox, photoKey, type Box } from './image';
import { ReportMisread } from './ReportMisread';

export type { RecognitionKind };

export interface RecognitionResult {
  text: string;
  /** Present when the reader (or the student, picking a tool) knows which tool and fields match. */
  structured?: ToolGuess;
  /** The photo it came from, to keep beside the tool. */
  photo?: ImportedPhoto;
}

interface Props {
  kind: RecognitionKind;
  initialImage?: string | null;
  /** Places the problem in a tool. False when nothing recognizes it: the dialog stays open and asks which tool it's for. */
  onUse: (result: RecognitionResult) => boolean;
  onClose: () => void;
}

/** The long edge of what's sent, in pixels. */
const MAX_EDGE = 1024;
/** Every read answers within 30 seconds (the server stops itself just before), however the network behaves. */
const WATCHDOG_MS = 30_000;

const ANY_COPY = { label: 'The problem', placeholder: UI_EXAMPLES.importAny };
const STOPPED_NOTE = 'The reader stopped early, but here’s what it read. Check it, then use it.';
const NOT_MATH = "That doesn't look like a problem UJI knows. Type it in below.";

type Stage = 'source' | 'camera' | 'review';

interface State {
  stage: Stage;
  /** The photo as it came in (crops are cut from it), all of it at the size sent, and what was last sent. */
  photo: { original: string; whole: string; sent: string } | null;
  /** A read under way. `again` is the quick reading the careful reader is taking a second look at. */
  busy: { tier: ReadTier; words: string; again: ReadResult | null } | null;
  /** The reading on screen. */
  shown: ReadResult | null;
  /** The careful reader has read this photo. */
  carefulDone: boolean;
  /** A line above the reading: it stopped early, the closer look didn't work. */
  note: string | null;
  /** A careful read the student asked for didn't work. */
  retryError: string | null;
  text: string;
  /** The student would rather fix the words than take the reader's tool guess. */
  byHand: boolean;
  /** Nothing recognized the text: the student picks the tool. */
  unplaced: boolean;
  cropping: boolean;
  /** On a worksheet: the student said the reader read the problem they meant. */
  confirmed: boolean;
  error: string | null;
}

const START: State = {
  stage: 'source',
  photo: null,
  busy: null,
  shown: null,
  carefulDone: false,
  note: null,
  retryError: null,
  text: '',
  byHand: false,
  unplaced: false,
  cropping: false,
  confirmed: false,
  error: null,
};

type Action =
  | { type: 'stage'; stage: Stage }
  | { type: 'error'; error: string | null }
  /** A new problem, nothing carried over: typed text, a photo still loading, or one that wouldn't load. */
  | { type: 'fresh'; text?: string; note?: string; loading?: boolean }
  /** A photo to read: a new one, or a crop of the last. */
  | { type: 'photo'; photo: NonNullable<State['photo']> }
  | { type: 'reading'; tier: ReadTier; again: ReadResult | null }
  | { type: 'words'; words: string }
  | { type: 'show'; result: ReadResult; note?: string | null; careful?: boolean }
  | { type: 'failed'; tier: ReadTier; error: string }
  | { type: 'text'; text: string }
  | { type: 'byHand' }
  | { type: 'unplaced' }
  | { type: 'cropping'; on: boolean }
  | { type: 'confirmed' };

function reduce(s: State, a: Action): State {
  switch (a.type) {
    case 'stage':
      return { ...s, stage: a.stage, error: null, cropping: false, busy: a.stage === 'review' ? s.busy : null };
    case 'error':
      return { ...s, error: a.error };
    case 'fresh':
      return { ...START, stage: 'review', text: a.text ?? '', note: a.note ?? null, busy: a.loading ? { tier: 'quick', words: '', again: null } : null };
    case 'photo':
      return { ...START, stage: 'review', photo: a.photo };
    case 'reading':
      return { ...s, busy: { tier: a.tier, words: '', again: a.again }, retryError: null, cropping: false, unplaced: false };
    case 'words':
      return s.busy ? { ...s, busy: { ...s.busy, words: a.words } } : s;
    case 'show': {
      const r = a.result;
      return {
        ...s,
        busy: null,
        shown: r,
        note: a.note ?? (r.reading.notMath ? NOT_MATH : r.stopped ? STOPPED_NOTE : null),
        carefulDone: s.carefulDone || r.tier === 'careful' || !!a.careful,
        text: r.reading.notMath ? '' : describe(r.reading),
        byHand: false,
        unplaced: false,
      };
    }
    case 'failed':
      // A careful read the student asked for: the reading on screen stays, with the error under the button.
      return a.tier === 'careful' && s.shown ? { ...s, busy: null, retryError: a.error } : { ...s, busy: null, note: a.error };
    case 'text':
      return { ...s, text: a.text, unplaced: false };
    case 'byHand':
      return { ...s, byHand: true };
    case 'unplaced':
      return { ...s, unplaced: true };
    case 'cropping':
      return { ...s, cropping: a.on };
    case 'confirmed':
      return { ...s, confirmed: true };
  }
}

/** The text cut into plain and unsure stretches, so each unsure stretch gets one circle, not one per character. */
function stretches(text: string, spans: UncertainSpan[]): { text: string; unsure: boolean }[] {
  const out: { text: string; unsure: boolean }[] = [];
  let at = 0;
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    if (s.end <= at) continue;
    if (s.start > at) out.push({ text: text.slice(at, s.start), unsure: false });
    out.push({ text: text.slice(Math.max(at, s.start), s.end), unsure: true });
    at = s.end;
  }
  if (at < text.length) out.push({ text: text.slice(at), unsure: false });
  return out;
}

const specOf = (type: string) => RECOGNIZABLE_TOOLS.find((t) => t.type === type)?.spec ?? {};

/** "Base 1: 4 · Height: 5", skipping blanks, in the tool's own words. */
function describeInputs(route: Route): string {
  const spec = specOf(route.type);
  return Object.entries(route.inputs)
    .filter(([, value]) => value)
    .map(([field, value]) => `${spec[field]?.label ?? field}: ${value}`)
    .join('  ·  ');
}

/** Fields by their labels: "y₁ and x₂". */
function listLabels(type: string, fields: string[]): string {
  const spec = specOf(type);
  const names = fields.map((f) => spec[f]?.label ?? f);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('#', String(n)));

/**
 * Brings a problem in from a photo or text. A photo goes to a reader (see
 * api/recognize.ts) that copies the problem down, never solving it; the code in
 * src/data/reader works out which tool it is. When nothing is in doubt, the
 * tool opens straight away with what was read in its fields. When UJI's checks
 * catch something, the photo is read once more, carefully, and then the
 * student checks the reading here. A failed read just means more typing; it
 * never blocks the tool.
 */
export function RecognitionDialog({ kind, initialImage, onUse, onClose }: Props) {
  const [s, dispatch] = useReducer(reduce, initialImage ? { ...START, stage: 'review' as Stage } : START);
  /** Goes up with every new photo, crop, Back or close, so a reply for an older one is dropped. */
  const run = useRef(0);
  const ctrl = useRef<AbortController | null>(null);
  /** The student skipped the second look. */
  const skipped = useRef(false);
  /** Object URLs this window made or was handed, freed when it closes. */
  const owned = useRef(new Set<string>());
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  const pickRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const rightRef = useRef<HTMLButtonElement>(null);

  const copy = RECOGNIZABLE_BY_KIND[kind] ?? ANY_COPY;
  const shown = s.shown;
  const asking = !!shown && !s.confirmed && asksWhichOne(shown);
  /** The reader's tool guess, unless the student would rather fix it by hand. */
  const route = shown && !s.byHand && !asking ? shown.route : null;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };
  /** Drops any read under way: the server stops reading too, so nobody pays for it. */
  const cancelRead = () => {
    run.current++;
    ctrl.current?.abort();
  };
  const freeing = useRef(0);
  useEffect(() => {
    // While developing, React closes and reopens every window once: the photo has to survive that.
    window.clearTimeout(freeing.current);
    return () => {
      cancelRead();
      stopCamera();
      freeing.current = window.setTimeout(() => {
        for (const url of owned.current) URL.revokeObjectURL(url);
      }, 0);
    };
  }, []);
  useEffect(() => {
    if (s.stage === 'source') firstRef.current?.focus();
  }, [s.stage]);
  // In review there's one way forward: the worksheet question, the tool the reader picked, or the text box.
  useEffect(() => {
    if (s.stage !== 'review' || s.busy || s.cropping) return;
    if (asking) rightRef.current?.focus();
    else if (route) openRef.current?.focus();
    else textRef.current?.focus();
  }, [s.stage, !!s.busy, s.cropping, asking, !!route]);
  useEffect(() => {
    if (s.unplaced) pickRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [s.unplaced]);
  // The text box grows with what's in it: a figure's reading runs to a few lines.
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  });

  // Pasting an image anywhere while the dialog is open reads it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        void loadImage(URL.createObjectURL(file));
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  // A screenshot pasted straight into an already-open tool arrives as an initial image.
  useEffect(() => {
    if (initialImage) void loadImage(initialImage);
  }, []);

  /** One read of the photo. Null when it no longer matters (a newer photo, a skip, a close). */
  const readOnce = async (image: string, tier: ReadTier, doubts: string[], again: ReadResult | null): Promise<ReadResult | { error: string } | null> => {
    const mine = run.current;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    skipped.current = false;
    dispatch({ type: 'reading', tier, again });
    // The words streamed in so far, so a read that breaks off still leaves what it saw.
    let words = '';
    const watchdog = setTimeout(() => c.abort(), WATCHDOG_MS);
    let out: ReadResult | { error: string };
    try {
      const res = await fetch('/api/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ image, kind, tier, doubts }),
        signal: c.signal,
      });
      const reply = await readReply(res, (t) => {
        words = t;
        if (mine === run.current) dispatch({ type: 'words', words: t });
      });
      const error = typeof reply.data.error === 'string' ? reply.data.error : '';
      out = (reply.ok && resultFrom(reply.data, tier, kind)) || resultFromWords(words, tier, kind) || { error: error || (tier === 'careful' ? "The careful read didn't work. Fix the reading by hand below." : "Couldn't read that photo. Type it in below.") };
    } catch {
      out = resultFromWords(words, tier, kind) ?? { error: c.signal.aborted ? 'The reader took too long. Try again, or type it in below.' : "Couldn't reach the reader. Type it in below." };
    } finally {
      clearTimeout(watchdog);
    }
    if (mine !== run.current || skipped.current) return null;
    return out;
  };

  /** Opens the tool with a reading. False when nothing could take it. */
  const use = (r: ReadResult, image: string): boolean => {
    if (!r.route) return false;
    const words = describe(r.reading);
    const ok = onUse({ text: words, structured: guessOf(r.route), photo: { image, words, reading: r.reading, model: r.model, tier: r.tier } });
    if (ok && r.route.setup) useUI.getState().toast(`From your photo: ${r.route.setup}`);
    return ok;
  };

  /**
   * After a reading comes in: on a worksheet, ask whether it's the right
   * problem; then open the tool if nothing's in doubt, or read it once more,
   * carefully, when UJI's checks caught something; else show it.
   */
  const settle = async (r: ReadResult, image: string, confirmed: boolean) => {
    const opens = (x: ReadResult) => opensStraightAway(x) && (confirmed || !asksWhichOne(x));
    if (!confirmed && asksWhichOne(r)) return dispatch({ type: 'show', result: r });
    if (opens(r) && use(r, image)) return;
    if (!needsSecondLook(r)) return dispatch({ type: 'show', result: r });
    const again = await readOnce(image, 'careful', doubtsFor(r), r);
    if (!again) return;
    // The closer look didn't work (too many at once, say): the first reading, with why.
    if ('error' in again) return dispatch({ type: 'show', result: r, note: again.error });
    if (opens(again) && use(again, image)) return;
    dispatch({ type: 'show', result: better(r, again), careful: true });
  };

  const readPhoto = async (image: string) => {
    const r = await readOnce(image, 'quick', [], null);
    if (!r) return;
    if ('error' in r) return dispatch({ type: 'failed', tier: 'quick', error: r.error });
    await settle(r, image, false);
  };

  /** "Read it more carefully": the student thinks the reading is wrong, so the careful one shows, whatever it says. */
  const readCarefully = async () => {
    if (!s.photo) return;
    const image = s.photo.sent;
    const r = await readOnce(image, 'careful', s.shown ? doubtsFor(s.shown) : [], null);
    if (!r) return;
    if ('error' in r) return dispatch({ type: 'failed', tier: 'careful', error: r.error });
    if (opensStraightAway(r) && (s.confirmed || !asksWhichOne(r)) && use(r, image)) return;
    dispatch({ type: 'show', result: r });
  };

  /** Shows the quick reading instead of waiting for the second look. */
  const skipSecondLook = () => {
    const first = s.busy?.again;
    if (!first) return;
    skipped.current = true;
    ctrl.current?.abort();
    dispatch({ type: 'show', result: first });
  };

  const loadImage = async (url: string) => {
    cancelRead();
    const mine = run.current;
    if (url.startsWith('blob:')) owned.current.add(url);
    dispatch({ type: 'fresh', loading: true });
    try {
      const sent = await encodeImage(url, MAX_EDGE);
      if (mine !== run.current) return;
      dispatch({ type: 'photo', photo: { original: url, whole: sent, sent } });
      await readPhoto(sent);
    } catch {
      if (mine === run.current) dispatch({ type: 'fresh', note: "Couldn't load that image. Type the problem in below." });
    }
  };

  /** Reads just the part of the photo in the box, cut from the photo as it came in. */
  const readPart = async (box: Box) => {
    const p = s.photo;
    if (!p) return;
    cancelRead();
    const mine = run.current;
    try {
      const sent = await encodeImage(p.original, MAX_EDGE, box);
      if (mine !== run.current) return;
      dispatch({ type: 'photo', photo: { ...p, sent } });
      await readPhoto(sent);
    } catch {
      if (mine === run.current) dispatch({ type: 'error', error: "Couldn't crop that photo. Type the problem in below." });
    }
  };

  const startCamera = async () => {
    dispatch({ type: 'error', error: null });
    if (!navigator.mediaDevices?.getUserMedia) {
      dispatch({ type: 'error', error: "This browser can't use a camera here. Upload a photo instead." });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      dispatch({ type: 'stage', stage: 'camera' });
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch (e) {
      const name = (e as DOMException)?.name;
      dispatch({
        type: 'error',
        error:
          name === 'NotAllowedError'
            ? 'Camera permission was declined. You can upload a photo instead.'
            : name === 'NotFoundError'
              ? 'No camera found. Upload or paste an image instead.'
              : "The camera didn't start. Upload or paste an image instead.",
      });
    }
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    stopCamera();
    void loadImage(c.toDataURL('image/jpeg', 0.9));
  };

  const pasteFromClipboard = async () => {
    dispatch({ type: 'error', error: null });
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) {
          await loadImage(URL.createObjectURL(await item.getType(type)));
          return;
        }
        if (item.types.includes('text/plain')) {
          const t = await (await item.getType('text/plain')).text();
          cancelRead();
          dispatch({ type: 'fresh', text: t.trim() });
          return;
        }
      }
      dispatch({ type: 'error', error: 'Nothing pasteable on the clipboard. Copy a screenshot first.' });
    } catch {
      dispatch({ type: 'error', error: 'The browser blocked clipboard access. Press Ctrl+V (⌘V) instead.' });
    }
  };

  const close = () => {
    stopCamera();
    onClose();
  };

  /** The text box, as the problem: a photo's words keep the photo with them. */
  const submitText = () => {
    const text = s.text.replace(/\s+/g, ' ').trim();
    if (text && !onUse({ text, ...(s.photo ? { photo: { image: s.photo.sent, words: text, reading: null } } : {}) })) dispatch({ type: 'unplaced' });
  };

  const reading = shown?.reading;
  const facts = reading ? [...reading.facts.map(factText), findText(reading.find)].filter(Boolean).join(' ') : '';
  const spans = reading ? locateUncertain(reading.problem, reading.unsure) : [];
  const doubts = shown?.route?.doubts ?? [];
  /** The reading card: always beside a tool guess; without one, only to point out what's unsure. */
  const showReading = !!reading && !reading.notMath && (!!route || asking || spans.length > 0 || doubts.length > 0);

  return (
    <div
      className="recog"
      role="dialog"
      aria-modal="true"
      aria-label="Import a problem"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        if (s.cropping) dispatch({ type: 'cropping', on: false });
        else close();
      }}
    >
      <header className="recog-head">
        {s.stage !== 'source' ? (
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => {
              stopCamera();
              cancelRead();
              dispatch({ type: 'stage', stage: 'source' });
            }}
          >
            <ArrowLeft size={14} /> Back
          </button>
        ) : (
          <strong>Bring in a problem</strong>
        )}
        <button type="button" className="btn btn-quiet btn-sm btn-icon" aria-label="Close import" onClick={close}>
          <X size={15} />
        </button>
      </header>

      {s.stage === 'source' && (
        <div className="recog-sources">
          <button ref={firstRef} type="button" className="recog-source glisten" onClick={startCamera}>
            <PixelIcon name="camera" size={30} /> <span>Take a photo</span>
          </button>
          <button type="button" className="recog-source" onClick={() => fileRef.current?.click()}>
            <PixelIcon name="picture" size={30} /> <span>Upload an image</span>
          </button>
          <button type="button" className="recog-source" onClick={pasteFromClipboard}>
            <PixelIcon name="clipboard" size={30} /> <span>Paste a screenshot</span>
          </button>
          <button
            type="button"
            className="recog-source"
            onClick={() => {
              cancelRead();
              dispatch({ type: 'fresh' });
            }}
          >
            <PixelIcon name="keyboard" size={30} /> <span>Paste or type text</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadImage(URL.createObjectURL(f));
              e.target.value = '';
            }}
          />
          <p className="recog-honest">
            <Info size={14} aria-hidden="true" /> A photo is sent to a reader that copies the problem down. When UJI is sure of every number, the tool opens with what it read, ready to fix; when it isn't, you check it here first.
          </p>
        </div>
      )}

      {s.stage === 'camera' && (
        <div className="recog-camera">
          <video ref={videoRef} playsInline muted aria-label="Camera preview" />
          <div className="recog-row">
            <button type="button" className="btn btn-primary" onClick={capture}>
              <Camera size={15} /> Capture
            </button>
          </div>
        </div>
      )}

      {s.stage === 'review' && (
        <form
          className="recog-review"
          onSubmit={(e) => {
            e.preventDefault();
            submitText();
          }}
        >
          {s.photo && s.cropping && <CropBox image={s.photo.whole} onDone={(box) => void readPart(box)} onCancel={() => dispatch({ type: 'cropping', on: false })} />}
          {s.photo && !s.cropping && (
            <div className="recog-photo">
              <img className="recog-image" src={s.photo.sent} alt="The problem you brought in" />
              {!s.busy && !asking && (
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => dispatch({ type: 'cropping', on: true })} title="Draw a box around one problem, and UJI reads just that">
                  <Crop size={14} aria-hidden="true" /> {s.photo.sent === s.photo.whole ? 'Crop to one problem' : 'Crop again'}
                </button>
              )}
            </div>
          )}

          {s.busy && (
            <>
              <p className="recog-honest" aria-live="polite">
                <Lattice label={s.busy.again ? 'Something didn’t add up. Taking a closer look…' : s.busy.tier === 'careful' ? 'Reading it again, more carefully…' : 'Reading your photo…'} />
              </p>
              {s.busy.words && (
                // Not announced word by word to screen readers; the finished reading is.
                <div className="recog-reading recog-live" aria-hidden="true">
                  <span className="tag">Reading so far</span>
                  <p className="recog-reading-line">
                    {s.busy.words}
                    <span className="recog-caret" />
                  </p>
                </div>
              )}
              {s.busy.again && (
                <button type="button" className="btn btn-quiet btn-sm recog-skip" onClick={skipSecondLook}>
                  Skip, I’ll check it myself
                </button>
              )}
            </>
          )}

          {!s.busy && !s.cropping && (
            <>
              {s.note && (
                <p className="recog-honest" aria-live="polite">
                  <Info size={14} aria-hidden="true" /> {s.note}
                </p>
              )}

              {asking && reading && (
                <div className="recog-which" role="group" aria-label="Which problem">
                  <p className="small">
                    Your photo has {plural(reading.others, 'another problem', '# other problems')} on it. UJI read this one. Is it the one you want?
                  </p>
                  <div className="recog-row">
                    <button
                      ref={rightRef}
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (!shown || !s.photo) return;
                        dispatch({ type: 'confirmed' });
                        void settle(shown, s.photo.sent, true);
                      }}
                    >
                      That’s the right one
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'cropping', on: true })}>
                      <Crop size={14} aria-hidden="true" /> Crop to another one
                    </button>
                  </div>
                </div>
              )}

              {showReading && reading && (
                <div className="recog-reading" aria-live="polite">
                  <span className="tag">
                    What UJI read{shown?.tier === 'careful' ? ', carefully' : ''}
                    {spans.length ? ': check the circled bits' : ''}
                  </span>
                  {reading.problem && (
                    <p className="recog-reading-line recog-words">
                      {stretches(reading.problem, spans).map((x, i) =>
                        x.unsure ? (
                          <span key={i} className="recog-uncertain">
                            {x.text}
                            <HandCircle tone="coral" />
                          </span>
                        ) : (
                          <span key={i}>{x.text}</span>
                        ),
                      )}
                    </p>
                  )}
                  {facts && (
                    <p className="small recog-facts">
                      <span className="muted">From the figure:</span> {facts}
                    </p>
                  )}
                  {spans.map((u, i) => (
                    <p key={i} className="hand recog-reading-note">
                      Not sure about “{reading.problem.slice(u.start, u.end)}”. {u.note}
                    </p>
                  ))}
                  {doubts.length > 0 && (
                    <ul className="recog-doubts">
                      {doubts.map((d, i) => (
                        <li key={i} className="small">
                          <Info size={13} aria-hidden="true" /> {d}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {route && (
                <div className="recog-reading">
                  <span className="tag tag-accent">Looks like: {TOOLS[route.type]?.title ?? route.type}</span>
                  {route.setup && <p className="small recog-setup">{route.setup}</p>}
                  <p className="muted small">{describeInputs(route)}</p>
                  {route.emptied.length > 0 && (
                    <p className="small recog-unsure">
                      <Info size={13} aria-hidden="true" /> Couldn't be sure of {listLabels(route.type, route.emptied)}. Fill {route.emptied.length === 1 ? 'it' : 'them'} in once it opens.
                    </p>
                  )}
                  <div className="recog-row">
                    <button ref={openRef} type="button" className="btn btn-primary" onClick={() => shown && s.photo && use(shown, s.photo.sent)}>
                      Open in {TOOLS[route.type]?.title ?? 'the tool'} <ArrowRight size={15} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => dispatch({ type: 'byHand' })}>
                      Fix it by hand instead
                    </button>
                  </div>
                </div>
              )}

              {!route && !asking && (
                <>
                  <label className="field-label" htmlFor="recog-text">
                    {copy.label}
                  </label>
                  <textarea
                    id="recog-text"
                    ref={textRef}
                    className="field field-math recog-text"
                    rows={1}
                    value={s.text}
                    placeholder={copy.placeholder}
                    onChange={(e) => dispatch({ type: 'text', text: e.target.value })}
                    onKeyDown={(e) => {
                      // Enter uses it, as in a one-line box; Shift+Enter starts a new line.
                      if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      submitText();
                    }}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <div className="recog-row">
                    <span style={{ flex: 1 }} />
                    <button type="submit" className="btn btn-primary" disabled={!s.text.trim()}>
                      Use this problem
                    </button>
                  </div>
                </>
              )}

              {!route && !asking && s.unplaced && (
                <div ref={pickRef} className="recog-pick" role="group" aria-label="Pick a tool for this problem">
                  <p className="hand quick-unsure">Not sure which tool that is. Pick one:</p>
                  <div className="quick-tools recog-pick-tools">
                    {RECOGNIZABLE_TOOLS.map((t) => {
                      const I = TOOL_ICONS[t.type];
                      const text = s.text.replace(/\s+/g, ' ').trim();
                      return (
                        <button
                          key={t.type}
                          type="button"
                          className="quick-tool"
                          title={TOOLS[t.type].description}
                          onClick={() => onUse({ text, structured: { type: t.type, inputs: handPickedInputs(t.type, text) }, ...(s.photo ? { photo: { image: s.photo.sent, words: text, reading: null } } : {}) })}
                        >
                          <I size={26} />
                          <span>{TOOLS[t.type].title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* The careful reader has one go per photo; a crop is a new photo. */}
              {s.photo && !asking && !s.carefulDone && (
                <div className="recog-retry">
                  <button type="button" className="btn btn-sm" onClick={() => void readCarefully()} title="Reads the same photo again, thinking it through more. Still under 30 seconds.">
                    <Sparkles size={14} aria-hidden="true" /> Not right? Read it more carefully
                  </button>
                  {s.retryError && <p className="field-error">{s.retryError}</p>}
                </div>
              )}
              {s.photo && s.carefulDone && s.retryError && <p className="field-error">{s.retryError}</p>}
              {s.photo && !asking && <ReportMisread key={photoKey(s.photo.sent)} photo={s.photo.sent} reading={shown?.reading ?? null} model={shown?.model} />}
            </>
          )}
        </form>
      )}

      {s.error && <p className="field-error recog-error">{s.error}</p>}
    </div>
  );
}

/**
 * The whole photo, to draw a box around the one problem to read. The box is
 * kept as fractions of the photo, so it can be cut from the full-size original.
 */
function CropBox({ image, onDone, onCancel }: { image: string; onDone: (box: Box) => void; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const at = (e: ReactPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const live = drag ? normalizeBox(drag.a, drag.b, 0) : box;
  return (
    <div className="recog-crop">
      <p className="small muted">Drag a box around the problem you want.</p>
      <div
        ref={ref}
        className="recog-crop-area"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = at(e);
          setDrag({ a: p, b: p });
        }}
        onPointerMove={(e) => drag && setDrag({ ...drag, b: at(e) })}
        onPointerUp={() => {
          if (!drag) return;
          setBox(normalizeBox(drag.a, drag.b) ?? box);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <img src={image} alt="Your photo. Drag a box around one problem." draggable={false} />
        {live && <div className="recog-crop-box" style={{ left: `${live.x * 100}%`, top: `${live.y * 100}%`, width: `${live.w * 100}%`, height: `${live.h * 100}%` }} />}
      </div>
      <div className="recog-row">
        <button type="button" className="btn btn-primary btn-sm" disabled={!box} onClick={() => box && onDone(box)}>
          <Crop size={14} aria-hidden="true" /> Read this part
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
