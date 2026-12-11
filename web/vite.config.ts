import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const stylesDir = fileURLToPath(new URL('./src/styles', import.meta.url));

export default defineConfig({
  plugins: [react()],
  build: {
    // Never inline fonts as data: URIs; nginx's CSP only allows same-origin fonts.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  css: {
    preprocessorOptions: {
      // Lets any module `@use 'tokens' as *;` without relative paths.
      scss: { loadPaths: [stylesDir] },
    },
  },
  server: {
    // Same-origin /api in dev too: Vite forwards it to the Go API, matching
    // what nginx does in the container, so cookies behave identically.
    proxy: {
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:8081',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    restoreMocks: true,
  },
});
