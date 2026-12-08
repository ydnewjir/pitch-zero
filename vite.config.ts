import { defineConfig } from 'vite';

// Build the playable static game into game/ from the source in src/.
// game/ is the committed deliverable the entry ships (main.ts copies it to out/);
// src/ is the source of truth. A1 owns src/.
// root: 'src' makes the built page land at game/index.html (required by the kit).
export default defineConfig({
  root: 'src',
  base: './', // relative asset paths: the game must load from any static subpath
  build: {
    outDir: '../game',
    emptyOutDir: true,
    minify: false,
  },
});
