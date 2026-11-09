import { defineConfig } from 'vite';
export default defineConfig({ build: {
  outDir: 'migration-runtime/has/public/station-assets',
  emptyOutDir: true,
  lib: { entry: 'src/portal-login.js', formats: ['es'], fileName: () => 'login.js', cssFileName: 'login' },
} });
