import { defineConfig } from 'vitest/config';

// Targets: "web" (default), later "playables" and "native" (Capacitor). Selected with VITE_TARGET.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // Keep every SVG as its own file (Phaser loads them over XHR; Playables prefers small separate files).
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
  server: { host: true, port: 5173 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
