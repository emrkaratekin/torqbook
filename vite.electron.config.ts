import { defineConfig } from 'vite';

/** Bundles the desktop main process. The interface itself is built by vite.config.ts. */
export default defineConfig({
  build: {
    ssr: 'electron/main.ts',
    target: 'node24',
    outDir: 'dist-electron',
    copyPublicDir: false,
    rollupOptions: { external: ['electron'], output: { entryFileNames: 'main.js' } },
  },
});
