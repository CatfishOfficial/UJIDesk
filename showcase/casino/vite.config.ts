import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local design showcase for Lucky River Casino. Not part of the app build:
// run with `npx vite --config showcase/casino/vite.config.ts`.
export default defineConfig({
  root: resolve(__dirname),
  plugins: [react()],
  server: { port: 5199, strictPort: true, fs: { allow: [resolve(__dirname, '../..')] } },
});
