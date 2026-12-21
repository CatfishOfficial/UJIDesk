import type { VercelRequest, VercelResponse } from '@vercel/node';
import OpenAI from 'openai';
// The .js endings are load-bearing: Vercel compiles each file on its own and runs
// it as an ES module, where Node won't guess extensions (TypeScript and Vite both
// map .js back to the .ts source).
import { SIGN_IN_HINT, caller, limiter, originAllowed, overLimit, type Limits } from './_lib.js';
import { readPhoto, readTier } from './_reader.js';
import { describe } from '../src/data/reader/reading.js';
import { isOwnExample, locateUncertain } from '../src/data/reader/check.js';
import type { RecognitionKind } from '../src/data/reader/tools.js';

/**
 * Reads one math or science problem out of a photo: its words, and its figure
 * as plain facts (see src/data/reader). It never solves anything, and it
 * doesn't pick a tool for shapes: the browser does that from the facts
 * (route.ts). Every read answers within 30 seconds.
 */

// Created on first use, after the key check in the handler: the SDK throws when
// it's constructed without a key, which at module scope would crash every
// request instead of answering with the friendly "not set up yet" error.
let client: OpenAI | null = null;
// No retries: a second try can't fit in the 30 seconds.
const openai = () => (client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0 }));
// Limits per student when signed in, per network when not (api/_lib.ts; they fail open until
// Redis is connected). A photo can take two reads: the quick one, and a careful second look.
const LIMITS: Limits = {
  student: [
    { limiter: limiter(30, '10 m', 'recognize-student'), message: "That's a lot of photos at once. Give it a few minutes and try again." },
    { limiter: limiter(200, '24 h', 'recognize-student-day'), message: "That's today's photos used up. Type the problem in instead, or try again tomorrow." },
  ],
  network: [{ limiter: limiter(300, '10 m', 'recognize-network'), message: 'Lots of photos are being read on this network right now. Give it a minute and try again.' }],
  guest: [{ limiter: limiter(20, '10 m', 'recognize'), message: `That's a lot of photos at once. Give it a minute and try again.${SIGN_IN_HINT}` }],
};
// Careful reads cost several times more, so they get a tighter limit of their own on top.
const CAREFUL_LIMITS: Limits = {
  student: [{ limiter: limiter(10, '10 m', 'recognize-careful-student'), message: "That's a lot of careful reads at once. Give it a few minutes, or fix the reading by hand." }],
  network: [],
  guest: [{ limiter: limiter(6, '10 m', 'recognize-careful'), message: `That's a lot of careful reads at once. Give it a few minutes, or fix the reading by hand.${SIGN_IN_HINT}` }],
};

// Send each line as soon as it's written, instead of holding the reply until the end.
export const config = { supportsResponseStreaming: true };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST.' });
    return;
  }
  if (!originAllowed(req)) {
    res.status(403).json({ error: 'Not allowed from this origin.' });
    return;
  }
  if (!process.env.OPENAI_API_KEY) {
    res.status(500).json({ error: "The server isn't set up to read photos yet (missing API key)." });
    return;
  }
  const who = await caller(req);
  const over = await overLimit(who, LIMITS);
  if (over) {
    res.status(429).json({ error: over });
    return;
  }

  const { image, kind, tier: rawTier, doubts } = (req.body ?? {}) as { image?: unknown; kind?: RecognitionKind; tier?: unknown; doubts?: unknown };
  const tier = readTier(rawTier);
  const carefulOver = tier === 'careful' ? await overLimit(who, CAREFUL_LIMITS) : null;
  if (carefulOver) {
    res.status(429).json({ error: carefulOver, tier });
    return;
  }
  if (typeof image !== 'string' || !image.startsWith('data:image/')) {
    res.status(400).json({ error: 'No image to read.' });
    return;
  }
  // A resized photo lands well under this; a huge payload means the client skipped its own downscale.
  if (image.length > 6_000_000) {
    res.status(413).json({ error: 'That image is too large. Try again: it should resize automatically.' });
    return;
  }

  // From here on the reply streams as one JSON object per line (NDJSON): the
  // problem's words as they're read ({ type: 'partial', text }), then the
  // reading ({ type: 'done', … }) or a failure ({ type: 'error', error }). The
  // status is already sent by then, so a failure travels as a line, not a code.
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  const send = (line: object) => res.write(`${JSON.stringify(line)}\n`);

  // A student who closes the import window stops paying for the rest of the read.
  const stop = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) stop.abort();
  });
  let lastSent = 0;
  const result = await readPhoto(openai(), {
    image,
    kind,
    tier,
    doubts: Array.isArray(doubts) ? doubts : [],
    signal: stop.signal,
    onProblem: (text) => {
      // A few updates a second is smooth enough, without resending the words per token.
      if (Date.now() - lastSent < 60) return;
      lastSent = Date.now();
      send({ type: 'partial', text });
    },
  });
  const { reading, complete, stopped, model, effort, firstMs, totalMs, usage } = result;
  // One line per read in the function log, to see where the time goes.
  console.log(
    `recognize ${tier} ${model}/${effort} ${complete ? 'done' : `stopped (${stopped})`}: first text ${firstMs ?? '-'} ms, total ${totalMs} ms` +
      (usage ? `, tokens in ${usage.input} (cached ${usage.cached}), reasoning ${usage.reasoning}, out ${usage.output}` : ''),
  );
  if (res.writableEnded || res.destroyed) return;
  if (!reading.problem && !reading.facts.length && !reading.notMath) {
    send({ type: 'error', error: "Couldn't read that photo. Try typing it instead.", tier });
    res.end();
    return;
  }
  // A screenshot of UJI's own import window or backpack: the only "problem" is its grey example text.
  const notMath = reading.notMath || isOwnExample(reading.problem);
  // `text`, `uncertain` and `structured` are for versions of the app from before readings: they route the text.
  const text = notMath ? '' : describe(reading);
  send({
    type: 'done',
    reading: { ...reading, notMath },
    tier,
    model,
    effort,
    ...(complete ? {} : { partial: true }),
    text,
    notMath,
    uncertain: locateUncertain(text, reading.unsure),
    structured: null,
  });
  res.end();
}
