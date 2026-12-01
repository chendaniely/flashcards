// Vite builds the static site for GitHub Pages; Vitest reads its `test` block. `base` is the
// Pages path, so every built URL starts with /flashcards/.
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { appIcons } from './build/icons.ts';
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
  plugins: [
    react(),
    cspMeta(),
    appIcons(),
    // The offline install: a service worker that keeps the app shell (and its fonts and icons), and
    // keeps cross-site images once shown. Decks and their relative media are in IndexedDB. 'prompt':
    // a new version waits for the banner's Reload, so a Practice session is never dropped (ruling F2).
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Flashcards',
        short_name: 'Flashcards',
        description: 'Flashcards with any number of sides, studied from plain-text decks in GitHub repos.',
        start_url: '/flashcards/',
        scope: '/flashcards/',
        display: 'standalone',
        background_color: '#e4e9f0',
        theme_color: '#1e4f8f',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/flashcards/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Images a deck names by a full address on another site, once shown. Each is an opaque
            // response (status 0), which Chromium charges about 7 MB against the quota, whatever its
            // size (council security F4: ten 70-byte images took 70.4 MB), and every Pages site on
            // this origin shares that quota. So the cache keeps 100 images, and is emptied rather
            // than failing when storage is full.
            urlPattern: ({ request, sameOrigin }) => request.destination === 'image' && !sameOrigin,
            handler: 'CacheFirst',
            options: {
              cacheName: 'flashcards-media', // prefixed: other Pages sites share this origin's caches
              // No age limit: an image is kept once shown, and review intervals can be months.
              expiration: { maxEntries: 100, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'build/**/*.test.ts'],
    unstubGlobals: true,
    restoreMocks: true,
    // A page test takes 0.1 to 0.5 s here, but many times that while the machine runs other suites
    // (agents run theirs side by side): with six suites at once, page tests as small as the Library's
    // F4 went past vitest's 5 s default, slow but not hung. A test that hangs still fails, at 20 s.
    testTimeout: 20_000,
  },
});
