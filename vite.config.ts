import { defineConfig } from 'vite';

// The browser viewer. Everything under assets/ is served from the site root,
// so the viewer fetches `scenes/index.json`, `textures/brick.png`, and so on.
export default defineConfig({
  base: './',
  publicDir: 'assets',
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});
