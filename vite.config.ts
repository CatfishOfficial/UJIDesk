import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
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
        .replace('__PRECACHE__', JSON.stringify(files.sort()));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Every variable (.env files and the host's), not just VITE_ ones. Tests run without them,
  // so accounts stay off there whatever this computer has set.
  const env: Record<string, string | undefined> = mode === 'test' ? {} : { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  return {
    plugins: [react(), serviceWorker()],
    // The Supabase project URL and publishable key are public by design (row-level security
    // guards the data), so they're baked into the page, but by exact name rather than through
    // a VITE_ prefix: nothing else in the environment, secret keys included, can ride along.
    define: {
      __SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL ?? ''),
      __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || ''),
    },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
}) as never;
