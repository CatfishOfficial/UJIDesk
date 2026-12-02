import { describe, expect, it } from 'vitest';
import { shouldPrecache } from './precache';

describe('which built files the installed app keeps', () => {
  it('keeps the app: page, scripts, styles, woff2 fonts, icons', () => {
    for (const f of ['index.html', 'assets/index-abc.js', 'assets/index-abc.css', 'assets/inter-latin.woff2', 'icons/icon-192.png', 'manifest.webmanifest'])
      expect(shouldPrecache(f), f).toBe(true);
  });

  it('skips source maps, old .woff fonts, and the Python runtime', () => {
    for (const f of ['assets/index-abc.js.map', 'assets/inter-latin.woff', 'pyodide/0.29.4/pyodide.asm.wasm', '/pyodide/0.29.4/python_stdlib.zip'])
      expect(shouldPrecache(f), f).toBe(false);
  });
});
