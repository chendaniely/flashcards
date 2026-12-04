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
start, whenever the app is hidden or shown, and when Settings changes. CI builds a debug APK (on
`main`, by hand, and when Android files change) and keeps it as a workflow artifact, which Dan
installs by hand. Since each CI build has its own signing key, Settings gains a clipboard backup of
everything only the phone knows, restored through Phase 2's `importProgress`. No tags, no releases,
no store. Three calls are Dan's at the phase start: a stable signing key, and plugins for the back
button and for saving files.

**Tech Stack:** `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` 8.6.2 (2026-11-12),
`@capacitor/local-notifications` 8.3.1 (2026-08-19); Android Gradle Plugin 8.13.0, Gradle 8.14.3,
JDK 21 (Temurin), compileSdk 36, minSdk 26; GitHub Actions `actions/setup-java` v6.3.0,
`android-actions/setup-android` v4.0.4, `gradle/actions/wrapper-validation` v6.4.1,
`actions/upload-artifact` v7.0.2; Phase 1's Vite 8.3.8, React 19.1.10, Vitest 5.1.0,
@testing-library/react 16.3.3, Playwright 1.65.1, `yaml` 2.9.1.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: The Android shell: Capacitor config, the root build, the native project and a debug APK, open.

***

> **Forward (Phase 2 start):** Phase 2's Task 0 is now three tasks: 0a (`src/github/ref.ts`:
> `entryKey`, `localDeckId`, `localMediaKey`, `mediaKey` and the rest), 0b (`LoadedDeck.flagged`
> required, `src/format/values.ts`, the barrels) and 0c (deck HTML's classes); a "Phase 2's Task 0"
> below means those, and the names are unchanged. Dan moved all token work to a new last phase,
> Phase 7, after this one (phase 2 Q&A item 3), so this phase has no sign-in: the token rules in the
> Global Constraints, and the WebView settings that guard them, are built ahead of the token, and
> Phase 7's start council checks them against the Android build. Nothing else here consumes what
> Phase 7 provides: `importProgress(deck, text)` and `loadReviewLogs` stay Phase 2's. Task 6's note
> covers its one sign-in, and Task 7's the phase end, which is no longer the last.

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
  computing outside the browser (D6)." The Capacitor CLI's opt-out telemetry stays off (Task 1).
- S54 (Later, end): web reminders "need a push server, which the no-server rule forbids; Android
  (S46) covers it". S53 (Later, optional): "A Play Store listing … the $25 fee is spending money,
  Dan's call". Tags and GitHub releases are never-relaxed stops: none is planned.
- Pins, all published on or before 2026-11-16: `@capacitor/core` 8.6.2, `@capacitor/cli` 8.6.2,
  `@capacitor/android` 8.6.2, `@capacitor/local-notifications` 8.3.1. (9.0.0 of each came out
  2026-11-30.) The Capacitor CLI needs Node 22 or later; Phase 1 uses Node 24.
- The Android build needs JDK 21 (the plugin's `jvmToolchain(21)`) and the Android SDK; this Mac
  has neither, so `make apk` is CI's, and `make check` never needs them.
- AGENTS.md: "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/`, and
  the Content Security Policy." Task 1 is Tier 1: it sets what the Android build's CSP names, and
  the WebView settings, manifest and APK job the token rules rely on inside the app (kickoff council
  S9). Task 5 is Tier 1 because, if wrong, it loses review history.
- The kickoff council's rows for this phase (`docs/superpowers/specs/2026-11-30-flashcards-kickoff-council.md`,
  *Decisions*): G7 and R2 (the backup, the speech check in Task 1, the README, three questions for
  Dan), S9 (Task 1 Tier 1), S10 (no npm cache), S19 (no cloud backup; the README names the debug
  build), S23 (Dependabot watches Gradle), Y12 (config tests keep only the guards), Y13 (the APK job
  on `main`, by hand, and on Android changes). S6 needs no change: step 10 is Dan's own.

## Review Focus

1. **A reminder time already past today** (Dan sets 07:00 at noon): the first reminder is tomorrow
   at 07:00, and no time in the past ever reaches the plugin, which fires a past `at` at once
   (8.3.1's `LocalNotificationManager.kt`). Test: Task 2, "starts tomorrow when today's time has
   passed".
2. **The app opened, hidden and shown many times a day:** each run replaces the week's reminders
   by their fixed ids, and two runs never interleave, so no reminder is doubled. Tests: Task 2,
   "replaces the plan on every run"; Task 3, "runs one sync at a time".
3. **Notifications refused, or switched off later in Android's settings:** nothing is scheduled, a
   background run never shows a prompt, and Settings says how to allow them. Tests: Task 2,
   "schedules nothing … when notifications are denied / prompt"; Task 4, "says notifications are
   blocked".
4. **A backup pasted twice, or before the Library has fetched the decks it names:** nothing is added
   twice, imported decks come back from the backup itself, and Settings names the decks to refresh
   before pasting again; a pasted text that isn't a backup changes nothing. Tests: Task 5, "carries
   every review not on GitHub …" and "refuses text that isn't a backup". (The daylight-saving case
   stays tested in Task 2, under `make test-dst` too.)
5. **A day with nothing due, or no deck studied yet:** no "0 cards due" notification, and decks
   never reviewed don't make every day's count 20. Tests: Task 2, "plans no reminder for a day with
   nothing due" and "counts only decks already studied".

***

## At Phase 6's start: three questions for Dan

The kickoff council (G7, R2) left these to Dan: a signing key is a secret, and each plugin is native
code beyond the notification plugin. They are asked at the phase start, after the listings run and
before Task 1, by AGENTS.md's *Asking Dan* (the three listed first, then one at a time), vibed or
not. Each answer goes on `docs/superpowers/plans/2026-11-30-flashcards-phase-6-qa.md` with Dan's
reason in his words, committed as it is given. An answer that adds work adds a task to this plan in
the phase start commit; none is planned until then. Whatever he answers, Task 5's backup stays: it
is the way through an update until a stable key exists, and after a lost phone.

1. **A stable signing key.** Scenario: a newer APK from CI won't install over the one on your phone,
   because every run signs with its own throwaway debug key; each update means Copy backup,
   uninstall, install, Restore (Task 5). What do you expect?
   - **A. (Recommended)** You make a signing key on your Mac (`keytool`) and add it and its password
     as repo secrets; a task makes CI's `android` job sign the APK with them, so a new build installs
     over the old one and keeps its data. The agent never sees the key.
   - **B.** Keep throwaway keys; each update goes through Copy backup and Restore.
   - **C.** Build the APK on your Mac with your own key (JDK 21 and the Android SDK installed); CI's
     APK is for checks only.

   Self-review: checked against R2 (an update must not lose progress), secrets being Dan's alone,
   and his time. A costs one setup and takes the uninstall out of every update; B relies on a backup
   before each update; C needs a toolchain this Mac doesn't have. Nothing changed.
2. **The back button.** Scenario: in the app, on a card in Practice, you press Android's back
   button. What do you expect?
   - **A. (Recommended)** It goes back a page, as in the browser, and leaves the app from the Study
     page; a task adds `@capacitor/app` (pinned, published on or before 2026-11-16) for it.
   - **B.** It closes the app, as Capacitor does without a plugin.
   - **C.** Decide after using the app at Task 6.

   Self-review: the app's pages are `#/` routes, so the history already holds the way back, and the
   plugin only hands the button to it; checked against the browser-only rule, which it keeps (no
   computing moves out of the WebView). Nothing changed.
3. **Saving files.** Scenario: in the app you export a deck to `.xlsx`, or a deck's progress to
   `.tsv`. What do you expect?
   - **A.** The file goes to Android's share sheet (save to Files, Drive, email); a task adds
     `@capacitor/filesystem` and `@capacitor/share` (pinned), used only inside the app.
   - **B. (Recommended)** Exports stay the web app's: a task makes the app's Export buttons say
     "Export from the web app", and progress moves through Task 5's backup.
   - **C.** Decide after using the app at Task 6.

   Self-review: checked against Dan's words for the phone app, "load the decks onto my phone to
   practice" (Q&A, *Added during kickoff*): studying needs no file saving, and B keeps native code
   out; A is right if he edits or exports on the phone. Nothing changed.

***

### Task 1: The Android shell: Capacitor config, the root build, the native project and a debug APK

**Tier:** 1 · **Scenarios:** S45

> **Forward (Phase 1 end):**
> - Step 3 adds the four Capacitor pins through Phase 1's `make add` (pinned exactly, no install scripts; end council security F3).
> - `vite.config.ts` is now written out whole, as Phases 1 to 5 leave it, with the mode's four values changed. That keeps what Phase 1 added since this plan was written: `registerType: 'prompt'` with `injectRegister: false` (start-up registers the worker), the `appIcons()` plugin, the cross-site image cache (100 entries, emptied on a quota error), and the unit tests' 20 s timeout (1febe6c). It also keeps Phase 4's `globIgnores`.
> - The CSP plugin takes the site as an argument, since the site now depends on the mode.
> - The Pages `base` comes from `PAGES_SITE`, so the CSP's Pages path, `base`, the manifest's `start_url` and `scope`, `navigateFallback` and the touch icon move together. This answers Phase 1's Task 3 Minor (the path written out six times).
> - `playwright.config.ts`, also written out whole, keeps `failOnFlakyTests` (b6da025) and its reason.
> - The `e2e` target's prerequisites and help text are Phase 1's, spelled out.
> - The android-build test uses Phase 1's shared `cspViolations(page)`. One test more checks each build's touch icon and manifest under its own base (Phase 1's Task 25 Minor: the touch icon wasn't checked after the build).
> - Phase 1's Task 1 Minor (Node globals and types allowed in browser code) is on this plan's phase-end list, since this task is the next to edit `eslint.config.js` and `tsconfig.json`.

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early, 2026-11-30, on a copy
of Phase 1's plan as replayed. Phase 1's council-revised CSP (`contentSecurityPolicy(site)`) was
simulated from its writer's description, since its replay wasn't redone yet. The 6 config guards,
the 5 native guards, `tsc`, ESLint, Phase 1's suite and both e2e projects were green; the
`android-build` project passes only with `'self'` for mode `android`. Two controls failed the
bridge test as they should: the bridge script moved after the CSP, and a `font-src` without
`data:`, which blocks KaTeX's inlined fonts (told to Phase 1's writer). Also green: `cap add
android`, the trim, and `git status` as Step 10 lists it. The `android-changes` script gave the right
answer for an Android change, a web-only change, a new branch and a run by hand. The APK itself
wasn't built: this Mac has no JDK.

**Why one task** (kickoff council S9 and G7): the WebView's settings, the manifest and the APK job
are all Tier 1, and the first APK is built here, so `speechSynthesis` is checked on a real phone in
this task (Step 13), not at the end of the phase.

**Files:**
- Modify: `package.json`, `package-lock.json` (the four Capacitor pins)
- Create: `capacitor.config.ts`
- Modify: `vite.config.ts` (base and output by mode), `index.html` (the touch icon's URL from the base)
- Modify: `Makefile` (`build-android`, `apk`; `e2e` builds both sites)
- Modify: `.gitignore` (`dist-android/`, keystores), `eslint.config.js` (ignore `dist-android/` and
  `android/`), `tsconfig.json` (include `capacitor.config.ts`)
- Modify: `playwright.config.ts` (an `android-build` project on its own server)
- Create: `src/android/platform.ts`, `src/android/index.ts`
- Create: `android/` (generated by Capacitor 8.6.2's `cap add android`, then trimmed: every launcher
  and splash image becomes a vector or a colour, so the leak check reads every resource; the
  template's sample tests go), with `android/variables.gradle`, `android/app/src/main/AndroidManifest.xml`,
  `android/gradle/wrapper/gradle-wrapper.properties` and `…/res/values/ic_launcher_background.xml`
  edited and `…/res/drawable/ic_launcher_foreground.xml`, `…/drawable/ic_stat_flashcards.xml`,
  `…/drawable/splash.xml`, `…/mipmap-anydpi/ic_launcher.xml` and `…/mipmap-anydpi/ic_launcher_round.xml`
  added
- Modify: `.github/workflows/ci.yml` (jobs `android-changes` and `android`), `.github/dependabot.yml`
  (a `gradle` entry)
- Test: `src/android/config.test.ts`, `e2e/android-build.spec.ts`, `src/android/native-project.test.ts`
- Docs: `README.md` (the Android app), `AGENTS.md` (*Commands*, *Docs and security*),
  `docs/architecture.md` (the Android app in the overview; `src/android`), the spec's code layout and
  *Build and checks*

**Interfaces:**
- Consumes: Phase 1's `vite.config.ts` (`defineConfig` from `vitest/config`, `base: '/flashcards/'`,
  output `dist`, a module-level `const site = process.env.APP_SITE ?? PAGES_SITE` that `cspMeta()`
  reads to put the CSP `<meta>` first in a bare `<head>` with `injectTo: 'head-prepend'`, the
  `appIcons()` plugin (`build/icons.ts`, PNGs emitted under `icons/`), vite-plugin-pwa 2.0.0 with
  `registerType: 'prompt'` and `injectRegister: false` (`src/main.tsx` registers the worker through
  `virtual:pwa-register`), `start_url`, `scope` and `navigateFallback` under `/flashcards/`, the
  cross-site image cache (`maxEntries: 100`, `purgeOnQuotaError`), Phase 4's `globIgnores`, and a
  `test` block with `testTimeout: 20_000`); `PAGES_SITE` (`src/csp.ts`,
  `'https://chendaniely.github.io/flashcards/'`); `index.html`'s touch-icon link
  (`/flashcards/icons/apple-touch-icon.png`); `playwright.config.ts` (webServer `npx vite preview
  --port 4173 --strictPort`, baseURL `http://localhost:4173/flashcards/`, `retries` and
  `failOnFlakyTests` on CI); `cspViolations(page)` (`e2e/csp-violations.ts`);
  `eslint.config.js`'s `globalIgnores`; `.node-version` (24); the `node_modules` target, `make add`,
  and the `e2e` target (`e2e: node_modules`); `.github/workflows/ci.yml` (workflow-level `permissions: contents:
  read`, `push`, `pull_request` and `workflow_dispatch` triggers, jobs `tests`, `leaks`, `shellcheck`,
  `build`, `pages`, `setup-node` with `package-manager-cache: false`); `.github/dependabot.yml`; the
  pinned `yaml` 2.9.1; the Guide's four "Study this" buttons (S14).
- Produces:
  - `capacitor.config.ts`: `export default config: CapacitorConfig` with `appId:
    'io.github.chendaniely.flashcards'`, `appName: 'Flashcards'`, `webDir: 'dist-android'`.
  - `src/android/platform.ts`: `export function isAndroidApp(): boolean`.
  - `make build-android` → `dist-android/` (base `/`); `make apk` →
    `android/app/build/outputs/apk/debug/flashcards-debug.apk`.
  - CI job `android`, whose artifact is that file, uploaded as is; it runs on `main`, on a run by
    hand, and when Android files change (job `android-changes`, kickoff council Y13).
  - The drawable `ic_stat_flashcards` (Task 3's notification icon).

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing tests for the web side.**

`src/android/config.test.ts` (guards only, kickoff council Y12):

```ts
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import capacitorConfig from '../../capacitor.config';
import { isAndroidApp } from './platform';

// Guards: the WebView settings the CSP, the token rules and the phone's storage rely on.
describe("the Android app's WebView settings (S45)", () => {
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

  it("keeps the origin the phone's decks and reviews are stored under", () => {
    expect(capacitorConfig.server?.androidScheme).toBe('https');
    expect(capacitorConfig.server?.hostname).toBe('localhost');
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
import { cspViolations } from './csp-violations';

// The `android-build` project: the output of `make build-android`, served at the root the way
// Capacitor's WebView serves it from the APK (https://localhost/). Phase 6, Task 1 (S45).

test.describe("with Capacitor's bridge script", () => {
  test.use({ serviceWorkers: 'block' });

  test('starts at the root, runs the bridge before the CSP, and the CSP blocks nothing', async ({ page }) => {
    const violations = cspViolations(page);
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

// Both builds' servers run beside each other (playwright.config.ts), so one test checks each base:
// the touch icon index.html names, and the manifest's start_url and scope (Phase 1's Task 25 Minor).
test('each build names its touch icon and its manifest under its own base', async ({ request }) => {
  for (const [root, base] of [
    ['http://localhost:4174/', '/'],
    ['http://localhost:4173/flashcards/', '/flashcards/'],
  ] as const) {
    const html = await (await request.get(root)).text();
    expect(html).toContain(`<link rel="apple-touch-icon" href="${base}icons/apple-touch-icon.png">`);
    const icon = await request.get(new URL(`${base}icons/apple-touch-icon.png`, root).href);
    expect(icon.ok()).toBe(true);
    expect(icon.headers()['content-type']).toBe('image/png');
    const manifestHref = /<link rel="manifest" href="([^"]+)"/.exec(html)?.[1] ?? '';
    const manifest = (await (await request.get(new URL(manifestHref, root).href)).json()) as { start_url: string; scope: string };
    expect(manifest).toMatchObject({ start_url: base, scope: base });
  }
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/android/config.test.ts`. Expected:
  FAIL, `Error: Cannot find module '../../capacitor.config' imported from
  …/src/android/config.test.ts`. Then `make e2e ARGS=--project=android-build`. Expected: FAIL,
  `Error: Project(s) "android-build" not found. Available projects: "chromium"`.

- [ ] **Step 3: Write the web side.**

Install the pins through Phase 1's target, which pins them exactly and runs no package's install
script:

```bash
make add PKGS="@capacitor/core@8.6.2 @capacitor/android@8.6.2 @capacitor/local-notifications@8.3.1"
make add DEV=1 PKGS="@capacitor/cli@8.6.2"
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
    // android/app/src/main/res/drawable/ic_stat_flashcards.xml, added in Step 9
    LocalNotifications: { smallIcon: 'ic_stat_flashcards', iconColor: '#00695C' },
  },
};

export default config;
```

`vite.config.ts`, whole: Phase 1's `export default defineConfig({ … });` becomes a function of the
mode, with Phase 1's keys (and Phase 4's `globIgnores`) unchanged except four values: `base`, the
build's `outDir`, the CSP's site and the three paths that follow `base`. The Pages `base` is taken
from `PAGES_SITE`, so the CSP's Pages path and every built URL can't drift apart (Phase 1's Task 3
Minor). If an earlier phase changed anything else in this file, keep it.

```ts
// Vite builds the static site for GitHub Pages, and (make build-android) the Android app's copy of
// it; Vitest reads its `test` block. The Pages build's `base` is PAGES_SITE's path, so every built
// URL starts with /flashcards/ and the policy names the same path; the Android app's build lives at
// the root (Phase 6).
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { appIcons } from './build/icons.ts';
import { contentSecurityPolicy, PAGES_SITE } from './src/csp.ts';

/** Puts the Content Security Policy naming `site` first in <head>, in the built site only: the dev
 * server's live reload needs an inline script the policy forbids. */
function cspMeta(site: string): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(site) }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig(({ mode }) => {
  // The Android app (make build-android) serves this same build from the APK at https://localhost/,
  // its own origin, so it lives at the root, in its own folder, and its CSP names 'self'. GitHub
  // Pages serves it under PAGES_SITE's path, and the CSP names that site, or the test server's when
  // make e2e sets APP_SITE (kickoff council S1). The manifest, the worker's fallback and index.html's
  // touch icon (%BASE_URL%) follow `base`. Phase 6.
  const android = mode === 'android';
  const base = android ? '/' : new URL(PAGES_SITE).pathname;
  const site = android ? "'self'" : (process.env.APP_SITE ?? PAGES_SITE);
  return {
    base,
    build: { outDir: android ? 'dist-android' : 'dist' },
    plugins: [
      react(),
      cspMeta(site),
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
          // sql.js's inline build (about 1 MB) loads only for .apkg files; most visits never need it,
          // so it isn't precached (council Y4). The first .apkg on a device needs the network once.
          globIgnores: ['**/sql-wasm-inline-*.js'],
          navigateFallback: `${base}index.html`,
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
  };
});
```

After the edit, `grep -n "/flashcards/" vite.config.ts` prints only the header comment's line: the
Pages path is written once for the build, in `src/csp.ts`'s `PAGES_SITE`. Changing what the CSP
names is Tier 1, as this task is. The test server's address (`APP_SITE` in the `Makefile`, the
Playwright `baseURL`, `e2e/csp.spec.ts`) keeps the same path; a mismatch fails `make e2e` at once.

`index.html`: the one base-specific URL Phase 1 spells out, the Apple touch icon,
`<link rel="apple-touch-icon" href="/flashcards/icons/apple-touch-icon.png">`, takes Vite's
`%BASE_URL%` instead (the build writes `/flashcards/icons/…` and `/icons/…`):

```html
<link rel="apple-touch-icon" href="%BASE_URL%icons/apple-touch-icon.png">
```

Then `grep -rn "'/flashcards/" src` must print nothing: app code takes paths from
`import.meta.env.BASE_URL` (the bundled decks' URLs, `src/ui/library/builtin.ts`) or
`document.baseURI`.

`Makefile`: `.PHONY` gains `build-android` and `apk` (`apk` arrives in Step 9); the target goes after
`build`, and `e2e` gains it as a prerequisite (Phase 1's
`e2e` already builds its own site, with `APP_SITE=http://localhost:4173/flashcards/`, into `dist/`;
its help text and recipe stay as Phase 1 wrote them):

```make
build-android: node_modules ## Build the web app for the Android app: base /, output dist-android/
	npx vite build --mode android
```

```make
e2e: node_modules build-android ## Build for the test server, then run the browser tests (Playwright, Chromium); ARGS=<file> runs one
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
// builds first, the same site CI deploys except that its Content Security Policy names this test
// server instead of the Pages address (CI checks the deployed one separately). The android-build
// project runs the Android app's build (make build-android) at the root, as the WebView serves it
// (Phase 6).
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:4173/flashcards/';
const androidURL = 'http://localhost:4174/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // CI retries a failed test once, to report it as flaky, and still fails the run: a flaky test is
  // a bug to fix, not one to pass on a retry (council reliability 9).
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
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

- [ ] **Step 4: Run the checks; they pass.** `make check` (it runs `make e2e`, which now builds
  both sites and runs both projects).

- [ ] **Step 5: Commit the web side.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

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
  .gitignore eslint.config.js tsconfig.json playwright.config.ts src/android/platform.ts \
  src/android/index.ts src/android/config.test.ts e2e/android-build.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 1`.

- [ ] **Step 6: Write the failing test for the native side,** `src/android/native-project.test.ts`
  (guards only, kickoff council Y12):

```ts
// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const filesUnder = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? filesUnder(path) : [path];
  });

// Guards: what the Android app may do on the phone, and what may reach git.
describe('the native Android project (S45)', () => {
  it('allows no cleartext traffic, no cloud backup and no exact alarms', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    expect(manifest).not.toContain('usesCleartextTraffic="true"');
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain(
      '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />',
    );
  });

  it('keeps every resource text, so the leak check reads it all', () => {
    const images = filesUnder('android/app/src/main/res').filter((file) => /\.(png|webp|jpe?g)$/i.test(file));
    expect(images).toEqual([]);
  });

  it('pins Gradle by checksum and never commits keystores, local paths or the copied web build', () => {
    expect(read('android/gradle/wrapper/gradle-wrapper.properties')).toContain(
      'distributionSha256Sum=ed1a8d686605fd7c23bdf62c7fc7add1c5b23b2bbc3721e661934ef4a4911d7c',
    );
    const androidIgnored = read('android/.gitignore');
    expect(androidIgnored).toMatch(/^app\/src\/main\/assets\/public$/m);
    expect(androidIgnored).toMatch(/^local\.properties$/m);
    expect(read('.gitignore')).toMatch(/^\*\.jks$/m);
    expect(read('.gitignore')).toMatch(/^\*\.keystore$/m);
  });
});

interface Step { uses?: string; run?: string; with?: Record<string, unknown> }
interface Job { permissions?: unknown; steps: Step[] }
interface Workflow { permissions?: unknown; jobs: Record<string, Job | undefined> }
interface Update { 'package-ecosystem': string; directory: string; cooldown?: { 'default-days'?: number } }

describe("CI's Android jobs and Dependabot (S45)", () => {
  const ci = parse(read('.github/workflows/ci.yml')) as Workflow;

  it('read the repo only, pin every action, cache nothing, use no secret, and check the Gradle wrapper', () => {
    for (const name of ['android-changes', 'android']) {
      const job = ci.jobs[name];
      expect(job, name).toBeDefined();
      expect(job?.permissions ?? ci.permissions).toEqual({ contents: 'read' });
      for (const step of job?.steps ?? []) if (step.uses) expect(step.uses).toMatch(/@[0-9a-f]{40}$/);
      expect(job?.steps.find((step) => step.uses?.startsWith('actions/checkout@'))?.with).toMatchObject({
        'persist-credentials': false,
      });
      expect(JSON.stringify(job)).not.toContain('secrets.');
    }
    const steps = ci.jobs.android?.steps ?? [];
    const node = steps.find((step) => step.uses?.startsWith('actions/setup-node@'));
    expect(node?.with).toMatchObject({ 'package-manager-cache': false });
    expect(node?.with).not.toHaveProperty('cache');
    expect(steps.some((step) => step.uses?.startsWith('gradle/actions/wrapper-validation@'))).toBe(true);
  });

  it('lets Dependabot watch the Gradle dependencies, a week behind', () => {
    const updates = (parse(read('.github/dependabot.yml')) as { updates: Update[] }).updates;
    const gradle = updates.find((u) => u['package-ecosystem'] === 'gradle');
    expect(gradle?.directory).toBe('/android');
    expect(gradle?.cooldown?.['default-days']).toBeGreaterThanOrEqual(7);
  });
});
```

- [ ] **Step 7: Run it; watch it fail.** `make test ARGS=src/android/native-project.test.ts`.
  Expected: FAIL, `ENOENT: no such file or directory, open
  '…/android/app/src/main/AndroidManifest.xml'`, and in the CI block, `android-changes: expected
  undefined not to be undefined`.

- [ ] **Step 8: Generate the native project.** Build the web app first (`cap add` copies it), then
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

- [ ] **Step 9: Write the native side.**

`android/variables.gradle`: `minSdkVersion = 24` becomes `minSdkVersion = 26` (Android 8.0, so the
adaptive icons below need no image fallback); every other line as generated.

`android/app/src/main/AndroidManifest.xml`: the `<manifest>` tag gains the tools namespace:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
```

the `<application>` tag's `android:allowBackup="true"` becomes `android:allowBackup="false"` (the
token is never stored, but private decks and progress stay out of Android's cloud backup; kickoff
council S19), and after the generated `<uses-permission android:name="android.permission.INTERNET" />`:

```xml
    <!-- Reminders are scheduled inexact (Phase 6, Task 3): drop the plugin's exact-alarm permission. -->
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

`Makefile`, after `build-android`:

```make
# CI=true keeps the Capacitor CLI non-interactive, so its opt-out telemetry never switches itself on
# (Capacitor 8.6.2's dist/telemetry.js sends usage data only from an interactive terminal).
CAP := CI=true npx cap
APK := android/app/build/outputs/apk/debug/flashcards-debug.apk

apk: build-android ## Build the Android debug APK (needs JDK 21 and the Android SDK; CI's android job builds it)
	@java -version 2>&1 | grep -q 'version "21' || { echo "make apk needs JDK 21 on the PATH; CI's android job builds the APK too"; exit 1; }
	@[ -n "$$ANDROID_HOME" ] || [ -f android/local.properties ] || { echo "make apk needs the Android SDK: set ANDROID_HOME; CI's android job builds the APK too"; exit 1; }
	$(CAP) sync android
	cd android && ./gradlew --no-daemon assembleDebug
	cp android/app/build/outputs/apk/debug/app-debug.apk $(APK)
	@echo "built $(APK)"
```

`.github/workflows/ci.yml`, two jobs after `build` (the `pages` job's `needs` stay as they are):

```yaml
  android-changes:
    # The APK is built on main, on a run by hand, and when Android files change (kickoff council
    # Y13): a web change that breaks the Android build shows up on main at the latest.
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    outputs:
      android: ${{ steps.diff.outputs.android }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - id: diff
        env:
          BEFORE: ${{ github.event_name == 'pull_request' && github.event.pull_request.base.sha || github.event.before }}
        run: |
          if [ -z "$BEFORE" ] || ! git cat-file -e "$BEFORE^{commit}" 2>/dev/null; then
            echo "android=true" >> "$GITHUB_OUTPUT"
          elif git diff --name-only "$BEFORE" HEAD |
              grep -qE '^(android/|src/android/|capacitor\.config\.ts$|package(-lock)?\.json$|\.github/workflows/ci\.yml$)'; then
            echo "android=true" >> "$GITHUB_OUTPUT"
          else
            echo "android=false" >> "$GITHUB_OUTPUT"
          fi

  android:
    # Phase 6: the Android app is the same web build in Capacitor's WebView. This job builds a debug
    # APK and keeps it as this run's artifact, for installing by hand; it publishes nothing.
    needs: android-changes
    if: github.ref == 'refs/heads/main' || github.event_name == 'workflow_dispatch' || needs.android-changes.outputs.android == 'true'
    runs-on: ubuntu-24.04
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .node-version
          package-manager-cache: false
      - run: npm ci --ignore-scripts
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

`.github/dependabot.yml`, a third entry (kickoff council S23):

```yaml
  - package-ecosystem: gradle
    directory: /android
    schedule:
      interval: weekly
      day: friday
    open-pull-requests-limit: 3
    cooldown:
      default-days: 7
    commit-message:
      prefix: "build(android)"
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

It is a debug build: anyone holding your unlocked phone, with USB debugging on, can read its data
with Android's developer tools. Android's cloud backup leaves its data out.

Each CI run signs its APK with a new debug key, so Android won't install a newer build over an
older one: you uninstall first, and uninstalling deletes everything the app keeps on the phone.
Press Save before you do: reviews saved to GitHub come back when you add the repo again.

To build it yourself: `make apk` (needs JDK 21 and the Android SDK).
```

`AGENTS.md`, *Commands*: after "`make dev`, `make build` and `make e2e`." add "Phase 6 adds `make
build-android` (the same build at the root, for the Android app) and `make apk` (the debug APK; it
needs JDK 21 and the Android SDK, so CI's `android` job builds it)." And *Docs and security*'s
table gains a row:

```markdown
| the Android build (`capacitor.config.ts`, `android/`, CI's `android` jobs) | the README's *The Android app*, the Overview diagram in `docs/architecture.md`; never `appId`, `hostname` or `androidScheme`, whose change starts the phone's storage empty |
```

`docs/architecture.md`, in the Overview flowchart, after the `Device` subgraph's `end` (the shell
and CI solid, as this task builds them; the reminders dashed until Task 3):

```text
  subgraph Phone["Android app (Phase 6): the same build in a WebView"]
    WV["WebView at https://localhost/<br/>the build from make build-android<br/>(Phase 6)"]
    ANDR["src/android: the cards-due count<br/>and reminder sync (Phase 6)"]:::planned
    LN["local notifications plugin:<br/>alarms on the phone (Phase 6)"]:::planned
  end
  CI["GitHub Actions: a debug APK<br/>as a run's artifact (Phase 6)"]

  CI -- "APK, installed by hand" --> WV
  WV -- "runs src/ui and the rest" --> UI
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
gains `dev`, `build`, `e2e` and, in Phase 6, `build-android` and `apk`", and "and on `main` deploys
the built app to Pages" becomes "builds the Android debug APK as a run's artifact (on `main`, by
hand, and when Android files change), and on `main` deploys the built app to Pages".

- [ ] **Step 10: Run the checks; they pass.** `make check`. This Mac has no JDK, so `make apk`
  stops at its first line with "make apk needs JDK 21 on the PATH"; CI's `android` job builds the
  APK. Before staging, `git status --short --untracked-files=all android` must list exactly these,
  and nothing under `assets/public`, `capacitor-cordova-android-plugins` or `local.properties`:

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

- [ ] **Step 11: Commit the native side.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(android): 🤖 add the native Android project and a debug APK in CI

Capacitor 8.6.2's cap add android generated android/, built against dist-android/. Trimmed so
every resource is text the leak check can read: the launcher icon, splash and notification icon
are vectors and a colour (minSdk 26, so no image fallback), and the template's sample tests are
gone. The manifest turns Android's cloud backup off and removes the plugin's exact-alarm
permission, since reminders are inexact; the Gradle download is pinned by checksum. `make apk`
builds the debug APK; CI's android job runs it with JDK 21 and the Android SDK on main, by hand,
and when Android files change, validates gradle-wrapper.jar (the one binary), and uploads the APK
itself as the run's artifact. Dependabot watches the Gradle dependencies. The README says how to
install it, that it is a debug build, and why an update means saving and uninstalling first.

The new test failed first: "ENOENT: no such file or directory, open
'…/android/app/src/main/AndroidManifest.xml'".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add android Makefile .gitignore .github/workflows/ci.yml .github/dependabot.yml \
  src/android/native-project.test.ts README.md AGENTS.md docs/architecture.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: … Task 1`; the pre-commit hook names
`android/gradle/wrapper/gradle-wrapper.jar` as "not scanned (binary)", which is expected and goes in
the PR body for Dan to check by eye.

- [ ] **Step 12: CI builds the first APK.** Push (the standing OK). The `android` job runs, since
  Android files changed, and its run lists the `flashcards-debug.apk` artifact. If Gradle fails on a
  resource, fix it here (systematic debugging), with a "Built differently" note. **Now** reads
  `waiting on Dan: Task 1, step 13: speech in the app's WebView`.

- [ ] **Step 13: [Dan, on the phone] Speech in the app's WebView** (kickoff council G7). Install the
  APK from Step 12's run by the README's steps. In the app: Guide → the Chinese recipe's "Study this";
  reveal a `tts:` side, or tap its play button. Tell the agent which happened: it spoke; it said
  there's no on-device voice; or it said speech isn't supported. The agent records the answer under
  this task, as `**Speech in the WebView** (<date>): <what Dan saw>`. If it didn't speak, the agent
  asks Dan by *Asking Dan*: "Scenario: in the Android app you study a Chinese deck and reach a `tts:`
  side. What do you expect?" **A. (Recommended)** A task adds an Android speech plugin, pinned and
  published on or before 2026-11-16, using only voices that need no network unless "Allow online
  voices" is on; **B.** The app keeps saying there is no voice, and `tts:` decks are studied in the
  browser; **C.** Decide after Task 6's check. (Self-review: checked against the spec's *Why*, which
  rests on Chinese decks with `tts:`, and the browser-only rule, which a native plugin reading text
  aloud on the phone doesn't break; it is Dan's because it is native code beyond the notification
  plugin.) His answer and reason go on `docs/superpowers/plans/2026-11-30-flashcards-phase-6-qa.md`,
  committed; an "A" adds a task before Task 6 in that commit. Tasks 2 to 5 don't depend on it and
  go on.

- [ ] **Step 14: Review, look forward, close.**
  - **Review (Tier 1):** Matt Pocock's `code-review` from
    `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this
    task, S45 and the spec; plus the security checklist, one line each under `Rounds:`: secrets
    (none in the config, the tests, the CI jobs or the README; keystores git-ignored), permissions
    (the manifest: INTERNET and the plugin's notification permissions, exact alarms removed, cloud
    backup off; the CI jobs: `contents: read`), network exposure (`server.url`, `allowNavigation`,
    cleartext, mixed content all off), failing closed (`CapacitorHttp` off, so a request can't leave
    the CSP; `if-no-files-found: error`), injection (the bridge runs before the CSP and the CSP blocks
    nothing, e2e), logging (`loggingBehavior: 'none'`, no WebView debugging, telemetry off). At most
    one re-review.
  - **Forward:** Tasks 2 to 5 consume `capacitor.config.ts`, `make build-android`,
    `src/android/index.ts` and the drawable `ic_stat_flashcards`; Task 6 uses the artifact's name and
    the README's install steps. Rewrite any listing the build changed.
  - **Docs:** the grep for every renamed name; the README, AGENTS.md, architecture.md and the spec as
    in Step 9.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 2: Reminder planning:
    the due count at each reminder time, open.`; the spec's S45 status `built`. Message:

```text
docs(plan): 🤖 close Task 1: The Android shell: Capacitor config, the root build, the native project and a debug APK

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 1
Rounds: <Matt's code-review, Standards and Spec in two subagents; the security checklist's six lines; any re-review; Dan's speech check>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-6.md
  docs/superpowers/specs/2026-11-30-flashcards-design.md` (and any doc the review fixed), `git commit
  -F`, check the trailers; then the ledger line `Task 1: complete (commits <base7>..<close7>, review
  clean)`; then CI green on the closing commit.

***

### Task 2: Reminder planning: the due count at each reminder time

**Tier:** 2 · **Scenarios:** S46

> **Forward (Phase 1 end):** the test's decks use Phase 1's `DeckSettings.key: string[]` (council G1; the listing had a string, which `tsc` refuses) and set `LoadedDeck.flagged`, required since Phase 2's Task 0. `ReminderDeps.listDecks` stays as it is here; Task 3 gives the app's deps one that includes the bundled decks, which Phase 1 keeps in memory, not in the store (ruling R6).

> **Forward (Phase 2, Task 12's close):** `buildReview` is built with the signature this task consumes
> (Phase 2 Task 12, a3a38d9..7ec9704). Its queue is the due directions, then the new ones. The sibling
> spread only reorders it and never shortens it, so `buildReview(…).length` still counts what Review
> would show. Two gaps in this listing, from Task 12's spec review (M6):
> - **Count only the decks Review would deal: Review's own choices.** Since Phase 2 (start council
>   goal 4, Q&A R4; at its end, Dan's phase 2 Q&A item 4), Review keeps its own ticked decks. Count
>   over `reviewDeckIds(decks, await getReviewChoices())` (Phase 2 Task 13, with this signature since
>   the Phase 2 end: every deck from a repo or a paste, the recipes aside, less those left out), not
>   over every deck with a `review` event. Otherwise a deck the learner unticked for Review still
>   raises reminders. Keep this task's decision for a device with no history: this task plans nothing
>   while no deck has a `review` event. The start council can change that.
> - **Respect log collisions.** Then take `reviewable(those decks, decks).decks` (Phase 2 Task 12), so
>   that two decks whose logs would be one file (council R7) count nothing, as Review shows nothing
>   for them. Today each would count the whole shared log, since `loadReviewLogs` gives both the same
>   events (Phase 2's phase-end row "Task 9 (standards M4)").
> - **What changes with them:**
>   - `ReminderDeps` gains `getReviewChoices`.
>   - The Consumes line names `reviewDeckIds`, `reviewable` and `ReviewChoices`.
>   - `planReminders` takes the choices, or the ids, it filters by.
>   - The decision paragraph above says "the decks Review would deal".
>   - Tests are added for a deck unticked for Review and for two colliding decks.
>   - Its listing run at Phase 6's start comes first.

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early on a copy of
Phases 1 and 2 as replayed before the kickoff council: 14 of 14 green, the four FSRS counts
included (ts-fsrs 6.0.0), and the whole suite, 359 tests, green under the local zone, `TZ=UTC`,
`TZ=America/New_York` and `TZ=America/Vancouver`; `tsc` and ESLint clean.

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
      key: ['Hanzi'],
      directions: [{ prompt: 'Hanzi', reveal: ['English'] }],
    },
    cards: keys.map((key) => ({ values: { Hanzi: key, English: `meaning of ${key}` }, tags: [] })),
  };
  return { id, repo: null, path: `${id}.txt`, url: `https://example.org/${id}.txt`, sha: null, deck: d, flagged: [], fetchedAt: NOW.toISOString() };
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
// to the phone's notifications (Task 3 wraps @capacitor/local-notifications in it). Phase 6.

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
gains Task 2's Produces above, under the comment `// N = buildReview(…).length at each time, over
decks with any review; days with none get no reminder`.

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite runs again under `TZ=UTC`, and
  under `TZ=America/New_York` through Phase 1's `make test-dst`).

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

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 2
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
  - **Forward:** Tasks 3 and 4 consume `Notifier`, `ReminderDeps`, `SyncResult`,
    `syncReminders`, `parseReminderTime`, `DEFAULT_REMINDER_TIME`.
  - **Close:** boxes ticked; **Now** `Task 3: The notification plugin and when reminders are
    rescheduled, open.`. Message:

```text
docs(plan): 🤖 close Task 2: Reminder planning: the due count at each reminder time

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

  Stage the plan by path, `git commit -F`, check the trailers; the ledger line; CI green.

***

### Task 3: The notification plugin and when reminders are rescheduled

**Tier:** 2 · **Scenarios:** S46

> **Forward (Phase 1 end):** Phase 1 keeps the bundled decks in memory and never stores them (ruling R6), so the store's `listDecks()` no longer lists them; `appReminderDeps` lists them through Phase 1's `withBuiltinDecks`, as the app's own deck list does, so a recipe deck studied in Review counts toward "cards due". One test more (`sync.test.ts`). Phase 1's start-up now lives in `startApp` (`src/ui/start.tsx`); `App` still renders under it, so the sync's start stays in `App`.

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early on the same copy of
Phases 1 and 2: 7 of 7 and 4 of 4 green, `tsc` and ESLint clean.

**Files:**
- Create: `src/android/notifier.ts`, `src/android/sync.ts`
- Modify: `src/android/index.ts`, `src/ui/App.tsx` (start the sync)
- Test: `src/android/notifier.test.ts`, `src/android/sync.test.ts`
- Docs: `docs/architecture.md` (`src/android`; the `ANDR` and `LN` nodes solid)

**Interfaces:**
- Consumes: Task 2's `Notifier`, `NotifyPermission`, `PlannedReminder`, `ReminderDeps`,
  `SyncResult`, `REMINDER_IDS`, `syncReminders`; Task 1's `isAndroidApp`; Task 1's drawable
  `ic_stat_flashcards`; `loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>`
  (Phase 2, `src/progress`); `getSettings`, `listDecks` (Phase 1, `src/store`; the stored decks
  only); `withBuiltinDecks(stored: LoadedDeck[]): LoadedDeck[]` (Phase 1, `src/ui/library/builtin.ts`:
  the bundled decks, parsed once in memory, merged in and ordered by id);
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
import { appReminderDeps, requestReminderSync, startAppReminders, startReminderSync } from './sync';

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

  it("counts the bundled decks too: the app's deps list them beside the device's", async () => {
    // Phase 1 keeps the bundled decks in memory, never in the store (ruling R6).
    const ids = (await appReminderDeps().listDecks()).map((deck) => deck.id);
    expect(ids).toContain('chendaniely/flashcards@main:decks/chinese/hsk1-first-words.txt');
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
import { withBuiltinDecks } from '../ui/library/builtin';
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
  // The bundled decks live in memory, not the store (Phase 1's ruling R6); a recipe deck studied in
  // Review has cards due like any other.
  return { notifier: capacitorNotifier(), getSettings, listDecks: async () => withBuiltinDecks(await listDecks()), loadReviewLogs };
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

`docs/architecture.md`: the `src/android` block gains Task 3's Produces; `ANDR` and `LN` lose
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

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 3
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
  - **CI:** green. The APK already carries the plugin: Task 1 installed it before generating
    `android/`, so `android/capacitor.settings.gradle` and `android/app/capacitor.build.gradle`
    include it, and `cap sync` in `make apk` writes them the same.
  - **Forward:** Task 4 consumes `capacitorNotifier`, `requestReminderSync`, `isAndroidApp`.
  - **Close:** boxes ticked; **Now** `Task 4: Reminders in Settings, open.`. Message:

```text
docs(plan): 🤖 close Task 3: The notification plugin and when reminders are rescheduled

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

### Task 4: Reminders in Settings

**Tier:** 2 · **Scenarios:** S46

> **Forward (Phase 1 end):** Phase 1's `SettingsPage` holds the online-voices setting as `boolean | null` (phase Q&A item 1) and shows "Loading settings…" until the stored settings are read; Phase 2 may add settings below the Theme fieldset (Review's settings, the storage in use). The Reminders setting now goes last in the page, wherever the Theme fieldset ends up, rather than straight after it.

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early on the same copy of
Phases 1 and 2: 6 of 6 green, `tsc` and ESLint clean, Phase 2's settings test still green.

**Files:**
- Create: `src/ui/settings/RemindersSetting.tsx`
- Modify: `src/ui/settings/SettingsPage.tsx`
- Test: `src/ui/settings/RemindersSetting.test.tsx`
- Docs: the spec's *Pages* line (Settings), `README.md` (the Android section)

**Interfaces:**
- Consumes: Task 2's `Settings.reminderTime`, `parseReminderTime`, `DEFAULT_REMINDER_TIME`,
  `REMINDER_DAYS`, `Notifier`, `SyncResult`, `PlannedReminder`; Task 3's `capacitorNotifier`,
  `requestReminderSync`; Task 1's `isAndroidApp`; Phase 1's `SettingsPage`, which already has
  `const { settings, setSettings, ready } = useAppData();`, returns "Loading settings…" until
  `ready`, and ends with the Theme `<fieldset>`, then whatever Phase 2 put after it, inside one
  `<section className="page">`.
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
// can't notify without a push server (S54). Phase 6, Task 4.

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

and last in the page, just before its closing `</section>` (after the Theme `</fieldset>` and
anything Phase 2 added below it):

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

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 4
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
  - **Forward:** Task 5 adds its backup setting after this one in `SettingsPage`; Task 6's phone
    check uses the Settings wording above.
  - **Close:** boxes ticked; **Now** `Task 5: Back up and restore progress through the clipboard,
    open.`; the spec's S46 status `built`. Message:

```text
docs(plan): 🤖 close Task 4: Reminders in Settings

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

  Stage the plan and the spec by path, `git commit -F`, check the trailers; the ledger line; CI
  green.

***

### Task 5: Back up and restore progress through the clipboard

> **Forward (Phase 2 Task 8a):** hard constraints (Task 8a's standards M4 and re-review N1):
> - **A deck restored to the device only must never be deleted by a refresh, a prune, a Remove or a
>   finished Remove.**
>   - The risk: `restoreLocal` stores such a deck under the backup's id, with `repo: null`. If that
>     id is in a repo's space (`owner/repo@branch:path`), a refresh of that repo drops the deck as
>     gone, and Remove deletes it by id (`inRepo`, `placesOf`). A Phase 5 device-only deck can carry
>     such an id, if Phase 5 chose a mark over `localDeckId`.
>   - Restore it into Phase 5's device-only space (`localDeckId`, or Phase 5 Task 10's mark), keeping
>     its progress with it.
>   - Test that a refresh and a Remove of that repo keep it.
> - **Restore never writes an element into the repos record that this build can't read.**
>   - Why it matters: `listRepos` skips such an element, every write keeps it, and while one is
>     there no Remove the app closed during is finished (Task 8a's standards M2).
>   - Check each restored entry as Add does (`parseRepoInput`'s rules: an owner and a repo, a safe
>     branch and folder), and report the rest as problems.

> **Forward (Phase 2 Task 0a re-review, O1):** `restoreBackup` must refuse or merge a second spelling of a repo the Library already holds, through `ref.ts`'s `sameRepo`, as Phase 2's Add does; today's listing compares exact case.

> **Forward (Phase 2 start):** Phase 2 now exports every deck's progress in one progress file
> (`exportAllProgress` and `importAllProgress`, Phase 2's Task 9a; its layout is in
> `docs/deck-format.md`), and before Phase 7 nothing is committed to GitHub, so "reviews not yet
> committed" are all the reviews the device holds, besides the logs it read from repos ticked "This
> repo's progress is mine". This backup could carry that file for its reviews rather than its own
> per-deck texts: Phase 6's start council decides. `importProgress(deck, text)` keeps its signature.

> **Forward (Phase 2, Task 9a's close):** Task 9a's fix round bounds an import (Phase 2 Q&A R19).
> - `importProgress` reads no text over 10 MB, and keeps none of a deck's events that would make its
>   log over 10 MB. Either comes back as one problem on line 0, in its own words, with `added: 0`.
> - Given text with a `#deck` line, `importProgress` takes only that deck's sections, by `deckKey`.
>   It names the other decks' sections as Settings' to import.
> - `importAllProgress` reads no file over 50 MB (`MAX_PROGRESS_FILE_BYTES`, exported from Phase 2's
>   Task 14 on).
>
> This backup's per-deck `writeLog` texts hold no `#deck` line, so `restoreBackup` reads as listed.
> Its report should show a line-0 problem in its own words, never "line 0". If the start council
> moves the backup to the progress file, the 50 MB limit applies to the whole backup's reviews.

**Tier:** 1 · **Scenarios:** S45; kickoff council R2 and G7

> **Forward (Phase 1 end):** Phase 1 keeps the bundled recipe decks in memory and never stores them (ruling R6). As listed, `makeBackup` walked the store's `listDecks()` and would have left out every recipe deck's reviews, and `restoreBackup` found decks with `getDeck` and would have reported them missing. Those reviews are the ones this backup exists for: a recipe deck's progress lives only on the phone.
> - `makeBackup` now walks `withBuiltinDecks(await listDecks())`, and `restoreBackup` finds a bundled deck in memory first (`builtinDecks()`), as the app's own deck list does. One test more carries an HSK 1 review across.
> - A restored device-only deck keeps the flags its text parses with (`LoadedDeck.flagged`, required since Phase 2's Task 0).
> - The tests' decks use `key: ['Hanzi']` (council G1) and set `flagged`.
> - The Library-entry key is Phase 2's Task 0 `entryKey` (`src/github`), not a copy of its own.

Listing run: at Phase 6's start (consumes code from Phases 1–5). Tried early on the same copy of
Phases 1 and 2, with Phase 2's real `importProgress`: 4 of 4 and 5 of 5 green, `tsc` and ESLint
clean. `listUnsaved` returns `LogEvent[]` (Phase 2, Task 8; R3's records with ids are Phase 7's
`listUnsavedRecords`).

**Why** (kickoff council R2, Critical, and G7): each CI run signs its APK with a new debug key, so
an update means uninstalling, which deletes everything the app keeps on the phone. Reviews of decks
whose logs aren't Dan's (recipe decks, other people's repos), decks imported to the phone, and any
review not yet saved live only there, and Export doesn't save a file inside the WebView. A backup
copied as text, kept in a note and pasted back, carries them across with no native code; restoring
goes through Phase 2's `importProgress`, so it merges by union and pasting twice adds nothing. It
is Tier 1 because, if wrong, it loses review history.

**Files:**
- Create: `src/progress/backup.ts`, `src/ui/settings/BackupSetting.tsx`
- Modify: `src/progress/index.ts` (exports), `src/ui/settings/SettingsPage.tsx`
- Test: `src/progress/backup.test.ts`, `src/ui/settings/BackupSetting.test.tsx`
- Docs: `README.md` (the Android section's update paragraph), `docs/architecture.md`
  (`src/progress`), the spec's *Pages* line (Settings)

**Interfaces:**
- Consumes: `importProgress(deck: LoadedDeck, text: string): Promise<{ added: number; problems:
  Issue[] }>` (Phase 2, `src/progress/transfer.ts`); `writeLog(events: LogEvent[]): string`
  (Phase 2, `src/progress/log.ts`); `listUnsaved(deckId: string): Promise<LogEvent[]>`, `addUnsaved`
  (Phase 2, `src/store`); `listDecks` (the stored decks only), `getDeck`, `putDeck`, `listRepos`,
  `saveRepos`, `resetDb` (Phase 1, `src/store`); `builtinDecks(): { decks: LoadedDeck[]; … }` and
  `withBuiltinDecks(stored: LoadedDeck[]): LoadedDeck[]` (Phase 1, `src/ui/library/builtin.ts`: the
  bundled decks, parsed once in memory, never stored; ids `chendaniely/flashcards@main:decks/…`);
  `parseDeck` (whose ok result carries `flagged`), `writeDeck`, `Deck` (Phase 1, `src/format`);
  `RepoRef` and `entryKey(ref: RepoRef): string` (`src/github`; `entryKey` is Phase 2's Task 0, a
  Library entry's key, `owner/repo@branch:folder`); `useAppData().reloadDecks()` (Phase 1,
  `src/ui/AppData.tsx`).
- Produces (`src/progress/backup.ts`, exported from `src/progress`):

```ts
export const BACKUP_FORMAT = 'flashcards-progress-backup';
export const NOT_A_BACKUP: string;
export class BackupFormatError extends Error {}
export interface BackupSummary { text: string; reviews: number; decks: number }
export interface RestoreResult { added: number; decks: number; missing: string[]; problems: string[] }
export function makeBackup(now: Date): Promise<BackupSummary>;
export function restoreBackup(text: string, now: Date): Promise<RestoreResult>;
```

  and `src/ui/settings/BackupSetting.tsx`: `BackupSettingProps`, `describeRestore(r: RestoreResult):
  string`, `BackupSetting(props)`.

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing tests.**

`src/progress/backup.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Deck } from '../format';
import type { RepoRef } from '../github';
import { addUnsaved, getDeck, listRepos, listUnsaved, putDeck, saveRepos, type LoadedDeck } from '../store';
import { resetDb } from '../store/db';
import { BackupFormatError, NOT_A_BACKUP, makeBackup, restoreBackup } from './backup';
import type { LogEvent } from './index';

const NOW = new Date('2026-12-01T09:00:00.000Z');
const theirs: RepoRef = { owner: 'someone', repo: 'vocab', branch: 'main' };

function deck(id: string, name: string, repo: RepoRef | null, path: string): LoadedDeck {
  const d: Deck = {
    format: 'table',
    settings: { deck: name, sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] },
    cards: [{ values: { Hanzi: '茶', English: 'tea' }, tags: [] }],
    table: { separator: '|', html: false, headerLines: true },
  };
  return { id, repo, path, url: `https://example.org/${path}`, sha: null, deck: d, flagged: [], fetchedAt: NOW.toISOString() };
}

const vocab = deck('someone/vocab@main:hsk.txt', 'Vocab', theirs, 'hsk.txt');
const phone = deck('local:phone.txt', 'Phone words', null, 'phone.txt');
const review = (time: string): LogEvent => ({ time, key: '茶', event: 'review', direction: 'Hanzi>English', grade: 'good' });
const onVocab = review('2026-11-30T08:00:00.000Z');
const onPhone = review('2026-11-30T08:05:00.000Z');

beforeEach(async () => {
  await resetDb();
});

describe('backing up progress (R2)', () => {
  it('carries every review not on GitHub, and the imported decks, to an empty device', async () => {
    await saveRepos([theirs]);
    await putDeck(vocab);
    await putDeck(phone);
    await addUnsaved(vocab.id, onVocab);
    await addUnsaved(phone.id, onPhone);
    const backup = await makeBackup(NOW);
    expect(backup).toMatchObject({ reviews: 2, decks: 2 });

    await resetDb(); // uninstalling deletes everything the app kept
    expect(await restoreBackup(backup.text, NOW)).toEqual({ added: 1, decks: 1, missing: ['Vocab'], problems: [] });
    expect(await listRepos()).toEqual([theirs]);
    expect((await getDeck(phone.id))?.deck.cards).toEqual(phone.deck.cards);
    expect(await listUnsaved(phone.id)).toEqual([onPhone]);

    await putDeck(vocab); // the Library refreshed the repo
    expect(await restoreBackup(backup.text, NOW)).toEqual({ added: 1, decks: 1, missing: [], problems: [] });
    expect(await listUnsaved(vocab.id)).toEqual([onVocab]);

    expect(await restoreBackup(backup.text, NOW)).toEqual({ added: 0, decks: 0, missing: [], problems: [] });
    expect(await listUnsaved(vocab.id)).toEqual([onVocab]);
  });

  it("carries a bundled deck's reviews, which live only on this device, and puts them back", async () => {
    // A recipe deck bundled with the app: in memory, never in the store (Phase 1's ruling R6).
    const hsk = 'chendaniely/flashcards@main:decks/chinese/hsk1-first-words.txt';
    const onHsk: LogEvent = { time: '2026-11-30T08:10:00.000Z', key: '你好 · nǐ hǎo', event: 'review', direction: 'Hanzi>English', grade: 'good' };
    await addUnsaved(hsk, onHsk);
    const backup = await makeBackup(NOW);
    expect(backup).toMatchObject({ reviews: 1, decks: 1 });

    await resetDb();
    expect(await restoreBackup(backup.text, NOW)).toEqual({ added: 1, decks: 1, missing: [], problems: [] });
    expect(await listUnsaved(hsk)).toEqual([onHsk]);
  });

  it('leaves out decks with nothing at risk', async () => {
    await putDeck(vocab);
    expect(await makeBackup(NOW)).toMatchObject({ reviews: 0, decks: 0 });
  });

  it("refuses text that isn't a backup, and changes nothing", async () => {
    await saveRepos([theirs]);
    const notBackups = ['', 'hello', '{"format":"something else"}', JSON.stringify({ format: 'flashcards-progress-backup', version: 2, repos: [], decks: [] })];
    for (const text of notBackups) {
      await expect(restoreBackup(text, NOW)).rejects.toThrow(NOT_A_BACKUP);
    }
    await expect(restoreBackup('hello', NOW)).rejects.toBeInstanceOf(BackupFormatError);
    expect(await listRepos()).toEqual([theirs]);
  });

  it('never replaces a deck from a repo with deck text from a backup', async () => {
    const forged = JSON.stringify({
      format: 'flashcards-progress-backup',
      version: 1,
      createdAt: NOW.toISOString(),
      repos: [],
      decks: [{ id: vocab.id, name: 'Vocab', progress: '', local: { path: 'hsk.txt', url: 'x', text: '#columns:A\nforged\n' } }],
    });
    expect(await restoreBackup(forged, NOW)).toEqual({ added: 0, decks: 0, missing: ['Vocab'], problems: [] });
    expect(await getDeck(vocab.id)).toBeUndefined();
  });
});
```

`src/ui/settings/BackupSetting.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BackupFormatError, NOT_A_BACKUP, type BackupSummary, type RestoreResult } from '../../progress';
import { BackupSetting, type BackupSettingProps } from './BackupSetting';

const TEXT = '{"format":"flashcards-progress-backup"}';

function setup(over: Partial<BackupSettingProps> = {}) {
  const props: BackupSettingProps = {
    backup: vi.fn(async (): Promise<BackupSummary> => ({ text: TEXT, reviews: 12, decks: 2 })),
    restore: vi.fn(async (): Promise<RestoreResult> => ({ added: 12, decks: 2, missing: [], problems: [] })),
    copy: vi.fn(async () => undefined),
    ...over,
  };
  render(<BackupSetting {...props} />);
  return props;
}

describe('backing up progress in Settings (R2)', () => {
  it('copies a backup and says what it holds', async () => {
    const props = setup();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy backup' }));
    expect(props.copy).toHaveBeenCalledWith(TEXT);
    expect(
      await screen.findByText('Copied a backup of 12 reviews from 2 decks. Keep it somewhere safe, such as a note, until the app is installed again.'),
    ).toBeTruthy();
  });

  it('says so when nothing needs a backup', async () => {
    const props = setup({ backup: vi.fn(async () => ({ text: TEXT, reviews: 0, decks: 0 })) });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy backup' }));
    expect(await screen.findByText('Nothing to back up: every review is saved to GitHub.')).toBeTruthy();
    expect(props.copy).not.toHaveBeenCalled();
  });

  it('shows the text to copy by hand when the clipboard refuses', async () => {
    setup({ copy: vi.fn(async () => Promise.reject(new Error('denied'))) });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy backup' }));
    expect(await screen.findByText("Couldn't copy it: select the text below and copy it yourself.")).toBeTruthy();
    expect((screen.getByLabelText('Backup text') as HTMLTextAreaElement).value).toBe(TEXT);
  });

  it('restores a pasted backup and names the decks not on this device yet', async () => {
    const props = setup({ restore: vi.fn(async () => ({ added: 3, decks: 1, missing: ['Vocab'], problems: [] })) });
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Paste a backup'));
    await user.paste(TEXT);
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(props.restore).toHaveBeenCalledWith(TEXT);
    expect(
      await screen.findByText('Restored 3 reviews into 1 deck. Not on this device yet: Vocab. Refresh the Library, then restore again: nothing is added twice.'),
    ).toBeTruthy();
  });

  it("says what's wrong with a pasted text that isn't a backup", async () => {
    setup({ restore: vi.fn(async () => Promise.reject(new BackupFormatError(NOT_A_BACKUP))) });
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Paste a backup'));
    await user.paste('hello');
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText(NOT_A_BACKUP)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/backup.test.ts`, then `make
  test ARGS=src/ui/settings/BackupSetting.test.tsx`. Expected: FAIL, `Failed to resolve import
  "./backup" from "src/progress/backup.test.ts". Does the file exist?` and `Failed to resolve import
  "./BackupSetting" from "src/ui/settings/BackupSetting.test.tsx". Does the file exist?`.

- [ ] **Step 3: Write the code.**

`src/progress/backup.ts`:

```ts
import { parseDeck, writeDeck } from '../format';
import { entryKey, type RepoRef } from '../github';
import { getDeck, listDecks, listRepos, listUnsaved, putDeck, saveRepos, type LoadedDeck } from '../store';
import { builtinDecks, withBuiltinDecks } from '../ui/library/builtin';
import { writeLog } from './log';
import { importProgress } from './transfer';

// One text holding what only this device knows (kickoff council R2 and G7): each deck's reviews not
// yet committed to GitHub, the bundled recipe decks' included, the decks imported to this device
// only (as deck text), and the Library's repos. Copied before the Android app is reinstalled and
// pasted back after; restoring merges by union through importProgress, so pasting it twice adds
// nothing. No native code. The bundled decks are in memory, never in the store (Phase 1's ruling R6),
// so both directions take them from there. Phase 6.

export const BACKUP_FORMAT = 'flashcards-progress-backup';
export const NOT_A_BACKUP = "That isn't a Flashcards backup: paste the whole text that Copy backup made.";

interface LocalDeckText { path: string; url: string; text: string }
interface BackupDeck { id: string; name: string; progress: string; local?: LocalDeckText }
interface ProgressBackup { format: typeof BACKUP_FORMAT; version: 1; createdAt: string; repos: RepoRef[]; decks: BackupDeck[] }

export interface BackupSummary { text: string; reviews: number; decks: number }
export interface RestoreResult { added: number; decks: number; missing: string[]; problems: string[] }
export class BackupFormatError extends Error {}

export async function makeBackup(now: Date): Promise<BackupSummary> {
  const decks: BackupDeck[] = [];
  let reviews = 0;
  for (const deck of withBuiltinDecks(await listDecks())) {
    const events = await listUnsaved(deck.id);
    const local = deck.repo === null ? { path: deck.path, url: deck.url, text: writeDeck(deck.deck) } : undefined;
    if (events.length === 0 && !local) continue;
    reviews += events.filter((e) => e.event === 'review').length;
    decks.push({ id: deck.id, name: deck.deck.settings.deck, progress: writeLog(events), ...(local ? { local } : {}) });
  }
  const backup: ProgressBackup = { format: BACKUP_FORMAT, version: 1, createdAt: now.toISOString(), repos: await listRepos(), decks };
  return { text: JSON.stringify(backup), reviews, decks: decks.length };
}

function readBackup(text: string): ProgressBackup {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BackupFormatError(NOT_A_BACKUP);
  }
  const b = value as Partial<ProgressBackup> | null;
  const ok =
    !!b &&
    b.format === BACKUP_FORMAT &&
    b.version === 1 &&
    Array.isArray(b.repos) &&
    Array.isArray(b.decks) &&
    b.repos.every((r) => typeof r?.owner === 'string' && typeof r?.repo === 'string') &&
    b.decks.every((d) => typeof d?.id === 'string' && typeof d?.name === 'string' && typeof d?.progress === 'string');
  if (!ok) throw new BackupFormatError(NOT_A_BACKUP);
  return b as ProgressBackup;
}

/** An imported deck comes back from its text, read like any deck file; only `local:` ids, so a
 * backup can never replace a deck from a repo. */
async function restoreLocal(entry: BackupDeck, now: Date, result: RestoreResult): Promise<LoadedDeck | undefined> {
  if (!entry.local || !entry.id.startsWith('local:')) return undefined;
  const parsed = parseDeck(entry.local.text, entry.local.path.split('/').pop() ?? entry.local.path);
  if (!parsed.ok) {
    result.problems.push(`${entry.name}: ${parsed.errors.map((e) => e.message).join(' ')}`);
    return undefined;
  }
  const deck: LoadedDeck = {
    id: entry.id,
    repo: null,
    path: entry.local.path,
    url: entry.local.url,
    sha: null,
    deck: parsed.deck,
    flagged: parsed.flagged,
    fetchedAt: now.toISOString(),
  };
  await putDeck(deck);
  return deck;
}

export async function restoreBackup(text: string, now: Date): Promise<RestoreResult> {
  const backup = readBackup(text);
  const repos = await listRepos();
  const known = new Set(repos.map(entryKey));
  await saveRepos([...repos, ...backup.repos.filter((r) => !known.has(entryKey(r)))]);
  const bundled = new Map(builtinDecks().decks.map((deck) => [deck.id, deck]));
  const result: RestoreResult = { added: 0, decks: 0, missing: [], problems: [] };
  for (const entry of backup.decks) {
    const deck = bundled.get(entry.id) ?? (await getDeck(entry.id)) ?? (await restoreLocal(entry, now, result));
    if (!deck) {
      result.missing.push(entry.name);
      continue;
    }
    const { added, problems } = await importProgress(deck, entry.progress);
    result.added += added;
    if (added > 0) result.decks += 1;
    result.problems.push(...problems.map((p) => `${entry.name}, line ${p.line}: ${p.message}`));
  }
  return result;
}
```

`src/progress/index.ts`, at the end:

```ts
export { BACKUP_FORMAT, BackupFormatError, NOT_A_BACKUP, makeBackup, restoreBackup } from './backup';
export type { BackupSummary, RestoreResult } from './backup';
```

`src/ui/settings/BackupSetting.tsx`:

```tsx
import { useState } from 'react';
import { BackupFormatError, type BackupSummary, type RestoreResult } from '../../progress';

// Back up and restore progress (kickoff council R2 and G7): everything only this device knows, as
// one text through the clipboard, so reinstalling the Android app loses nothing. Phase 6, Task 5.

export interface BackupSettingProps {
  backup: () => Promise<BackupSummary>;
  restore: (text: string) => Promise<RestoreResult>;
  copy: (text: string) => Promise<void>;
}

const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
const reason = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export function describeRestore(r: RestoreResult): string {
  const parts = [`Restored ${count(r.added, 'review')} into ${count(r.decks, 'deck')}.`];
  if (r.missing.length > 0) {
    parts.push(`Not on this device yet: ${r.missing.join(', ')}. Refresh the Library, then restore again: nothing is added twice.`);
  }
  if (r.problems.length > 0) parts.push(`Skipped: ${r.problems.join('; ')}.`);
  return parts.join(' ');
}

export function BackupSetting({ backup, restore, copy }: BackupSettingProps) {
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState('');
  const [pasted, setPasted] = useState('');

  async function copyBackup(): Promise<void> {
    setManual('');
    let summary: BackupSummary;
    try {
      summary = await backup();
    } catch (err) {
      setMessage(`Couldn't make a backup: ${reason(err)}`);
      return;
    }
    if (summary.decks === 0) {
      setMessage('Nothing to back up: every review is saved to GitHub.');
      return;
    }
    try {
      await copy(summary.text);
      setMessage(
        `Copied a backup of ${count(summary.reviews, 'review')} from ${count(summary.decks, 'deck')}. Keep it somewhere safe, such as a note, until the app is installed again.`,
      );
    } catch {
      setManual(summary.text);
      setMessage("Couldn't copy it: select the text below and copy it yourself.");
    }
  }

  async function restorePasted(): Promise<void> {
    try {
      setMessage(describeRestore(await restore(pasted)));
      setPasted('');
    } catch (err) {
      setMessage(err instanceof BackupFormatError ? err.message : `Couldn't restore: ${reason(err)}`);
    }
  }

  return (
    <fieldset>
      <legend>Back up progress</legend>
      <p className="note">
        Reviews not yet saved to GitHub live only on this device: recipe decks, other people's repos, decks imported
        here, and anything unsaved. Copy a backup before reinstalling the Android app, and paste it back after.
      </p>
      <button type="button" onClick={() => void copyBackup()}>
        Copy backup
      </button>
      {manual && <textarea readOnly aria-label="Backup text" value={manual} />}
      <label>
        Paste a backup
        <textarea value={pasted} onChange={(event) => setPasted(event.target.value)} />
      </label>
      <button type="button" disabled={pasted.trim() === ''} onClick={() => void restorePasted()}>
        Restore
      </button>
      <p role="status">{message}</p>
    </fieldset>
  );
}
```

`src/ui/settings/SettingsPage.tsx`: the imports gain

```tsx
import { makeBackup, restoreBackup } from '../../progress';
import { BackupSetting } from './BackupSetting';
```

`const { settings, setSettings, ready } = useAppData();` becomes
`const { settings, setSettings, ready, reloadDecks } = useAppData();`, and after Task 4's
`<RemindersSetting … />`:

```tsx
      <BackupSetting
        backup={() => makeBackup(new Date())}
        restore={async (text) => {
          const result = await restoreBackup(text, new Date());
          await reloadDecks();
          return result;
        }}
        copy={(text) => navigator.clipboard.writeText(text)}
      />
```

`README.md`, the Android section: "Press Save before you do: reviews saved to GitHub come back when
you add the repo again." becomes "Before you do, press Save, then Settings → Back up progress → Copy
backup, and keep the text in a note. After installing, paste it into Settings → Paste a backup →
Restore; refresh the Library and restore again for decks from repos, as Settings says. Restoring
twice adds nothing."

`docs/architecture.md`, `src/progress`, after `refreshLogs`:

```ts
// Phase 6 (kickoff council R2): what only this device knows (unsaved events, imported decks, the
// Library's repos) as one JSON text for the clipboard; restoring merges through importProgress.
export function makeBackup(now: Date): Promise<{ text: string; reviews: number; decks: number }>;
export function restoreBackup(text: string, now: Date): Promise<{ added: number; decks: number; missing: string[]; problems: string[] }>;
```

The spec, *Pages*: Settings' list gains "back up and restore progress".

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(progress): 🤖 back up and restore progress through the clipboard

Each CI run signs the APK with a new debug key, so updating the Android app means uninstalling,
which deletes everything it keeps on the phone (kickoff council R2). Settings gains Back up
progress: Copy backup puts one text on the clipboard with every review not yet on GitHub, the decks
imported to this device as deck text, and the Library's repos; Restore takes it back through
importProgress, so it merges by union and pasting twice adds nothing. Decks from repos come back
with the Library; Restore names any not there yet. A backup can't replace a repo's deck. The
README's update steps use it.

New tests failed first: "Failed to resolve import "./backup" from "src/progress/backup.test.ts".
Does the file exist?" and "Failed to resolve import "./BackupSetting" from
"src/ui/settings/BackupSetting.test.tsx". Does the file exist?".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/progress/backup.ts src/progress/backup.test.ts src/progress/index.ts \
  src/ui/settings/BackupSetting.tsx src/ui/settings/BackupSetting.test.tsx \
  src/ui/settings/SettingsPage.tsx README.md docs/architecture.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 1):** Matt Pocock's `code-review` from the task's base, Standards and Spec in two
    subagents, given this task, S45, council R2 and G7 and the spec; plus the security checklist, one
    line each under `Rounds:`: secrets (the backup holds deck text, review events and repo names,
    never the token, which no store holds), permissions (a clipboard write on a tap; restore reads a
    text box, not the clipboard), network exposure (none), failing closed (a text that isn't a backup
    changes nothing; a backup can't replace a repo's deck), injection (restored deck text goes
    through `parseDeck` and is drawn like any deck), logging (none). At most one re-review.
  - **Forward:** Task 6's phone check runs Copy backup, a reinstall and Restore.
  - **Close:** boxes ticked; **Now** `waiting on Dan: Task 6, step 1: build the APK by hand`.
    Message:

```text
docs(plan): 🤖 close Task 5: Back up and restore progress through the clipboard

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks the forward review changed, and how; or "none">
Tier: 1
Rounds: <Matt's code-review, Standards and Spec in two subagents; the security checklist's six lines; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan by path, `git commit -F`, check the trailers; the ledger line; CI green.

***

### Task 6: [Dan] Install the APK and check S45 and S46 on the phone

> **Forward (Phase 2 start):** step 3's "sign in with the password manager if it's private" needs
> Phase 7's sign-in, which comes after this phase: use a public deck repo (Dan's plan, phase 2 Q&A
> item 3), and tick "This repo's progress is mine" on it to see its committed log in Review.

**Tier:** 3 · **Scenarios:** S45, S46

Listing run: at Phase 6's start (consumes code from Phases 1–5). Nothing to run: this task is a
manual check of the built app, and its proof is Dan's report.

Ask by AGENTS.md's *Asking Dan*: list Steps 1 to 5 first, then one at a time, showing the list
again after each. Told to Dan up front: speech was checked in Task 1, and the back button and file
saving behave as his phase-start answers chose (without the plugins, back closes the app and
exports don't save a file, since Capacitor 8.6.2 has no download handler).

**Files:**
- Modify: this plan (a "Checked by Dan" line under this task), the spec (S45 and S46 statuses)

**Interfaces:**
- Consumes: CI's `android` job artifact `flashcards-debug.apk` from a run by hand on `phase-6`;
  the README's install steps; Task 4's and Task 5's Settings wording.
- Produces: Dan's results, recorded; any gap on the phase-end list.

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: [Dan, on GitHub] Build the APK by hand.** Tasks 4 and 5 changed no Android files, so
  the newest APK on `phase-6` predates their Settings (kickoff council Y13). In the repo's Actions tab: *ci* → *Run workflow*
  → branch `phase-6`. The agent waits for it (`gh run list --branch phase-6 --workflow ci.yml
  --event workflow_dispatch --limit 1`) and gives Dan the run's URL once the `android` job is green.
  **Now** reads `waiting on Dan: Task 6, step 2: install the APK on the phone`.

- [ ] **Step 2: [Dan, on the phone] Install it.** Signed in to GitHub in the phone's browser, open
  the run's page, and under Artifacts tap `flashcards-debug.apk`. Uninstall Task 1's build first
  (Android refuses an update signed by another run's key; it held only the speech check). Open the
  download; allow the browser to install apps when Android asks; tap Install; if Play Protect warns
  of an unknown developer, install anyway.

- [ ] **Step 3: [Dan, on the phone] S45: it studies offline like the web app.** In the app: add a
  deck repo in the Library (sign in with the password manager if it's private) and refresh; run a
  Review and a Practice, and study a recipe deck too; look at an image, a `smiles:` and a formula
  side. Then switch on airplane mode, swipe the app away, open it again: the decks are there, Review
  and Practice work, and images that showed before still show. Tell the agent what worked and what
  didn't.

- [ ] **Step 4: [Dan, on the phone] An update keeps the phone's progress (R2).** With reviews from
  Step 3 not yet saved (the recipe deck's are never saved): Settings → Back up progress → Copy
  backup, and paste the text into a note. Uninstall the app, install the same APK again, refresh the
  Library, then Settings → Paste a backup → Restore. Review shows the same due cards as before, and
  restoring a second time says it restored nothing. Tell the agent what Settings said each time.

- [ ] **Step 5: [Dan, on the phone] S46: a notification "N cards due".** With at least one deck
  reviewed: Settings → Reminders → switch on, allow notifications, set the time about three minutes
  ahead; the line under it reads "Reminders are on. Next: N cards due, …". Leave the app (home
  button) and wait. A notification "N cards due" arrives at about that time (reminders are inexact:
  a few minutes late is expected), and tapping it opens the app. Tell the agent N, the time it
  arrived, and whether N matched the Review queue's length.

- [ ] **Step 6: (agent) Record and close.** Under this task, a line
  `**Checked by Dan** (<date>): S45 <what he saw>; backup <what Settings said>; S46 <N, the time,
  whether it matched>.` Each problem he saw becomes a phase-end list row (severity by AGENTS.md *Reviews*). The spec: S45 and
  S46 `verified` if he saw them work, otherwise left `built` with the row named. **Now**
  `Phase end, step 1: The final whole-branch review.` Message:

```text
docs(plan): 🤖 close Task 6: [Dan] Install the APK and check S45 and S46 on the phone

Drift: none
Rulings: <each ruling, or "none">
Phase-end: <each gap Dan saw, with its severity and file; or "none">
Forward: none
Tier: 3
Rounds: Dan's phone check (S45, the backup, S46), recorded under Task 6
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  Stage the plan and the spec by path, `git commit -F`, check the trailers; the ledger line.

***

### Task 7: Phase end

> **Forward (Phase 2 start):** this is no longer the last phase: Phase 7 (sign-in, private repos and
> saving to GitHub) follows it (phase 2 Q&A item 3). So step 5's forward look rewrites Phase 7's
> plan to fit what Phases 2 to 6 built, its start council and listing run do the rest, and step 10's
> closing commit by hand on `main` isn't needed: the status line's `merged` entry comes with Phase
> 7's start, as for every earlier phase. Phase 6's start council rewrites those steps.

**Tier:** each step at the tier of what it touches (the final review covers Tasks 1 and 5, Tier 1)
· **Scenarios:** S45, S46

Listing run: at Phase 6's start (consumes code from Phases 1–5).

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, whose body
says what it did and whose trailer paragraph is
`Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-6.md Phase end` then
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; it ticks the step's box and sets **Now**
to `Phase end, step K+1: <title>.` Fix commits inside a step use *Commits*' build-or-fix format with
the same trailer.

- [ ] **1. The final whole-branch review.** superpowers' final review, run as Matt Pocock's
  two-axis `code-review` from `git merge-base main HEAD`, with the security checklist over the
  Capacitor config, the manifest, the `android` CI jobs and the backup; then one fix dispatch and one scoped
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
  (web reminders, `end`), and any of the phase-start questions or Task 1's speech question Dan
  answered "decide after Task 6", each a new Later row only if he keeps it. Each answer goes on
  `docs/superpowers/plans/2026-11-30-flashcards-phase-6-qa.md` with Dan's reason in his words,
  committed as it is given.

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
| Phase 1 Task 1 Standards M3 (attached at Phase 1's end; this phase's Task 1 is the next to edit both files) | Minor | eslint.config.js (`globals.node` for every file), tsconfig.json (`"types"` with `node`) | open: Node globals and types are allowed in browser code; scope them to the files that run in Node (`vite.config.ts`, `playwright.config.ts`, `capacitor.config.ts`, `build/`, `e2e/`) |
