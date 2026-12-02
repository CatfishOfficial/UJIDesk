import type { VercelRequest } from '@vercel/node';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

/**
 * Shared by the serverless functions (files starting with _ aren't functions
 * themselves). Rate limiting needs a store that outlives any one function
 * instance — plain in-memory counters don't work, since Vercel can route
 * requests to any warm (or cold) instance. Optional by design: until a Redis
 * integration is connected (see README), limits fail open rather than blocking
 * every request.
 */
const hasRedis = !!(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);

/** A per-IP sliding-window limit, or null when there's no Redis to keep count in. */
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

/** Optional: set ALLOWED_ORIGIN to this site's own deployed URL to stop other sites from calling these endpoints directly with your key. Unset = no check. */
export function originAllowed(req: VercelRequest): boolean {
  const allowed = process.env.ALLOWED_ORIGIN;
  if (!allowed) return true;
  const origin = req.headers.origin;
  return typeof origin === 'string' && origin === allowed;
}

export function clientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0];
  return first?.trim() || (req.headers['x-real-ip'] as string) || 'unknown';
}
