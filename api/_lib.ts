import type { VercelRequest } from '@vercel/node';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Shared by the serverless functions (files starting with _ aren't functions
 * themselves). Rate limiting needs a store that outlives any one function
 * instance — plain in-memory counters don't work, since Vercel can route
 * requests to any warm (or cold) instance. Optional by design: until a Redis
 * integration is connected (see README), limits fail open rather than blocking
 * every request.
 */
const hasRedis = !!(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);

/** A sliding-window limit, or null when there's no Redis to keep count in. */
export const limiter = (count: number, window: `${number} ${'s' | 'm' | 'h'}`, prefix: string) => (hasRedis ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(count, window), prefix }) : null);

export async function underLimit(limiter: Ratelimit | null, ip: string): Promise<boolean> {
  if (!limiter) return true;
  try {
    return (await limiter.limit(ip)).success;
  } catch (err) {
    // Fails open here too: a Redis hiccup shouldn't take the feature down with it.
    console.error('rate limit check failed', err);
    return true;
  }
}

/**
 * Optional: set ALLOWED_ORIGIN to this site's own deployed URL to stop other
 * sites from calling these endpoints directly with your key. Unset = no check.
 * A deployment's own addresses (a preview's, say) are always allowed.
 */
export function originAllowed(req: VercelRequest): boolean {
  const allowed = process.env.ALLOWED_ORIGIN;
  if (!allowed) return true;
  const origin = req.headers.origin;
  if (typeof origin !== 'string') return false;
  const own = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).map((host) => `https://${host}`);
  return origin === allowed || own.includes(origin);
}

export function clientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0];
  return first?.trim() || (req.headers['x-real-ip'] as string) || 'unknown';
}

/** Who's asking: a signed-in student's account, if any, and their network either way. */
export interface Caller {
  /** The account id, from a sign-in token the server checked. Null when signed out. */
  user: string | null;
  ip: string;
}

/** Checks a sign-in token: the account it was issued to, or null. */
export type VerifyToken = (token: string) => Promise<string | null>;

let accounts: SupabaseClient | null | undefined;
/**
 * Checks a token with the accounts project's public keys (or its auth server,
 * for projects that sign with a shared secret). Null when this server has no
 * accounts set up, and for guest (anonymous) sign-ins, which anyone can make.
 */
const verifyWithSupabase: VerifyToken = async (token) => {
  if (accounts === undefined) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
    accounts = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }) : null;
  }
  if (!accounts) return null;
  const { data, error } = await accounts.auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims || claims.role !== 'authenticated' || claims.is_anonymous === true || typeof claims.sub !== 'string' || !claims.sub) return null;
  return claims.sub;
};

/** The token in an "Authorization: Bearer …" header, if there is one. */
export const bearer = (header: unknown): string | null => (typeof header === 'string' ? (/^Bearer\s+([\w.-]+)$/i.exec(header.trim())?.[1] ?? null) : null);

/**
 * Who's asking. A missing, expired or forged token counts as signed out, and a
 * signed-out caller is counted by network, as before accounts.
 */
export async function caller(req: VercelRequest, verify: VerifyToken = verifyWithSupabase): Promise<Caller> {
  const ip = clientIp(req);
  const token = bearer(req.headers.authorization);
  if (!token) return { user: null, ip };
  try {
    return { user: await verify(token), ip };
  } catch (err) {
    console.error('sign-in check failed', err);
    return { user: null, ip };
  }
}

/** A limit, and what to tell whoever reaches it. */
export interface Limit {
  limiter: Ratelimit | null;
  message: string;
}

/**
 * The limits for one endpoint. A signed-in student is counted per account
 * (student), and their network's signed-in students together against a
 * backstop (network), since anyone can make accounts. Everyone signed out is
 * counted per network (guest), so a class behind one school address shares it.
 */
export interface Limits {
  student: Limit[];
  network: Limit[];
  guest: Limit[];
}

/** The limits that apply to a caller, each with the id it counts against. */
export function limitsFor(who: Caller, limits: Limits): { limit: Limit; id: string }[] {
  const user = who.user;
  if (!user) return limits.guest.map((limit) => ({ limit, id: who.ip }));
  return [...limits.student.map((limit) => ({ limit, id: user })), ...limits.network.map((limit) => ({ limit, id: who.ip }))];
}

/** What to say for the first limit the caller has reached, or null when they're under every one. */
export async function overLimit(who: Caller, limits: Limits): Promise<string | null> {
  for (const { limit, id } of limitsFor(who, limits)) if (!(await underLimit(limit.limiter, id))) return limit.message;
  return null;
}

/** Added to a signed-out student's limit message when this server has accounts. */
export const SIGN_IN_HINT = process.env.SUPABASE_URL ? ' Signing in gives you a limit of your own.' : '';
