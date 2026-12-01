# flashcards Phase 6: Android app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Capacitor build of the same site, installed directly, with "cards due" reminders on the
phone (spec Outline row 6; S45, S46).

**Architecture:** Capacitor 8.6.2 wraps the same Vite build, made with `vite build --mode android`
(base `/`, output `dist-android/`), in an Android WebView served from the APK at
`https://localhost/`. The only native code is Capacitor's own and `@capacitor/local-notifications`
8.3.1; everything else, the cards-due count included, runs in the WebView. `src/android/` counts the
cards due at each of the next seven reminder times with Phase 2's `buildReview` over
`loadReviewLogs`, and hands the plugin one notification per day that has any; it plans again at
start, whenever the app is hidden or shown, and when Settings changes. CI builds a debug APK and
keeps it as a workflow artifact, which Dan installs by hand. No tags, no releases, no store.

**Tech Stack:** `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` 8.6.2 (2026-11-12),
`@capacitor/local-notifications` 8.3.1 (2026-08-19); Android Gradle Plugin 8.13.0, Gradle 8.14.3,
JDK 21 (Temurin), compileSdk 36, minSdk 26; GitHub Actions `actions/setup-java` v6.3.0,
`android-actions/setup-android` v4.0.4, `gradle/actions/wrapper-validation` v6.4.1,
`actions/upload-artifact` v7.0.2; Phase 1's Vite 8.3.8, React 19.1.10, Vitest 5.1.0,
@testing-library/react 16.3.3, Playwright 1.65.1, `yaml` 2.9.1.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Capacitor config and the Android-mode web build, open.

***

## Global Constraints

- Outline row 6, verbatim: "A Capacitor build of the same site, installed directly, with "cards
  due" reminders on the phone".
- "**All computing in the browser** (D6). Anything plain JavaScript can't do uses a WebAssembly
  build (`sql.js` for SQLite), never a server, in every phase including Android." The WebView runs
  the web code; the only native code is Capacitor's and the notification plugin's.
- The token: "held in memory only: never in `localStorage`, `sessionStorage`, IndexedDB, a URL, a
  log or an error message; cleared when the tab closes and by "Forget token". `src/github/` is the
  only module that makes requests, and with a token present it refuses any host but
  `api.github.com`." Inside the app too: requests stay in the WebView (no `CapacitorHttp`), and
  nothing is logged to Android's log.
- "the `<meta>` policy allows scripts only from the site and requests only to GitHub, while images
  and audio may load from any `https` address"; "every library is bundled at a pinned version, with
  no runtime CDN". Phase 6 does not change the policy.
- "**Never:** a server or accounts; AI calls inside the app (Q&A 2); analytics or tracking; any
  computing outside the browser (D6)." The Capacitor CLI's opt-out telemetry stays off (Task 2).
- S54 (Later, end): web reminders "need a push server, which the no-server rule forbids; Android
  (S46) covers it". S53 (Later, optional): "A Play Store listing … the $25 fee is spending money,
  Dan's call". Tags and GitHub releases are never-relaxed stops: none is planned.
- Pins, all published on or before 2026-11-16: `@capacitor/core` 8.6.2, `@capacitor/cli` 8.6.2,
  `@capacitor/android` 8.6.2, `@capacitor/local-notifications` 8.3.1. (9.0.0 of each came out
  2026-11-30.) The Capacitor CLI needs Node 22 or later; Phase 1 uses Node 24.
- The Android build needs JDK 21 (the plugin's `jvmToolchain(21)`) and the Android SDK; this Mac
  has neither, so `make apk` is CI's, and `make check` never needs them.
- AGENTS.md: "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/`, and
  the Content Security Policy." Task 1 is Tier 1 because the WebView's settings are what the CSP and
  the token rules rely on inside the app.

## Review Focus

1. **A reminder time already past today** (Dan sets 07:00 at noon): the first reminder is tomorrow
   at 07:00, and no time in the past ever reaches the plugin, which fires a past `at` at once
   (8.3.1's `LocalNotificationManager.kt`). Test: Task 3, "starts tomorrow when today's time has
   passed".
2. **The app opened, hidden and shown many times a day:** each run replaces the week's reminders
   by their fixed ids, and two runs never interleave, so no reminder is doubled. Tests: Task 3,
   "replaces the plan on every run"; Task 4, "runs one sync at a time".
3. **Notifications refused, or switched off later in Android's settings:** nothing is scheduled, a
   background run never shows a prompt, and Settings says how to allow them. Tests: Task 3,
   "schedules nothing … when notifications are denied / prompt"; Task 5, "says notifications are
   blocked".
4. **A daylight-saving change in the coming week:** every reminder fires at the set wall-clock
   time. Test: Task 3, "keeps the set wall-clock time across a daylight-saving change".
5. **A day with nothing due, or no deck studied yet:** no "0 cards due" notification, and decks
   never reviewed don't make every day's count 20. Tests: Task 3, "plans no reminder for a day with
   nothing due" and "counts only decks already studied".

***

### Task 1: Capacitor config and the Android-mode web build

**Tier:** 1 · **Scenarios:** S45

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early, 2026-11-30, on a copy
of Phase 1's plan as replayed: Step 2's failures as given, then 8 of 8 unit tests, Phase 1's 202,
`tsc`, ESLint and all 13 e2e tests (both projects) green. A control with the bridge script moved
after the CSP failed the bridge test, as it should.

**Files:**
- Modify: `package.json`, `package-lock.json` (the four Capacitor pins)
- Create: `capacitor.config.ts`
- Modify: `vite.config.ts` (base and output by mode)
- Modify: `Makefile` (`build-android`; `e2e` builds it too)
- Modify: `index.html` (the touch icon's URL from the base)
- Modify: `.gitignore`, `eslint.config.js` (ignore `dist-android/` and `android/`), `tsconfig.json`
  (include `capacitor.config.ts`)
- Modify: `playwright.config.ts` (an `android-build` project on its own server)
- Create: `src/android/platform.ts`, `src/android/index.ts`
- Test: `src/android/config.test.ts`, `e2e/android-build.spec.ts`
- Docs: `docs/architecture.md` (the Android app in the overview, dashed; `src/android` interfaces),
  the spec's code layout and *Build and checks*

**Interfaces:**
- Consumes: Phase 1's `vite.config.ts` (`defineConfig` from `vitest/config`, `base: '/flashcards/'`,
  output `dist`, the CSP `<meta>` put first in a bare `<head>` with `injectTo: 'head-prepend'`,
  vite-plugin-pwa 2.0.0 with `registerType: 'autoUpdate'`, `injectRegister: 'script'`, and
  `start_url`, `scope` and `navigateFallback` under `/flashcards/`); `index.html`'s touch-icon link;
  `playwright.config.ts` (webServer `npx vite preview --port 4173 --strictPort`, baseURL
  `http://localhost:4173/flashcards/`); `eslint.config.js`'s `globalIgnores`; the Guide's four
  "Study this" buttons (S14).
- Produces:
  - `capacitor.config.ts`: `export default config: CapacitorConfig` with `appId:
    'io.github.chendaniely.flashcards'`, `appName: 'Flashcards'`, `webDir: 'dist-android'`.
  - `src/android/platform.ts`: `export function isAndroidApp(): boolean`.
  - `make build-android` → `dist-android/` (base `/`).

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing tests.**

`src/android/config.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { UserConfig, UserConfigFnObject } from 'vite';
import capacitorConfig from '../../capacitor.config';
import viteConfig from '../../vite.config';
import { isAndroidApp } from './platform';

const resolveVite = (mode: string): UserConfig =>
  (viteConfig as unknown as UserConfigFnObject)({ mode, command: 'build', isSsrBuild: false, isPreview: false }) as UserConfig;

describe('the Android build of the same site (S45)', () => {
  it('builds the web app for the WebView at the root, into dist-android', () => {
    const android = resolveVite('android');
    expect(android.base).toBe('/');
    expect(android.build?.outDir).toBe('dist-android');
  });

  it('leaves the Pages build as it was', () => {
    const pages = resolveVite('production');
    expect(pages.base).toBe('/flashcards/');
    expect(pages.build?.outDir ?? 'dist').toBe('dist');
  });

  it('packages dist-android under one fixed app id, name and origin', () => {
    expect(capacitorConfig.appId).toBe('io.github.chendaniely.flashcards');
    expect(capacitorConfig.appName).toBe('Flashcards');
    expect(capacitorConfig.webDir).toBe('dist-android');
    // The WebView's storage (decks, unsaved reviews, settings) belongs to this origin.
    expect(capacitorConfig.server?.androidScheme).toBe('https');
    expect(capacitorConfig.server?.hostname).toBe('localhost');
  });

  it('loads only the bundled app: no remote URL, cleartext, extra hosts or mixed content', () => {
    expect(capacitorConfig.server?.url).toBeUndefined();
    expect(capacitorConfig.server?.cleartext).not.toBe(true);
    expect(capacitorConfig.server?.allowNavigation).toBeUndefined();
    expect(capacitorConfig.android?.allowMixedContent).toBe(false);
  });

  it('keeps every request in the WebView, where the CSP and the host check apply', () => {
    expect(capacitorConfig.plugins?.CapacitorHttp?.enabled).toBe(false);
    expect(capacitorConfig.plugins?.CapacitorCookies?.enabled).toBe(false);
  });

  it('logs nothing and opens the WebView to no debugger, even in a debug APK', () => {
    expect(capacitorConfig.loggingBehavior).toBe('none');
    expect(capacitorConfig.android?.loggingBehavior).toBeUndefined();
    expect(capacitorConfig.android?.webContentsDebuggingEnabled).toBe(false);
  });
});

describe('isAndroidApp', () => {
  it('is false in a browser', () => {
    expect(isAndroidApp()).toBe(false);
  });

  it("is true inside Capacitor's Android WebView", () => {
    vi.stubGlobal('androidBridge', {});
    expect(isAndroidApp()).toBe(true);
  });
});
```

`e2e/android-build.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

// The `android-build` project: the output of `make build-android`, served at the root the way
// Capacitor's WebView serves it from the APK (https://localhost/). Phase 6, Task 1 (S45).

test.describe("with Capacitor's bridge script", () => {
  test.use({ serviceWorkers: 'block' });

  test('starts at the root, runs the bridge before the CSP, and the CSP blocks nothing', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) violations.push(message.text());
    });
    // A WebView without document-start scripts gets the bridge as an inline <script> inserted right
    // after a literal <head> (Capacitor 8.6.2, JSInjector.getInjectedStream). Phase 1's CSP <meta>
    // is the first child of <head>, so the bridge lands before it and runs.
    await page.route(/^http:\/\/localhost:4174\/(index\.html)?$/, async (route) => {
      const html = await (await route.fetch()).text();
      expect(html).toContain('<head>');
      const injected = html.replace(
        '<head>',
        '<head>\n<script type="text/javascript">window.__bridgeRan = true;</script>\n',
      );
      expect(injected.indexOf('__bridgeRan')).toBeLessThan(injected.indexOf('Content-Security-Policy'));
      await route.fulfill({ status: 200, contentType: 'text/html', body: injected });
    });
    await page.goto('/');
    expect(await page.evaluate(() => (window as unknown as { __bridgeRan?: boolean }).__bridgeRan)).toBe(true);
    await page.goto('#/guide');
    await expect(page.getByRole('button', { name: 'Study this' })).toHaveCount(4);
    expect(violations).toEqual([]);
  });
});

test('opens and shows the Guide offline once loaded', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.goto('#/guide');
  await expect(page.getByRole('button', { name: 'Study this' })).toHaveCount(4);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/android/config.test.ts`.
  Expected: FAIL, `Error: Cannot find module '../../capacitor.config' imported from
  …/src/android/config.test.ts`. Then `make e2e ARGS=--project=android-build`. Expected: FAIL,
  `Error: Project(s) "android-build" not found. Available projects: "chromium"`.

- [ ] **Step 3: Write the code.**

Install the pins (a one-off; there is no target for adding packages):

```bash
npm install --save-exact @capacitor/core@8.6.2 @capacitor/android@8.6.2 @capacitor/local-notifications@8.3.1
npm install --save-exact --save-dev @capacitor/cli@8.6.2
```

`capacitor.config.ts`:

```ts
/// <reference types="@capacitor/local-notifications" />
import type { CapacitorConfig } from '@capacitor/cli';

// The Android app is the same web build, made by `make build-android` into dist-android/ and served
// from the APK at https://localhost/. These settings keep the web app's rules inside the WebView:
// requests stay in the page, where the CSP and src/github's host check apply; nothing goes to
// Android's log; no debugger can attach, even to a debug APK. Never change `hostname` or
// `androidScheme`: the phone's decks, unsaved reviews and settings belong to this origin, and a new
// origin starts empty. Phase 6, Task 1.
const config: CapacitorConfig = {
  appId: 'io.github.chendaniely.flashcards',
  appName: 'Flashcards',
  webDir: 'dist-android',
  loggingBehavior: 'none',
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    CapacitorCookies: { enabled: false },
    // android/app/src/main/res/drawable/ic_stat_flashcards.xml, added in Task 2
    LocalNotifications: { smallIcon: 'ic_stat_flashcards', iconColor: '#00695C' },
  },
};

export default config;
```

`vite.config.ts`, whole (Phase 1's file, now a function of the mode; the three base-specific
values, the manifest's `start_url` and `scope` and Workbox's `navigateFallback`, take `base`):

```ts
// Vite builds the static site for GitHub Pages; Vitest reads its `test` block. `base` is the
// Pages path, so every built URL starts with /flashcards/; `vite build --mode android` (make
// build-android) builds the same site at the root for the Android app (Phase 6).
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { appIcons } from './build/icons.ts';
import { CONTENT_SECURITY_POLICY } from './src/csp.ts';

/** Puts the Content Security Policy first in <head>, in the built site only: the dev server's
 * live reload needs an inline script the policy forbids. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig(({ mode }) => {
  // The Android app serves this same build from the APK at https://localhost/, so it lives at the
  // root, in its own folder; GitHub Pages serves it under /flashcards/. Phase 6, Task 1.
  const base = mode === 'android' ? '/' : '/flashcards/';
  return {
    base,
    build: { outDir: mode === 'android' ? 'dist-android' : 'dist' },
    plugins: [
      react(),
      contentSecurityPolicy(),
      appIcons(),
      // The offline install: a service worker that keeps the app shell (and its fonts and icons), and
      // keeps cross-site images once shown. Decks and their relative media are in IndexedDB.
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script',
        manifest: {
          name: 'Flashcards',
          short_name: 'Flashcards',
          description: 'Flashcards with any number of sides, studied from plain-text decks in GitHub repos.',
          start_url: base,
          scope: base,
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
          navigateFallback: `${base}index.html`,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // Images a deck names by a full address on another site, once shown. Opaque responses
              // (status 0) count fully against storage, so the cache is capped.
              urlPattern: ({ request, sameOrigin }) => request.destination === 'image' && !sameOrigin,
              handler: 'CacheFirst',
              options: {
                cacheName: 'media',
                expiration: { maxEntries: 300 },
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
    },
  };
});
```

`index.html`: the one base-specific URL Phase 1 spells out, the Apple touch icon, takes Vite's
`%BASE_URL%` instead (the build writes `/flashcards/icons/…` and `/icons/…`):

```html
<link rel="apple-touch-icon" href="%BASE_URL%icons/apple-touch-icon.png">
```

Then `grep -rn "'/flashcards/" src` must print nothing: app code takes paths from
`document.baseURI`.

`Makefile`: `.PHONY` becomes `help hooks check test test-utc lint leaks dev build build-android e2e`;
the target goes after `build`, and `e2e` gets the second build (its help text and recipe stay as
Phase 1 wrote them):

```make
build-android: node_modules ## Build the web app for the Android app: base /, output dist-android/
	npx vite build --mode android
```

```make
e2e: build build-android ## Run the browser tests (Playwright, Chromium) against the built site; ARGS=<file> runs one
```

`.gitignore`, in Phase 1's *The app's build, its packages and the browser tests' output* block, after
`dist/`:

```gitignore
# The Android app's web build (make build-android)
dist-android/
```

`eslint.config.js`: Phase 1's `globalIgnores([...])` gains `'dist-android'` and `'android'` (after
`make apk`, `android/` holds a copy of the minified build):

```js
  globalIgnores(['dist', 'node_modules', 'playwright-report', 'test-results', 'dev-dist', 'dist-android', 'android']),
```

`tsconfig.json`: `include` becomes
`["src", "e2e", "build", "vite.config.ts", "playwright.config.ts", "capacitor.config.ts"]`.

`playwright.config.ts`, whole: Phase 1's top-level `baseURL` and single `webServer` become one
project per build, each on its own server:

```ts
// Browser tests run against the built site, served by `vite preview` at the Pages path. `make e2e`
// builds first, so the tests always see what CI deploys. The android-build project runs the Android
// app's build (make build-android) at the root, as the WebView serves it (Phase 6).
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:4173/flashcards/';
const androidURL = 'http://localhost:4174/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', testIgnore: /android-build\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL } },
    { name: 'android-build', testMatch: /android-build\.spec\.ts/, use: { ...devices['Pixel 7'], baseURL: androidURL } },
  ],
  webServer: [
    { command: 'npx vite preview --port 4173 --strictPort', url: baseURL, reuseExistingServer: !process.env.CI },
    { command: 'npx vite preview --mode android --port 4174 --strictPort', url: androidURL, reuseExistingServer: !process.env.CI },
  ],
});
```

`src/android/platform.ts`:

```ts
import { Capacitor } from '@capacitor/core';

/** True inside the Android app's WebView; false in any browser, the Pages site included. */
export function isAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
```

`src/android/index.ts`:

```ts
export { isAndroidApp } from './platform';
```

`docs/architecture.md`, in the Overview flowchart, after the `Device` subgraph's `end` (all dashed:
the shell is built in Task 2, the reminders in Tasks 3 and 4):

```text
  subgraph Phone["Android app (Phase 6): the same build in a WebView"]
    WV["WebView at https://localhost/<br/>the build from make build-android<br/>(Phase 6)"]:::planned
    ANDR["src/android: the cards-due count<br/>and reminder sync (Phase 6)"]:::planned
    LN["local notifications plugin:<br/>alarms on the phone (Phase 6)"]:::planned
  end
  CI["GitHub Actions: a debug APK<br/>as a run's artifact (Phase 6)"]:::planned

  CI -. "APK, installed by hand" .-> WV
  WV -. "runs src/ui and the rest" .-> UI
  ANDR -.-> STU & PRO & ST
  ANDR -. "schedule, cancel" .-> LN
```

and under *Module interfaces*, after `src/convert`:

````markdown
### `src/android` (Phase 6)

The Android app's own code. It runs in the WebView like the rest; the only native code it reaches
is the local notifications plugin.

```ts
export function isAndroidApp(): boolean;                               // inside the app's WebView, not a browser
```
````

The spec, *The site and the architecture*: a code layout row after `src/ui/`:

```markdown
| `src/android/` | the Android app's own code: the platform check, the cards-due count, reminders through the local notifications plugin | browser |
```

and in *Build and checks*, "The `Makefile` gains `dev`, `build` and `e2e`" becomes "The `Makefile`
gains `dev`, `build`, `e2e` and, in Phase 6, `build-android` (the same build at the root, for the
Android app)".

- [ ] **Step 4: Run the checks; they pass.** `make check` (it runs `make e2e`, which now builds
  both and runs both projects).

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(android): 🤖 add the Capacitor config and the Android-mode build

The Android app wraps the same Vite build: `make build-android` builds it at the root into
dist-android/, which Capacitor 8.6.2 serves from the APK at https://localhost/. The config keeps the
web rules inside the WebView: no CapacitorHttp (requests stay under the CSP and src/github's host
check), no logging, no WebView debugging, no remote URL or extra hosts. The four Capacitor
packages are pinned to versions from before 2026-11-16. A Pixel-sized e2e project checks the root
build boots with Capacitor's inline bridge ahead of the CSP and works offline.

New tests failed first: "Error: Cannot find module '../../capacitor.config' imported from
…/src/android/config.test.ts" and "Error: Project(s) "android-build" not found. Available
projects: "chromium"".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json capacitor.config.ts vite.config.ts index.html Makefile \
  .gitignore eslint.config.js tsconfig.json playwright.config.ts src/android/platform.ts src/android/index.ts \
  src/android/config.test.ts e2e/android-build.spec.ts docs/architecture.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 1`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 1):** Matt Pocock's `code-review` from
    `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this
    task, S45 and the spec; plus the security checklist, one line each under `Rounds:`: secrets
    (none in the config or tests), permissions (no native permission yet), network exposure
    (`server.url`, `allowNavigation`, cleartext, mixed content all off), failing closed
    (`CapacitorHttp` off, so a request can't leave the CSP), injection (the bridge runs before the
    CSP and the CSP blocks nothing, e2e), logging (`loggingBehavior: 'none'`, no WebView
    debugging). At most one re-review.
  - **Forward:** Tasks 2 to 5 consume `capacitor.config.ts`, `make build-android` and
    `src/android/index.ts`; rewrite any listing the build changed.
  - **Docs:** the grep for every renamed name; architecture.md and the spec as in Step 3.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 2: The native
    Android project and a debug APK from CI, open.`; S45's status stays `planned` until Task 2.
    Message:

```text
docs(plan): 🤖 close Task 1: Capacitor config and the Android-mode web build

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 1
Rounds: <Matt's code-review, Standards and Spec in two subagents; the security checklist's six lines; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-6.md` (and any doc the review
  fixed), `git commit -F`, check the trailers; then the ledger line `Task 1: complete (commits
  <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 2: The native Android project and a debug APK from CI

**Tier:** 2 · **Scenarios:** S45

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early on the same copy: `cap
add android`, the trim, the files and the CI job as listed; the test's 6 of 6 green, `tsc` and
ESLint clean, and `git status` as Step 5 lists. The APK itself wasn't built: this Mac has no JDK.

**Files:**
- Create: `android/` (generated by Capacitor 8.6.2's `cap add android`, then trimmed: every launcher
  and splash image becomes a vector or a colour, so the leak check reads every resource; the
  template's sample tests go)
- Modify: `android/variables.gradle`, `android/app/src/main/AndroidManifest.xml`,
  `android/gradle/wrapper/gradle-wrapper.properties`,
  `android/app/src/main/res/values/ic_launcher_background.xml`
- Create: `android/app/src/main/res/drawable/ic_launcher_foreground.xml`,
  `…/drawable/ic_stat_flashcards.xml`, `…/drawable/splash.xml`,
  `…/mipmap-anydpi/ic_launcher.xml`, `…/mipmap-anydpi/ic_launcher_round.xml`
- Modify: `Makefile` (`apk`), `.github/workflows/ci.yml` (the `android` job), `.gitignore`
  (keystores)
- Test: `src/android/native-project.test.ts`
- Docs: `README.md` (the Android app), `AGENTS.md` (*Commands*), `docs/architecture.md` (the
  WebView and CI nodes solid), the spec's *Build and checks*

**Interfaces:**
- Consumes: Task 1's `capacitor.config.ts` (`appId`, `appName`, `webDir: 'dist-android'`) and
  `make build-android`; Phase 1's `.node-version` (24), `node_modules` target and
  `.github/workflows/ci.yml` (workflow-level `permissions: contents: read`, jobs `tests`,
  `leaks`, `shellcheck`, `build`, `pages`); Phase 1's pinned `yaml` 2.9.1.
- Produces: `make apk` →
  `android/app/build/outputs/apk/debug/flashcards-debug.apk`; CI job `android`, whose artifact is
  that file, uploaded as is; the drawable `ic_stat_flashcards` (Task 4's notification icon).

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test,** `src/android/native-project.test.ts`:

```ts
// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import capacitorConfig from '../../capacitor.config';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const filesUnder = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? filesUnder(path) : [path];
  });

describe('the native Android project (S45)', () => {
  it('builds the app id Capacitor packages, for Android 8.0 and later', () => {
    const gradle = read('android/app/build.gradle');
    expect(gradle).toContain(`applicationId "${capacitorConfig.appId}"`);
    expect(gradle).toContain(`namespace = "${capacitorConfig.appId}"`);
    expect(read('android/variables.gradle')).toMatch(/minSdkVersion = 26\b/);
    expect(read('android/app/src/main/res/values/strings.xml')).toContain(
      '<string name="app_name">Flashcards</string>',
    );
  });

  it('asks for no exact alarms and allows no cleartext traffic', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    expect(manifest).toContain(
      '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />',
    );
    expect(manifest).not.toContain('usesCleartextTraffic="true"');
  });

  it('draws every icon from text resources, so the leak check reads them all', () => {
    const res = filesUnder('android/app/src/main/res');
    expect(res.filter((file) => /\.(png|webp|jpe?g)$/i.test(file))).toEqual([]);
    expect(res).toContain('android/app/src/main/res/drawable/ic_stat_flashcards.xml');
    expect(res).toContain('android/app/src/main/res/mipmap-anydpi/ic_launcher.xml');
    expect(existsSync(join(root, 'android/app/src/main/res/drawable-v24'))).toBe(false);
  });

  it('pins Gradle by checksum and never commits the copied web build or local paths', () => {
    const wrapper = read('android/gradle/wrapper/gradle-wrapper.properties');
    expect(wrapper).toContain('gradle-8.14.3-all.zip');
    expect(wrapper).toContain(
      'distributionSha256Sum=ed1a8d686605fd7c23bdf62c7fc7add1c5b23b2bbc3721e661934ef4a4911d7c',
    );
    const ignored = read('android/.gitignore');
    expect(ignored).toMatch(/^app\/src\/main\/assets\/public$/m);
    expect(ignored).toMatch(/^local\.properties$/m);
    expect(read('.gitignore')).toMatch(/^\*\.jks$/m);
    expect(read('.gitignore')).toMatch(/^\*\.keystore$/m);
  });
});

interface Step { uses?: string; run?: string; with?: Record<string, unknown> }
interface Job { permissions?: unknown; steps: Step[] }
interface Workflow { permissions?: unknown; jobs: Record<string, Job | undefined> }

describe('CI builds the debug APK as a workflow artifact (S45)', () => {
  const ci = parse(read('.github/workflows/ci.yml')) as Workflow;
  const job = ci.jobs.android;

  it('builds it with make apk and uploads the APK itself', () => {
    const steps = job?.steps ?? [];
    expect(steps.some((step) => step.run === 'make apk')).toBe(true);
    const upload = steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
    expect(upload?.with).toMatchObject({
      path: 'android/app/build/outputs/apk/debug/flashcards-debug.apk',
      archive: false,
      'if-no-files-found': 'error',
    });
  });

  it('reads the repo only, checks the Gradle wrapper, pins every action and uses no secret', () => {
    const steps = job?.steps ?? [];
    expect(job?.permissions ?? ci.permissions).toEqual({ contents: 'read' });
    for (const step of steps) if (step.uses) expect(step.uses).toMatch(/@[0-9a-f]{40}$/);
    expect(steps.find((step) => step.uses?.startsWith('actions/checkout@'))?.with).toMatchObject({
      'persist-credentials': false,
    });
    expect(steps.some((step) => step.uses?.startsWith('gradle/actions/wrapper-validation@'))).toBe(true);
    expect(JSON.stringify(job)).not.toContain('secrets.');
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/android/native-project.test.ts`.
  Expected: FAIL, `ENOENT: no such file or directory, open '…/android/app/build.gradle'`, and in
  the CI block, `expected false to be true` (no `android` job).

- [ ] **Step 3: Generate the native project.** Build the web app first (`cap add` copies it), then
  generate. `CI=true` keeps the Capacitor CLI non-interactive, so its opt-out telemetry never
  switches itself on (8.6.2's `dist/telemetry.js` sends usage data only from an interactive
  terminal):

```bash
make build-android
CI=true npx cap add android
```

  Then trim the template, so every resource is text and nothing names another package:

```bash
rm android/app/src/main/res/drawable/splash.png \
   android/app/src/main/res/drawable/ic_launcher_background.xml \
   android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml \
   android/app/src/main/res/drawable-land-*/splash.png \
   android/app/src/main/res/drawable-port-*/splash.png \
   android/app/src/main/res/mipmap-*dpi/ic_launcher*.png \
   android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml \
   android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml
rmdir android/app/src/main/res/drawable-v24 android/app/src/main/res/drawable-land-* \
      android/app/src/main/res/drawable-port-* android/app/src/main/res/mipmap-*dpi \
      android/app/src/main/res/mipmap-anydpi-v26
rm -r android/app/src/test android/app/src/androidTest
```

- [ ] **Step 4: Write the code.**

`android/variables.gradle`: `minSdkVersion = 24` becomes `minSdkVersion = 26` (Android 8.0, so the
adaptive icons below need no image fallback); every other line as generated.

`android/app/src/main/AndroidManifest.xml`: the `<manifest>` tag gains the tools namespace, and the
plugin's exact-alarm permission is removed (reminders are inexact, Task 4):

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
```

and after the generated `<uses-permission android:name="android.permission.INTERNET" />`:

```xml
    <!-- Reminders are scheduled inexact (Phase 6, Task 4): drop the plugin's exact-alarm permission. -->
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />
```

`android/gradle/wrapper/gradle-wrapper.properties`: after the `distributionUrl` line (which reads
`gradle-8.14.3-all.zip`), Gradle's published checksum for that file:

```properties
distributionSha256Sum=ed1a8d686605fd7c23bdf62c7fc7add1c5b23b2bbc3721e661934ef4a4911d7c
```

`android/app/src/main/res/values/ic_launcher_background.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#00695C</color>
</resources>
```

`android/app/src/main/res/drawable/ic_launcher_foreground.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<!-- Two stacked flashcards, as paths, so every launcher resource is text. Phase 6, Task 2. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- the card behind -->
    <path
        android:fillColor="#B2DFDB"
        android:pathData="M30,36a6,6 0,0 1,6 -6h30a6,6 0,0 1,6 6v28a6,6 0,0 1,-6 6h-30a6,6 0,0 1,-6 -6z" />
    <!-- the card in front -->
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M36,44a6,6 0,0 1,6 -6h30a6,6 0,0 1,6 6v28a6,6 0,0 1,-6 6h-30a6,6 0,0 1,-6 -6z" />
    <!-- two lines of text on it -->
    <path
        android:fillColor="#00695C"
        android:pathData="M44,52h22v4h-22z M44,62h14v4h-14z" />
</vector>
```

`android/app/src/main/res/drawable/ic_stat_flashcards.xml` (the notification's status-bar icon:
white on transparent, as Android draws it):

```xml
<?xml version="1.0" encoding="utf-8"?>
<!-- The status-bar icon for "N cards due". Phase 6, Task 2. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M3,4a2,2 0,0 1,2 -2h10a2,2 0,0 1,2 2v1h-11v11h-1a2,2 0,0 1,-2 -2z" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M7,8a2,2 0,0 1,2 -2h10a2,2 0,0 1,2 2v10a2,2 0,0 1,-2 2h-10a2,2 0,0 1,-2 -2z" />
</vector>
```

`android/app/src/main/res/drawable/splash.xml` (the launch screen the theme already names):

```xml
<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/ic_launcher_background" />
</shape>
```

`android/app/src/main/res/mipmap-anydpi/ic_launcher.xml` and, with the same content,
`android/app/src/main/res/mipmap-anydpi/ic_launcher_round.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
```

`.gitignore`, in the template's *Credentials, keys, certificates* block after `*.pfx`:

```gitignore
*.jks
*.keystore
```

`Makefile`: add `apk` to `.PHONY`, and after `build-android`:

```make
# CI=true keeps the Capacitor CLI non-interactive, so its opt-out telemetry never switches itself on
# (Capacitor 8.6.2's dist/telemetry.js sends usage data only from an interactive terminal).
CAP := CI=true npx cap
APK := android/app/build/outputs/apk/debug/flashcards-debug.apk

apk: build-android ## Build the Android debug APK (needs JDK 21 and the Android SDK; CI builds it on every push)
	@java -version 2>&1 | grep -q 'version "21' || { echo "make apk needs JDK 21 on the PATH; CI's android job builds the APK too"; exit 1; }
	@[ -n "$$ANDROID_HOME" ] || [ -f android/local.properties ] || { echo "make apk needs the Android SDK: set ANDROID_HOME; CI's android job builds the APK too"; exit 1; }
	$(CAP) sync android
	cd android && ./gradlew --no-daemon assembleDebug
	cp android/app/build/outputs/apk/debug/app-debug.apk $(APK)
	@echo "built $(APK)"
```

`.github/workflows/ci.yml`, a job after `build` (the `pages` job's `needs` stay as they are):

```yaml
  android:
    # Phase 6: the Android app is the same web build in Capacitor's WebView. This job builds a debug
    # APK and keeps it as this run's artifact, for installing by hand; it publishes nothing.
    runs-on: ubuntu-24.04
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .node-version
          cache: npm
      - uses: actions/setup-java@d1374f8ac74474200d16ef8ecee22c7ae7a51880 # v6.3.0
        with:
          distribution: temurin
          java-version: "21"
      - uses: android-actions/setup-android@be39fa834029ff78f1a44aa3bb0819b8fc2bd8fd # v4.0.4
        with:
          log-accepted-android-sdk-licenses: false
      # gradle-wrapper.jar is the one binary in android/: check it against Gradle's published checksums.
      - uses: gradle/actions/wrapper-validation@8da46b539cd8fe6ab27ca75128919a18d757604c # v6.4.1
      - run: make apk
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          path: android/app/build/outputs/apk/debug/flashcards-debug.apk
          archive: false
          if-no-files-found: error
          retention-days: 30
```

`README.md`, a section after *Planned*:

```markdown
## The Android app

The same app, packaged for Android with Capacitor. It studies offline from the decks kept on the
phone. It isn't in the Play Store: you install it yourself.

1. On the phone, signed in to GitHub, open the newest green run of the
   [CI workflow](https://github.com/chendaniely/flashcards/actions/workflows/ci.yml) on `main` and
   download its `flashcards-debug.apk` artifact.
2. Open the file. Android asks whether your browser may install apps: allow it, then Install. Play
   Protect may warn that the developer is unknown; install anyway.

Each CI run signs its APK with a new debug key, so Android won't install a newer build over an
older one. Before updating, press Save in the old app (or export your progress), then uninstall
it: uninstalling deletes the decks, unsaved reviews and settings kept on the phone.

To build it yourself: `make apk` (needs JDK 21 and the Android SDK).
```

`AGENTS.md`, *Commands*: after "`make dev`, `make build` and `make e2e`." add "Phase 6 adds `make
build-android` (the same build at the root, for the Android app) and `make apk` (the debug APK; it
needs JDK 21 and the Android SDK, so CI's `android` job builds it)." And *Docs and security*'s
table gains a row:

```markdown
| the Android build (`capacitor.config.ts`, `android/`, CI's `android` job) | the README's *The Android app*, the Overview diagram in `docs/architecture.md`; never `appId`, `hostname` or `androidScheme`, whose change starts the phone's storage empty |
```

`docs/architecture.md`: the `WV` and `CI` nodes lose `:::planned`, and their edges become solid:
`CI -- "APK, installed by hand" --> WV` and `WV -- "runs src/ui and the rest" --> UI`.

The spec, *Build and checks*: "CI runs the tests, the leak checks, shellcheck, the build and the
browser tests, and on `main` deploys the built app to Pages." becomes "CI runs the tests, the leak
checks, shellcheck, the build and the browser tests, builds the Android debug APK as a run's
artifact, and on `main` deploys the built app to Pages."

- [ ] **Step 5: Run the checks; they pass.** `make check`. This Mac has no JDK, so `make apk` stops
  at its first line with "make apk needs JDK 21 on the PATH"; CI's `android` job builds the APK, and
  its green run on this task's commits is the APK's proof. Before staging, `git status --short
  --untracked-files=all android` must list exactly these, and nothing under `assets/public`,
  `capacitor-cordova-android-plugins` or `local.properties`:

```text
?? android/.gitignore
?? android/app/.gitignore
?? android/app/build.gradle
?? android/app/capacitor.build.gradle
?? android/app/proguard-rules.pro
?? android/app/src/main/AndroidManifest.xml
?? android/app/src/main/java/io/github/chendaniely/flashcards/MainActivity.java
?? android/app/src/main/res/drawable/ic_launcher_foreground.xml
?? android/app/src/main/res/drawable/ic_stat_flashcards.xml
?? android/app/src/main/res/drawable/splash.xml
?? android/app/src/main/res/layout/activity_main.xml
?? android/app/src/main/res/mipmap-anydpi/ic_launcher.xml
?? android/app/src/main/res/mipmap-anydpi/ic_launcher_round.xml
?? android/app/src/main/res/values/ic_launcher_background.xml
?? android/app/src/main/res/values/strings.xml
?? android/app/src/main/res/values/styles.xml
?? android/app/src/main/res/xml/file_paths.xml
?? android/build.gradle
?? android/capacitor.settings.gradle
?? android/gradle.properties
?? android/gradle/wrapper/gradle-wrapper.jar
?? android/gradle/wrapper/gradle-wrapper.properties
?? android/gradlew
?? android/gradlew.bat
?? android/settings.gradle
?? android/variables.gradle
```

- [ ] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(android): 🤖 add the native Android project and a debug APK in CI

Capacitor 8.6.2's cap add android generated android/, built against dist-android/. Trimmed so
every resource is text the leak check can read: the launcher icon, splash and notification icon
are vectors and a colour (minSdk 26, so no image fallback), and the template's sample tests are
gone. The plugin's exact-alarm permission is removed, since reminders are inexact, and the Gradle
download is pinned by checksum. `make apk` builds the debug APK; CI's new android job runs it with
JDK 21 and the Android SDK, validates gradle-wrapper.jar (the one binary), and uploads the APK
itself as the run's artifact. The README says how to install it, and why an update means
uninstalling first. Keystores are git-ignored.

The new test failed first: "ENOENT: no such file or directory, open
'…/android/app/build.gradle'".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add android Makefile .gitignore .github/workflows/ci.yml src/android/native-project.test.ts \
  README.md AGENTS.md docs/architecture.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: … Task 2`; the pre-commit hook names
`android/gradle/wrapper/gradle-wrapper.jar` as "not scanned (binary)", which is expected and goes in
the PR body for Dan to check by eye.

- [ ] **Step 7: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from the task's base, Standards and Spec in two
    subagents, given this task, S45 and the spec; fix Critical and Important; at most one
    re-review, only if a fix changed behaviour beyond its finding.
  - **CI:** the `android` job is green and its run lists the `flashcards-debug.apk` artifact; if
    the build fails on a resource, fix it here (systematic debugging), with "Built differently".
  - **Forward:** Task 4 uses the drawable `ic_stat_flashcards`; Task 6 uses the artifact's name and
    the README's install steps.
  - **Close:** boxes ticked; **Now** `Task 3: Reminder planning: the due count at each reminder
    time, open.`; the spec's S45 status `built`. Message:

```text
docs(plan): 🤖 close Task 2: The native Android project and a debug APK from CI

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan and the spec by path, `git commit -F`, check the trailers; the ledger line; CI
  green on the closing commit.

***

### Task 3: Reminder planning: the due count at each reminder time

**Tier:** 2 · **Scenarios:** S46

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early with stand-ins for
Phase 2's `buildReview` and `loadReviewLogs`: `tsc` and ESLint clean; the 10 tests that don't
depend on FSRS green (the daylight-saving test also under `TZ=America/Vancouver` and
`TZ=Europe/London`); the 4 count tests wait for Phase 2's real `buildReview`.

**Decision in this plan (agent's call, reported to the main session):** S46 says "N cards due" but
not which decks count. N is what Review would show at the reminder time, `buildReview(…).length`
(due directions, then new up to the daily limit), over the decks with at least one `review` event
in their log. Decks never studied, such as recipe decks Dan only browsed, would otherwise add 20 new
cards to every day's count.

**Files:**
- Create: `src/android/reminders.ts`
- Modify: `src/store/settings.ts` (where Phase 1 declares `Settings`): `reminderTime?: string`
- Modify: `src/android/index.ts`
- Test: `src/android/reminders.test.ts` (the spec's named proof for S46)
- Docs: `docs/architecture.md` (`Settings` and `src/android`)

**Interfaces:**
- Consumes: `buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s:
  Settings): StudyItem[]` (Phase 2, `src/study`); `LogEvent` (Phase 2, `src/progress`);
  `LoadedDeck`, `Settings`, `DEFAULT_SETTINGS`, `getSettings(): Promise<Settings>`,
  `saveSettings(s: Settings): Promise<void>` (Phase 1, `src/store`); `resetDb()` (Phase 1,
  `src/store/db.ts`); `Deck` (Phase 1, `src/format`).
- Produces (`src/android/reminders.ts`):

```ts
export const REMINDER_DAYS = 7;
export const REMINDER_IDS: readonly number[];                 // [6101 … 6107], one per day ahead
export const DEFAULT_REMINDER_TIME = '19:00';
export interface ReminderTime { hour: number; minute: number }
export interface PlannedReminder { id: number; at: Date; count: number; title: string; body: string }
export type NotifyPermission = 'granted' | 'denied' | 'prompt';
export interface Notifier {
  permission(): Promise<NotifyPermission>;
  requestPermission(): Promise<NotifyPermission>;
  cancel(ids: readonly number[]): Promise<void>;
  schedule(reminders: PlannedReminder[]): Promise<void>;
}
export interface ReminderDeps {
  notifier: Notifier;
  getSettings(): Promise<Settings>;
  listDecks(): Promise<LoadedDeck[]>;
  loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>;
}
export type SyncResult =
  | { state: 'off' }
  | { state: 'no-permission' }
  | { state: 'scheduled'; reminders: PlannedReminder[] };
export function parseReminderTime(value: string | undefined): ReminderTime | null;
export function reminderTimes(time: ReminderTime, now: Date, days: number): Date[];
export function reminderText(count: number): { title: string; body: string };
export function planReminders(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, settings: Settings, times: Date[]): PlannedReminder[];
export function syncReminders(deps: ReminderDeps, now: Date): Promise<SyncResult>;
```

  and on `Settings` (`src/store`): `reminderTime?: string` ("HH:MM", local; absent means off).

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test,** `src/android/reminders.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import type { LogEvent } from '../progress';
import { DEFAULT_SETTINGS, getSettings, saveSettings, type LoadedDeck, type Settings } from '../store';
import { resetDb } from '../store/db';
import { buildReview } from '../study';
import {
  REMINDER_DAYS,
  REMINDER_IDS,
  parseReminderTime,
  planReminders,
  reminderText,
  reminderTimes,
  syncReminders,
  type Notifier,
  type NotifyPermission,
  type PlannedReminder,
  type ReminderDeps,
} from './reminders';

/** A local time, so the tests mean the same wall clock in any time zone (and under TZ=UTC). */
const at = (y: number, m: number, d: number, h: number, min: number): Date => new Date(y, m - 1, d, h, min);
const NOW = at(2026, 11, 30, 12, 0);
const THREE_DAYS_AGO = at(2026, 11, 27, 9, 0).toISOString();
const settings: Settings = { ...DEFAULT_SETTINGS, reminderTime: '19:00' };

function deck(id: string, keys: string[]): LoadedDeck {
  const d: Deck = {
    format: 'table',
    settings: {
      deck: id,
      sides: ['Hanzi', 'English'],
      key: 'Hanzi',
      directions: [{ prompt: 'Hanzi', reveal: ['English'] }],
    },
    cards: keys.map((key) => ({ values: { Hanzi: key, English: `meaning of ${key}` }, tags: [] })),
  };
  return { id, repo: null, path: `${id}.txt`, url: `https://example.org/${id}.txt`, sha: null, deck: d, fetchedAt: NOW.toISOString() };
}

const review = (key: string, grade: 'again' | 'easy', time = THREE_DAYS_AGO): LogEvent => ({
  time,
  key,
  event: 'review',
  direction: 'Hanzi>English',
  grade,
});

function fakeNotifier(permission: NotifyPermission = 'granted') {
  const calls: string[] = [];
  const scheduled: PlannedReminder[][] = [];
  const notifier: Notifier = {
    permission: vi.fn(async () => permission),
    requestPermission: vi.fn(async () => permission),
    cancel: vi.fn(async () => {
      calls.push('cancel');
    }),
    schedule: vi.fn(async (reminders: PlannedReminder[]) => {
      calls.push('schedule');
      scheduled.push(reminders);
    }),
  };
  return { notifier, calls, scheduled };
}

const depsWith = (notifier: Notifier, s: Settings, decks: LoadedDeck[], logs: Map<string, LogEvent[]>): ReminderDeps => ({
  notifier,
  getSettings: async () => s,
  listDecks: async () => decks,
  loadReviewLogs: async () => logs,
});

describe('planning reminders (S46)', () => {
  it('says how many cards are due at the reminder time: "1 card due"', () => {
    const hsk = deck('local:hsk1', ['茶', '水']);
    const logs = new Map([[hsk.id, [review('茶', 'again'), review('水', 'easy')]]]);
    const [first] = planReminders([hsk], logs, settings, [at(2026, 11, 30, 19, 0)]);
    expect(first).toMatchObject({ id: REMINDER_IDS[0], at: at(2026, 11, 30, 19, 0), count: 1, title: '1 card due' });
  });

  it("counts what Review would show then: due cards, then new ones up to the day's limit", () => {
    const big = deck('local:big', ['茶', ...Array.from({ length: 25 }, (_, i) => `词${i + 1}`)]);
    const logs = new Map([[big.id, [review('茶', 'again')]]]);
    const time = at(2026, 11, 30, 19, 0);
    const [first] = planReminders([big], logs, settings, [time]);
    expect(first?.count).toBe(buildReview([big], logs, time, settings).length);
    expect(first?.count).toBe(1 + 20);
  });

  it('counts only decks already studied, so untouched decks never trigger a reminder', () => {
    const hsk = deck('local:hsk1', ['茶', '水']);
    const untouched = deck('local:untouched', ['甲', '乙', '丙']);
    const logs = new Map<string, LogEvent[]>([[hsk.id, [review('茶', 'again'), review('水', 'easy')]]]);
    expect(planReminders([hsk, untouched], logs, settings, [at(2026, 11, 30, 19, 0)])[0]?.count).toBe(1);
    expect(planReminders([untouched], logs, settings, [at(2026, 11, 30, 19, 0)])).toEqual([]);
  });

  it('plans no reminder for a day with nothing due', () => {
    const hsk = deck('local:hsk1', ['水']);
    const logs = new Map([[hsk.id, [review('水', 'easy', at(2026, 11, 30, 9, 0).toISOString())]]]);
    expect(planReminders([hsk], logs, settings, [at(2026, 11, 30, 19, 0), at(2026, 12, 1, 19, 0)])).toEqual([]);
  });

  it('words the notification "N cards due"', () => {
    expect(reminderText(1)).toEqual({ title: '1 card due', body: 'Open Flashcards to review it.' });
    expect(reminderText(23)).toEqual({ title: '23 cards due', body: 'Open Flashcards to review them.' });
  });
});

describe('reminder times', () => {
  it('reads the time as HH:MM and treats anything else as off', () => {
    expect(parseReminderTime('07:05')).toEqual({ hour: 7, minute: 5 });
    expect(parseReminderTime('23:59')).toEqual({ hour: 23, minute: 59 });
    for (const bad of [undefined, '', '7:05', '24:00', '12:60', '19:00:00', 'soon']) {
      expect(parseReminderTime(bad)).toBeNull();
    }
  });

  it("starts tomorrow when today's time has passed, and never plans a time already past", () => {
    const evening = at(2026, 11, 30, 20, 0);
    const times = reminderTimes({ hour: 19, minute: 0 }, evening, REMINDER_DAYS);
    expect(times[0]).toEqual(at(2026, 12, 1, 19, 0));
    expect(times.every((time) => time.getTime() > evening.getTime())).toBe(true);
    expect(reminderTimes({ hour: 19, minute: 0 }, at(2026, 11, 30, 18, 59), 1)).toEqual([at(2026, 11, 30, 19, 0)]);
    expect(reminderTimes({ hour: 19, minute: 0 }, at(2026, 11, 30, 19, 0), 1)).toEqual([at(2026, 12, 1, 19, 0)]);
  });

  it('keeps the set wall-clock time across a daylight-saving change', () => {
    // These weeks hold 2026-10-25 (Europe) and 2026-11-01 (North America); under TZ=UTC nothing moves.
    for (const start of [at(2026, 10, 22, 12, 0), at(2026, 10, 29, 12, 0)]) {
      const times = reminderTimes({ hour: 7, minute: 30 }, start, REMINDER_DAYS);
      expect(times).toHaveLength(REMINDER_DAYS);
      for (const time of times) expect([time.getHours(), time.getMinutes()]).toEqual([7, 30]);
      expect(new Set(times.map((time) => time.toDateString())).size).toBe(REMINDER_DAYS);
    }
  });
});

describe('syncing reminders', () => {
  const hsk = deck('local:hsk1', ['茶']);
  const logs = new Map([[hsk.id, [review('茶', 'again')]]]);

  it('cancels the last plan, then schedules a week of reminders at the set time (S46)', async () => {
    const fake = fakeNotifier();
    const result = await syncReminders(depsWith(fake.notifier, settings, [hsk], logs), NOW);
    expect(fake.calls).toEqual(['cancel', 'schedule']);
    expect(fake.notifier.cancel).toHaveBeenCalledWith(REMINDER_IDS);
    expect(fake.scheduled[0]?.map((r) => r.id)).toEqual(REMINDER_IDS.slice(0, REMINDER_DAYS));
    expect(fake.scheduled[0]?.[0]).toMatchObject({ at: at(2026, 11, 30, 19, 0), count: 1, title: '1 card due' });
    expect(result.state).toBe('scheduled');
  });

  it('replaces the plan on every run, so reminders never pile up', async () => {
    const fake = fakeNotifier();
    const deps = depsWith(fake.notifier, settings, [hsk], logs);
    await syncReminders(deps, NOW);
    await syncReminders(deps, NOW);
    expect(fake.calls).toEqual(['cancel', 'schedule', 'cancel', 'schedule']);
    expect(fake.scheduled[1]?.map((r) => r.id)).toEqual(fake.scheduled[0]?.map((r) => r.id));
  });

  it.each(['denied', 'prompt'] as const)('schedules nothing and says so when notifications are %s', async (permission) => {
    const fake = fakeNotifier(permission);
    const result = await syncReminders(depsWith(fake.notifier, settings, [hsk], logs), NOW);
    expect(result).toEqual({ state: 'no-permission' });
    expect(fake.notifier.schedule).not.toHaveBeenCalled();
    expect(fake.notifier.requestPermission).not.toHaveBeenCalled();
    expect(fake.notifier.cancel).toHaveBeenCalledWith(REMINDER_IDS);
  });

  it('cancels every reminder when reminders are off', async () => {
    const fake = fakeNotifier();
    const result = await syncReminders(depsWith(fake.notifier, DEFAULT_SETTINGS, [hsk], logs), NOW);
    expect(result).toEqual({ state: 'off' });
    expect(fake.notifier.cancel).toHaveBeenCalledWith(REMINDER_IDS);
    expect(fake.notifier.schedule).not.toHaveBeenCalled();
    expect(fake.notifier.permission).not.toHaveBeenCalled();
  });
});

describe('the reminder time setting', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('is off by default and kept by the store', async () => {
    expect((await getSettings()).reminderTime).toBeUndefined();
    await saveSettings({ ...DEFAULT_SETTINGS, reminderTime: '07:30' });
    expect((await getSettings()).reminderTime).toBe('07:30');
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/android/reminders.test.ts`. Expected:
  FAIL, `Failed to resolve import "./reminders" from "src/android/reminders.test.ts". Does the file
  exist?`.

- [ ] **Step 3: Write the code.**

`src/store/settings.ts`, the last member of `interface Settings` (`DEFAULT_SETTINGS` doesn't change:
absent means off):

```ts
  /** "HH:MM", local time, of the Android app's daily "cards due" reminder; absent means off (Phase 6). */
  reminderTime?: string;
```

`src/android/reminders.ts`:

```ts
import type { LogEvent } from '../progress';
import type { LoadedDeck, Settings } from '../store';
import { buildReview } from '../study';

// "Cards due" reminders (S46). Everything here runs in the WebView; the Notifier is the only door
// to the phone's notifications (Task 4 wraps @capacitor/local-notifications in it). Phase 6.

/** How many days ahead are scheduled. Each run replaces them all, so a count is never older than
 * the app's last run, and days without a run still get a reminder. */
export const REMINDER_DAYS = 7;
/** One notification id per day ahead, used for nothing else, so a run cancels exactly its own. */
export const REMINDER_IDS: readonly number[] = [6101, 6102, 6103, 6104, 6105, 6106, 6107];
export const DEFAULT_REMINDER_TIME = '19:00';

export interface ReminderTime { hour: number; minute: number }
export interface PlannedReminder { id: number; at: Date; count: number; title: string; body: string }
export type NotifyPermission = 'granted' | 'denied' | 'prompt';

export interface Notifier {
  permission(): Promise<NotifyPermission>;
  requestPermission(): Promise<NotifyPermission>;
  cancel(ids: readonly number[]): Promise<void>;
  schedule(reminders: PlannedReminder[]): Promise<void>;
}

export interface ReminderDeps {
  notifier: Notifier;
  getSettings(): Promise<Settings>;
  listDecks(): Promise<LoadedDeck[]>;
  loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>;
}

export type SyncResult =
  | { state: 'off' }
  | { state: 'no-permission' }
  | { state: 'scheduled'; reminders: PlannedReminder[] };

export function parseReminderTime(value: string | undefined): ReminderTime | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? '');
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/** The next `days` occurrences of the local wall-clock time, strictly after `now`. Built from the
 * calendar date, not by adding 24 hours, so a daylight-saving change doesn't shift them. */
export function reminderTimes(time: ReminderTime, now: Date, days: number): Date[] {
  const onDay = (offset: number): Date =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, time.hour, time.minute);
  const first = onDay(0).getTime() > now.getTime() ? 0 : 1;
  return Array.from({ length: days }, (_, i) => onDay(first + i));
}

export function reminderText(count: number): { title: string; body: string } {
  return count === 1
    ? { title: '1 card due', body: 'Open Flashcards to review it.' }
    : { title: `${count} cards due`, body: 'Open Flashcards to review them.' };
}

/** One reminder per time with anything due: the length of the queue Review would show then, over
 * the decks already studied (any `review` event), so untouched decks never raise the count. */
export function planReminders(
  decks: LoadedDeck[],
  logs: Map<string, LogEvent[]>,
  settings: Settings,
  times: Date[],
): PlannedReminder[] {
  const studied = decks.filter((d) => (logs.get(d.id) ?? []).some((e) => e.event === 'review'));
  if (studied.length === 0) return [];
  return times.slice(0, REMINDER_IDS.length).flatMap((at, i) => {
    const id = REMINDER_IDS[i];
    const count = buildReview(studied, logs, at, settings).length;
    return id !== undefined && count > 0 ? [{ id, at, count, ...reminderText(count) }] : [];
  });
}

/** Plans the coming week and hands it to the notifier, replacing whatever it held. Never asks for
 * permission: only Settings does, when Dan turns reminders on. */
export async function syncReminders(deps: ReminderDeps, now: Date): Promise<SyncResult> {
  const settings = await deps.getSettings();
  const time = parseReminderTime(settings.reminderTime);
  if (!time) {
    await deps.notifier.cancel(REMINDER_IDS);
    return { state: 'off' };
  }
  if ((await deps.notifier.permission()) !== 'granted') {
    await deps.notifier.cancel(REMINDER_IDS);
    return { state: 'no-permission' };
  }
  const decks = await deps.listDecks();
  const logs = await deps.loadReviewLogs(decks);
  const reminders = planReminders(decks, logs, settings, reminderTimes(time, now, REMINDER_DAYS));
  await deps.notifier.cancel(REMINDER_IDS);
  await deps.notifier.schedule(reminders);
  return { state: 'scheduled', reminders };
}
```

`src/android/index.ts`:

```ts
export { isAndroidApp } from './platform';
export * from './reminders';
```

`docs/architecture.md`: the `src/store` `Settings` line gains `reminderTime?: string` (with the
comment `// "HH:MM", Android reminders (Phase 6); absent means off`), and the `src/android` block
gains Task 3's Produces above, under the comment `// N = buildReview(…).length at each time, over
decks with any review; days with none get no reminder`.

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite runs again under `TZ=UTC`).

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(android): 🤖 plan "N cards due" reminders from Review's queue

src/android/reminders.ts plans the next seven reminder times, at the set local wall-clock time and
never in the past, and counts each one as Review would: buildReview's queue at that time, over
the decks already studied. A day with nothing due gets no reminder. syncReminders hands the week
to a Notifier, replacing its last plan by fixed ids; it cancels everything when reminders are off
or notifications aren't allowed, and never asks for permission itself. Settings gains
reminderTime ("HH:MM"; absent means off).

The new test failed first: "Failed to resolve import "./reminders" from
"src/android/reminders.test.ts". Does the file exist?".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/android/reminders.ts src/android/reminders.test.ts src/android/index.ts \
  src/store/settings.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from the task's base, two axes in two
    subagents, given this task, S46 and the spec (and the decision above, for the Spec axis); fix
    Critical and Important; at most one re-review.
  - **Forward:** Tasks 4 and 5 consume `Notifier`, `ReminderDeps`, `SyncResult`,
    `syncReminders`, `parseReminderTime`, `DEFAULT_REMINDER_TIME`.
  - **Close:** boxes ticked; **Now** `Task 4: The notification plugin and when reminders are
    rescheduled, open.`. Message:

```text
docs(plan): 🤖 close Task 3: Reminder planning: the due count at each reminder time

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan by path, `git commit -F`, check the trailers; the ledger line; CI green.

***

### Task 4: The notification plugin and when reminders are rescheduled

**Tier:** 2 · **Scenarios:** S46

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early with stand-ins for
Phase 2's `buildReview` and `loadReviewLogs`: both test files green (with Task 5's, 17 of 17), `tsc`
and ESLint clean.

**Files:**
- Create: `src/android/notifier.ts`, `src/android/sync.ts`
- Modify: `src/android/index.ts`, `src/ui/App.tsx` (start the sync)
- Test: `src/android/notifier.test.ts`, `src/android/sync.test.ts`
- Docs: `docs/architecture.md` (`src/android`; the `ANDR` and `LN` nodes solid)

**Interfaces:**
- Consumes: Task 3's `Notifier`, `NotifyPermission`, `PlannedReminder`, `ReminderDeps`,
  `SyncResult`, `REMINDER_IDS`, `syncReminders`; Task 1's `isAndroidApp`; Task 2's drawable
  `ic_stat_flashcards`; `loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>`
  (Phase 2, `src/progress`); `getSettings`, `listDecks` (Phase 1, `src/store`);
  `LocalNotifications` from `@capacitor/local-notifications` 8.3.1 (`checkPermissions`,
  `requestPermissions`, `createChannel`, `cancel`, `schedule`; `isExactNotification` defaults to
  true and would open Android's "Alarms & reminders" screen, so every reminder sets it false).
- Produces:

```ts
// src/android/notifier.ts
export const CHANNEL_ID = 'cards-due';
export function capacitorNotifier(): Notifier;
// src/android/sync.ts
export function requestReminderSync(now?: () => Date): Promise<SyncResult>;   // queued after any running sync; 'off' when none started
export function startReminderSync(deps: ReminderDeps, doc?: Document): () => void; // sync now and on every visibilitychange; returns stop
export function appReminderDeps(): ReminderDeps;
export function startAppReminders(): (() => void) | undefined;                // the app: start; a browser: nothing
```

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing tests.**

`src/android/notifier.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
}));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }));

import { CHANNEL_ID, capacitorNotifier } from './notifier';
import { REMINDER_IDS, type PlannedReminder } from './reminders';

beforeEach(() => {
  for (const fn of Object.values(plugin)) fn.mockReset().mockResolvedValue(undefined);
});

const reminder: PlannedReminder = {
  id: 6101,
  at: new Date(2026, 11, 1, 19, 0),
  count: 3,
  title: '3 cards due',
  body: 'Open Flashcards to review them.',
};

describe('the Capacitor notifier (S46)', () => {
  it('schedules inexact, idle-safe reminders on the "Cards due" channel, never asking for exact alarms', async () => {
    await capacitorNotifier().schedule([reminder]);
    expect(plugin.createChannel).toHaveBeenCalledWith({
      id: CHANNEL_ID,
      name: 'Cards due',
      description: 'A daily reminder when flashcards are due',
      importance: 3,
    });
    expect(plugin.schedule).toHaveBeenCalledWith({
      notifications: [
        {
          id: 6101,
          title: '3 cards due',
          body: 'Open Flashcards to review them.',
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_flashcards',
          autoCancel: true,
          schedule: { at: reminder.at, allowWhileIdle: true },
          isExactNotification: false,
        },
      ],
    });
  });

  it('touches the plugin for nothing when the plan is empty', async () => {
    await capacitorNotifier().schedule([]);
    expect(plugin.createChannel).not.toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
  });

  it('cancels by id', async () => {
    await capacitorNotifier().cancel(REMINDER_IDS);
    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: REMINDER_IDS.map((id) => ({ id })) });
  });

  it.each([
    ['granted', 'granted'],
    ['denied', 'denied'],
    ['prompt', 'prompt'],
    ['prompt-with-rationale', 'prompt'],
  ])('reads the permission %s as %s', async (display, expected) => {
    plugin.checkPermissions.mockResolvedValue({ display });
    plugin.requestPermissions.mockResolvedValue({ display });
    await expect(capacitorNotifier().permission()).resolves.toBe(expected);
    await expect(capacitorNotifier().requestPermission()).resolves.toBe(expected);
  });
});
```

`src/android/sync.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../store';
import type { Notifier, ReminderDeps } from './reminders';
import { requestReminderSync, startAppReminders, startReminderSync } from './sync';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Reminders off, so each sync is exactly one cancel: easy to count. */
function deps(notifier: Partial<Notifier> = {}): ReminderDeps & { notifier: Notifier } {
  return {
    notifier: {
      permission: vi.fn(async () => 'granted' as const),
      requestPermission: vi.fn(async () => 'granted' as const),
      cancel: vi.fn(async () => undefined),
      schedule: vi.fn(async () => undefined),
      ...notifier,
    },
    getSettings: vi.fn(async () => DEFAULT_SETTINGS),
    listDecks: vi.fn(async () => []),
    loadReviewLogs: vi.fn(async () => new Map()),
  };
}

let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  stop = undefined;
});

describe('when reminders are rescheduled', () => {
  it('syncs at start and again each time the app is hidden or shown', async () => {
    const d = deps();
    stop = startReminderSync(d, document);
    await vi.waitFor(() => expect(d.notifier.cancel).toHaveBeenCalledTimes(1));
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(d.notifier.cancel).toHaveBeenCalledTimes(2));
  });

  it('runs one sync at a time, so two never interleave their cancel and schedule', async () => {
    const gate = deferred();
    const order: string[] = [];
    const d = deps({
      cancel: vi.fn(async () => {
        order.push('cancel:start');
        await gate.promise;
        order.push('cancel:end');
      }),
    });
    stop = startReminderSync(d, document);
    const second = requestReminderSync();
    await vi.waitFor(() => expect(order).toEqual(['cancel:start']));
    gate.resolve();
    await second;
    expect(order).toEqual(['cancel:start', 'cancel:end', 'cancel:start', 'cancel:end']);
  });

  it('keeps syncing after a failed run', async () => {
    const d = deps({ cancel: vi.fn().mockRejectedValueOnce(new Error('plugin failed')).mockResolvedValue(undefined) });
    stop = startReminderSync(d, document);
    await expect(requestReminderSync()).resolves.toEqual({ state: 'off' });
  });

  it('stops listening when stopped, and does nothing in a browser', async () => {
    const d = deps();
    const stopNow = startReminderSync(d, document);
    await vi.waitFor(() => expect(d.notifier.cancel).toHaveBeenCalledTimes(1));
    stopNow();
    document.dispatchEvent(new Event('visibilitychange'));
    await expect(requestReminderSync()).resolves.toEqual({ state: 'off' });
    expect(d.notifier.cancel).toHaveBeenCalledTimes(1);
    expect(startAppReminders()).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/android/notifier.test.ts`, then
  `make test ARGS=src/android/sync.test.ts`. Expected: FAIL, `Failed to resolve import
  "./notifier"` and `Failed to resolve import "./sync"`.

- [ ] **Step 3: Write the code.**

`src/android/notifier.ts`:

```ts
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Notifier, NotifyPermission, PlannedReminder } from './reminders';

// The only door to the phone's notifications: @capacitor/local-notifications 8.3.1, the one native
// plugin. Reminders are inexact (isExactNotification: false): an exact alarm would send Dan to
// Android's "Alarms & reminders" screen, and a reminder a few minutes late is fine. Phase 6.

export const CHANNEL_ID = 'cards-due';
const SMALL_ICON = 'ic_stat_flashcards'; // android/app/src/main/res/drawable/ic_stat_flashcards.xml

const asPermission = (display: string): NotifyPermission =>
  display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';

export function capacitorNotifier(): Notifier {
  return {
    async permission() {
      return asPermission((await LocalNotifications.checkPermissions()).display);
    },
    async requestPermission() {
      return asPermission((await LocalNotifications.requestPermissions()).display);
    },
    async cancel(ids) {
      await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
    },
    async schedule(reminders: PlannedReminder[]) {
      if (reminders.length === 0) return;
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Cards due',
        description: 'A daily reminder when flashcards are due',
        importance: 3,
      });
      await LocalNotifications.schedule({
        notifications: reminders.map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          channelId: CHANNEL_ID,
          smallIcon: SMALL_ICON,
          autoCancel: true,
          schedule: { at: r.at, allowWhileIdle: true },
          isExactNotification: false,
        })),
      });
    },
  };
}
```

`src/android/sync.ts`:

```ts
import { loadReviewLogs } from '../progress';
import { getSettings, listDecks } from '../store';
import { capacitorNotifier } from './notifier';
import { isAndroidApp } from './platform';
import { syncReminders, type ReminderDeps, type SyncResult } from './reminders';

// When the week's reminders are planned again: at start, each time the app is hidden or shown
// (after a review session, Dan leaves the app), and when Settings changes. One run at a time, so
// two never interleave their cancel and schedule. Phase 6.

let active: ReminderDeps | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function requestReminderSync(now: () => Date = () => new Date()): Promise<SyncResult> {
  const deps = active;
  if (!deps) return Promise.resolve({ state: 'off' });
  const run = queue.then(() => syncReminders(deps, now()));
  queue = run.catch(() => undefined);
  return run;
}

export function startReminderSync(deps: ReminderDeps, doc: Document = document): () => void {
  active = deps;
  // A failed background run is dropped; the next one plans the whole week again, and Settings
  // shows the error when Dan changes a setting.
  const resync = (): void => {
    void requestReminderSync().catch(() => undefined);
  };
  doc.addEventListener('visibilitychange', resync);
  resync();
  return () => {
    doc.removeEventListener('visibilitychange', resync);
    if (active === deps) active = null;
  };
}

export function appReminderDeps(): ReminderDeps {
  return { notifier: capacitorNotifier(), getSettings, listDecks, loadReviewLogs };
}

/** In the Android app, keeps the week's reminders current; in a browser, does nothing. */
export function startAppReminders(): (() => void) | undefined {
  return isAndroidApp() ? startReminderSync(appReminderDeps()) : undefined;
}
```

`src/android/index.ts`:

```ts
export { isAndroidApp } from './platform';
export * from './reminders';
export { CHANNEL_ID, capacitorNotifier } from './notifier';
export { appReminderDeps, requestReminderSync, startAppReminders, startReminderSync } from './sync';
```

`src/ui/App.tsx`: above Phase 1's `import { AppDataProvider } from './AppData';` add
`import { useEffect } from 'react';` and `import { startAppReminders } from '../android';`, and in
`App`, before `const route = useRoute();`:

```tsx
  // The Android app plans its "cards due" reminders; a browser does nothing (Phase 6, S46).
  useEffect(() => startAppReminders(), []);
```

`docs/architecture.md`: the `src/android` block gains Task 4's Produces; `ANDR` and `LN` lose
`:::planned`, and their edges become solid (`ANDR --> STU & PRO & ST`, `ANDR -- "schedule,
cancel" --> LN`).

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(android): 🤖 schedule reminders with the local notifications plugin

capacitorNotifier wraps @capacitor/local-notifications 8.3.1 as the Notifier: inexact reminders
(isExactNotification: false, so Android's alarm settings never open), allowed while idle, on a
"Cards due" channel with the vector status-bar icon. src/android/sync.ts plans the week again at
start, whenever the app is hidden or shown, and on request, one run at a time; App starts it
only inside the Android app.

The new tests failed first: "Failed to resolve import "./notifier"" and "Failed to resolve
import "./sync"".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/android/notifier.ts src/android/notifier.test.ts src/android/sync.ts \
  src/android/sync.test.ts src/android/index.ts src/ui/App.tsx docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from the task's base, two axes in two
    subagents, given this task, S46 and the spec; fix Critical and Important; at most one
    re-review.
  - **CI:** the `android` job is green. The APK already carries the plugin: Task 1 installed it, so
    Task 2's generated `android/capacitor.settings.gradle` and `android/app/capacitor.build.gradle`
    include it, and `cap sync` in `make apk` writes them the same.
  - **Forward:** Task 5 consumes `capacitorNotifier`, `requestReminderSync`, `isAndroidApp`.
  - **Close:** boxes ticked; **Now** `Task 5: Reminders in Settings, open.`. Message:

```text
docs(plan): 🤖 close Task 4: The notification plugin and when reminders are rescheduled

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan by path, `git commit -F`, check the trailers; the ledger line; CI green.

***

### Task 5: Reminders in Settings

**Tier:** 2 · **Scenarios:** S46

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early with Task 4's stand-ins:
the test green, `tsc` and ESLint clean.

**Files:**
- Create: `src/ui/settings/RemindersSetting.tsx`
- Modify: `src/ui/settings/SettingsPage.tsx`
- Test: `src/ui/settings/RemindersSetting.test.tsx`
- Docs: the spec's *Pages* line (Settings), `README.md` (the Android section)

**Interfaces:**
- Consumes: Task 3's `Settings.reminderTime`, `parseReminderTime`, `DEFAULT_REMINDER_TIME`,
  `REMINDER_DAYS`, `Notifier`, `SyncResult`, `PlannedReminder`; Task 4's `capacitorNotifier`,
  `requestReminderSync`; Task 1's `isAndroidApp`; Phase 1's `SettingsPage`, which already has
  `const { settings, setSettings, ready } = useAppData();` and ends with the Theme `<fieldset>`.
- Produces (`src/ui/settings/RemindersSetting.tsx`):

```ts
export const REMINDERS_ON_WEB: string;
export const REMINDERS_BLOCKED: string;
export interface RemindersSettingProps {
  settings: Settings;
  onChange: (next: Settings) => Promise<void>;
  native: boolean;
  notifier: Notifier;
  sync: () => Promise<SyncResult>;
}
export function describeSync(result: SyncResult): string;
export function RemindersSetting(props: RemindersSettingProps): JSX.Element;
```

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test,** `src/ui/settings/RemindersSetting.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { NotifyPermission, PlannedReminder, SyncResult } from '../../android';
import { DEFAULT_SETTINGS, type Settings } from '../../store';
import {
  REMINDERS_BLOCKED,
  REMINDERS_ON_WEB,
  RemindersSetting,
  describeSync,
  type RemindersSettingProps,
} from './RemindersSetting';

const base: Settings = { ...DEFAULT_SETTINGS };
const next: PlannedReminder = {
  id: 6101,
  at: new Date(2026, 11, 1, 19, 0),
  count: 3,
  title: '3 cards due',
  body: 'Open Flashcards to review them.',
};
const when = next.at.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

function setup(over: Partial<RemindersSettingProps> = {}, permission: NotifyPermission = 'granted') {
  const props: RemindersSettingProps = {
    settings: base,
    onChange: vi.fn(async () => undefined),
    native: true,
    notifier: {
      permission: vi.fn(async () => permission),
      requestPermission: vi.fn(async () => permission),
      cancel: vi.fn(async () => undefined),
      schedule: vi.fn(async () => undefined),
    },
    sync: vi.fn(async (): Promise<SyncResult> => ({ state: 'scheduled', reminders: [next] })),
    ...over,
  };
  render(<RemindersSetting {...props} />);
  return props;
}

const toggle = () => screen.getByRole('checkbox', { name: 'Remind me when cards are due' });

describe('reminders in Settings (S46)', () => {
  it('in a browser, says reminders come with the Android app and offers no switch', () => {
    setup({ native: false });
    expect(screen.getByText(REMINDERS_ON_WEB)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('turning reminders on asks for permission, saves 19:00, reschedules and shows the next one', async () => {
    const props = setup();
    await userEvent.setup().click(toggle());
    expect(props.notifier.requestPermission).toHaveBeenCalledOnce();
    await waitFor(() => expect(props.onChange).toHaveBeenCalledWith({ ...base, reminderTime: '19:00' }));
    expect(await screen.findByText(`Reminders are on. Next: 3 cards due, ${when}.`)).toBeTruthy();
    expect(props.sync).toHaveBeenCalledOnce();
  });

  it('says notifications are blocked, and saves nothing, when permission is refused', async () => {
    const props = setup({}, 'denied');
    await userEvent.setup().click(toggle());
    expect(await screen.findByText(REMINDERS_BLOCKED)).toBeTruthy();
    expect(props.onChange).not.toHaveBeenCalled();
    expect(props.sync).not.toHaveBeenCalled();
  });

  it('changes the time, and turns reminders off without asking anything', async () => {
    const props = setup({ settings: { ...base, reminderTime: '19:00' }, sync: vi.fn(async () => ({ state: 'off' as const })) });
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '07:30' } });
    await waitFor(() => expect(props.onChange).toHaveBeenCalledWith({ ...base, reminderTime: '07:30' }));
    await userEvent.setup().click(toggle());
    await waitFor(() => expect(props.onChange).toHaveBeenLastCalledWith({ ...base, reminderTime: undefined }));
    expect(props.notifier.requestPermission).not.toHaveBeenCalled();
    expect(await screen.findByText('Reminders are off.')).toBeTruthy();
  });

  it('shows why, when scheduling fails', async () => {
    setup({ sync: vi.fn(async () => Promise.reject(new Error('plugin failed'))) });
    await userEvent.setup().click(toggle());
    expect(await screen.findByText("Reminders couldn't be scheduled: plugin failed")).toBeTruthy();
  });

  it('words each result of a sync', () => {
    expect(describeSync({ state: 'off' })).toBe('Reminders are off.');
    expect(describeSync({ state: 'no-permission' })).toBe(REMINDERS_BLOCKED);
    expect(describeSync({ state: 'scheduled', reminders: [] })).toBe(
      'Reminders are on. Nothing is due in the next 7 days, so none is scheduled yet.',
    );
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/settings/RemindersSetting.test.tsx`.
  Expected: FAIL, `Failed to resolve import "./RemindersSetting" from
  "src/ui/settings/RemindersSetting.test.tsx". Does the file exist?`.

- [ ] **Step 3: Write the code.**

`src/ui/settings/RemindersSetting.tsx`:

```tsx
import { useState } from 'react';
import {
  DEFAULT_REMINDER_TIME,
  REMINDER_DAYS,
  parseReminderTime,
  type Notifier,
  type SyncResult,
} from '../../android';
import type { Settings } from '../../store';

// The reminder time, in Settings (S46). In a browser it only says where reminders live: a site
// can't notify without a push server (S54). Phase 6, Task 5.

export const REMINDERS_ON_WEB = 'Reminders when cards are due come with the Android app.';
export const REMINDERS_BLOCKED =
  "Notifications are blocked for Flashcards. Allow them in Android's settings, then turn reminders on again.";

export interface RemindersSettingProps {
  settings: Settings;
  onChange: (next: Settings) => Promise<void>;
  native: boolean;
  notifier: Notifier;
  sync: () => Promise<SyncResult>;
}

export function describeSync(result: SyncResult): string {
  switch (result.state) {
    case 'off':
      return 'Reminders are off.';
    case 'no-permission':
      return REMINDERS_BLOCKED;
    case 'scheduled': {
      const first = result.reminders[0];
      if (!first) return `Reminders are on. Nothing is due in the next ${REMINDER_DAYS} days, so none is scheduled yet.`;
      const when = first.at.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
      return `Reminders are on. Next: ${first.title}, ${when}.`;
    }
  }
}

export function RemindersSetting({ settings, onChange, native, notifier, sync }: RemindersSettingProps) {
  const [message, setMessage] = useState('');
  if (!native) return <p>{REMINDERS_ON_WEB}</p>;
  const on = parseReminderTime(settings.reminderTime) !== null;

  async function apply(nextSettings: Settings): Promise<void> {
    try {
      await onChange(nextSettings);
      setMessage(describeSync(await sync()));
    } catch (err) {
      setMessage(`Reminders couldn't be scheduled: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async function toggle(checked: boolean): Promise<void> {
    if (!checked) return apply({ ...settings, reminderTime: undefined });
    try {
      if ((await notifier.requestPermission()) !== 'granted') {
        setMessage(REMINDERS_BLOCKED);
        return;
      }
    } catch (err) {
      setMessage(`Reminders couldn't be scheduled: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    await apply({ ...settings, reminderTime: DEFAULT_REMINDER_TIME });
  }

  return (
    <fieldset>
      <legend>Reminders</legend>
      <label>
        <input type="checkbox" checked={on} onChange={(e) => void toggle(e.target.checked)} />
        Remind me when cards are due
      </label>
      {on && (
        <label>
          Time
          <input
            type="time"
            value={settings.reminderTime}
            onChange={(e) => {
              if (parseReminderTime(e.target.value)) void apply({ ...settings, reminderTime: e.target.value });
            }}
          />
        </label>
      )}
      <p role="status">{message}</p>
    </fieldset>
  );
}
```

`src/ui/settings/SettingsPage.tsx`: after Phase 1's `import type { Settings } from '../../store';`

```tsx
import { capacitorNotifier, isAndroidApp, requestReminderSync } from '../../android';
import { RemindersSetting } from './RemindersSetting';

const notifier = capacitorNotifier();
```

and after the Theme `</fieldset>`, before `</section>`:

```tsx
      <RemindersSetting
        settings={settings}
        onChange={setSettings}
        native={isAndroidApp()}
        notifier={notifier}
        sync={() => requestReminderSync()}
      />
```

The spec, *Pages*: "Settings (new cards a day, target retention, autoplay, allow online voices,
theme)." becomes "Settings (new cards a day, target retention, autoplay, allow online voices,
theme, and in the Android app the time of the daily "cards due" reminder)."

`README.md`, the Android section's first paragraph gains: "In Settings, Reminders sends a
notification at the time you choose on days when cards are due ("12 cards due"); it is planned on
the phone, so nothing is sent anywhere."

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(settings): 🤖 set the time of the cards-due reminder

Settings gains Reminders in the Android app: a switch that asks Android for permission and saves
19:00, a time field, and a line saying what was scheduled ("Next: 3 cards due, …"), that
notifications are blocked, or why scheduling failed. Each change plans the week again. In a
browser it says reminders come with the Android app. The spec's Pages line and the README say so.

The new test failed first: "Failed to resolve import "./RemindersSetting" from
"src/ui/settings/RemindersSetting.test.tsx". Does the file exist?".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/settings/RemindersSetting.tsx src/ui/settings/RemindersSetting.test.tsx \
  src/ui/settings/SettingsPage.tsx README.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from the task's base, two axes in two
    subagents, given this task, S46 and the spec; fix Critical and Important; at most one
    re-review.
  - **Forward:** Task 6's phone check uses the Settings wording above.
  - **Close:** boxes ticked; **Now** `waiting on Dan: Task 6, step 2: install the APK on the
    phone`; the spec's S46 status `built`. Message:

```text
docs(plan): 🤖 close Task 5: Reminders in Settings

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan and the spec by path, `git commit -F`, check the trailers; the ledger line; CI
  green, which also builds the APK Task 6 installs.

***

### Task 6: [Dan] Install the APK and check S45 and S46 on the phone

**Tier:** 3 · **Scenarios:** S45, S46

Listing run: at Phase 6's start (consumes code from Phases 1–5). Nothing to run: this task is a
manual check of the built app, and its proof is Dan's report.

Ask by AGENTS.md's *Asking Dan*: list Steps 2 to 4 first, then one at a time, showing the list
again after each. Known before the check, from Capacitor 8.6.2's source, so Dan is told up front
and each is recorded rather than fixed here (no native code beyond the notification plugin): the
app has no download handler, so exports may not save; the back button closes the app instead of
going back; Android's WebView may have no `tts:` voice, which the app then says.

**Files:**
- Modify: this plan (a "Checked by Dan" line under this task), the spec (S45 and S46 statuses)

**Interfaces:**
- Consumes: CI's `android` job artifact `flashcards-debug.apk` from the newest green run on
  `phase-6`; the README's install steps; Task 5's Settings wording.
- Produces: Dan's results, recorded; any gap on the phase-end list.

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: (agent, on the Mac) Find the run.** `gh run list --branch phase-6 --workflow ci.yml
  --status success --limit 1`, and give Dan that run's URL. **Now** reads `waiting on Dan: Task 6,
  step 2: install the APK on the phone`.

- [ ] **Step 2: [Dan, on the phone] Install it.** Signed in to GitHub in the phone's browser, open
  the run's page, and under Artifacts tap `flashcards-debug.apk`. Open the download; allow the
  browser to install apps when Android asks; tap Install; if Play Protect warns of an unknown
  developer, install anyway. An older Flashcards build already installed: press Save in it first,
  then uninstall it (Android refuses an update signed by another run's debug key).

- [ ] **Step 3: [Dan, on the phone] S45: it studies offline like the web app.** In the app: add a
  deck repo in the Library (sign in with the password manager if it's private) and refresh; run a
  Review and a Practice; look at a `tts:`, an image, a `smiles:` and a formula side. Then switch on
  airplane mode, swipe the app away, open it again: the decks are there, Review and Practice work,
  and images that showed before still show. Tell the agent what worked and what didn't, including
  the three known gaps above.

- [ ] **Step 4: [Dan, on the phone] S46: a notification "N cards due".** With at least one deck
  reviewed in step 3: Settings → Reminders → switch on, allow notifications, set the time about
  three minutes ahead; the line under it reads "Reminders are on. Next: N cards due, …". Leave the
  app (home button) and wait. A notification "N cards due" arrives at about that time (reminders
  are inexact: a few minutes late is expected), and tapping it opens the app. Tell the agent N,
  the time it arrived, and whether N matched the Review queue's length.

- [ ] **Step 5: (agent) Record and close.** Under this task, a line
  `**Checked by Dan** (<date>): S45 <what he saw>; S46 <N, the time, whether it matched>.` Each
  problem he saw becomes a phase-end list row (severity by AGENTS.md *Reviews*). The spec: S45 and
  S46 `verified` if he saw them work, otherwise left `built` with the row named. **Now**
  `Phase end, step 1: The final whole-branch review.` Message:

```text
docs(plan): 🤖 close Task 6: [Dan] Install the APK and check S45 and S46 on the phone

Drift: none
Rulings: <each ruling, or "none">
Phase-end: <each gap Dan saw, with its severity and file; or "none">
Forward: none
Tier: 3
Rounds: Dan's phone check (S45, S46), recorded under Task 6
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan and the spec by path, `git commit -F`, check the trailers; the ledger line.

***

### Task 7: Phase end

**Tier:** each step at the tier of what it touches (the final review covers Task 1's Tier 1
work) · **Scenarios:** S45, S46

Listing run: at Phase 6's start (consumes code from Phases 1–5).

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, whose body
says what it did and whose trailer paragraph is
`Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Phase end` then
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; it ticks the step's box and sets **Now**
to `Phase end, step K+1: <title>.` Fix commits inside a step use *Commits*' build-or-fix format with
the same trailer.

- [ ] **1. The final whole-branch review.** superpowers' final review, run as Matt Pocock's
  two-axis `code-review` from `git merge-base main HEAD`, with the security checklist over the
  Capacitor config, the manifest and the `android` CI job; then one fix dispatch and one scoped
  re-review (`re-review-prompt.md`), each fix its own commit; a ruling on whatever is left.

- [ ] **2. The rest of the ledger copied into the plan:** whatever
  `.superpowers/sdd/2026-11-30-flashcards-phase-6/progress.md` holds that no closing commit carries,
  under its task.

- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability,
  security, simplicity) on the whole branch, given the spec and this plan; the security reviewer
  runs the checklist and re-checks every task's tier. Their report is committed first, as
  `docs/superpowers/plans/2026-11-30-flashcards-phase-6-end-council.md`; then each claim is checked
  against the code it cites, and each finding gets a severity and a decision.

- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at the tier of
  what it touches, or moved to the spec's Later with a reason. Docs: README's *Status* and
  *Planned* (the Android app built), `docs/architecture.md` (every Phase 6 node solid; the intro's
  "Nothing is built yet" sentence true), the spec's code layout and *Build and checks*.

- [ ] **5. The forward look, at the last phase:** no later phase to rewrite. Each Later row is
  offered to Dan by *Asking Dan* (list first, then one at a time): plan it, keep it optional, or
  drop it. The rows: S47 (iOS app), S48 (multiple choice), S49 (recording), S50 (Anki review
  history), S51 (a log per learner), S52 (running code in cards), S53 (Play Store listing), S54
  (web reminders, `end`), and the rows this phase proposes, each a new Later row only if Dan keeps
  it: a stable signing key, kept as a repo secret Dan adds, so a new APK installs over the old one;
  exports in the app (a download handler or a share sheet: native code); the back button going
  back (`@capacitor/app`); and on-device speech for `tts:` if Task 6 found the WebView has no
  voice. Each answer goes on `docs/superpowers/plans/2026-11-30-flashcards-phase-6-qa.md` with
  Dan's reason in his words, committed as it is given.

- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-6-retro.md`: departures
  (each Built differently note and ruling), items carried forward, metrics per tier from the
  closing commits (`git log --format='%h %s%n%b' --grep='close Task' "$(git merge-base main HEAD)..HEAD"`
  and the reopen and escaped-bug greps), and starting over. With no next phase, the retuning rules'
  results are written in the retro only.

- [ ] **7. A dated `CHANGELOG.md` entry** (the Android app: a Capacitor build of the same site,
  installed by hand from CI's debug APK, with "cards due" reminders planned on the phone), and the
  spec's status line set to `Phase 6 PR open (#N)`, the number filled in once step 8 opens it.

- [ ] **8. The PR,** by phase-end.md's *The PR*: title `chore(repo): 🤖 merge Phase 6: Android app`;
  the body summarizes each task, the council's findings and what became of them, Dan's phone check,
  and the retro's link, lists every file the leak check couldn't scan (at least
  `android/gradle/wrapper/gradle-wrapper.jar`, which CI's wrapper validation checks against
  Gradle's checksums), and ends `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md
  Phase end`. First, in the project's root on `phase-6`:

```bash
git log --format= --numstat origin/main..HEAD |
  awk '$1 == "-" { print "not scanned, check by eye: " $3 }'
```

  then the scans and `gh pr create --base main --head phase-6` exactly as phase-end.md gives them.
  An unscannable file is a stop: the merge waits for Dan's look at it, vibed or not. Once he has
  looked and CI is green, the merge with *Commits*' subject `chore(repo): 🤖 merge Phase 6: Android
  app (#N)`, scanned first, by phase-end.md's merge command (`--merge --match-head-commit`, never
  `--admin`, `--delete-branch`, squash or rebase).

- [ ] **9. After the merge:** the live URL, `https://chendaniely.github.io/flashcards/`, serves the
  new build (its Settings says reminders come with the Android app), and the `android` job on
  `main`'s merge commit is green with its `flashcards-debug.apk` artifact.

- [ ] **10. [Dan, on the Mac] The closing commit.** No phase follows, and the agent never commits
  to `main`, so it hands Dan this edit and message; he makes the one commit, or says to leave the
  status at `Phase 6 PR open (#N)`. The agent writes the message to
  `"$(git rev-parse --git-dir)/CLOSING_MSG"` and scans it first
  (`uv run --quiet --script scripts/leakcheck.py --message "$(git rev-parse --git-dir)/CLOSING_MSG"`
  and `gitleaks stdin --redact --no-banner --ignore-gitleaks-allow --config .githooks/gitleaks.toml
  < "$(git rev-parse --git-dir)/CLOSING_MSG"`). The edit: in the spec's status line, `Phase 6 PR
  open (#N)` becomes `Phase 6 merged <merge commit> <date>`. The message:

```text
docs(spec): Phase 6 merged

The last phase's PR (#N) merged as <merge commit> on <date>, so the status line says so. Made by
hand on main, where the agent never commits.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Phase end
```

  Dan runs, in the project's root:

```bash
git switch main && git pull --ff-only
# edit the status line in docs/superpowers/specs/2026-11-30-flashcards-design.md
git add docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit --no-verify -F "$(git rev-parse --git-dir)/CLOSING_MSG"
git push --no-verify origin main
```

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
