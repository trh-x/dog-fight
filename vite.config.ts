import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build works from any folder on a site.
  base: './',
  build: { chunkSizeWarningLimit: 2000 }, // Phaser is most of it.
});
