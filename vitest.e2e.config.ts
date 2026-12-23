// Section-app shell sweeps (e2e/): the component runs in jsdom with Svelte's browser build,
// and PUBLIC_APP_CATEGORY picks the section, as build-flavor.mjs does for the real bundle.
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte({ hot: false })],
  resolve: { conditions: ['browser'] },
  define: { 'import.meta.env.PUBLIC_APP_CATEGORY': JSON.stringify(process.env.FLAVOR || 'units') },
  test: { css: true, globals: true, environment: 'jsdom', include: ['e2e/**/*.test.ts'], testTimeout: 900000 },
});
