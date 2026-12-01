// Vite builds the static site for GitHub Pages; Vitest reads its `test` block. `base` is the
// Pages path, so every built URL starts with /flashcards/.
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { contentSecurityPolicy, PAGES_SITE } from './src/csp.ts';

/** The site the built page's policy names: the Pages URL, or the test server's (make e2e sets APP_SITE). */
const site = process.env.APP_SITE ?? PAGES_SITE;

/** Puts the Content Security Policy first in <head>, in the built site only: the dev server's
 * live reload needs an inline script the policy forbids. */
function cspMeta(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(site) }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig({
  base: '/flashcards/',
  plugins: [react(), cspMeta()],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    unstubGlobals: true,
    restoreMocks: true,
  },
});
