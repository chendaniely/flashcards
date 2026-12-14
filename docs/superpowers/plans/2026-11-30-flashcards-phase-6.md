# flashcards Phase 6: Android app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Capacitor build of the same site, installed directly, with "cards due" reminders on the
phone (spec Outline row 6; S45, S46).

**Architecture:** Capacitor 8.6.2 wraps the same Vite build, made with `vite build --mode android`
(base `/`, output `dist-android/`), in an Android WebView served from the APK at
`https://localhost/`. The only native code is Capacitor's own and `@capacitor/local-notifications`
8.3.1; everything else, the cards-due count included, runs in the WebView. `src/android/` counts the
cards due at each of the next seven reminder times with Phase 2's `buildReview` over
`loadReviewLogs`, over the decks Review deals and each deck replayed once a sync, and hands the plugin one notification per day that has any; it plans again at
start, whenever the app is hidden or shown, and when Settings changes. CI builds a debug APK (on
`main`, by hand, and when Android files change) and keeps it as a workflow artifact, which Dan
installs by hand. Since each CI build has its own signing key, Settings gains a backup of
everything only the phone knows, copied through the clipboard in parts small enough for one clip
each, and restored through Phase 2's `importAllProgress`. No tags, no releases, no store. Three calls are Dan's at the phase start: a stable signing key, and plugins for the back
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

> **Forward (Phase 2 end):** this plan was checked against Phase 2 as built (`phase-2` at 45968cb),
> and each task it changed names its rewrite at its head (Tasks 1 to 6). Here, above the tasks:
> - the Global Constraints quote AGENTS.md's Tier 1 line as it reads now, the sanitiser's URL rule
>   (`resolveUrl` in `src/format/values.ts`) included (Phase 2 Q&A R22);
> - the Architecture paragraph and Review Focus 2, 4 and 5 follow Task 2's and Task 5's rewrites:
>   reminders count the decks Review deals, each deck replayed once a sync; the backup is Phase 2's
>   progress file with the device-only decks and the Library's repos, copied in parts;
> - the three questions for Dan name the backup's buttons as Task 5 now has them, and question 3's A
>   says what the file plugins would add to the backup. No answer, option or recommendation changed.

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
- AGENTS.md: "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/` and the
  URL rule it applies (`src/format/values.ts`'s `resolveUrl`), and the Content Security Policy."
  Task 1 is Tier 1: it sets what the Android build's CSP names, and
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
   by their fixed ids, and two runs never interleave, so no reminder is doubled; each run replays a
   deck at most once, and none whose log hasn't changed since the last run, so a year of history
   doesn't freeze the phone at every hide and show (the Phase 2 end council's reliability 3). Tests:
   Task 2, "replaces the plan on every run" and "replays each deck once a sync …"; Task 3, "runs one
   sync at a time".
3. **Notifications refused, or switched off later in Android's settings:** nothing is scheduled, a
   background run never shows a prompt, and Settings says how to allow them. Tests: Task 2,
   "schedules nothing … when notifications are denied / prompt"; Task 4, "says notifications are
   blocked".
4. **A backup pasted twice, before the Library has fetched the decks it names, with a part missing,
   or after a year of study:** nothing is added twice; decks kept only on the device come back from
   the backup itself, and a repo deck's progress waits on the device until the Library fetches the
   deck; a part missing, or parts of two backups, change nothing and say which; a pasted text that
   isn't a backup changes nothing; and no part is larger than one clip carries (the Phase 2 end
   council's reliability 4). Tests: Task 5, "carries every review, the decks kept only here and the
   Library's repos …", "a year of reviews …", "names the parts missing …" and "refuses text that
   isn't a backup". (The daylight-saving case stays tested in Task 2, under `make test-dst` too.)
5. **A day with nothing due, or no deck studied yet:** no "0 cards due" notification; a device that
   has reviewed nothing gets no reminder; and a deck Review leaves out (unticked in Review's
   settings, or sharing a log with another deck) counts nothing. Tests: Task 2, "plans no reminder
   for a day with nothing due", "plans nothing until a deck has a review" and "counts the decks
   Review deals".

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
   because every run signs with its own throwaway debug key; each update means Make a backup (and
   copy its parts), uninstall, install, Restore (Task 5). What do you expect?
   - **A. (Recommended)** You make a signing key on your Mac (`keytool`) and add it and its password
     as repo secrets; a task makes CI's `android` job sign the APK with them, so a new build installs
     over the old one and keeps its data. The agent never sees the key.
   - **B.** Keep throwaway keys; each update goes through Make a backup and Restore.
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
     `@capacitor/filesystem` and `@capacitor/share` (pinned), used only inside the app, and Task 5's
     backup can then also go out as one file, beside its parts.
   - **B. (Recommended)** Exports stay the web app's: a task makes the app's Export buttons say
     "Export from the web app", and progress moves through Task 5's backup.
   - **C.** Decide after using the app at Task 6.

   Self-review: checked against Dan's words for the phone app, "load the decks onto my phone to
   practice" (Q&A, *Added during kickoff*): studying needs no file saving, and B keeps native code
   out; A is right if he edits or exports on the phone. Nothing changed.

***

### Task 1: The Android shell: Capacitor config, the root build, the native project and a debug APK

**Tier:** 1 · **Scenarios:** S45

> **Forward (Phase 3 end):** checked against Phase 3 as built (e8ef487): Step 3's `make add` now names its supply check (the Phase 3, Task 0 note, applied, is gone) and Step 5's body carries its list; the android-build e2e checks the build serves the web policy with `'self'`, `worker-src` keeping `blob:`, leaving `src/csp.test.ts` as it is; the Consumes line names CI's `supply` job; the *Commands* sentence goes after Phase 3's `make anki-check` sentence.

> **Forward (Phase 2 end):** checked against `phase-2` at 45968cb: Phase 2 changed none of the
> config files this task rewrites (`vite.config.ts`, `playwright.config.ts`, `eslint.config.js`,
> `tsconfig.json`, `index.html`, the `Makefile`, CI and Dependabot), so their listings stand. Three
> text fixes:
> - **The README's update paragraph** told Dan to "Press Save before you do: reviews saved to GitHub
>   come back". Nothing saves to GitHub before Phase 7 (phase 2 Q&A item 3), so it now says every
>   review made on the phone is there alone; Task 5 adds the backup's steps to it. The close message
>   says "uninstalling first" for "saving and uninstalling first".
> - **AGENTS.md's *Commands*** reads "`make dev`, `make build`, `make e2e` and `make add`." since
>   Phase 1's `make add` (f905bd5), so the step's quote ("`make dev`, `make build` and `make e2e`.")
>   matched nothing: the two new targets now join that list, and the sentence about them follows the
>   paragraph.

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
  `eslint.config.js`'s `globalIgnores`; `.node-version` (24); the `node_modules` target, `make add`
  (with Phase 3's supply-chain check, `build/supply-check.ts`: no package under 14 days old),
  and the `e2e` target (`e2e: node_modules`); `.github/workflows/ci.yml` (workflow-level `permissions: contents:
  read`, `push`, `pull_request` and `workflow_dispatch` triggers, jobs `tests`, `leaks`, `shellcheck`,
  `supply` (Phase 3: the same check on a pull request that changes `package-lock.json`), `build`,
  `pages`, `setup-node` with `package-manager-cache: false`); `.github/dependabot.yml`; the
  pinned `yaml` 2.9.1; the Guide's four "Study this" buttons (S14); `contentSecurityPolicy(site)` and
  `cspDirectives(policy)` (`src/csp.ts`; `worker-src ${site} blob:` since Phase 3, for the .xlsx
  export's zip workers; `src/csp.test.ts` pins the Pages policy directive by directive, and this task
  leaves both files as they are).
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
import { contentSecurityPolicy, cspDirectives } from '../src/csp';
import { cspViolations } from './csp-violations';

// The `android-build` project: the output of `make build-android`, served at the root the way
// Capacitor's WebView serves it from the APK (https://localhost/). Phase 6, Task 1 (S45).

// The Pages build's policy, with 'self' as its site (the app's own origin in the WebView): workers
// still start from blob: URLs, as the .xlsx export's zip does (Phase 3), and nothing else changes.
// src/csp.test.ts pins the Pages policy itself; this build leaves it as it is.
test("serves the web build's policy, naming 'self' as its site, workers from blob: included", async ({ page }) => {
  await page.goto('/');
  const policy = await page.evaluate(() => document.head.firstElementChild?.getAttribute('content') ?? '');
  expect(policy).toBe(contentSecurityPolicy("'self'"));
  expect(cspDirectives(policy).get('worker-src')).toEqual(["'self'", 'blob:']);
});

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

Install the pins through `make add`, which pins them exactly, runs no package's install script and,
since Phase 3, runs the supply-chain check before anything is installed: npm takes no version
published in the last 14 days (an exact pin newer than that stops npm with `ETARGET`), and
`build/supply-check.ts` lists every package the pins bring in and refuses the change, adding nothing,
if one is under 14 days old, has no publish date or integrity hash, or isn't the npm registry's own
tarball. These pins are older than that. Copy the check's list into Step 5's commit body:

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
packages are pinned to versions from before 2026-11-16, through make add's supply check, which
passed every package they bring in: <the check's list, from Step 3>. A Pixel-sized e2e project
checks the root build boots with Capacitor's inline bridge ahead of the CSP, works offline, and
serves the web build's policy with 'self' as its site, worker-src still allowing blob:.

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
Until sign-in comes (Phase 7), the app saves no review to GitHub, so every review made on the phone
is there alone.

To build it yourself: `make apk` (needs JDK 21 and the Android SDK).
```

`AGENTS.md`, *Commands*: "`make dev`, `make build`, `make e2e` and `make add`." becomes "`make dev`,
`make build`, `make e2e`, `make build-android`, `make apk` and `make add`.", and after the
paragraph's last sentence (Phase 3's "`make anki-check` (Phase 3 on) checks … `make check` doesn't
run it.") add
"`make build-android` is the same build at the root, for the Android app; `make apk`, the debug
APK, needs JDK 21 and the Android SDK, so CI's `android` job builds it." And *Docs and security*'s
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
install it, that it is a debug build, and why an update means uninstalling first, which deletes
every review made on the phone until sign-in comes.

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

> **Forward (Phase 3, Task 0c):** the page's `Settings` is now an interface over several lines, so Step 3's "the `Settings` line gains" is a field line inside it; and Step 3's `replayOnce` (170 characters) and `planReminders` (185) signatures and the long comment are wrapped, since `src/architecture.test.ts` holds each line of *Module interfaces* to 160.

> **Forward (Phase 2 end):** rewritten against Phase 2 as built (`phase-2` at 45968cb).
> - **One replay per deck a sync** (the Phase 2 end council's reliability 3, Important). As listed,
>   `planReminders` called `buildReview` once a reminder time with no states, so each sync replayed
>   every deck seven times: about 7 s for a year of 10 decks on a laptop, and 20 to 35 s in a phone's
>   WebView, at every hide and show. Now `replayOnce` replays each deck once, at the sync's time, and
>   hands the states to all seven `buildReview(…, at, settings, states)` calls, as Review's
>   `useReview` hands its replay to `buildReview`. And as Review rebuilds only when a log changed
>   (`refreshLogs(…).changed`, `logRewrites()`), a deck whose log and retention are as at the last
>   sync keeps that sync's states, through a `ReplayCache` the caller keeps (Task 3 keeps the app's).
>   States replayed at `now` hold at every later time while no event is dated after `now`; a log with
>   one so dated (another device's clock ahead) is replayed again at the next sync. A new test counts
>   the replays by deck, as Phase 2's `historyWork.test.tsx` does.
> - **Review's decks, as the Task 12 note below asked:** `reminderDecks(decks, choices)` is
>   `reviewable` over `reviewDeckIds(decks, choices)` (Dan's phase 2 Q&A item 4: every deck from a
>   repo or a paste, the recipes only when alone or ticked in, less those left out; council R7's
>   shared logs left out). `ReminderDeps` gains `getReviewChoices`; `syncReminders` reads only those
>   decks' logs; `planReminders` takes the decks and the states. Tests for a deck left out, two
>   colliding decks and the recipes.
> - **The decision paragraph** said decks never studied stay out; since Dan's item 4 that premise
>   holds only for the recipes, through Review's own rule (the wave 4b spec review's M6). N is now
>   what Review would show over its decks, new cards from repo decks never studied included, and only
>   a device with no review at all plans nothing. Review Focus 5 says the same; the test "counts only
>   decks already studied" becomes "plans nothing until a deck has a review" and "counts the decks
>   Review deals".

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

**Decision in this plan (agent's call, reported to the main session; rewritten at Phase 2's end):**
S46 says "N cards due" but not which decks count. N is what Review would show at the reminder time,
`buildReview(…).length` (due directions, then new up to the daily limit), over the decks Review
deals when opened (`reminderDecks`: Review's own choices, then what Review can study). Since Dan's
phase 2 Q&A item 4, Review deals every deck from a repo or a paste and leaves the bundled recipes
out unless they are alone or ticked in, so a repo deck never studied adds its new cards to N, up to
the day's limit, as it adds them to Review's queue; the first version's premise, that decks Dan only
browsed (the recipes) should stay out, now holds through Review's own rule (the wave 4b spec
review's M6). A device where no deck Review deals has a `review` event plans nothing, so a fresh
install with decks added and nothing studied sends no "20 cards due". Phase 6's start council may
settle this differently.

**Files:**
- Create: `src/android/reminders.ts`
- Modify: `src/store/settings.ts` (where Phase 1 declares `Settings`): `reminderTime?: string`
- Modify: `src/android/index.ts`
- Test: `src/android/reminders.test.ts` (the spec's named proof for S46)
- Docs: `docs/architecture.md` (`Settings` and `src/android`)

**Interfaces:**
- Consumes: `buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s:
  Settings, states?: Map<string, Map<string, ScheduleState>>): StudyItem[]` (a deck found in
  `states` isn't replayed again), `reviewDeckIds(decks: DeckPlace[], choices: ReviewChoices | null):
  string[]` and `reviewable(ticked: LoadedDeck[], all: DeckPlace[]): { decks: LoadedDeck[]; notes:
  string[] }` (Phase 2, `src/study`); `replay(events: LogEvent[], now: Date, retention: number):
  Map<string, ScheduleState>` (events dated after `now` wait), `eventLine(e: LogEvent): string`,
  `LogEvent`, `ScheduleState` (Phase 2, `src/progress`); `LoadedDeck`, `Settings` (its `retention`),
  `DEFAULT_SETTINGS`, `getSettings(): Promise<Settings>`, `saveSettings(s: Settings): Promise<void>`
  (Phase 1, `src/store`); `ReviewChoices` (`{ leftOut: string[]; added: string[] }`) and
  `getReviewChoices(): Promise<ReviewChoices | null>` (Phase 2, `src/store`); `resetDb()` (Phase 1,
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
  getReviewChoices(): Promise<ReviewChoices | null>;
  listDecks(): Promise<LoadedDeck[]>;
  loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>;
}
export type SyncResult =
  | { state: 'off' }
  | { state: 'no-permission' }
  | { state: 'scheduled'; reminders: PlannedReminder[] };
export type ReplayCache = Map<string, { log: LogEvent[]; retention: number; until: string; states: Map<string, ScheduleState> }>;
export function parseReminderTime(value: string | undefined): ReminderTime | null;
export function reminderTimes(time: ReminderTime, now: Date, days: number): Date[];
export function reminderText(count: number): { title: string; body: string };
export function reminderDecks(decks: LoadedDeck[], choices: ReviewChoices | null): LoadedDeck[];
export function replayOnce(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, retention: number, cache: ReplayCache): Map<string, Map<string, ScheduleState>>;
export function planReminders(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, settings: Settings, times: Date[], states: Map<string, Map<string, ScheduleState>>): PlannedReminder[];
export function syncReminders(deps: ReminderDeps, now: Date, cache?: ReplayCache): Promise<SyncResult>;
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
  reminderDecks,
  reminderText,
  reminderTimes,
  replayOnce,
  syncReminders,
  type Notifier,
  type NotifyPermission,
  type PlannedReminder,
  type ReminderDeps,
  type ReplayCache,
} from './reminders';

// Every FSRS replay, counted by the key of the first event it replays (each deck in the counting test
// has its own key), never timed, as Phase 2's historyWork.test.tsx counts Review's (the Phase 2 end
// council's reliability 3). buildReview and replayOnce both reach replay through this module.
const replays = vi.hoisted(() => new Map<string, number>());
vi.mock('../progress/replay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../progress/replay')>();
  return {
    ...actual,
    replay: (...args: Parameters<typeof actual.replay>) => {
      const key = args[0][0]?.key ?? '';
      replays.set(key, (replays.get(key) ?? 0) + 1);
      return actual.replay(...args);
    },
  };
});

beforeEach(() => {
  replays.clear();
});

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

/** A deck from a repo: its review log sits beside it, so ch3.txt and ch3.md would share one. */
function repoDeck(path: string, keys: string[]): LoadedDeck {
  return { ...deck(`learner/vocab@main:${path}`, keys), repo: { owner: 'learner', repo: 'vocab', branch: 'main' }, path };
}

/** One of this app's bundled recipe decks (APP_REPO), as Phase 1 keeps them in memory. */
const recipe: LoadedDeck = {
  ...deck('chendaniely/flashcards@main:decks/chinese/hsk1-first-words.txt', ['你']),
  repo: { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' },
  path: 'decks/chinese/hsk1-first-words.txt',
};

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
  getReviewChoices: async () => null,
  listDecks: async () => decks,
  loadReviewLogs: async () => logs,
});

/** planReminders as a sync calls it: each deck replayed once, at NOW. */
const plan = (decks: LoadedDeck[], logs: Map<string, LogEvent[]>, times: Date[]): PlannedReminder[] =>
  planReminders(decks, logs, settings, times, replayOnce(decks, logs, NOW, settings.retention, new Map()));

const ids = (decks: LoadedDeck[]): string[] => decks.map((d) => d.id);

describe('planning reminders (S46)', () => {
  it('says how many cards are due at the reminder time: "1 card due"', () => {
    const hsk = deck('local:hsk1', ['茶', '水']);
    const logs = new Map([[hsk.id, [review('茶', 'again'), review('水', 'easy')]]]);
    const [first] = plan([hsk], logs, [at(2026, 11, 30, 19, 0)]);
    expect(first).toMatchObject({ id: REMINDER_IDS[0], at: at(2026, 11, 30, 19, 0), count: 1, title: '1 card due' });
  });

  it("counts what Review would show then: due cards, then new ones up to the day's limit", () => {
    const big = deck('local:big', ['茶', ...Array.from({ length: 25 }, (_, i) => `词${i + 1}`)]);
    const logs = new Map([[big.id, [review('茶', 'again')]]]);
    const time = at(2026, 11, 30, 19, 0);
    const [first] = plan([big], logs, [time]);
    expect(first?.count).toBe(buildReview([big], logs, time, settings).length);
    expect(first?.count).toBe(1 + 20);
  });

  it('plans nothing until a deck has a review, then counts the new cards of decks never studied too, as Review deals them', () => {
    const hsk = deck('local:hsk1', ['茶', '水']);
    const untouched = deck('local:untouched', ['甲', '乙', '丙']);
    const time = at(2026, 11, 30, 19, 0);
    expect(plan([hsk, untouched], new Map(), [time])).toEqual([]);
    const logs = new Map<string, LogEvent[]>([[hsk.id, [review('茶', 'again'), review('水', 'easy')]]]);
    // 茶 is due and 水 isn't; the untouched deck's three cards are new, under the day's limit of 20.
    expect(plan([hsk, untouched], logs, [time])[0]?.count).toBe(1 + 3);
    expect(plan([hsk, untouched], logs, [time])[0]?.count).toBe(buildReview([hsk, untouched], logs, time, settings).length);
  });

  it('counts the decks Review deals: none left out in its settings, none sharing a log, and the recipes only alone or ticked in', () => {
    const hsk = deck('local:hsk1', ['茶']);
    const other = deck('local:other', ['水']);
    // Unticked in Review's settings, and two decks whose logs would be one file (council R7): left out, as Review leaves them.
    expect(ids(reminderDecks([hsk, other, repoDeck('ch3.txt', ['甲']), repoDeck('ch3.md', ['乙'])], { leftOut: [other.id], added: [] }))).toEqual([hsk.id]);
    // The bundled recipes are aside while another deck is here (Dan, phase 2 Q&A item 4), and dealt alone or once ticked in.
    expect(ids(reminderDecks([recipe, hsk], null))).toEqual([hsk.id]);
    expect(ids(reminderDecks([recipe], null))).toEqual([recipe.id]);
    expect(ids(reminderDecks([recipe, hsk], { leftOut: [], added: [recipe.id] }))).toEqual([recipe.id, hsk.id]);
  });

  it('plans no reminder for a day with nothing due', () => {
    const hsk = deck('local:hsk1', ['水']);
    const logs = new Map([[hsk.id, [review('水', 'easy', at(2026, 11, 30, 9, 0).toISOString())]]]);
    expect(plan([hsk], logs, [at(2026, 11, 30, 19, 0), at(2026, 12, 1, 19, 0)])).toEqual([]);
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

  it('replays each deck once a sync, whatever the days ahead, and at the next sync only a deck whose log changed (the Phase 2 end council, reliability 3)', async () => {
    const decks = ['a', 'b', 'c'].map((key) => deck(`local:${key}`, [key]));
    let current = new Map(['a', 'b', 'c'].map((key): [string, LogEvent[]] => [`local:${key}`, [review(key, 'again')]]));
    let s = settings;
    const fake = fakeNotifier();
    const cache: ReplayCache = new Map();
    const deps: ReminderDeps = { ...depsWith(fake.notifier, settings, decks, current), getSettings: async () => s, loadReviewLogs: async () => current };

    await syncReminders(deps, NOW, cache);
    expect(fake.scheduled[0]?.map((r) => r.count)).toEqual(Array.from({ length: REMINDER_DAYS }, () => 3));
    expect(Object.fromEntries(replays)).toEqual({ a: 1, b: 1, c: 1 });

    // The app hidden, then shown, with nothing graded: no deck is replayed, and the plan is the same.
    replays.clear();
    await syncReminders(deps, NOW, cache);
    expect(Object.fromEntries(replays)).toEqual({});
    expect(fake.scheduled[1]).toEqual(fake.scheduled[0]);

    // b graded since: b alone is replayed, and the count is still what Review would show.
    current = new Map(current).set('local:b', [review('b', 'again'), review('b', 'easy', at(2026, 11, 30, 11, 0).toISOString())]);
    replays.clear();
    await syncReminders(deps, NOW, cache);
    expect(Object.fromEntries(replays)).toEqual({ b: 1 });
    expect(fake.scheduled[2]?.[0]?.count).toBe(buildReview(decks, current, at(2026, 11, 30, 19, 0), settings).length);

    // Another target retention replays every deck again.
    s = { ...settings, retention: 0.8 };
    replays.clear();
    await syncReminders(deps, NOW, cache);
    expect(Object.fromEntries(replays)).toEqual({ a: 1, b: 1, c: 1 });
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
import { eventLine, replay, type LogEvent, type ScheduleState } from '../progress';
import type { LoadedDeck, ReviewChoices, Settings } from '../store';
import { buildReview, reviewable, reviewDeckIds } from '../study';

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
  getReviewChoices(): Promise<ReviewChoices | null>;
  listDecks(): Promise<LoadedDeck[]>;
  loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>;
}

export type SyncResult =
  | { state: 'off' }
  | { state: 'no-permission' }
  | { state: 'scheduled'; reminders: PlannedReminder[] };

/** Each deck's schedules as a sync last replayed them, with the log, retention and time they came from (replayOnce). */
export type ReplayCache = Map<string, { log: LogEvent[]; retention: number; until: string; states: Map<string, ScheduleState> }>;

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

/**
 * The decks Review deals when opened with none named (Phase 2): reviewDeckIds over Review's kept
 * choices (every deck from a repo or a paste, the bundled recipes only while alone or ticked in, less
 * those the learner left out; Dan, phase 2 Q&A item 4), then reviewable's (none whose review log
 * another deck would share, council R7, and none Review can't study), so a reminder counts what
 * Review would show.
 */
export function reminderDecks(decks: LoadedDeck[], choices: ReviewChoices | null): LoadedDeck[] {
  const dealt = new Set(reviewDeckIds(decks, choices));
  return reviewable(decks.filter((deck) => dealt.has(deck.id)), decks).decks;
}

/** True when two logs hold the same events, in the same order. */
function sameLog(a: LogEvent[], b: LogEvent[]): boolean {
  return a.length === b.length && a.every((e, i) => eventLine(e) === eventLine(b[i] as LogEvent));
}

/**
 * Each deck's schedules at `now`, replayed once a sync and handed to every buildReview after it, as
 * Review hands its one replay to buildReview: a replay for each of the week's seven times took about
 * 7 s for a year of 10 decks on a laptop, and three to five times that on a phone, at every hide and
 * show (the Phase 2 end council's reliability 3). And as Review rebuilds only when a log changed, a
 * deck whose log and retention are as at the last sync keeps that sync's schedules from `cache`:
 * replayed at `until`, they hold at any later time while no event in the log is dated after it. A
 * deck with no events has none. Decks not given leave the cache.
 */
export function replayOnce(
  decks: LoadedDeck[],
  logs: Map<string, LogEvent[]>,
  now: Date,
  retention: number,
  cache: ReplayCache,
): Map<string, Map<string, ScheduleState>> {
  const until = now.toISOString();
  const states = new Map<string, Map<string, ScheduleState>>();
  for (const deck of decks) {
    const log = logs.get(deck.id) ?? [];
    const kept = cache.get(deck.id);
    const replayed =
      kept !== undefined && kept.retention === retention && log.every((e) => e.time <= kept.until) && sameLog(kept.log, log)
        ? kept
        : { log, retention, until, states: log.length === 0 ? new Map<string, ScheduleState>() : replay(log, now, retention) };
    cache.set(deck.id, replayed);
    states.set(deck.id, replayed.states);
  }
  for (const id of [...cache.keys()]) if (!states.has(id)) cache.delete(id);
  return states;
}

/**
 * One reminder per time with anything due: the length of the queue Review would show then, over
 * `decks` (reminderDecks), from `states` (replayOnce), so no deck is replayed again for each time.
 * Since Review deals decks never studied, their new cards count too, up to the day's limit; but while
 * none of the decks has a `review` event, nothing is planned.
 */
export function planReminders(
  decks: LoadedDeck[],
  logs: Map<string, LogEvent[]>,
  settings: Settings,
  times: Date[],
  states: Map<string, Map<string, ScheduleState>>,
): PlannedReminder[] {
  if (!decks.some((d) => (logs.get(d.id) ?? []).some((e) => e.event === 'review'))) return [];
  return times.slice(0, REMINDER_IDS.length).flatMap((at, i) => {
    const id = REMINDER_IDS[i];
    const count = buildReview(decks, logs, at, settings, states).length;
    return id !== undefined && count > 0 ? [{ id, at, count, ...reminderText(count) }] : [];
  });
}

/** Plans the coming week and hands it to the notifier, replacing whatever it held. Never asks for
 * permission: only Settings does, when Dan turns reminders on. `cache` carries each deck's replay to
 * the next sync (Task 3 keeps the app's); without it, every deck is replayed once. */
export async function syncReminders(deps: ReminderDeps, now: Date, cache: ReplayCache = new Map()): Promise<SyncResult> {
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
  const decks = reminderDecks(await deps.listDecks(), await deps.getReviewChoices());
  const logs = await deps.loadReviewLogs(decks);
  const states = replayOnce(decks, logs, now, settings.retention, cache);
  const reminders = planReminders(decks, logs, settings, reminderTimes(time, now, REMINDER_DAYS), states);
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

`docs/architecture.md`, each line within 160 characters (`src/architecture.test.ts`). In the
`src/store` block, the `Settings` interface (several lines now) gains a field line after
`autoSave: boolean;`:

```ts
  reminderTime?: string;                      // "HH:MM", Android reminders (Phase 6); absent means off
```

and the `src/android` block gains Task 2's Produces above, except that its two long signatures are
wrapped and a comment sits above them:

```ts
// N = buildReview(…).length at each time, over the decks Review deals (reminderDecks), each replayed once a sync
// and kept while its log is unchanged (replayOnce); nothing before any review; days with none due get no reminder
export function replayOnce(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, retention: number,
  cache: ReplayCache): Map<string, Map<string, ScheduleState>>;
export function planReminders(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, settings: Settings, times: Date[],
  states: Map<string, Map<string, ScheduleState>>): PlannedReminder[];
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite runs again under `TZ=UTC`, and
  under `TZ=America/New_York` through Phase 1's `make test-dst`).

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(android): 🤖 plan "N cards due" reminders from Review's queue

src/android/reminders.ts plans the next seven reminder times, at the set local wall-clock time and
never in the past, and counts each one as Review would: buildReview's queue at that time, over
the decks Review deals (its kept choices, less decks sharing a log), and nothing while none has a
review. Each deck is replayed once a sync, the states handed to all seven counts, and kept for the
next sync while its log and the retention are unchanged, so a year of history doesn't cost seven
replays at every hide and show (Phase 2 end council, reliability 3). A day with nothing due gets no
reminder. syncReminders hands the week to a Notifier, replacing its last plan by fixed ids; it
cancels everything when reminders are off or notifications aren't allowed, and never asks for
permission itself. Settings gains reminderTime ("HH:MM"; absent means off).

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
  - **Forward:** Tasks 3 and 4 consume `Notifier`, `ReminderDeps` (with `getReviewChoices`),
    `SyncResult`, `ReplayCache`, `syncReminders`, `parseReminderTime`, `DEFAULT_REMINDER_TIME`.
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

> **Forward (Phase 2 end):** follows Task 2's rewrite (the Phase 2 end council's reliability 3).
> `ReminderDeps` gains `getReviewChoices`: `appReminderDeps` passes the store's, and the test's
> `deps()` one that answers null. `sync.ts` keeps one `ReplayCache` for the app, emptied at each
> `startReminderSync` and handed to every `syncReminders`, so a hide and a show with nothing graded
> between them replay no deck, and a sync after a Review session replays only the decks graded. One
> test more shows the cache carried from run to run. And `App.tsx` already imports `Suspense` from
> `react` (Phase 1), so `useEffect` joins that import rather than a second `react` import line.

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
  `ReplayCache`, `SyncResult`, `REMINDER_IDS`, `syncReminders(deps, now, cache?)`; Task 1's
  `isAndroidApp`; Task 1's drawable `ic_stat_flashcards`; `loadReviewLogs(decks: DeckPlace[]):
  Promise<Map<string, LogEvent[]>>` (Phase 2, `src/progress`); `getReviewChoices(): Promise<ReviewChoices
  | null>` (Phase 2, `src/store`); `getSettings`, `listDecks` (Phase 1, `src/store`; the stored decks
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

// The replay cache each run is handed (Task 2's syncReminders, its third argument), as sync.ts passes it.
const caches = vi.hoisted(() => [] as unknown[]);
vi.mock('./reminders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./reminders')>();
  return {
    ...actual,
    syncReminders: (...args: Parameters<typeof actual.syncReminders>) => {
      caches.push(args[2]);
      return actual.syncReminders(...args);
    },
  };
});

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
    getReviewChoices: vi.fn(async () => null),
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

  it('hands every run one replay cache, so a hide and a show with nothing graded replay no deck (Phase 2 end council, reliability 3)', async () => {
    caches.length = 0;
    stop = startReminderSync(deps(), document);
    await requestReminderSync();
    document.dispatchEvent(new Event('visibilitychange'));
    await requestReminderSync();
    expect(caches).toHaveLength(4);
    expect(caches[0]).toBeInstanceOf(Map);
    expect(new Set(caches).size).toBe(1);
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
import { getReviewChoices, getSettings, listDecks } from '../store';
import { withBuiltinDecks } from '../ui/library/builtin';
import { capacitorNotifier } from './notifier';
import { isAndroidApp } from './platform';
import { syncReminders, type ReminderDeps, type ReplayCache, type SyncResult } from './reminders';

// When the week's reminders are planned again: at start, each time the app is hidden or shown
// (after a review session, Dan leaves the app), and when Settings changes. One run at a time, so
// two never interleave their cancel and schedule. Every run is handed one replay cache, so a deck
// whose log hasn't changed since the last run isn't replayed again (the Phase 2 end council's
// reliability 3). Phase 6.

let active: ReminderDeps | null = null;
let queue: Promise<unknown> = Promise.resolve();
const replays: ReplayCache = new Map();

export function requestReminderSync(now: () => Date = () => new Date()): Promise<SyncResult> {
  const deps = active;
  if (!deps) return Promise.resolve({ state: 'off' });
  const run = queue.then(() => syncReminders(deps, now(), replays));
  queue = run.catch(() => undefined);
  return run;
}

export function startReminderSync(deps: ReminderDeps, doc: Document = document): () => void {
  active = deps;
  replays.clear(); // new deps, a new start: nothing replayed for the last ones is reused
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
  return { notifier: capacitorNotifier(), getSettings, getReviewChoices, listDecks: async () => withBuiltinDecks(await listDecks()), loadReviewLogs };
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

`src/ui/App.tsx`: Phase 1's `import { Suspense } from 'react';` becomes
`import { Suspense, useEffect } from 'react';`, above Phase 1's `import { ErrorBoundary } from '../render';`
add `import { startAppReminders } from '../android';`, and in `App`, before `const route = useRoute();`:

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
start, whenever the app is hidden or shown, and on request, one run at a time, every run handed
one replay cache so a deck whose log hasn't changed isn't replayed again; App starts it only
inside the Android app. The app's deps read Review's kept deck choices.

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

> **Forward (Phase 2 end):** checked against `SettingsPage.tsx` as Phase 2 left it: its
> `import type { Settings } from '../../store';` line and `useAppData()` line are as quoted, and the
> Theme fieldset is still the page's last element, after Phase 2's storage line, Review's settings
> and the progress file's part, so "last in the page" holds. `const notifier` now goes after the
> file's last import (Phase 2's `reasonOf`) rather than between imports. The spec's *Pages* sentence
> for Settings changed in Phase 2 (the storage the app uses, and the progress file), so the step now
> quotes it as it reads.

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
```

after the file's last import (Phase 2's `import { reasonOf } from '../reason';`)

```tsx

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
theme; the storage the app uses; Export progress and Import progress, every deck's progress in one
file, from Phase 2)" becomes "Settings (new cards a day, target retention, autoplay, allow online
voices, theme; the storage the app uses; Export progress and Import progress, every deck's progress
in one file, from Phase 2; in the Android app, the time of the daily "cards due" reminder, from
Phase 6)".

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

**Tier:** 1 · **Scenarios:** S45; kickoff council R2 and G7

> **Forward (Phase 3 end):** `restoreBackup` keeps a device-only deck through Phase 3's `putImport([deck], [])`, written only over nothing in the write's own transaction, as the Library's paste and Import do; it was `getDeck`, then `putDeck`, which another tab could write between.

> **Forward (Phase 3, Task 0c):** Step 3's `src/progress` listing had two lines over the 160 characters `src/architecture.test.ts` allows (`unpackBackup`, 192; `restoreBackup`, 169), and named only four of the barrel's twelve backup exports, so the progress barrel's test would have failed: it now wraps nothing but gives each export a line, its long result types as `BackupSummary` and `RestoreResult`, the same words. The anchor (the `// Phase 7 (moved from Phase 2)` comment, ending in a comma) is on the trimmed page as quoted.

> **Forward (Phase 2 end):** rewritten against Phase 2 as built (`phase-2` at 45968cb). The Tier
> line moved up from below the older notes.
> - **The backup is copied in parts, each at most one clip** (the Phase 2 end council's reliability
>   4, Important). As listed, one JSON text went to the clipboard; a year of reviews is about 3.9 MB
>   of it, and Android hands a clip over in one Binder transaction, whose buffer is 1 MB a process,
>   so past about four months Copy backup failed or was dropped, and copying by hand from the text
>   box goes through the same clipboard. **Chosen: chunk it, compressed.** The text is gzipped
>   (`CompressionStream`, in the WebView, no native code), put in base64 and cut into parts of at
>   most `BACKUP_PART_CHARS` (200,000) characters, about 400 KB as a clip carries text, each headed
>   `flashcards-backup <time> <k>/<n>`; a year is about 0.72 MB, so four parts. Restore takes every
>   part pasted into one box, in any order and with any line breaks a notes app adds, and names a
>   part missing or parts of two backups. **Why not a file:** the WebView can't save one without a
>   native plugin, which is Dan's question 3 at the phase start (kickoff council G7 and R2: the
>   clipboard, no native code, until he answers). The parts work under either answer: if he chooses
>   A, the task that adds the plugins can also save the same backup as one file. A WebView with no
>   `CompressionStream` (older than Chromium 80) is refused with a sentence, nothing written.
> - **Its reviews are Phase 2's one progress file** (`exportAllProgress`, restored by
>   `importAllProgress`), as the Phase 2 start note below offered: every deck the device holds
>   progress for, the recipes' and a removed deck's left-behind progress included, which the listed
>   walk of the stored and bundled decks (the Phase 1 end note) missed for a removed deck; that note's
>   HSK 1 test stays. `isDeckId` and `isLocalName` (R27), the 1,000-new-decks cap
>   (R28) and the 50 MB cap (R19) all apply, and progress for a deck not here yet waits under its id
>   until the Library fetches it, so `missing` and "refresh, then restore again" go. A backup whose
>   progress is over 50 MB is refused when it is made, not when it is restored. As with any progress
>   file (the Phase 2 phase-end row "Task 9a (spec M7)"), a ticked repo's cached committed reviews
>   come back as reviews kept on the device.
> - **The device-only decks come back under `localDeckId`** (Task 8a's hard constraint, above): only
>   `local:` decks are backed up, by name, and restored only under a name `isLocalName` takes, with
>   `localDeckUrl` as the Library's paste makes it; a deck already here stays as it is. A test shows
>   a refresh, a Remove and a finished Remove of a repo keep a restored deck. If Phase 5's Task 10
>   gives its device-only decks a mark in a repo's id space rather than `local:` ids, the listing
>   run at Phase 6's start backs those up too, and restores them into the same space.
> - **The Library's entries are checked as Add checks them** (Task 8a's hard constraint and the O1
>   note, above): GitHub's owner and repo names (`isDeckId`'s checks), a `safeBranch` branch, a
>   `safeSegments` folder, never this app's own repo, and a repo the Library holds in another
>   spelling is written in that spelling; the rest are named, never written into the record.
> - **Words:** nothing is saved to GitHub before Phase 7, so "every review is saved to GitHub" and
>   "reviews not yet saved to GitHub" go; failures use Phase 2's `reasonOf`, and the restore's line
>   uses Phase 2's `importNote` for the progress file's notes. `SettingsPage`'s `../../progress`
>   import gains the two names rather than a second import line. The README, the spec's *Pages* and
>   `docs/architecture.md` steps quote those files as Phase 2 left them. The tests size one backup
>   to a year of reviews (10 decks × 30 cards, as `historyWork.test.tsx` sizes Review's).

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
an update means uninstalling, which deletes everything the app keeps on the phone. Until sign-in
comes (Phase 7), every review made on the phone, the decks kept only on it and the Library's list
live only there, and Export doesn't save a file inside the WebView. A backup copied as text, in
parts each small enough for one clip (a year of reviews as one text is about 3.9 MB, and Android
hands a clip over in a 1 MB buffer: the Phase 2 end council's reliability 4), kept somewhere that
holds long text and pasted back, carries them across with no native code; restoring goes through
Phase 2's `importAllProgress`, so it merges by union and restoring twice adds nothing. It is Tier 1
because, if wrong, it loses review history.

**Files:**
- Create: `src/progress/backup.ts`, `src/ui/settings/BackupSetting.tsx`
- Modify: `src/progress/index.ts` (exports), `src/ui/settings/SettingsPage.tsx`
- Test: `src/progress/backup.test.ts`, `src/ui/settings/BackupSetting.test.tsx`
- Docs: `README.md` (the Android section's update paragraph), `docs/architecture.md`
  (`src/progress`), the spec's *Pages* line (Settings)

**Interfaces:**
- Consumes: `exportAllProgress(): Promise<string>` (every deck the device holds progress for, each
  after a `#deck` line), `importAllProgress(text: string): Promise<{ added: number; decks: number;
  problems: LogNote[] }>` (by union; ids through `isDeckId` and `isLocalName`; at most
  `MAX_NEW_DECKS`, 1,000, decks new to the device; a progress deck not here yet waits under its id),
  `MAX_PROGRESS_FILE_BYTES` (50,000,000) and `LogNote` (Phase 2, `src/progress`); `listDecks` (the
  stored decks only), `getDeck`, `putDeck` (the tests), `listRepos`, `saveRepos`, `resetDb` (Phase 1,
  `src/store`); `putImport(decks, media, replacing?): Promise<'kept' | 'changed'>` (Phase 3,
  `src/store`: one transaction, writing only where each id holds the record `replacing` gives, or
  nothing when it gives none); `addUnsaved`, `addUnsavedEvents`, `listUnsaved`, `markRemoval` (Phase 2,
  `src/store`; the tests); `parseDeck` (whose ok result carries `flagged`), `writeDeck`, `Deck`
  (Phase 1, `src/format`); `RepoRef`, `APP_REPO`, `deckId`, `entryKey` (a Library entry's key, its
  repo in any case), `isDeckId`, `isLocalName`, `localDeckId`, `repoName`, `safeBranch`,
  `safeSegments`, `sameRepo` (Phase 2, `src/github`); `localDeckUrl(deckId, path)` (Phase 1,
  `src/render/deckMedia.ts`, taken from its own file so no DOM is needed, as the Library's paste
  names a pasted deck's URL); `importNote(imported: string, problems: LogNote[]): string` (Phase 2,
  `src/ui/progress/words.ts`); `reasonOf(error: unknown): string` (Phase 2, `src/ui/reason.ts`);
  `useAppData().reloadDecks()` (Phase 1, `src/ui/AppData.tsx`); for the tests, `refreshRepo`,
  `forgetRepo`, `finishRemovals` (Phase 2, `src/ui/library/refresh.ts`) and `FakeGitHub` (Phase 2,
  `src/test/fake-github.ts`). `CompressionStream` and `DecompressionStream` (Chromium 80 and later,
  and Node, where the tests run).
- Produces (`src/progress/backup.ts`, exported from `src/progress`):

```ts
export const BACKUP_FORMAT = 'flashcards-progress-backup';
export const BACKUP_PART_MARK = 'flashcards-backup';       // a part's first line: this, the backup's time, "k/n"
export const BACKUP_PART_CHARS = 200_000;                  // the most characters a part holds, its first line included
export const BACKUP_MAX_BYTES = 100_000_000;               // the most a pasted backup unpacks to that is read
export const NOT_A_BACKUP: string;
export class BackupFormatError extends Error {}
export interface BackupSummary { parts: string[]; reviews: number; decks: number }
export interface RestoreResult { added: number; decks: number; kept: number; repos: number; problems: LogNote[]; skipped: string[] }
export function packBackup(text: string, id: string, partChars?: number): Promise<string[]>;
export function unpackBackup(pasted: string): Promise<string>;
export function makeBackup(now: Date): Promise<BackupSummary>;
export function restoreBackup(pasted: string, now: Date): Promise<RestoreResult>;
```

  and `src/ui/settings/BackupSetting.tsx`: `BackupSettingProps`, `describeRestore(r: RestoreResult):
  string`, `BackupSetting(props)`.

- [ ] **Step 0: Record the base.** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing tests.**

`src/progress/backup.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import type { RepoRef } from '../github';
import { addUnsaved, addUnsavedEvents, getDeck, listRepos, listUnsaved, markRemoval, putDeck, saveRepos, type LoadedDeck } from '../store';
import { resetDb } from '../store/db';
import { FakeGitHub } from '../test/fake-github';
import { finishRemovals, forgetRepo, refreshRepo } from '../ui/library/refresh';
import {
  BACKUP_PART_CHARS,
  BACKUP_PART_MARK,
  BackupFormatError,
  NOT_A_BACKUP,
  makeBackup,
  packBackup,
  restoreBackup,
  unpackBackup,
} from './backup';
import type { LogEvent } from './index';
import { exportAllProgress } from './transfer';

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

/** About a fifth of 30 cards each day, both directions: 4,380 reviews a deck over a year, as Phase 2's historyWork.test.tsx sizes a learner's history. */
function year(n: number): LogEvent[] {
  const events: LogEvent[] = [];
  const start = Date.UTC(2025, 11, 1);
  for (let d = 0; d < 365; d += 1) {
    for (let c = 0; c < 30; c += 1) {
      if ((c + d) % 5 !== 0) continue;
      const time = new Date(start + d * 86_400_000 + c * 1000).toISOString();
      events.push({ time, key: `d${n}c${c}`, event: 'review', direction: 'Hanzi>English,Pinyin', grade: 'good' });
      events.push({ time, key: `d${n}c${c}`, event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' });
    }
  }
  return events;
}

/** A backup's text written by hand, packed as Make a backup packs one: what a crafted or damaged paste can hold. */
const packed = async (backup: unknown): Promise<string> => (await packBackup(JSON.stringify(backup), NOW.toISOString())).join('\n');
const backupOf = (over: Record<string, unknown>) => ({ format: 'flashcards-progress-backup', version: 1, createdAt: NOW.toISOString(), repos: [], decks: [], progress: '', ...over });

beforeEach(async () => {
  await resetDb();
});

describe('backing up progress (R2)', () => {
  it("carries every review, the decks kept only here and the Library's repos to an empty device, and restoring twice adds nothing", async () => {
    await saveRepos([theirs]);
    await putDeck(vocab);
    await putDeck(phone);
    await addUnsaved(vocab.id, onVocab);
    await addUnsaved(phone.id, onPhone);
    const backup = await makeBackup(NOW);
    expect(backup).toMatchObject({ reviews: 2, decks: 2 });
    expect(backup.parts).toHaveLength(1);

    await resetDb(); // uninstalling deletes everything the app kept
    expect(await restoreBackup(backup.parts.join('\n'), NOW)).toEqual({ added: 2, decks: 2, kept: 1, repos: 1, problems: [], skipped: [] });
    expect(await listRepos()).toEqual([theirs]);
    expect((await getDeck(phone.id))?.deck.cards).toEqual(phone.deck.cards);
    expect(await listUnsaved(phone.id)).toEqual([onPhone]);
    // The repo's deck comes back when the Library refreshes the repo; its reviews wait for it under its id.
    expect(await getDeck(vocab.id)).toBeUndefined();
    expect(await listUnsaved(vocab.id)).toEqual([onVocab]);

    expect(await restoreBackup(backup.parts.join('\n'), NOW)).toMatchObject({ added: 0, kept: 0, repos: 0, problems: [], skipped: [] });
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
    expect(await restoreBackup(backup.parts.join('\n'), NOW)).toMatchObject({ added: 1, decks: 1, problems: [] });
    expect(await listUnsaved(hsk)).toEqual([onHsk]);
  });

  it('has nothing to back up when a repo deck is all the device holds: GitHub has it', async () => {
    await putDeck(vocab);
    expect(await makeBackup(NOW)).toEqual({ parts: [], reviews: 0, decks: 0 });
  });

  it('a year of reviews: no part is more than one clip carries, and every review comes back', async () => {
    for (let n = 0; n < 10; n += 1) await addUnsavedEvents(`local:deck-${n}.txt`, year(n));
    // As one text, a year is more than Android's 1 MB clip buffer carries (the Phase 2 end council's reliability 4).
    expect((await exportAllProgress()).length).toBeGreaterThan(1_000_000);
    const backup = await makeBackup(NOW);
    expect(backup).toMatchObject({ reviews: 43_800, decks: 10 });
    for (const part of backup.parts) expect(part.length).toBeLessThanOrEqual(BACKUP_PART_CHARS);

    await resetDb();
    expect(await restoreBackup(backup.parts.join('\n'), NOW)).toMatchObject({ added: 43_800, decks: 10, problems: [] });
    expect(await listUnsaved('local:deck-3.txt')).toHaveLength(4_380);
  }, 60_000);

  it('puts a deck kept only here back under its local id, where no refresh, Remove or finished Remove of a repo reaches it', async () => {
    await saveRepos([theirs]);
    await putDeck(phone);
    await addUnsaved(phone.id, onPhone);
    const backup = await makeBackup(NOW);
    await resetDb();
    await restoreBackup(backup.parts.join('\n'), NOW);
    // The repo's tree lists nothing: a refresh drops every stored deck under the repo's id that isn't there.
    const fake = new FakeGitHub({ repos: [{ owner: 'someone', repo: 'vocab', branch: 'main', files: [] }] });
    vi.stubGlobal('fetch', vi.fn(fake.fetch));
    await refreshRepo(theirs);
    await forgetRepo(theirs);
    await markRemoval(theirs);
    await finishRemovals();
    expect((await getDeck(phone.id))?.deck.cards).toEqual(phone.deck.cards);
    expect(await listUnsaved(phone.id)).toEqual([onPhone]);
  });

  it('puts back only decks kept on this device, under a name localDeckId takes, and never replaces a deck here', async () => {
    await putDeck(phone);
    const text = await packed(
      backupOf({
        decks: [
          { name: 'phone.txt', text: '#columns:Hanzi|English\n#key:Hanzi\n水|water\n' }, // here already: kept as it is
          { name: '../vocab/hsk.txt', text: '#columns:Hanzi|English\n#key:Hanzi\n茶|tea\n' }, // a name localDeckId's rule refuses
          { name: 'broken.txt', text: 'MIT License\n\nPermission is hereby granted, free of charge, to any person\n' }, // not a deck
          { name: 'new.txt', text: '#columns:Hanzi|English\n#key:Hanzi\n茶|tea\n' },
        ],
      }),
    );
    expect(await restoreBackup(text, NOW)).toMatchObject({ kept: 1, skipped: [expect.stringContaining('../vocab/hsk.txt'), expect.stringContaining('broken.txt')] });
    expect((await getDeck(phone.id))?.deck.cards).toEqual(phone.deck.cards);
    expect(await getDeck('local:new.txt')).toMatchObject({ repo: null, path: 'new.txt', sha: null });
    expect(await getDeck(vocab.id)).toBeUndefined();
  });

  it("adds the Library's entries as Add would: none twice in any spelling, none it can't read, never this app's own", async () => {
    await saveRepos([{ owner: 'Someone', repo: 'Vocab', branch: 'main' }]);
    const text = await packed(
      backupOf({
        repos: [
          { owner: 'someone', repo: 'vocab', branch: 'main' }, // in the Library already, spelled otherwise
          { owner: 'someone', repo: 'vocab', folder: 'hsk' }, // another entry of the same repo: written as the Library spells it
          { owner: '../x', repo: 'y' }, // no owner GitHub has
          { owner: 'a', repo: 'b', branch: 'dev:x' }, // a branch no ref holds
          { owner: 'chendaniely', repo: 'flashcards' }, // this app's own decks, built in
        ],
      }),
    );
    expect(await restoreBackup(text, NOW)).toMatchObject({
      repos: 1,
      skipped: [expect.stringContaining('../x/y'), expect.stringContaining('a/b'), expect.stringContaining('chendaniely/flashcards')],
    });
    expect(await listRepos()).toEqual([
      { owner: 'Someone', repo: 'Vocab', branch: 'main' },
      { owner: 'Someone', repo: 'Vocab', folder: 'hsk' },
    ]);
  });

  it("refuses text that isn't a backup, and changes nothing", async () => {
    await saveRepos([theirs]);
    const notBackups = [
      '',
      'hello',
      `${BACKUP_PART_MARK} ${NOW.toISOString()} 1/1\nnot base64!`,
      await packed({ format: 'something else' }),
      await packed({ ...backupOf({}), version: 2 }),
    ];
    for (const text of notBackups) {
      await expect(restoreBackup(text, NOW)).rejects.toThrow(NOT_A_BACKUP);
    }
    await expect(restoreBackup('hello', NOW)).rejects.toBeInstanceOf(BackupFormatError);
    expect(await listRepos()).toEqual([theirs]);
  });
});

describe('the parts a backup is copied in', () => {
  // Text gzip can't squeeze much: Hanzi picked by a fixed pseudo-random sequence, three bytes each.
  let seed = 7;
  const text = Array.from({ length: 5_000 }, () => {
    seed = (seed * 48_271) % 2_147_483_647;
    return String.fromCharCode(0x4e00 + (seed % 2_000));
  }).join('');

  it('cuts a backup into parts of at most the size given, read back in any order, with any line breaks a notes app adds', async () => {
    const parts = await packBackup(text, NOW.toISOString(), 1_000);
    expect(parts.length).toBeGreaterThan(2);
    for (const part of parts) expect(part.length).toBeLessThanOrEqual(1_000);
    expect(parts[0]?.startsWith(`${BACKUP_PART_MARK} ${NOW.toISOString()} 1/${parts.length}\n`)).toBe(true);
    const wrapped = [...parts].reverse().map((part) => part.replace(/(.{76})/g, '$1\n')).join('\n\n');
    expect(await unpackBackup(wrapped)).toBe(text);
  });

  it('names the parts missing, and refuses parts of two backups', async () => {
    const parts = await packBackup(text, 'a', 1_000);
    const others = await packBackup(text, 'b', 1_000);
    await expect(unpackBackup(parts.filter((_, i) => i !== 1).join('\n'))).rejects.toThrow(`Part 2 of ${parts.length} is missing: paste every part, then Restore.`);
    await expect(unpackBackup([parts[0], others[1]].join('\n'))).rejects.toThrow('These parts come from more than one backup');
  });
});
```

`src/ui/settings/BackupSetting.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BackupFormatError, type BackupSummary, type RestoreResult } from '../../progress';
import { BackupSetting, type BackupSettingProps } from './BackupSetting';

const PARTS = ['flashcards-backup 2026-12-01T09:00:00.000Z 1/2\nH4sIAAAA', 'flashcards-backup 2026-12-01T09:00:00.000Z 2/2\nAAAAAA=='];
const NOTHING: RestoreResult = { added: 0, decks: 0, kept: 0, repos: 0, problems: [], skipped: [] };

function setup(over: Partial<BackupSettingProps> = {}) {
  const props: BackupSettingProps = {
    backup: vi.fn(async (): Promise<BackupSummary> => ({ parts: PARTS, reviews: 12, decks: 2 })),
    restore: vi.fn(async (): Promise<RestoreResult> => ({ ...NOTHING, added: 12, decks: 2 })),
    copy: vi.fn(async () => undefined),
    ...over,
  };
  render(<BackupSetting {...props} />);
  return props;
}

describe('backing up progress in Settings (R2)', () => {
  it('makes a backup in parts, says what it holds, and copies each part on its own', async () => {
    const props = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Make a backup' }));
    expect(
      await screen.findByText(
        "A backup of 12 reviews from 2 decks, with the decks kept only on this device and the Library's repos, in 2 parts. Copy each part in turn and keep them together, in a document or a draft email, until the app is installed again.",
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Copy part 2 of 2' }));
    expect(props.copy).toHaveBeenCalledWith(PARTS[1]);
    expect(await screen.findByText('Copied part 2 of 2.')).toBeTruthy();
  });

  it('says so when there is nothing to back up', async () => {
    const props = setup({ backup: vi.fn(async () => ({ parts: [], reviews: 0, decks: 0 })) });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Make a backup' }));
    expect(await screen.findByText('Nothing to back up yet: no reviews, no decks kept only on this device, and no repos in the Library.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Copy part/ })).toBeNull();
    expect(props.copy).not.toHaveBeenCalled();
  });

  it('shows a part to copy by hand when the clipboard refuses', async () => {
    setup({ copy: vi.fn(async () => Promise.reject(new Error('denied'))) });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Make a backup' }));
    await user.click(await screen.findByRole('button', { name: 'Copy part 1 of 2' }));
    expect(await screen.findByText("Couldn't copy part 1 of 2: select its text below and copy it yourself.")).toBeTruthy();
    expect((screen.getByLabelText('Part 1 of 2') as HTMLTextAreaElement).value).toBe(PARTS[0]);
  });

  it('says why when a backup can\'t be made', async () => {
    setup({ backup: vi.fn(async () => Promise.reject(new Error("This device's progress is over 50 MB"))) });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Make a backup' }));
    expect(await screen.findByText("Couldn't make a backup: This device's progress is over 50 MB")).toBeTruthy();
  });

  it('restores the pasted parts and says what came back', async () => {
    const props = setup({ restore: vi.fn(async () => ({ ...NOTHING, added: 3, decks: 1, kept: 1, repos: 1 })) });
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Paste a backup'));
    await user.paste(PARTS.join('\n'));
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(props.restore).toHaveBeenCalledWith(PARTS.join('\n'));
    expect(
      await screen.findByText(
        'Restored 3 events for 1 deck. Put back 1 deck kept only on this device. Added 1 repo to the Library: refresh it there to fetch its decks; their progress is back already.',
      ),
    ).toBeTruthy();
  });

  it('says so when the device already has everything a backup holds', async () => {
    setup({ restore: vi.fn(async () => ({ ...NOTHING, decks: 2 })) });
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Paste a backup'));
    await user.paste(PARTS.join('\n'));
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Nothing to restore: this device already has everything the backup holds.')).toBeTruthy();
  });

  it("says what's wrong with a paste that isn't a whole backup", async () => {
    setup({ restore: vi.fn(async () => Promise.reject(new BackupFormatError('Part 2 of 2 is missing: paste every part, then Restore.'))) });
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Paste a backup'));
    await user.paste(PARTS[0] ?? '');
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Part 2 of 2 is missing: paste every part, then Restore.')).toBeTruthy();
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
import { APP_REPO, deckId, entryKey, isDeckId, isLocalName, localDeckId, repoName, safeBranch, safeSegments, sameRepo, type RepoRef } from '../github';
import { localDeckUrl } from '../render/deckMedia';
import { getDeck, listDecks, listRepos, putImport, saveRepos, type LoadedDeck } from '../store';
import { exportAllProgress, importAllProgress, MAX_PROGRESS_FILE_BYTES } from './transfer';
import type { LogNote } from './types';

// One backup of what only this device knows, for reinstalling the Android app (kickoff council R2 and
// G7): every deck's progress, as Phase 2's one progress file (exportAllProgress: the bundled recipes',
// other people's repos', and a removed deck's left-behind progress included), the decks kept only on
// this device as deck text, and the Library's repos. Until sign-in (Phase 7) the app saves nothing to
// GitHub. Restoring merges the progress by union through importAllProgress, with its limits (Phase 2
// Q&A R19, R27, R28), so restoring twice adds nothing, and a deck's progress waits under its id until
// the Library fetches the deck. No native code: it leaves through the clipboard, gzipped, in base64,
// in parts of at most BACKUP_PART_CHARS characters, since Android hands a clip over in one Binder
// transaction, whose buffer is 1 MB a process, and a year of reviews is about 3.9 MB as one text (the
// Phase 2 end council's reliability 4). Phase 6.

export const BACKUP_FORMAT = 'flashcards-progress-backup';
/** A part's first line: this, the backup's time, and "k/n". */
export const BACKUP_PART_MARK = 'flashcards-backup';
/** The most characters a part holds, its first line included: about 400 KB as a clip carries text (UTF-16), under half the 1 MB buffer. */
export const BACKUP_PART_CHARS = 200_000;
/** The most bytes a pasted backup unpacks to that the app reads: the progress file's 50 MB (R19), and room for the decks kept only here. */
export const BACKUP_MAX_BYTES = 100_000_000;
export const NOT_A_BACKUP = "That isn't a Flashcards backup: paste every part that Make a backup made, as it was copied.";
/** The most parts a backup has: BACKUP_MAX_BYTES gzipped never needs more, so a larger count isn't a backup's. */
const MAX_PARTS = 10_000;

interface KeptDeck { name: string; text: string }
interface ProgressBackup { format: typeof BACKUP_FORMAT; version: 1; createdAt: string; repos: RepoRef[]; decks: KeptDeck[]; progress: string }

export interface BackupSummary {
  /** The parts to copy, in order; none when there is nothing to back up. */
  parts: string[];
  /** Reviews in its progress file. */
  reviews: number;
  /** Decks its progress file holds progress for. */
  decks: number;
}

export interface RestoreResult {
  /** Events added, and the decks the progress file held (importAllProgress). */
  added: number;
  decks: number;
  /** Decks kept only on this device, put back. */
  kept: number;
  /** Library entries added. */
  repos: number;
  /** The progress file's notes, each with its kind (importAllProgress). */
  problems: LogNote[];
  /** A sentence for each Library entry or deck the backup held that wasn't put back. */
  skipped: string[];
}

export class BackupFormatError extends Error {}

/** A stream's bytes, refused past `max`, so a paste that unzips to gigabytes is never held. */
async function bytesOf(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new BackupFormatError("This backup unpacks to over 100 MB, the most this app reads, so it isn't read.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

/** Bytes as a stream, for CompressionStream and DecompressionStream. */
function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text); // throws on a character base64 doesn't use
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** A WebView older than Chromium 80 has no CompressionStream: said, and nothing made or read. */
function needStreams(): void {
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') {
    throw new Error("This app's browser can't pack a backup: update Android System WebView, or the browser, then try again.");
  }
}

/**
 * A backup's text as parts to copy one at a time: gzipped, in base64, cut into parts of at most
 * `partChars` characters, each after a first line `flashcards-backup <id> <k>/<n>`, so they can be
 * pasted back in any order.
 */
export async function packBackup(text: string, id: string, partChars = BACKUP_PART_CHARS): Promise<string[]> {
  needStreams();
  const zipped = await bytesOf(streamOf(new TextEncoder().encode(text)).pipeThrough(new CompressionStream('gzip')), Infinity);
  const body = toBase64(zipped);
  const head = (k: number, n: number): string => `${BACKUP_PART_MARK} ${id} ${k}/${n}\n`;
  const room = partChars - head(MAX_PARTS, MAX_PARTS).length;
  const n = Math.max(1, Math.ceil(body.length / room));
  return Array.from({ length: n }, (_, i) => head(i + 1, n) + body.slice(i * room, (i + 1) * room));
}

const PART_HEAD = new RegExp(`${BACKUP_PART_MARK} (\\S+) (\\d+)/(\\d+)[^\\S\\n]*\\n`, 'g');

/**
 * The text of the backup whose parts were pasted, in any order and with any white space between or
 * inside them. A BackupFormatError says what's wrong when a part is missing, parts of two backups are
 * mixed, or the text isn't a backup at all; nothing is read then.
 */
export async function unpackBackup(pasted: string): Promise<string> {
  needStreams();
  const heads = [...pasted.matchAll(PART_HEAD)];
  const first = heads[0];
  if (first === undefined) throw new BackupFormatError(NOT_A_BACKUP);
  if (heads.some((head) => head[1] !== first[1] || head[3] !== first[3])) {
    throw new BackupFormatError('These parts come from more than one backup: paste the parts of one backup only, then Restore.');
  }
  const total = Number(first[3]);
  if (!Number.isSafeInteger(total) || total < 1 || total > MAX_PARTS) throw new BackupFormatError(NOT_A_BACKUP);
  const bodies = new Map<number, string>();
  heads.forEach((head, i) => {
    const k = Number(head[2]);
    const start = (head.index ?? 0) + head[0].length;
    const body = pasted.slice(start, heads[i + 1]?.index ?? pasted.length).replace(/\s+/g, '');
    // The same part pasted twice is one part; two texts for one part aren't a backup's.
    if (!Number.isSafeInteger(k) || k < 1 || k > total || (bodies.has(k) && bodies.get(k) !== body)) throw new BackupFormatError(NOT_A_BACKUP);
    bodies.set(k, body);
  });
  const missing = Array.from({ length: total }, (_, i) => i + 1).filter((k) => !bodies.has(k));
  if (missing.length > 0) {
    const one = missing.length === 1;
    throw new BackupFormatError(`${one ? 'Part' : 'Parts'} ${missing.join(', ')} of ${total} ${one ? 'is' : 'are'} missing: paste every part, then Restore.`);
  }
  try {
    const zipped = fromBase64(Array.from({ length: total }, (_, i) => bodies.get(i + 1) ?? '').join(''));
    const bytes = await bytesOf(streamOf(zipped).pipeThrough(new DecompressionStream('gzip')), BACKUP_MAX_BYTES);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    throw error instanceof BackupFormatError ? error : new BackupFormatError(NOT_A_BACKUP);
  }
}

/**
 * What only this device knows, as parts to copy: the progress file, the decks kept only here (each by
 * the name its `local:` id holds) and the Library's repos. No parts when there is none of the three. A
 * progress file over 50 MB is refused now, since no restore would read it (R19).
 */
export async function makeBackup(now: Date): Promise<BackupSummary> {
  const progress = await exportAllProgress();
  if (new TextEncoder().encode(progress).length > MAX_PROGRESS_FILE_BYTES) {
    throw new Error("This device's progress is over 50 MB, more than a restore reads: export each deck's progress from the Library instead.");
  }
  const decks: KeptDeck[] = (await listDecks())
    .filter((deck) => deck.id.startsWith('local:'))
    .map((deck) => ({ name: deck.id.slice('local:'.length), text: writeDeck(deck.deck) }));
  const repos = await listRepos();
  const lines = progress.split('\n');
  const counts = {
    reviews: lines.filter((line) => !line.startsWith('#deck\t') && line.split('\t')[2] === 'review').length,
    decks: lines.filter((line) => line.startsWith('#deck\t')).length,
  };
  if (progress === '' && decks.length === 0 && repos.length === 0) return { parts: [], ...counts };
  const backup: ProgressBackup = { format: BACKUP_FORMAT, version: 1, createdAt: now.toISOString(), repos, decks, progress };
  return { parts: await packBackup(JSON.stringify(backup), backup.createdAt), ...counts };
}

const isText = (value: unknown): value is string => typeof value === 'string';

const isEntry = (value: unknown): value is RepoRef => {
  const r = value as Partial<Record<keyof RepoRef, unknown>> | null;
  return typeof r === 'object' && r !== null && isText(r.owner) && isText(r.repo) && (r.branch === undefined || isText(r.branch)) && (r.folder === undefined || isText(r.folder));
};

const isKeptDeck = (value: unknown): value is KeptDeck => {
  const d = value as Partial<Record<keyof KeptDeck, unknown>> | null;
  return typeof d === 'object' && d !== null && isText(d.name) && isText(d.text);
};

/** A backup's JSON, its shape checked: anything else is a BackupFormatError, so a text that isn't one changes nothing. */
function readBackup(text: string): ProgressBackup {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BackupFormatError(NOT_A_BACKUP);
  }
  const b = value as Partial<Record<keyof ProgressBackup, unknown>> | null;
  const ok =
    typeof b === 'object' &&
    b !== null &&
    b.format === BACKUP_FORMAT &&
    b.version === 1 &&
    isText(b.progress) &&
    Array.isArray(b.repos) &&
    b.repos.every(isEntry) &&
    Array.isArray(b.decks) &&
    b.decks.every(isKeptDeck);
  if (!ok) throw new BackupFormatError(NOT_A_BACKUP);
  return b as unknown as ProgressBackup;
}

/**
 * A backup's Library entry as Add takes one: GitHub's owner and repo names (isDeckId's checks, the
 * Library's repo box's), a branch safeBranch takes, a safeSegments folder, and never this app's own
 * repo; null otherwise, so no element this build can't read goes into the record (Phase 2 Task 8a's
 * hard constraint). Only those four fields are kept.
 */
function libraryEntry(saved: RepoRef): RepoRef | null {
  const named = isDeckId(deckId({ owner: saved.owner, repo: saved.repo }, 'main', 'deck.txt'));
  const branch = saved.branch === undefined || safeBranch(saved.branch);
  const folder = saved.folder === undefined || safeSegments(saved.folder);
  if (!named || !branch || !folder || sameRepo(saved, APP_REPO)) return null;
  return { owner: saved.owner, repo: saved.repo, ...(saved.branch ? { branch: saved.branch } : {}), ...(saved.folder ? { folder: saved.folder } : {}) };
}

/**
 * Puts a pasted backup back: the Library's entries it lacks, each as Add takes it and in the spelling
 * the Library already holds its repo in (Phase 2 Task 0a's re-review, O1); the decks kept only on the
 * device, under localDeckId and a name isLocalName takes, so no refresh, prune or Remove of a repo
 * reaches them (Phase 2 Task 8a's hard constraint), a deck already here kept as it is; then the
 * progress file through importAllProgress. A text that isn't a whole backup throws BackupFormatError
 * before anything is written.
 */
export async function restoreBackup(pasted: string, now: Date): Promise<RestoreResult> {
  const backup = readBackup(await unpackBackup(pasted));
  const result: RestoreResult = { added: 0, decks: 0, kept: 0, repos: 0, problems: [], skipped: [] };
  const entries = await listRepos();
  const listed = entries.length;
  for (const saved of backup.repos) {
    const entry = libraryEntry(saved);
    if (entry === null) {
      result.skipped.push(`${repoName(saved)} isn't a Library entry this app can add, so it wasn't added.`);
      continue;
    }
    const spelled = entries.find((known) => sameRepo(known, entry));
    const ref = spelled === undefined ? entry : { ...entry, owner: spelled.owner, repo: spelled.repo };
    if (!entries.some((known) => entryKey(known) === entryKey(ref))) entries.push(ref);
  }
  result.repos = entries.length - listed;
  if (result.repos > 0) await saveRepos(entries);
  for (const { name, text } of backup.decks) {
    const shown = name.slice(0, 40);
    if (!isLocalName(name)) {
      result.skipped.push(`The deck "${shown}" has a name this app keeps no deck under, so it wasn't put back.`);
      continue;
    }
    const id = localDeckId(name);
    if (await getDeck(id)) continue;
    const parsed = parseDeck(text, name);
    if (!parsed.ok) {
      result.skipped.push(`The deck "${shown}" doesn't read as a deck, so it wasn't put back: ${parsed.errors[0]?.message ?? ''}`);
      continue;
    }
    const kept: LoadedDeck = { id, repo: null, path: name, url: localDeckUrl(id, name), sha: null, deck: parsed.deck, flagged: parsed.flagged, fetchedAt: now.toISOString() };
    // Written only over nothing, checked in the write's own transaction (putImport, as the Library's
    // paste and Import write a deck kept only here since Phase 3): one another tab kept under this
    // name since getDeck looked stays as it is, as a deck already here does.
    if ((await putImport([kept], [])) === 'kept') result.kept += 1;
  }
  if (backup.progress === '') return result;
  const imported = await importAllProgress(backup.progress);
  return { ...result, added: imported.added, decks: imported.decks, problems: imported.problems };
}
```

`src/progress/index.ts`, at the end:

```ts
export { BACKUP_FORMAT, BACKUP_MAX_BYTES, BACKUP_PART_CHARS, BACKUP_PART_MARK, BackupFormatError, NOT_A_BACKUP, makeBackup, packBackup, restoreBackup, unpackBackup } from './backup';
export type { BackupSummary, RestoreResult } from './backup';
```

`src/ui/settings/BackupSetting.tsx`:

```tsx
import { useState } from 'react';
import { BackupFormatError, type BackupSummary, type RestoreResult } from '../../progress';
import { importNote } from '../progress/words';
import { reasonOf } from '../reason';

// Back up and restore progress (kickoff council R2 and G7): what only this device knows, as a backup
// copied in parts, each small enough for one clip (the Phase 2 end council's reliability 4), so
// reinstalling the Android app loses nothing. Phase 6, Task 5.

export interface BackupSettingProps {
  backup: () => Promise<BackupSummary>;
  restore: (text: string) => Promise<RestoreResult>;
  copy: (text: string) => Promise<void>;
}

const count = (n: number, word: string): string => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

/** What a restore put back, in the words Settings' Import progress uses for the progress file's notes. */
export function describeRestore(r: RestoreResult): string {
  if (r.added === 0 && r.kept === 0 && r.repos === 0 && r.problems.length === 0 && r.skipped.length === 0) {
    return 'Nothing to restore: this device already has everything the backup holds.';
  }
  const parts = [importNote(r.added > 0 ? `Restored ${count(r.added, 'event')} for ${count(r.decks, 'deck')}.` : 'No reviews were new to this device.', r.problems)];
  if (r.kept > 0) parts.push(`Put back ${count(r.kept, 'deck')} kept only on this device.`);
  if (r.repos > 0) {
    const one = r.repos === 1;
    parts.push(`Added ${count(r.repos, 'repo')} to the Library: refresh ${one ? 'it' : 'them'} there to fetch ${one ? 'its' : 'their'} decks; their progress is back already.`);
  }
  if (r.skipped.length > 0) parts.push(...r.skipped);
  return parts.join(' ');
}

export function BackupSetting({ backup, restore, copy }: BackupSettingProps) {
  const [made, setMade] = useState<BackupSummary | null>(null);
  // The part the clipboard refused, shown to copy by hand.
  const [byHand, setByHand] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [pasted, setPasted] = useState('');

  async function makeOne(): Promise<void> {
    setMade(null);
    setByHand(null);
    try {
      const summary = await backup();
      if (summary.parts.length === 0) {
        setMessage('Nothing to back up yet: no reviews, no decks kept only on this device, and no repos in the Library.');
        return;
      }
      setMade(summary);
      setMessage(
        `A backup of ${count(summary.reviews, 'review')} from ${count(summary.decks, 'deck')}, with the decks kept only on this device and the Library's repos, in ${count(summary.parts.length, 'part')}. Copy each part in turn and keep them together, in a document or a draft email, until the app is installed again.`,
      );
    } catch (error) {
      setMessage(`Couldn't make a backup: ${reasonOf(error)}`);
    }
  }

  async function copyPart(index: number): Promise<void> {
    if (made === null) return;
    const which = `part ${index + 1} of ${made.parts.length}`;
    try {
      await copy(made.parts[index] ?? '');
      setByHand(null);
      setMessage(`Copied ${which}.`);
    } catch {
      setByHand(index);
      setMessage(`Couldn't copy ${which}: select its text below and copy it yourself.`);
    }
  }

  async function restorePasted(): Promise<void> {
    try {
      setMessage(describeRestore(await restore(pasted)));
      setPasted('');
    } catch (error) {
      setMessage(error instanceof BackupFormatError ? error.message : `Couldn't restore: ${reasonOf(error)}`);
    }
  }

  return (
    <fieldset>
      <legend>Back up progress</legend>
      <p className="note">
        Until sign-in comes, the reviews made here and the decks kept only on this device live on this device alone.
        Make a backup before reinstalling the Android app, and paste every part back after: restoring twice adds nothing.
      </p>
      <button type="button" className="btn small" onClick={() => void makeOne()}>
        Make a backup
      </button>
      {made !== null && (
        <span className="row">
          {made.parts.map((_, index) => (
            <button type="button" className="btn small" key={index} onClick={() => void copyPart(index)}>
              {`Copy part ${index + 1} of ${made.parts.length}`}
            </button>
          ))}
        </span>
      )}
      {made !== null && byHand !== null && <textarea readOnly aria-label={`Part ${byHand + 1} of ${made.parts.length}`} value={made.parts[byHand]} />}
      <label>
        Paste a backup
        <textarea value={pasted} onChange={(event) => setPasted(event.target.value)} />
      </label>
      <button type="button" className="btn small" disabled={pasted.trim() === ''} onClick={() => void restorePasted()}>
        Restore
      </button>
      <p role="status">{message}</p>
    </fieldset>
  );
}
```

`src/ui/settings/SettingsPage.tsx`: Phase 2's
`import { exportAllProgress, importAllProgress, MAX_PROGRESS_FILE_BYTES } from '../../progress';`
becomes

```tsx
import { exportAllProgress, importAllProgress, makeBackup, MAX_PROGRESS_FILE_BYTES, restoreBackup } from '../../progress';
```

after Task 4's `import { RemindersSetting } from './RemindersSetting';` add

```tsx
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

`README.md`, the Android section (Task 1's paragraph): "Until sign-in comes (Phase 7), the app saves
no review to GitHub, so every review made on the phone is there alone." becomes "Until sign-in comes
(Phase 7), the app saves no review to GitHub, so back up first: in Settings, under Back up progress,
press Make a backup, then copy each part in turn into a document or a draft email. After installing,
paste every part into Settings' Paste a backup and press Restore, then refresh the Library.
Restoring twice adds nothing."

`docs/architecture.md`, the `src/progress` block, before its comment
`// Phase 7 (moved from Phase 2): one read-merge-commit-retry path for every write that touches logs (council Y9),`:

```ts
// backup.ts, Phase 6 (kickoff council R2; the Phase 2 end council's reliability 4): what only this device knows (the
// progress file, exportAllProgress; the decks kept only here, by their local: names; the Library's repos) as one JSON
// text, gzipped, in base64, in parts of at most BACKUP_PART_CHARS (200,000) characters, one clip each; restoring checks
// each entry as Add does and each name by isLocalName, then merges the progress through importAllProgress.
export const BACKUP_FORMAT: string;                                 // 'flashcards-progress-backup': the JSON text's format field
export const BACKUP_PART_MARK: string;                              // a part's first line: this, the backup's time, "k/n"
export const BACKUP_PART_CHARS = 200_000;                           // the most characters a part holds, its first line included
export const BACKUP_MAX_BYTES = 100_000_000;                        // the most a pasted backup unpacks to that is read
export const NOT_A_BACKUP: string;                                  // the sentence a BackupFormatError carries for text that isn't a backup
export class BackupFormatError extends Error {}                     // a part missing, parts of two backups, or text that isn't one
export interface BackupSummary { parts: string[]; reviews: number; decks: number }
export interface RestoreResult { added: number; decks: number; kept: number; repos: number; problems: LogNote[]; skipped: string[] }
export function packBackup(text: string, id: string, partChars?: number): Promise<string[]>;
export function unpackBackup(pasted: string): Promise<string>;      // the parts in any order; BackupFormatError names a part missing or parts of two backups
export function makeBackup(now: Date): Promise<BackupSummary>;
export function restoreBackup(pasted: string, now: Date): Promise<RestoreResult>;
```

The spec, *Pages*: Task 4's `the time of the daily "cards due" reminder, from Phase 6)` becomes
`the time of the daily "cards due" reminder, and a backup of progress copied in parts and restored,
from Phase 6)`.

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(progress): 🤖 back up and restore progress through the clipboard, in parts

Each CI run signs the APK with a new debug key, so updating the Android app means uninstalling,
which deletes everything it keeps on the phone (kickoff council R2). Settings gains Back up
progress: Make a backup packs the progress file, the decks kept only on this device as deck text,
and the Library's repos into one text, gzipped and in base64, cut into parts of at most 200,000
characters, each copied on its own, since a year of reviews is about 3.9 MB and Android carries a
clip in a 1 MB buffer (Phase 2 end council, reliability 4). Restore takes every part pasted, in any
order, names a part missing or parts of two backups, checks each Library entry as Add does and each
deck's name by localDeckId's rule, and merges the progress through importAllProgress, so restoring
twice adds nothing and a repo deck's progress waits for the Library. A backup can't replace a deck.
The README's update steps use it.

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
    never the token, which no store holds), permissions (a clipboard write on a tap, one part a
    tap; restore reads a text box, not the clipboard), network exposure (none), failing closed (a
    text that isn't a whole backup, a part missing or parts of two backups change nothing; a paste
    that unpacks past 100 MB isn't read; the progress goes through `importAllProgress`'s limits; a
    backup can't replace a deck, and no entry this build can't read goes into the repos record),
    injection (restored deck text goes through `parseDeck` and is drawn like any deck; a deck's name
    through `isLocalName`; an entry through Add's rules), logging (none). At most one re-review.
  - **Forward:** Task 6's phone check runs Make a backup, a reinstall and Restore.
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

> **Forward (Phase 2 end):** step 3 now says what the Phase 2 start note below asked (a public repo,
> ticked "This repo's progress is mine" when it is Dan's, no sign-in), and step 4 follows Task 5's
> rewrite: Make a backup, every part copied and pasted back, and no review is "saved" before Phase 7.
> Step 4 also has Dan note how many parts the backup made, for the phase-end council's check of the
> part size on a real phone.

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
  public deck repo in the Library (sign-in comes with Phase 7), tick "This repo's progress is mine"
  if it is yours, and refresh; run a Review and a Practice, and study a recipe deck too; look at an image, a `smiles:` and a formula
  side. Then switch on airplane mode, swipe the app away, open it again: the decks are there, Review
  and Practice work, and images that showed before still show. Tell the agent what worked and what
  didn't.

- [ ] **Step 4: [Dan, on the phone] An update keeps the phone's progress (R2).** With reviews from
  Step 3 on the phone (before Phase 7 none is saved to GitHub): Settings → Back up progress → Make a
  backup, then Copy part 1 of N, paste it into a document or a draft email, and the same for each
  part. Uninstall the app, install the same APK again, then paste every part into Settings → Paste a
  backup → Restore, and refresh the Library. Review shows the same due cards as before, and restoring
  a second time says there is nothing to restore. Tell the agent how many parts there were and what
  Settings said each time.

- [ ] **Step 5: [Dan, on the phone] S46: a notification "N cards due".** With at least one deck
  reviewed: Settings → Reminders → switch on, allow notifications, set the time about three minutes
  ahead; the line under it reads "Reminders are on. Next: N cards due, …". Leave the app (home
  button) and wait. A notification "N cards due" arrives at about that time (reminders are inexact:
  a few minutes late is expected), and tapping it opens the app. Tell the agent N, the time it
  arrived, and whether N matched the Review queue's length.

- [ ] **Step 6: (agent) Record and close.** Under this task, a line
  `**Checked by Dan** (<date>): S45 <what he saw>; backup <its parts, what Settings said>; S46 <N, the time,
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

> **Forward (Phase 3, Task 0c):** step 4 no longer names the page's "Nothing is built yet" intro sentence: the trimmed page's *Module interfaces* intro is a map that `src/architecture.test.ts` holds, so nothing there needs making true.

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
  *Planned* (the Android app built), `docs/architecture.md` (every Phase 6 node solid; its *Module interfaces*
  intro, a map `src/architecture.test.ts` holds, stays true as it is), the spec's code layout and *Build and checks*.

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
| Phase 2 end council, reliability 4 (forward look, Phase 2 end step 5) | Minor | src/progress/backup.ts | open: `BACKUP_PART_CHARS` (200,000 characters, about 400 KB as a clip) rests on Android's 1 MB Binder buffer, which the council's verifier didn't confirm on a phone; Task 6's step 4 copies every part on Dan's phone, and a part that won't copy there lowers the size |
