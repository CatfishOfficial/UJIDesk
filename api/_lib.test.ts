import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VercelRequest } from '@vercel/node';
import { bearer, caller, limitsFor, originAllowed, type Limits } from './_lib';

const req = (headers: Record<string, string | string[]>) => ({ headers }) as unknown as VercelRequest;
const limit = (message: string) => ({ limiter: null, message });
const LIMITS: Limits = { student: [limit('student'), limit('student-day')], network: [limit('network')], guest: [limit('guest')] };

describe('who is asking', () => {
  it('reads the token from the Authorization header', () => {
    expect(bearer('Bearer eyJhbGc.eyJzdWIi.c2ln-_x')).toBe('eyJhbGc.eyJzdWIi.c2ln-_x');
    expect(bearer('  bearer   abc ')).toBe('abc');
    expect(bearer('Basic dXNlcjpwYXNz')).toBeNull();
    expect(bearer('Bearer two words')).toBeNull();
    expect(bearer(undefined)).toBeNull();
    expect(bearer(['Bearer abc'])).toBeNull();
  });

  it('a checked token is a signed-in student; their network comes along', async () => {
    const verify = vi.fn(async (t: string) => (t === 'good' ? 'user-1' : null));
    expect(await caller(req({ authorization: 'Bearer good', 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }), verify)).toEqual({ user: 'user-1', ip: '203.0.113.7' });
    expect(verify).toHaveBeenCalledWith('good');
  });

  it('no token, a bad one, or a failed check: signed out, counted by network', async () => {
    const verify = vi.fn(async (t: string) => (t === 'good' ? 'user-1' : null));
    expect(await caller(req({ 'x-real-ip': '198.51.100.2' }), verify)).toEqual({ user: null, ip: '198.51.100.2' });
    expect(verify).not.toHaveBeenCalled();
    expect(await caller(req({ authorization: 'Bearer forged' }), verify)).toEqual({ user: null, ip: 'unknown' });
    const broken = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await caller(req({ authorization: 'Bearer good' }), async () => Promise.reject(new Error('auth server down')))).toEqual({ user: null, ip: 'unknown' });
    broken.mockRestore();
  });

  it('without accounts set up on the server, every token counts as signed out', async () => {
    expect(await caller(req({ authorization: 'Bearer anything' }))).toEqual({ user: null, ip: 'unknown' });
  });
});

describe('which limits count', () => {
  it('a signed-in student: their own, by account, then their network’s backstop', () => {
    expect(limitsFor({ user: 'user-1', ip: '1.2.3.4' }, LIMITS).map(({ limit: l, id }) => `${l.message}@${id}`)).toEqual(['student@user-1', 'student-day@user-1', 'network@1.2.3.4']);
  });

  it('anyone signed out: by network', () => {
    expect(limitsFor({ user: null, ip: '1.2.3.4' }, LIMITS).map(({ limit: l, id }) => `${l.message}@${id}`)).toEqual(['guest@1.2.3.4']);
  });
});

describe('which sites may call', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('anyone, until ALLOWED_ORIGIN is set', () => {
    delete process.env.ALLOWED_ORIGIN;
    expect(originAllowed(req({ origin: 'https://elsewhere.example' }))).toBe(true);
  });

  it('then the site itself, and this deployment’s own addresses', () => {
    process.env.ALLOWED_ORIGIN = 'https://uji.example';
    process.env.VERCEL_URL = 'uji-abc123.vercel.app';
    process.env.VERCEL_BRANCH_URL = 'uji-git-reader-redo.vercel.app';
    expect(originAllowed(req({ origin: 'https://uji.example' }))).toBe(true);
    expect(originAllowed(req({ origin: 'https://uji-abc123.vercel.app' }))).toBe(true);
    expect(originAllowed(req({ origin: 'https://uji-git-reader-redo.vercel.app' }))).toBe(true);
    expect(originAllowed(req({ origin: 'https://elsewhere.example' }))).toBe(false);
    expect(originAllowed(req({}))).toBe(false);
  });
});
