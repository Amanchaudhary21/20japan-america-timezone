import { defineConfig } from 'vite';

export default defineConfig({
  root: 'app',
  base: './',
  // The built site is kept in docs/ so that GitHub Pages can show it.
  build: { outDir: '../docs', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
