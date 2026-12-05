import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8')) as { version: string };

export default defineConfig({
  root: resolve('src/renderer'),
  base: process.env.PAGES_BASE || '/',
  plugins: [react()],
  resolve: { alias: { '@shared': resolve('src/shared') } },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5174, strictPort: true },
  build: {
    outDir: resolve('web-dist'),
    emptyOutDir: true,
    target: 'chrome120',
  },
});
