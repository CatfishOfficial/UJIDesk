import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { shouldPrecache } from './src/pwa/precache';

/**
 * Builds the service worker (src/pwa/sw.js) with the files the installed app
 * keeps for opening offline: the page, scripts, styles, fonts and public/.
 * Only .woff2 fonts, since every browser with service workers reads those.
 * Its version hashes all of it, so any change ships a new worker.
 */
function serviceWorker(): Plugin {
  let root = '';
  let publicDir = '';
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)).map((f) => `${d.name}/${f}`) : [d.name]));
  return {
    name: 'uji-service-worker',
    apply: 'build',
    // After the page and styles are in the bundle.
    enforce: 'post',
    configResolved(config) {
      root = config.root;
      publicDir = config.publicDir;
    },
    generateBundle(_, bundle) {
      const template = readFileSync(resolve(root, 'src/pwa/sw.js'), 'utf8');
      const version = createHash('sha256').update(template);
      const files: string[] = [];
      const keep = (name: string, contents: string | Uint8Array) => {
        if (!shouldPrecache(name)) return;
        files.push(name === 'index.html' ? '/' : `/${name}`);
        version.update(name).update(contents);
      };
      for (const [name, out] of Object.entries(bundle)) keep(name, out.type === 'chunk' ? out.code : out.source);
      for (const name of publicDir ? walk(publicDir) : []) keep(name, readFileSync(join(publicDir, name)));
      const source = template
        .replace('__VERSION__', JSON.stringify(version.digest('hex').slice(0, 12)))
        .replace('__PRECACHE__', JSON.stringify(files.sort()))
        .replace('__PYODIDE_VERSION__', JSON.stringify(PYODIDE_VERSION));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/** The Pyodide release in node_modules: Python's runtime, served at /pyodide/<version>/. */
const PYODIDE_VERSION: string = JSON.parse(readFileSync(resolve('node_modules/pyodide/package.json'), 'utf8')).version;
/** Just what loading Python needs (no packages beyond the standard library). */
const PYODIDE_FILES: Record<string, string> = {
  'pyodide.mjs': 'text/javascript',
  'pyodide.asm.js': 'text/javascript',
  'pyodide.asm.wasm': 'application/wasm',
  'python_stdlib.zip': 'application/zip',
  'pyodide-lock.json': 'application/json',
};

/**
 * Serves Python's runtime from this site (school filters often block code CDNs)
 * at a versioned path. It's copied in after the service worker's file list is
 * built, so installing the app never downloads it: only students who run Python
 * fetch it, once, into a cache of its own (src/pwa/sw.js).
 */
function pyodideAssets(): Plugin {
  const from = resolve('node_modules/pyodide');
  return {
    name: 'uji-pyodide',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/pyodide\/([^/]+)\/([^/?#]+)/.exec(req.url ?? '');
        if (!m || m[1] !== PYODIDE_VERSION || !PYODIDE_FILES[m[2]]) return next();
        res.setHeader('Content-Type', PYODIDE_FILES[m[2]]);
        res.end(readFileSync(join(from, m[2])));
      });
    },
    writeBundle(opts) {
      const out = join(opts.dir ?? resolve('dist'), 'pyodide', PYODIDE_VERSION);
      mkdirSync(out, { recursive: true });
      for (const f of Object.keys(PYODIDE_FILES)) copyFileSync(join(from, f), join(out, f));
    },
  };
}

export default defineConfig(({ mode }) => {
  // Every variable (.env files and the host's), not just VITE_ ones. Tests run without them,
  // so accounts stay off there whatever this computer has set.
  const env: Record<string, string | undefined> = mode === 'test' ? {} : { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  return {
    plugins: [react(), serviceWorker(), pyodideAssets()],
    // Python's worker is an ES module (it imports Pyodide's pyodide.mjs at runtime).
    worker: { format: 'es' },
    // The Supabase project URL and publishable key are public by design (row-level security
    // guards the data), so they're baked into the page, but by exact name rather than through
    // a VITE_ prefix: nothing else in the environment, secret keys included, can ride along.
    define: {
      __SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL ?? ''),
      __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || ''),
      __PYODIDE_VERSION__: JSON.stringify(PYODIDE_VERSION),
    },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'api/**/*.test.ts', 'eval/**/*.test.ts'] },
  };
}) as never;
