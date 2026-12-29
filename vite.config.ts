import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

export default defineConfig({
  // Relative paths: the same build runs on GitHub Pages and inside the desktop app.
  base: './',
  plugins: [react()],
  define: { __VERSION__: JSON.stringify(version) },
  build: { chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
});
