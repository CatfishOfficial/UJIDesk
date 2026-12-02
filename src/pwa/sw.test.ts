import { afterEach, describe, expect, it, vi } from 'vitest';
import source from './sw.js?raw';

const ORIGIN = 'https://uji.test';
type Req = { url: string; method: string; mode: string };
type Handler = (event: Record<string, unknown>) => void;

/** Runs the worker against a fake cache and network, the way vite.config.ts builds it. */
function boot({ precache = ['/', '/assets/app.js'], caches: existing = [] as string[] } = {}) {
  const net = { online: true, slow: false, calls: [] as string[], page: 'fresh page' };
  const network = (url: string): Promise<Response> => {
    const path = new URL(url, ORIGIN).pathname;
    net.calls.push(path);
    if (!net.online) return Promise.reject(new TypeError('Failed to fetch'));
    if (net.slow) return new Promise(() => {});
    return Promise.resolve(new Response(path === '/' ? net.page : `contents of ${path}`));
  };
  const stores = new Map<string, Map<string, Response>>(existing.map((name) => [name, new Map()]));
  const key = (r: Req | Request | string) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname;
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        addAll: async (reqs: Request[]) => {
          for (const r of reqs) store.set(key(r), await network(r.url));
        },
        match: async (r: Req | string) => store.get(key(r))?.clone(),
        put: async (r: Req, res: Response) => void store.set(key(r), res),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const handlers: Record<string, Handler> = {};
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, h: Handler) => (handlers[type] = h),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  // Relative URLs resolve against the worker's own origin, as they do in a browser.
  const Req = class extends Request {
    constructor(url: string, init?: RequestInit) {
      super(new URL(url, ORIGIN), init);
    }
  };
  const built = source.replace('__VERSION__', '"test"').replace('__PRECACHE__', JSON.stringify(precache)).replace('__PYODIDE_VERSION__', '"0.29.4"');
  new Function('self', 'caches', 'fetch', 'Request', built)(self, caches, (r: Req | Request) => network(r.url), Req);

  const lifecycle = async (type: 'install' | 'activate') => {
    let done: unknown;
    handlers[type]({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  /** Sends a request through the worker; undefined means it let the browser handle it. */
  const request = (path: string, { mode = 'no-cors', method = 'GET' } = {}): Promise<Response> | undefined => {
    let answer: Promise<Response> | undefined;
    handlers.fetch({ request: { url: new URL(path, ORIGIN).href, method, mode }, respondWith: (p: Promise<Response>) => (answer = p) });
    return answer;
  };
  const text = async (path: string, opts?: { mode?: string }) => (await request(path, opts))!.text();
  return { net, stores, self, lifecycle, request, text };
}

afterEach(() => vi.useRealTimers());

describe('service worker', () => {
  it('keeps every built file when it installs, then takes over right away', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect([...sw.stores.get('uji-test')!.keys()]).toEqual(['/', '/assets/app.js']);
    expect(sw.self.skipWaiting).toHaveBeenCalled();
  });

  it('opens the app from the network whenever it can', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.net.page = 'newer page';
    expect(await sw.text('/', { mode: 'navigate' })).toBe('newer page');
  });

  it('opens the kept copy offline, and when the network takes too long', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.net.page = 'newer page';
    sw.net.online = false;
    expect(await sw.text('/?desk=2', { mode: 'navigate' })).toBe('fresh page');

    vi.useFakeTimers();
    sw.net.online = true;
    sw.net.slow = true;
    const opening = sw.text('/', { mode: 'navigate' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await opening).toBe('fresh page');
  });

  it('never keeps a page fetched later, which could name files it lacks', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.net.page = 'newer page';
    await sw.text('/', { mode: 'navigate' });
    sw.net.online = false;
    expect(await sw.text('/', { mode: 'navigate' })).toBe('fresh page');
  });

  it('serves its files from the kept copy, and keeps ones it had to fetch', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    sw.net.calls = [];
    expect(await sw.text('/assets/app.js')).toBe('contents of /assets/app.js');
    expect(await sw.text('/assets/extra.js')).toBe('contents of /assets/extra.js');
    sw.net.online = false;
    expect(await sw.text('/assets/extra.js')).toBe('contents of /assets/extra.js');
    expect(sw.net.calls).toEqual(['/assets/extra.js']);
  });

  it('leaves other sites, the photo reader and anything but GET to the browser', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect(sw.request('https://project.supabase.co/rest/v1/boards')).toBeUndefined();
    expect(sw.request('/api/recognize')).toBeUndefined();
    expect(sw.request('/assets/app.js', { method: 'POST' })).toBeUndefined();
  });

  it("drops the last version's files when it takes over, and nobody else's", async () => {
    const sw = boot({ caches: ['uji-old', 'someone-else'] });
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()].sort()).toEqual(['someone-else', 'uji-test']);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });
});

describe('Python’s runtime', () => {
  it('goes in a cache of its own on first use, not into the app’s', async () => {
    const sw = boot();
    await sw.lifecycle('install');
    expect(await sw.text('/pyodide/0.29.4/pyodide.asm.wasm')).toBe('contents of /pyodide/0.29.4/pyodide.asm.wasm');
    expect([...sw.stores.get('uji-py-0.29.4')!.keys()]).toEqual(['/pyodide/0.29.4/pyodide.asm.wasm']);
    expect(sw.stores.get('uji-test')!.has('/pyodide/0.29.4/pyodide.asm.wasm')).toBe(false);
    sw.net.online = false;
    expect(await sw.text('/pyodide/0.29.4/pyodide.asm.wasm')).toBe('contents of /pyodide/0.29.4/pyodide.asm.wasm');
  });

  it('survives an app update, while an old Python version is dropped', async () => {
    const sw = boot({ caches: ['uji-old', 'uji-py-0.29.4', 'uji-py-0.28.0'] });
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()].sort()).toEqual(['uji-py-0.29.4', 'uji-test']);
  });
});
