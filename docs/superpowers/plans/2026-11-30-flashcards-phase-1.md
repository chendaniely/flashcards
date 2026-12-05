# flashcards Phase 1: Study app live Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static web app at `https://chendaniely.github.io/flashcards/` that reads and writes both deck formats, draws every kind of side, runs Practice with typed answers, keeps a Library of public deck repos for offline study, installs on phones, and teaches deck-writing through a Guide with four recipe decks and a photo-to-deck prompt; with the deck-format spec, CI and the Pages deploy.

**Architecture:** TypeScript + React + Vite, no server. Pure modules first (`src/format`, `src/render/classify`, `src/study`), then the browser ones (`src/render` with marked, KaTeX, highlight.js, DOMPurify and smiles-drawer; `src/github`, the only network code; `src/store` on IndexedDB), then the screens in `src/ui` behind hash routes. This repo's `decks/` are bundled into the build; repo decks are read through GitHub's API into IndexedDB, and their relative media the first time a card shows them; a Workbox service worker keeps the shell offline. The module names and types are `docs/architecture.md`'s, as the kickoff council left it.

**Tech Stack:** Node 24, npm; Vite 8.3.8, React 19.1.10, TypeScript 6.0.3; Vitest 5.1.0 with jsdom 31.0.1, Testing Library and fake-indexeddb 6.2.8; Playwright 1.65.1 (Chromium); ESLint 10.15.0 with typescript-eslint 8.73.0 and eslint-plugin-react-hooks 7.1.1; yaml 2.9.1, marked 18.2.1 with marked-highlight 2.2.4, DOMPurify 3.4.18, KaTeX 0.19.1, highlight.js 11.12.0, smiles-drawer 2.4.1, idb 8.0.4; vite-plugin-pwa 2.0.0 with workbox-window 7.4.1; GitHub Actions and Pages.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Phase 1 merged (c49a840, PR #1, 2026-12-01); step 9's live-URL check done; Dan's S13 phone check waits (phase Q&A).

***

## Global Constraints

Every task's requirements include these. Quoted lines are the spec's own words.

- **Hosting:** "Static hosting on GitHub Pages … Pages can't set response headers, so the Content Security Policy goes in a `<meta>` tag (D3, D6). Its sources name the app's own path (the Pages URL above, from Vite's `base`), not `'self'`, which on github.io covers every Pages site on the account. `base-uri` and `frame-src` are `'none'`. `style-src` is split, and style attributes come only from the app's own code: deck HTML is cleaned of them, and KaTeX's output goes in after the cleaning." Dan keeps the app at this address (approval question 1), so the path-scoped policy is the mitigation; `font-src` keeps `data:` for the KaTeX fonts Vite inlines.
- **Browser only:** "All computing in the browser (D6). Anything plain JavaScript can't do uses a WebAssembly build (`sql.js` for SQLite), never a server, in every phase including Android."
- **One network module:** "`src/github/` is the only module that makes requests, and with a token present it refuses any host but `api.github.com`." ESLint enforces it from Task 1 (council S20).
- **Hostile decks:** "deck text renders as cleaned Markdown (`marked`, then `DOMPurify`), never raw HTML; KaTeX runs with `trust: false`; every library is bundled at a pinned version, with no runtime CDN; the `<meta>` policy allows scripts only from the site and requests only to GitHub, while images and audio may load from any `https` address (Q&A 5)."
- **URLs:** "A URL is a full `https` address or a path relative to the deck file (Q&A 5)."
- **Media:** "one allowlist everywhere, PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg and WAV, checked by content and always stored with its type. An SVG is shown from a `data:` URL in an `<img>`, never as a `blob:` document in the app's origin. Stored media is keyed by repo, branch, path and blob sha, so one repo's deck can't fill another repo's media."
- **The token** (Phase 2, but no Phase 1 code may contradict it): "held in memory only: never in `localStorage`, `sessionStorage`, IndexedDB, a URL, a log or an error message".
- **Rate limits:** "GitHub's API limits: 60 requests an hour per device without a token, 5,000 with one."
- **Checks:** "Keys must be non-empty and unique within a deck. A key may name several sides (`#key:Hanzi,Pinyin`), joined into one key, so homographs such as 行 xíng and 行 háng are two cards … No two directions may share both a prompt side and a first revealed side. A deck that breaks either rule is flagged, with the line, but still studied in Practice."
- **The Library:** "This repo's `decks/` folder is always listed. Every file that parses as a deck is a deck; other files (a `README.md`) are skipped, and the skip is shown with its reason. From Phase 1, "Paste a deck to study on this device" takes a deck's text … checks it as it would a file, and keeps it on the device."
- **Offline:** "Refresh fetches decks only; relative media is fetched the first time a card shows it, then kept for offline use. When GitHub's hourly limit stops a refresh, the Library says when it can resume." "Media at a full URL works offline only once shown (images) or not at all (audio), and the Guide and About say so."
- **Practice:** "tick any decks; start each card from a named side, the first side or a random side (a deck without the named side starts from its first side, and the settings say so); sides in play; shuffle or deck order; one side or all per tap; Again brings a card back three cards later. Practice leaves the schedule alone and writes nothing (agent's call)." Its answers are Again and Got it, as in the spike (council G15); Review's four grades come in Phase 2.
- **Answering:** "For short text sides (one line, no media) typing can be switched on in the study settings. Tone numbers convert (`cha2` → chá); an exact answer suggests Good, a close one (a wrong tone, a one-letter slip) Hard, anything else Again; Dan can override. Audio, diagrams, steps and code stay flip-only."
- **Speech:** "`tts:` uses only voices that run on the device; some browsers' voices send the text to an online service, and those are used only if Settings' "Allow online voices" is on (off by default)".
- **Settings' defaults:** new cards a day "20 by default"; "target retention 90% by default".
- **Dependencies:** exact versions published on or before 2026-11-16 (checked with `npm view <pkg> time --json`), pinned with `--save-exact`; Node 24 (`.node-version`). No package's install script runs: every `npm install` here carries `--ignore-scripts`, CI's `npm ci` too, and the Makefile exports `npm_config_ignore_scripts` (council S8).
- **Commands:** always `make` targets (`make test`, `make test ARGS=<file>`, `make test-utc`, `make test-dst`, `make lint`, `make e2e`, `make build`, `make dev`, `make check`), never raw commands.
- **Tier 1:** "any change to `src/github/`, the sanitising in `src/render/`, and the Content Security Policy" (AGENTS.md), and here CI's publish job, `resolveUrl` (Task 9) and the service worker's config (Task 25) too (council S9).
- **No personal data in listings:** test fixtures use made-up owners (`learner`); the only real account named is the app's own repo, `chendaniely/flashcards`.

## Review Focus

Inputs the spec implies but no scenario row tests, most likely to bite first; each line's test lives in the task named.

1. **Files from Windows editors and Excel:** CRLF line endings and a byte-order mark must give the same deck. Task 5 (a CSV with both), Task 6 (a block deck with both).
2. **Code in a block value:** a fenced block holding `Name:` or `---` lines (a YAML or SQL snippet) must stay in its side. Task 6.
3. **GitHub unreachable or out of requests during Refresh:** the decks on the device stay, and the Library says what happened in a sentence, with the reset time for the hourly limit. Task 13 (the 403 and 429 mapping), Task 22 (a refresh with no network).
4. **A Cantonese voice as the only Chinese voice:** it must not read Mandarin; the app says there is no voice instead. Task 11.
5. **Dollar signs in ordinary text:** "costs $5 and $6" stays text, not a formula. Task 10.

## The kickoff council's decisions in this plan

`docs/superpowers/specs/2026-11-30-flashcards-kickoff-council.md` ("Decisions") gave Phase 1 these rows; each is built and tested in the tasks named.

| Row | What Phase 1 does | Tasks |
|---|---|---|
| G1 | `key` names one or more sides, joined with " · "; an empty or repeated key flags its card, and Practice still studies the deck | 4, 5, 6, 7, 8, 17, 19 |
| G5, G8 | Refresh reads decks only, recording each relative file's blob SHA; a card fetches its media the first time it shows it, then keeps it; a never-shown file is marked offline; the hourly limit stops a refresh partway and says when it can go on | 13, 15, 22, 25 |
| G6 | "Paste a deck" in the Library, kept on the device only | 23, 24 |
| G9 | Two directions clash only when they share a prompt and a first revealed side | 4, 7 |
| G11 | `docs/deck-format.md`'s examples state cards, key and sides, and a test parses each | 2, 7 |
| G12 | The Library lists a flagged deck's cards with the reason | 22, 23 |
| G13 | The HSK recipe and the photo prompt key on Hanzi and Pinyin; 行 xíng and 行 háng are two cards | 20, 24 |
| G15 | Practice answers Again or Got it, on keys 1 and 2 | 19 |
| R4 | A newer or older database in another tab, or storage refused: the connection yields and a banner offers a reload | 14, 18 |
| R6, Y2 | The block format's backslash escapes, an already-escaped line included; `readsBack` names the first card and side that wouldn't survive a write | 6, 8 |
| R8 | A deck that stops reading keeps its last copy, flagged as kept (Remove's question and orphaned logs are Phase 2's) | 22, 23 |
| R10 | `request()` gives up after 30 seconds | 13 |
| R15 | `make test-dst`, in `make check` and CI | 1 |
| R18 | A lazily loaded part missing after an update: a banner offers a reload | 18 |
| R19 | An empty repo reads as no decks ("No decks yet."); GitHub unreachable is a sentence; a truncated tree deletes nothing, and the Library says so | 13, 22, 23 |
| R22 | The app asks the browser to keep its storage (saving on hide is Phase 2's) | 14, 23 |
| S1, S22 | The policy's sources are the app's path; `base-uri` and `frame-src` `'none'`; `style-src` split; `data:` kept only for SVG media and KaTeX's fonts | 3 |
| S2, S24 | No `style` attribute, form, dialog, image map or SVG reference from deck HTML; every URL attribute resolved; ids and names prefixed | 10, 12 |
| S3, S5 | Media keyed by repo, branch, path and SHA, never across repos; one allowlist, by content; SVG shown as `data:` | 14, 15, 22 |
| S4 | `resolveUrl` resolves first, then keeps https only | 9 |
| S8 | No install scripts: `--ignore-scripts` everywhere, and `npm_config_ignore_scripts` in the Makefile (below) | 1 |
| S9 | Tasks 9 and 25 at Tier 1; Task 22's review runs the security checklist | 9, 22, 25 |
| S12 | KaTeX's `maxSize` | 10 |
| S13 | The page sends no referrer; media carry `referrerpolicy`, links `noopener noreferrer` | 3, 10, 13 |
| S16 | Files over 10 MB refused, decks over 2 MB skipped | 13, 22 |
| S17 | Dot segments and backslashes refused in `request()` and in the Library's repo field | 13, 23 |
| S20 | ESLint's network rule | 1 |
| Y1 | `readRows` and `deckFromRows` exported, with the spreadsheet tolerances | 5 |
| Y3 | One side-name rule in `validateDeck`, a blank deck name and a key on the tags side included | 4 |
| Y5 | `src/test/fake-github.ts`, wrapped by `e2e/fake-github.ts` | 13, 23 |

## How the listings are written

Each step gives every file in full, or an exact edit: "replace" blocks are unique in the file as it stands after the earlier tasks, and "append" blocks go at the end of the file. Every listing was run after the council, in task order, in a scratch clone of `phase-1` (each task's **Listing run at kickoff** line says what happened), and the commit messages carry the failure lines that run printed. Bugs the runs found are fixed in the listings: React re-sets `innerHTML` when the `dangerouslySetInnerHTML` object is new, and DOMPurify's SVG profile drops `role` (both Task 15); Settings could overwrite a change with its first read (Task 18); a new `#/study?deck=` address after a settings change kept the old deck ticked (Task 19); `indexedDB.open` throwing, with storage switched off, escaped idb's promise (Task 14); `readsBack` named a count before the card that differed (Task 8).

Council S8 asked for the install-script setting in a repo-root npm config file. The machine the plan was written on refuses, by a guard on secrets files, any command that names that file, so the listings carry the setting on every `npm` command and in the Makefile instead, with the same effect; whether to add the file by hand is Dan's call, and no task needs it.


***

### Task 1: CI: the app scaffold, its checks and the Pages deploy

**Tier:** 1 · **Scenarios:** S16

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./App" from "src/ui/App.test.tsx". Does the file exist?`), then `make test` (3 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (1 browser test) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `.node-version`, `package.json`, `package-lock.json` (npm writes it), `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`, `index.html`
- Create: `src/main.tsx`, `src/ui/App.tsx`, `src/test/setup.ts`
- Create: `.github/workflows/ci.yml`, `.github/dependabot.yml` (from the plan-driven-development templates)
- Modify: `Makefile` (replaced whole: the real `test`, `test-utc`, `lint`; new `test-dst`, `node_modules`, `dev`, `build`, `e2e`; no install scripts), `.gitignore` (append), `AGENTS.md` (*Commands*)
- Test: `src/ui/App.test.tsx`, `src/test/network-rule.test.ts`, `e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: nothing: the first task.
- Produces: `App(): JSX.Element` in `src/ui/App.tsx` (a heading "Flashcards" for now); the Make targets `test`, `test-utc` and `test-dst` (`TZ=America/New_York`; `ARGS=<file>` passes through to Vitest), `lint`, `dev`, `build`, `e2e` (builds with `APP_SITE=http://localhost:4173/flashcards/`, then Playwright; `ARGS` to Playwright) and `check` (`test test-utc test-dst lint leaks e2e`); `export npm_config_ignore_scripts := true` in the Makefile, so no npm install script runs through make (council S8); Vitest with jsdom and `src/test/setup.ts`; Playwright against `vite preview` at `http://localhost:4173/flashcards/`; CI jobs `tests`, `leaks`, `shellcheck`, `build`, `pages`, every `npm ci` with `--ignore-scripts`; ESLint's network rule: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` and `navigator.sendBeacon` refused outside `src/github/` and tests (council S20).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The toolchain first (no app code yet), then the first tests. `package.json` holds no scripts: the Makefile is the front door. Every `npm install` in this plan carries `--ignore-scripts`; through make, `npm_config_ignore_scripts` does the same. (Council S8 asked for this in a repo-root npm config file; on this machine the secrets guard refuses any command that names that file, so the setting lives in the Makefile and on each command instead, and a later task never needs the file.)

  Create `.node-version`:

  ```text
  24
  ```

  Create `package.json`:

  ```json
  {
    "name": "flashcards",
    "private": true,
    "version": "0.1.0",
    "type": "module",
    "description": "Flashcards with any number of sides, studied from plain-text decks in GitHub repos.",
    "license": "MIT",
    "engines": {
      "node": ">=24"
    }
  }
  ```

  Run:

  ```bash
  npm install --ignore-scripts --save-exact react@19.1.10 react-dom@19.1.10
  npm install --ignore-scripts --save-exact --save-dev vite@8.3.8 @vitejs/plugin-react@6.3.0 typescript@6.0.3 \
    @types/react@19.3.0 @types/react-dom@19.3.0 @types/node@26.6.6 vitest@5.1.0 jsdom@31.0.1 \
    @testing-library/react@16.3.3 @testing-library/dom@10.4.2 @testing-library/user-event@14.6.12 \
    eslint@10.15.0 @eslint/js@10.0.1 typescript-eslint@8.73.0 eslint-plugin-react-hooks@7.1.1 \
    globals@17.14.0 @playwright/test@1.65.1
  ```

  Every version was published on or before 2026-11-16 (`npm view <pkg> time --json`). TypeScript stays on 6.0: typescript-eslint 8.73.0 accepts `>=4.8.4 <6.1.0`. With install scripts off, the build and the browser tests still work: the kickoff run installed every package this way.

  Create `tsconfig.json`:

  ```json
  {
    "compilerOptions": {
      "target": "ES2022",
      "lib": ["ES2023", "DOM", "DOM.Iterable"],
      "module": "ESNext",
      "moduleResolution": "bundler",
      "jsx": "react-jsx",
      "types": ["vite/client", "node"],
      "strict": true,
      "noUnusedLocals": true,
      "noUnusedParameters": true,
      "noFallthroughCasesInSwitch": true,
      "verbatimModuleSyntax": true,
      "isolatedModules": true,
      "resolveJsonModule": true,
      "skipLibCheck": true,
      "noEmit": true
    },
    "include": ["src", "e2e", "vite.config.ts", "playwright.config.ts"]
  }
  ```

  Create `vite.config.ts`:

  ```ts
  // Vite builds the static site for GitHub Pages; Vitest reads its `test` block. `base` is the
  // Pages path, so every built URL starts with /flashcards/.
  import react from '@vitejs/plugin-react';
  import { defineConfig } from 'vitest/config';

  export default defineConfig({
    base: '/flashcards/',
    plugins: [react()],
    test: {
      environment: 'jsdom',
      setupFiles: ['src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      unstubGlobals: true,
      restoreMocks: true,
    },
  });
  ```

  Create `eslint.config.js`:

  ```js
  // ESLint's flat config: the recommended JavaScript and TypeScript rules, React's hook rules, and
  // the network rule: only src/github/ may make a request (AGENTS.md; council S20).
  import js from '@eslint/js';
  import { defineConfig, globalIgnores } from 'eslint/config';
  import reactHooks from 'eslint-plugin-react-hooks';
  import globals from 'globals';
  import tseslint from 'typescript-eslint';

  const NETWORK = 'Only src/github/ makes network requests (AGENTS.md).';

  export default defineConfig([
    globalIgnores(['dist', 'node_modules', 'playwright-report', 'test-results', 'dev-dist']),
    js.configs.recommended,
    tseslint.configs.recommended,
    reactHooks.configs.flat.recommended,
    {
      files: ['**/*.{ts,tsx,js}'],
      languageOptions: { globals: { ...globals.browser, ...globals.node } },
    },
    {
      files: ['src/**/*.{ts,tsx}'],
      ignores: ['src/github/**', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
      rules: {
        'no-restricted-globals': ['error', ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({ name, message: NETWORK }))],
        'no-restricted-properties': [
          'error',
          ...['window', 'globalThis', 'self'].map((object) => ({ object, property: 'fetch', message: NETWORK })),
          { object: 'navigator', property: 'sendBeacon', message: NETWORK },
        ],
      },
    },
  ]);
  ```

  Create `playwright.config.ts`:

  ```ts
  // Browser tests run against the built site, served by `vite preview` at the Pages path. `make e2e`
  // builds first, so the tests always see what CI deploys.
  import { defineConfig, devices } from '@playwright/test';

  const baseURL = 'http://localhost:4173/flashcards/';

  export default defineConfig({
    testDir: 'e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? 'line' : 'list',
    use: { baseURL, trace: 'retain-on-failure' },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: {
      command: 'npx vite preview --port 4173 --strictPort',
      url: baseURL,
      reuseExistingServer: !process.env.CI,
    },
  });
  ```

  Create `src/test/setup.ts`:

  ```ts
  // Runs before every test file: React Testing Library unmounts what a test rendered.
  import { cleanup } from '@testing-library/react';
  import { afterEach } from 'vitest';

  afterEach(() => {
    cleanup();
  });
  ```

  Replace `Makefile` with:

  ```makefile
  # flashcards: the front door for every command, for agents and people alike. `make help` lists
  # the targets. Made from plan-driven-development's template, kept to GNU make 3.81 features so it
  # runs on macOS as well as Linux. There is no docs target: the docs are read on GitHub (AGENTS.md,
  # Docs and security). A command anyone will run more than once becomes a target here.
  # ARGS passes through to Vitest or Playwright: `make test ARGS=src/format/table.test.ts`.

  SHELL := /bin/bash
  LEAKCHECK := uv run --quiet --script scripts/leakcheck.py
  # No npm package runs an install script through make (council S8): a compromised dependency could
  # otherwise read the secrets a shell exports. Nothing this project uses needs one.
  export npm_config_ignore_scripts := true
  .DEFAULT_GOAL := help
  .PHONY: help hooks check test test-utc test-dst lint leaks dev build e2e

  help: ## List the targets
  	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-10s %s\n", $$1, $$2}'

  hooks: ## Turn this clone's leak and commit-message hooks on, after checking their tools and the denylist
  	@command -v gitleaks >/dev/null || { echo "install gitleaks 8.19 or later first"; exit 1; }
  	@gitleaks git --help >/dev/null 2>&1 || { echo "this gitleaks has no 'git' command: the hooks need 8.19 or later"; exit 1; }
  	@command -v uv >/dev/null || { echo "install uv first"; exit 1; }
  	@$(LEAKCHECK) --message /dev/null || { echo "the denylist is missing or invalid: stop and tell Dan"; exit 1; }
  	@for hook in pre-commit commit-msg pre-push pre-merge-commit; do \
  	  [ -x ".githooks/$$hook" ] || { echo ".githooks/$$hook is missing or not executable: copy the hooks in first"; exit 1; }; \
  	done
  	git config core.hooksPath .githooks
  	@echo "hooks on for this clone"

  check: test test-utc test-dst lint leaks e2e ## Everything a task runs before review: the suite, again under TZ=UTC and a daylight-saving zone, lint, the leak scan, a build and the browser tests

  # npm ci again whenever the lockfile is newer than the installed packages.
  node_modules: package-lock.json
  	npm ci
  	@touch node_modules

  test: node_modules ## Run the unit tests (Vitest); ARGS=<file> runs one file
  	npx vitest run $(ARGS)

  test-utc: node_modules ## Run the unit tests again under TZ=UTC, as CI does
  	TZ=UTC npx vitest run $(ARGS)

  test-dst: node_modules ## Run the unit tests again in a zone with daylight saving (America/New_York), as CI does
  	TZ=America/New_York npx vitest run $(ARGS)

  lint: node_modules ## Type-check (tsc --noEmit), then ESLint
  	npx tsc --noEmit
  	npx eslint .

  dev: node_modules ## Serve the app with live reload at http://localhost:5173/flashcards/
  	npx vite

  build: node_modules ## Build the static site into dist/, its policy naming the Pages site
  	npx vite build

  # The browser tests need a build whose Content Security Policy names the test server, not Pages.
  e2e: node_modules ## Build for the test server, then run the browser tests (Playwright, Chromium); ARGS=<file> runs one
  	APP_SITE=http://localhost:4173/flashcards/ npx vite build
  	npx playwright install chromium
  	npx playwright test $(ARGS)

  leaks: ## Scan every tracked file with the leak check and this machine's denylist
  	$(LEAKCHECK) --tracked
  ```

  Append to `.gitignore`:

  ```text
  # The app's build, its packages and the browser tests' output
  node_modules/
  dist/
  dev-dist/
  playwright-report/
  test-results/
  ```

  In `AGENTS.md`, replace:

  ```markdown
  Through the `Makefile` (`make help`): `make hooks`, `make check`, `make test`, `make test-utc`,
  `make lint`, `make leaks`, and, once Phase 1's CI task adds them, `make dev`, `make build` and
  `make e2e`. Name targets, never raw commands; a
  command anyone runs more than once becomes a target.
  ```

  with:

  ```markdown
  Through the `Makefile` (`make help`): `make hooks`, `make check`, `make test`, `make test-utc`,
  `make test-dst`, `make lint`, `make leaks`, `make dev`, `make build` and `make e2e`. Name targets,
  never raw commands; a command anyone runs more than once becomes a target. Through make, npm runs
  no package's install script (council S8).
  ```

  Create `src/ui/App.test.tsx`:

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';
  import { App } from './App';

  describe('App', () => {
    it('shows the app name as the page heading', () => {
      render(<App />);
      expect(screen.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeTruthy();
    });
  });
  ```

  Create `src/test/network-rule.test.ts`:

  ```ts
  // @vitest-environment node
  // S20: ESLint refuses network calls outside src/github/, so "one network module" is checked, not
  // only promised.
  import { ESLint } from 'eslint';
  import { describe, expect, it } from 'vitest';

  const eslint = new ESLint();

  async function ruleIds(code: string, filePath: string): Promise<string[]> {
    const [result] = await eslint.lintText(code, { filePath });
    return result.messages.map((message) => message.ruleId ?? '');
  }

  describe('the network rule', () => {
    it('refuses fetch, XMLHttpRequest, WebSocket, EventSource and sendBeacon outside src/github/', async () => {
      const code = [
        "fetch('https://example.org');",
        'new XMLHttpRequest();',
        "new WebSocket('wss://example.org');",
        "new EventSource('https://example.org');",
        "navigator.sendBeacon('https://example.org');",
        "window.fetch('https://example.org');",
        'export {};',
      ].join('\n');
      expect(await ruleIds(code, 'src/ui/sneaky.ts')).toEqual([
        'no-restricted-globals',
        'no-restricted-globals',
        'no-restricted-globals',
        'no-restricted-globals',
        'no-restricted-properties',
        'no-restricted-properties',
      ]);
    });

    it('allows them in src/github/', async () => {
      expect(await ruleIds("export const go = () => fetch('https://api.github.com');\n", 'src/github/client.ts')).toEqual([]);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test`. Expected: FAIL, `Failed to resolve import "./App"` (the network-rule test already passes: the rule is in the ESLint config above). The kickoff run printed: `Error: Failed to resolve import "./App" from "src/ui/App.test.tsx". Does the file exist?`

- [x] **Step 3: Write the code.** The page, the app, the browser smoke test, and CI. `ci.yml` is the template with the real commands: the `tests`, `leaks` and `shellcheck` jobs keep their pinned actions, and the Quarto `site` and `pages` jobs become `build` (the browser tests against a build, then on `main` the `dist/` upload) and `pages` (deploy, `main` only, after every other job; the only job with Pages permissions). The tests job drops `setup-uv` (nothing in it uses uv), adds `actions/setup-node` v7.1.0 pinned by SHA with no package cache, installs with `npm ci --ignore-scripts`, and runs the suite in UTC and in a daylight-saving zone (council R15). Task 3 makes the build job build the deployed site separately. Dependabot gains an npm entry with the same week-long cooldown.

  Create `index.html`:

  ```html
  <!doctype html>
  <html lang="en">
  <head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="description" content="Flashcards with any number of sides, studied from plain-text decks in GitHub repos.">
  <title>Flashcards</title>
  </head>
  <body>
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
  </body>
  </html>
  ```

  Create `src/main.tsx`:

  ```tsx
  import { StrictMode } from 'react';
  import { createRoot } from 'react-dom/client';
  import { App } from './ui/App';

  const root = document.getElementById('root');
  if (!root) throw new Error('index.html has no #root element');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  ```

  Create `src/ui/App.tsx`:

  ```tsx
  // The app's root. Task 1 gives it a heading only; later tasks add the pages.
  export function App() {
    return (
      <main>
        <h1>Flashcards</h1>
      </main>
    );
  }
  ```

  Create `e2e/smoke.spec.ts`:

  ```ts
  import { expect, test } from '@playwright/test';

  test('the built site loads and shows the app name', async ({ page }) => {
    await page.goto('./');
    await expect(page).toHaveTitle('Flashcards');
    await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
  });
  ```

  Create `.github/workflows/ci.yml`:

  ```yaml
  name: ci
  # Made from plan-driven-development's template. Runs on every push and PR; on main it also deploys
  # the built app to GitHub Pages (the pages job), and so does a run by hand from the Actions tab on
  # main. The docs are read on GitHub, so the template's Quarto site job is replaced by the app's
  # build job (AGENTS.md, Docs and security).
  on:
    push:
    pull_request:
    workflow_dispatch:
  permissions:
    contents: read
  # A newer push cancels a branch's older runs, except on main, where a deploy may be running; a task
  # counts as closed when any run from its closing commit onward is green (AGENTS.md, Each task's loop).
  concurrency:
    group: ci-${{ github.ref }}
    cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

  # Every job gets a time limit, so a hung step fails instead of holding a runner for six hours.
  jobs:
    tests:
      runs-on: ubuntu-24.04
      timeout-minutes: 15
      steps:
        - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          with:
            persist-credentials: false
        # No dependency cache, as with uv in the leaks job: a cache restored from another run is one
        # more thing that could change what is tested.
        - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
          with:
            node-version-file: .node-version
            package-manager-cache: false
        # No install scripts: no package's lifecycle script runs (council S8; the Makefile says the same).
        - run: npm ci --ignore-scripts
        - run: |
            make lint
            make test
            make test-utc
            make test-dst

    leaks:
      runs-on: ubuntu-24.04
      timeout-minutes: 10
      steps:
        - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          with:
            fetch-depth: 0
            persist-credentials: false
        - uses: astral-sh/setup-uv@c18668ad3cf93ea998bef934396af7bb5c839dc7 # v10.2.0
          with:
            version: "0.12.18"
            enable-cache: false
        # Three gitleaks steps, so a red one names its cause: a failed download is a network problem,
        # a failed checksum is a tampered or corrupt download, and only the scan reports leaks.
        - name: download gitleaks
          run: curl -fsSL --retry 3 --max-time 120 -o gitleaks.tar.gz "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz"
        - name: check gitleaks against its pinned checksum, then unpack it
          run: |
            echo "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb  gitleaks.tar.gz" | sha256sum -c -
            tar -xzf gitleaks.tar.gz gitleaks
        - name: gitleaks over the whole history
          run: ./gitleaks git --redact --no-banner -v --ignore-gitleaks-allow --log-opts="--all --full-history -m" --config .githooks/gitleaks.toml .
        - name: the leak check over every tracked file
          env:
            CI: "true"
          run: uv run --script scripts/leakcheck.py --tracked --ci
        # gitleaks' rules don't cover addresses, so the leak check also reads every commit's patches
        # (--cc adds a merge's conflict resolutions) and messages, not only today's tree.
        - name: the leak check over every commit's patches and messages
          env:
            CI: "true"
          run: |
            git log -p --cc --format='%H%n%B' > "$RUNNER_TEMP/history.txt"
            uv run --script scripts/leakcheck.py --message "$RUNNER_TEMP/history.txt" --ci

    shellcheck:
      runs-on: ubuntu-24.04
      timeout-minutes: 5
      steps:
        - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          with:
            persist-credentials: false
        - run: shellcheck .githooks/pre-commit .githooks/commit-msg .githooks/pre-push .githooks/pre-merge-commit

    # Builds the site and runs the browser tests against that build; on main, the same dist/ becomes
    # the artifact the pages job deploys.
    build:
      runs-on: ubuntu-24.04
      timeout-minutes: 20
      steps:
        - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
          with:
            persist-credentials: false
        - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
          with:
            node-version-file: .node-version
            package-manager-cache: false
        - run: npm ci --ignore-scripts
        - run: npx playwright install --with-deps chromium
        - run: make e2e
        - if: github.ref == 'refs/heads/main'
          uses: actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9 # v5.0.0
          with:
            path: dist

    # Publishes the app with GitHub's Pages actions ("GitHub Actions" as the Pages source), so there
    # is no gh-pages branch keeping every built version. It runs only on main and only once every
    # other job passed, so nothing reaches the public site past a failed test or leak scan, and it
    # alone gets Pages' permissions. One deploy at a time: a newer one waits.
    pages:
      if: github.ref == 'refs/heads/main'
      needs: [tests, leaks, shellcheck, build]
      runs-on: ubuntu-24.04
      timeout-minutes: 10
      permissions:
        pages: write
        id-token: write
      environment:
        name: github-pages
        url: ${{ steps.deployment.outputs.page_url }}
      concurrency:
        group: pages
        cancel-in-progress: false
      steps:
        - id: deployment
          uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1
  ```

  Create `.github/dependabot.yml`:

  ```yaml
  # Made from plan-driven-development's template: proposals for the pinned Actions and the npm
  # libraries, Fridays, a few at a time. Actions stay pinned by commit SHA; Dependabot moves a SHA pin
  # and its version comment together. The npm entry waits a week (cooldown), so nothing under a week
  # old is proposed, and package.json pins exact versions. Dependabot's PRs are Dan's to merge, into
  # main, between phases.
  version: 2
  updates:
    - package-ecosystem: github-actions
      directory: /
      schedule:
        interval: weekly
        day: friday
      open-pull-requests-limit: 3
      cooldown:
        default-days: 7
      commit-message:
        prefix: "ci(repo)"
    - package-ecosystem: npm
      directory: /
      schedule:
        interval: weekly
        day: friday
      open-pull-requests-limit: 5
      versioning-strategy: increase
      cooldown:
        default-days: 7
      commit-message:
        prefix: "build(deps)"
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests. The first `make e2e` downloads Chromium for Playwright (about 100 MB), once per machine.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  ci(repo): 🤖 scaffold the Vite + React app, its checks and the Pages deploy

  The app's toolchain: Vite 8 with React 19 and TypeScript 6, Vitest with
  jsdom and Testing Library, ESLint with typescript-eslint, React's hook
  rules and a rule keeping network calls in src/github/, Playwright against
  the built site. The Makefile's test and lint run the real commands
  (ARGS=<file> runs one file); it gains test-dst, dev, build and e2e, and
  runs no npm install script. CI copies the template: tests (in UTC and a
  daylight-saving zone), leaks and shellcheck, the Quarto site job replaced
  by a build job that runs the browser tests and, on main, uploads dist/,
  and a pages job that deploys it only after every other job passes.
  Dependabot also watches npm.

  The new test failed first: Error: Failed to resolve import "./App" from "src/ui/App.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- .node-version package.json package-lock.json tsconfig.json vite.config.ts eslint.config.js playwright.config.ts index.html src/main.tsx src/ui/App.tsx src/ui/App.test.tsx src/test/setup.ts src/test/network-rule.test.ts e2e/smoke.spec.ts .github/workflows/ci.yml .github/dependabot.yml Makefile .gitignore AGENTS.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist reads `ci.yml` line by line: every `actions/checkout` keeps `persist-credentials: false`; workflow permissions stay `contents: read`; only `pages` has `pages: write` and `id-token: write`; `pages` needs `tests`, `leaks`, `shellcheck` and `build` and runs on `main` only; the leak jobs are the template's, byte for byte (a weakened leak or publish job is a never-relaxed stop); no cache is restored from another run; every `npm ci` has `--ignore-scripts`. `actionlint` (`uv run --with actionlint-py actionlint .github/workflows/ci.yml`) passes. The network rule's test proves the rule fires. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; the spec status line set to `Phase 1 in progress on phase-1`; **Now** set to `**Now:** Task 2: Docs: the deck format spec and the README, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S16 set to "Phase 1, Task 1" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 1: CI: the app scaffold, its checks and the Pages deploy

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 1: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 1: CI red`).

> **Ledger note** (phase end step 2, from the run ledger): Task 1's close message says "actionlint run at close"; that did not happen. actionlint isn't installed, and running it through uv was refused by the permission check (not routed around). Phase-end list: run actionlint on `.github/workflows/ci.yml`, or Dan installs it. CI ran the workflow successfully on 4a77cf7.

***

### Task 2: Docs: the deck format spec and the README

**Tier:** 3 · **Scenarios:** S15

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: ENOENT: no such file or directory, open 'docs/deck-format.md'`), then `make test` (15 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (1 browser test) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the `shared-prompt.txt` example in `docs/deck-format.md` is a flagged deck (`cards=1 key=Hanzi sides=Hanzi,English,Pinyin flagged-line=2`), not a refused one (`error-line=2`), and the Checks section lists two directions that share a prompt side and a first revealed side under flagged decks, as Practice still studies it (spec S57, council ruling 2). The listing stays as planned; commit aee163d.

**Files:**
- Create: `docs/deck-format.md` (version 1 of the format: every rule, with examples)
- Modify: `README.md` (status, what Phase 1 builds, the commands; the License section stays as Dan wrote it)
- Test: `src/format/spec-examples.test.ts`

**Interfaces:**
- Consumes: Task 1's `make test`.
- Produces: `docs/deck-format.md`, the contract every later task and phase builds the formats to. It carries the council's rulings: a `key` of one or more sides joined by commas (G1), a direction known by its prompt and first revealed side (G9), the one side-name rule (Y3), backslash escapes in the block format (R6, Y2), flagged cards that Practice still studies, the spreadsheet tolerances (Y1), and media kept on first show (G5, G8). Its examples are fenced blocks whose info string names a file (```` ```text file=hsk1.txt cards=3 key=Hanzi,Pinyin sides=… ````), with `cards`, `key` and `sides` for a deck, `flagged-line=N` for a deck with a flagged card, or `error-line=N` for one the checks refuse; a fence without `file=` is not an example (Phase 2's review-log section relies on that). Task 7 adds the test that parses each one (G11).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The test reads the doc's examples and checks each says what it should give. Task 7 adds the parsing.

  Create `src/format/spec-examples.test.ts`:

  ````ts
  // S15: every example in docs/deck-format.md that names a file is a deck example, and the doc says
  // what each should give: `cards=N`, `key=…` and `sides=…` for a deck, `flagged-line=N` for a deck
  // with a flagged card, `error-line=N` for a deck the checks refuse.
  import { readFileSync } from 'node:fs';
  import { describe, expect, it } from 'vitest';

  interface Example {
    file: string;
    text: string;
    cards?: number;
    key?: string[];
    sides?: string[];
    flaggedLine?: number;
    errorLine?: number;
  }

  /** The fenced blocks whose info string names a file, e.g. ```text file=hsk1.txt cards=2 key=Hanzi */
  function examples(markdown: string): Example[] {
    const found: Example[] = [];
    const lines = markdown.split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const open = /^(`{3,}|~{3,})\S*\s+(.*\bfile=.*)$/.exec(lines[index]);
      if (!open) continue;
      const info: Record<string, string> = Object.fromEntries(open[2].split(/\s+/).map((pair) => pair.split('=')));
      const end = lines.findIndex((line, at) => at > index && line.trimEnd() === open[1]);
      found.push({
        file: info.file,
        text: lines.slice(index + 1, end).join('\n') + '\n',
        ...(info.cards !== undefined ? { cards: Number(info.cards) } : {}),
        ...(info.key !== undefined ? { key: info.key.split(',') } : {}),
        ...(info.sides !== undefined ? { sides: info.sides.split(',') } : {}),
        ...(info['flagged-line'] !== undefined ? { flaggedLine: Number(info['flagged-line']) } : {}),
        ...(info['error-line'] !== undefined ? { errorLine: Number(info['error-line']) } : {}),
      });
      index = end;
    }
    return found;
  }

  // Vitest runs from the repo's root folder (make test).
  const doc = readFileSync('docs/deck-format.md', 'utf8');
  const all = examples(doc);

  describe('S15: the examples in docs/deck-format.md', () => {
    it('states its version', () => {
      expect(doc).toMatch(/^\*\*Version 1\*\* \(2026-11-30\)/m);
    });

    it('has examples of both formats, plain spreadsheets, escapes, a flagged deck and refused ones', () => {
      expect(all.map((example) => example.file)).toEqual([
        'hsk1.txt',
        'quoted.txt',
        'statistics.csv',
        'animals.tsv',
        'named-reactions.md',
        'escapes.md',
        'rosetta.md',
        'duplicate-key.txt',
        'shared-prompt.txt',
        'README.md',
      ]);
    });

    it.each(all.map((example) => [example.file, example] as const))('%s says what it should give', (_file, example) => {
      if (example.errorLine === undefined) {
        expect(example.cards).toBeDefined();
        expect(example.key).toBeDefined();
        expect(example.sides).toBeDefined();
      }
      expect(example.text.trim().length).toBeGreaterThan(0);
    });
  });
  ````

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/spec-examples.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open 'docs/deck-format.md'`. The kickoff run printed: `Error: ENOENT: no such file or directory, open 'docs/deck-format.md'`

- [x] **Step 3: Write the code.** The spec and the README. In `animals.tsv` the cells are separated by real tab characters, not spaces: keep them when copying. Task 20 links the README's License section to the decks' own license file.

  Create `docs/deck-format.md`:

  `````markdown
  # The deck format

  **Version 1** (2026-11-30). This page is the contract for deck files: what the flashcards app
  reads and writes, and what a script in R, Python or anything else should write. A later version
  only adds rules; a file that follows version 1 always reads the same way. Every example below
  that names a file is read by a test (`src/format/spec-examples.test.ts`), so the examples and the
  app can't drift apart.

  ## A deck

  A deck is one text file, UTF-8, holding cards. Every card has the same **sides** (English, Hanzi,
  Pinyin, …), any number of them. The file's extension picks the format:

  | Extension | Format | Good for |
  |---|---|---|
  | `.txt`, `.tsv`, `.csv` | the table format: one card per line | vocabulary, anything from a spreadsheet |
  | `.md` | the block format: one card per block of lines | long sides: steps, code, formulas |

  Both formats hold the same settings and the same cards, and the app converts one to the other
  without losing anything.

  ## Settings

  | Setting | Meaning | Default |
  |---|---|---|
  | `deck` | the deck's name | the file name without its extension |
  | `columns` (table) or `sides` (blocks) | the side names, in order | required |
  | `key` | the side, or sides joined by commas (`Hanzi,Pinyin`), that identify a card: its progress follows the key | the first studied side |
  | `tts` | the language `tts:` values are spoken in, as a BCP 47 tag, e.g. `zh-CN` | none |
  | `directions` | the study directions: each names a prompt side and the sides it reveals | the first studied side reveals the rest |
  | `tags` | the side that holds each card's tags, space-separated; it is never studied or shown | none |

  A **key** of several sides joins their values with ` · `, so two cards may share a Hanzi as long
  as their Pinyin differs: 行 · xíng and 行 · háng are two cards.

  A **direction** is written `Prompt>Side,Side`: `Hanzi>English,Pinyin` shows the Hanzi and reveals
  the English and the Pinyin. Review (spaced repetition) schedules each direction of a card on its
  own, and an Anki export makes one card type per direction. A direction is known by its prompt side
  and the first side it reveals: `Hanzi>Pinyin` and `Hanzi>English` are two directions, and the
  sides revealed after the first can change without losing the card's progress.

  A **side name** can't hold `:` `>` `,` `;` `|`, a tab or a line break, and can't start with `#`,
  `"` or `\`: those characters separate sides, keys, directions and columns. In a table deck it
  can't hold the deck's separator either (a space, with `#separator:Space`).

  ## Side values

  Every value is Markdown: text, lists, *emphasis*, `inline code`, fenced code blocks (highlighted
  by their language), images as `![alt](url)`, and formulas as `$…$` (inline) or `$$…$$` (display),
  drawn by KaTeX. Four kinds of value are drawn differently:

  | Value | Drawn as |
  |---|---|
  | `tts:你好` | a play button that speaks the text, in the deck's `tts` language |
  | `[sound:url]` | an audio player (Anki's own way of naming a sound) |
  | `smiles:CC(=O)O.OCC>>CC(=O)OCC.O` | a structure, or with `>>` a reaction, drawn from SMILES |
  | one to six Chinese characters and nothing else | each character on a 田字格 practice grid |

  A **URL** is a full `https://` address, or a path relative to the deck file: `media/cat.png`
  beside `animals.txt`, or `../shared/bell.mp3`. Anything that isn't `https:` once resolved
  (`http:`, `javascript:`, `data:`) is dropped.

  **Media beside the deck** (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV, checked by content)
  is fetched the first time a card shows it, then kept on the device for offline study. Media at a
  full address belongs to another site: an image works offline once it has been shown; audio doesn't
  work offline. Put sounds beside the deck to study them anywhere.

  **Values are never raw HTML.** HTML inside a value is cleaned: tags that can run code, and every
  event attribute, are removed before anything is shown.

  Leading and trailing spaces and blank lines around a value are dropped, in both formats.

  ## The table format

  One card per line, with Anki's text-import header lines (Anki 2.1.54 and later) and the app's own.

  ```text file=hsk1.txt cards=3 key=Hanzi,Pinyin sides=English,Hanzi,Pinyin,Audio,Example
  #separator:Pipe
  #html:false
  #deck:HSK 1 · first words
  #columns:English|Hanzi|Pinyin|Audio|Example
  #key:Hanzi,Pinyin
  #tts:zh-CN
  #directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio
  hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。
  OK; all right|行|xíng|tts:行|明天去，行吗？——行！
  row; line (of text)|行|háng|tts:行|这一行字很小。
  ```

  **Header lines** come first, one `#name:value` per line; blank lines among them are allowed.

  | Header | From | Meaning |
  |---|---|---|
  | `#separator:` | Anki | `Pipe`, `Tab`, `Comma`, `Semicolon`, `Colon` or `Space` (any case), or the character itself |
  | `#html:` | Anki | `true` or `false`; kept as written, values are read as Markdown either way |
  | `#deck:` | Anki | the `deck` setting |
  | `#columns:` | Anki | the side names, split by the separator |
  | `#tags column:` | Anki | the `tags` setting, as the side's column number, counting from 1 |
  | `#key:` | this app | the `key` setting |
  | `#tts:` | this app | the `tts` setting |
  | `#directions:` | this app | the directions, `;` between them |

  Any other `#name:` line (Anki's `#notetype:`, say) is reported, ignored, and left out when the app
  saves the deck. Anki's `#tags:` header, which tags every note, is one of these: in this format a
  card's tags live in its tags column.

  **Without `#separator:`** a `.csv` uses commas, a `.tsv` tabs, and a `.txt` the first of tab,
  `|`, `,` and `;` found in its `#columns:` line (or first row).

  **Cards** follow, one per line; blank lines are skipped. A line may have fewer cells than there are
  sides (the rest are empty), never more. A cell that holds the separator, a double quote or a line
  break is written in double quotes, with `""` for a quote inside, as in Anki's text import:

  ```text file=quoted.txt cards=2 key=Front sides=Front,Back
  #separator:Pipe
  #columns:Front|Back
  "either | or"|"two lines:
  first, then second"
  "say ""hi"""|greet
  ```

  **A plain spreadsheet** with no `#` lines at all is a deck too: its first row names the sides, and
  the deck is named after the file. This is what a spreadsheet saved as CSV looks like:

  ```text file=statistics.csv cards=3 key=Term sides=Term,Meaning
  Term,Meaning
  mean,"the sum, divided by the count"
  median,the middle value when sorted
  mode,the most common value
  ```

  **Tags** live in a side named by `#tags column:`, space-separated, as Anki writes them:

  ```text file=animals.tsv cards=2 key=English sides=English,Hanzi,Tags
  #separator:Tab
  #columns:English	Hanzi	Tags
  #tags column:3
  cat	猫	animals hsk2
  dog	狗	animals hsk2
  ```

  ## The block format

  YAML front matter holds the settings; then each card is `Side: value` lines, with a blank line
  between sides (so GitHub shows each side as its own paragraph), and a line of `---` after the card.

  ````markdown file=named-reactions.md cards=2 key=Name sides=Name,Conditions,Steps,Reaction
  ---
  deck: Named reactions
  sides: [Name, Conditions, Steps, Reaction]
  key: Name
  ---
  Name: Fischer esterification

  Conditions: A carboxylic acid and an alcohol, catalytic H₂SO₄, heat.

  Steps:
  1. Protonate the carbonyl oxygen.
  2. The alcohol attacks the carbonyl carbon.
  3. Water leaves, and loss of a proton gives the ester.

  Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O

  ---
  Name: SN2 substitution

  Steps:
  1. The nucleophile attacks from the side opposite the leaving group.
  2. The bond to the nucleophile forms as the bond to the leaving group breaks.

  ---
  ````

  **Front matter** keys are the settings: `deck`, `sides` (a list), `key`, `tts`, `tags`, and
  `directions`, a list of `Prompt>Side,Side` strings (one `;`-joined string also reads). Any other
  key is reported, ignored, and left out when the app saves the deck.

  **A side starts** at a line that begins with a declared side name and a colon. Its value runs until
  the next such line or the `---` that ends the card. A line that starts with any other word and a
  colon (`Note: …`) belongs to the value. A side may start on its own line (`Steps:`) with its value
  below. Sides a card leaves out are empty.

  **Inside a fenced code block** (```` ``` ```` or `~~~`) nothing starts a side or ends the card, so
  code can hold `Name:` or `---`. A block a value opens must close inside that value.

  **Outside a fenced block,** a value line that would read as a side's start or the card's end is
  written with a backslash in front: `\---` for a horizontal rule, `\Conditions: acid` for a line
  that starts with a side name and a colon. The reader takes the backslash away. A line that already
  starts with backslashes before such text gets one more (`\\Name:` reads as `\Name:`); any other
  line that starts with a backslash is read as written.

  ````markdown file=escapes.md cards=1 key=Name sides=Name,Steps
  ---
  deck: Escapes
  sides: [Name, Steps]
  ---
  Name: A side holding structure-like lines

  Steps:
  1. Mix.
  \---
  \Name: this line belongs to Steps
  \\---

  ---
  ````

  Read back, that card's Steps side has four lines: `1. Mix.`, `---`, `Name: this line belongs to
  Steps`, and `\---` (the text itself starts with a backslash, so it is written with two).

  ````markdown file=rosetta.md cards=1 key=Task sides=Task,pandas,dplyr,SQL,Tags
  ---
  deck: Data wrangling Rosetta
  sides: [Task, pandas, dplyr, SQL, Tags]
  key: Task
  tags: Tags
  directions:
    - Task>pandas,dplyr,SQL
    - pandas>Task,dplyr,SQL
  ---
  Task: Count the rows in each group

  pandas:
  ```python
  df.groupby("species").size()
  ```

  dplyr:
  ```r
  df |> count(species)
  ```

  SQL:
  ```sql
  SELECT species, COUNT(*) AS n
  FROM df
  GROUP BY species;
  ```

  Tags: grouping counting

  ---
  ````

  ## Checks

  A deck that fails one of these checks is listed with the reason and its line, and is not studied:

  - the deck has no name, or its side names are missing, empty, repeated, or break the side-name
    rule above;
  - the `key` names a side the deck doesn't have, or the tags side; the `tags` setting names a side
    the deck doesn't have;
  - a direction names a side the deck doesn't have;
  - two directions have the same prompt side and the same first revealed side (a direction's history
    is tied to that pair).

  A card whose key is empty (any of its key sides blank), or repeats another card's key, is
  **flagged**: the Library shows its line and reason, Practice still studies the deck, and Review
  leaves that card out until the key is fixed (a key of two sides often is the fix).

  ```text file=duplicate-key.txt cards=2 key=Hanzi sides=English,Hanzi flagged-line=4
  #columns:English|Hanzi
  #key:Hanzi
  tea|茶
  tea (drink)|茶
  ```

  ```text file=shared-prompt.txt error-line=2
  #columns:Hanzi|English|Pinyin
  #directions:Hanzi>English; Hanzi>English,Pinyin
  茶|tea|chá
  ```

  ````markdown file=README.md error-line=1
  # Decks

  This folder holds decks. A README isn't one: it has no front matter.
  ````

  ## How the app writes decks

  The app writes one standard layout, so writing a deck it read from its own output changes nothing.
  The first save of a hand-written deck may tidy it once: header lines in the order of the table
  above, `#html:` and `#key:` always written, the default directions left out, cells trimmed and
  quoted only where needed; front matter as `deck`, `sides`, `key` (a list when it names several
  sides), then `tts`, `tags` and `directions` when set, with the sides a card leaves empty left out,
  and value lines escaped as above. A plain spreadsheet stays plain unless a setting needs a header
  line. Before it saves, the app reads what it wrote back and refuses to save a deck that wouldn't
  read back the same, naming the card and side.

  **A spreadsheet's CSV** may use semicolons (where the comma is the decimal mark), pad `#` lines
  with separators, or hold empty rows: a `.csv` with semicolons and no commas in its first row is
  read with semicolons, trailing separators on `#` lines are dropped, and rows with no values are
  skipped.

  ## Versions

  - **1** (2026-11-30): the table and block formats, the six settings (a key of one or more
    sides), the four drawn kinds of value, and backslash escapes in the block format.
  `````

  Replace `README.md` with:

  ```markdown
  # flashcards

  Flashcards with any number of sides, studied from plain-text decks kept in GitHub repos.

  A word can carry its English, its Hanzi, its pinyin and a recording; a reaction its name,
  conditions, steps and a drawn structure. Any side can be the question, sides can be randomised, and
  decks from several repos can be mixed in one session. Decks are plain text you can diff and edit
  anywhere: a one-card-per-line table (Anki's own text format, so spreadsheets fit) or Markdown blocks
  for long sides.

  Everything runs in your browser: there is no server and no account. The app installs on Android
  and iOS and studies offline.

  **Status:** Phase 1, the study app, is being built on the `phase-1` branch. When it merges, the app
  is live at <https://chendaniely.github.io/flashcards/>.

  ## Phase 1: the study app

  - both deck formats, read and written, CSV and TSV included: [the deck format](docs/deck-format.md);
  - sides drawn by kind: Markdown, formulas (KaTeX), highlighted code, `tts:` speech, `[sound:]`
    audio, images, SMILES diagrams, and Hanzi on a 田字格 grid;
  - Practice: mix decks, start from a named, first or random side, leave sides out, type short answers
    (tone numbers become marks: `cha2` → chá);
  - a Library of public GitHub deck repos, kept on the device for offline study, and a box to paste
    a deck and study it on this device;
  - a Guide with four recipe decks (in [`decks/`](decks/)) and a photo-to-deck prompt.

  ## Planned

  - spaced repetition, with progress committed beside each deck as a plain-text review log;
  - private deck repos, through a GitHub token you paste in, held in memory only;
  - import and export: `.xlsx`, Anki plain text and Anki `.apkg`;
  - a deck editor that commits to GitHub;
  - an Android app.

  ## Working on it

  `make help` lists every command. Start with `make hooks`, which turns on this clone's leak checks,
  then:

  | Command | What it does |
  |---|---|
  | `make dev` | serve the app with live reload at <http://localhost:5173/flashcards/> |
  | `make test` | the unit tests (Vitest); `make test ARGS=src/format/table.test.ts` runs one file |
  | `make test-utc`, `make test-dst` | the unit tests again in UTC and in a zone with daylight saving, as CI runs them |
  | `make lint` | type-check, then ESLint |
  | `make e2e` | build, then the browser tests (Playwright, Chromium) |
  | `make check` | everything a change needs before review |

  Node 24 (see `.node-version`); `make` installs the npm packages on first use, with no package's
  install script run.

  ## Docs

  - [The deck format](docs/deck-format.md): how to write decks, for people and scripts.
  - [The design spec](docs/superpowers/specs/2026-11-30-flashcards-design.md): what the app does,
    and the phases that build it.
  - [Architecture](docs/architecture.md): the diagrams and module interfaces.
  - [Kickoff Q&A](docs/superpowers/specs/2026-11-30-flashcards-qa.md): every decision, in the owner's
    words.
  - [How we work](AGENTS.md): the rules every session follows.
  - [Changelog](CHANGELOG.md).

  ## License

  The code is MIT-licensed (`LICENSE`). The example decks in `decks/` are CC BY 4.0.
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  docs(format): 🤖 write the deck format spec, version 1, and update the README

  docs/deck-format.md states every rule of both deck formats with an
  example: the settings (a key of one or more sides), the value kinds and
  where media is kept, Anki's header lines and the app's, quoting,
  spreadsheets, tags, the block format's side, fence and backslash-escape
  rules, the checks and what is only flagged, and the layout the app
  writes. Each example names its file, sides, key and what it should give,
  and a test reads them; Task 7 makes it parse each one. The README says
  what Phase 1 builds and lists the Make commands.

  The new test failed first: Error: ENOENT: no such file or directory, open 'docs/deck-format.md'

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- docs/deck-format.md README.md src/format/spec-examples.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 3: a self-review under the two headings (Standards: the repo's rules; Spec: the task, its scenario rows and the spec) plus the mechanical checks; Minor findings recorded, never looped; an Important one fixed and counted. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 3: The Content Security Policy, scoped to the app's path, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S15 set to "Phase 1, Task 2" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 2: Docs: the deck format spec and the README

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 3
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 2: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 2: CI red`).

***

### Task 3: The Content Security Policy, scoped to the app's path

**Tier:** 1 · **Scenarios:** S07 (the policy half), S16

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./csp" from "src/csp.test.ts". Does the file exist?`), then `make test` (22 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/csp.ts`
- Modify: `vite.config.ts` (a build-only plugin puts the policy first in `<head>`), `tsconfig.json` (`allowImportingTsExtensions`, so the config imports `./src/csp.ts` as Vite's native config loader wants), `index.html` (`<meta name="referrer" content="no-referrer">`), `.github/workflows/ci.yml` (the deployed build)
- Test: `src/csp.test.ts`, `e2e/csp.spec.ts`

**Interfaces:**
- Consumes: Task 1's `vite.config.ts`, `make e2e` (which builds with `APP_SITE`), the CI build job.
- Produces: `PAGES_SITE = 'https://chendaniely.github.io/flashcards/'`, `contentSecurityPolicy(site: string): string` and `cspDirectives(policy: string): Map<string, string[]>` in `src/csp.ts`. The built `index.html` has the policy as the first element of a bare `<head>`, its sources scoped to `process.env.APP_SITE ?? PAGES_SITE` (Phase 6 passes `"'self'"` for its Android build). Later phases change the policy only in a Tier 1 task that also changes `src/csp.test.ts` (Phase 3 adds `blob:` to `worker-src`; Phase 4 adds `'wasm-unsafe-eval'` to `script-src`).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The policy's directives, pinned; then the built page: the meta tag first in `<head>`, scoped to the test server's path, no referrer, no violation on any page, and a request to another host refused.

  Create `src/csp.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { contentSecurityPolicy, cspDirectives, PAGES_SITE } from './csp';

  const SITE = 'https://chendaniely.github.io/flashcards/';
  const csp = cspDirectives(contentSecurityPolicy(SITE));

  describe('the Content Security Policy', () => {
    it('S1: scopes the app to its own path on the shared github.io origin, never the whole origin', () => {
      expect(PAGES_SITE).toBe(SITE);
      for (const [name, sources] of csp) expect(sources, name).not.toContain("'self'");
      expect(csp.get('default-src')).toEqual([SITE]);
    });

    it('runs scripts from the site only: no inline script, no eval', () => {
      expect(csp.get('script-src')).toEqual([SITE]);
      expect(contentSecurityPolicy(SITE)).not.toContain("'unsafe-eval'");
    });

    it('S22: style elements only from the site; inline style attributes only (for KaTeX and SMILES drawings)', () => {
      expect(csp.get('style-src-elem')).toEqual([SITE]);
      expect(csp.get('style-src-attr')).toEqual(["'unsafe-inline'"]);
      expect(csp.get('style-src')).toBeUndefined();
    });

    it('sends requests to the site and api.github.com only', () => {
      expect(csp.get('connect-src')).toEqual([SITE, 'https://api.github.com']);
    });

    it('lets images and audio load from any https address, and from the device', () => {
      expect(csp.get('img-src')).toEqual([SITE, 'https:', 'data:', 'blob:']);
      expect(csp.get('media-src')).toEqual([SITE, 'https:', 'blob:']);
      expect(csp.get('font-src')).toEqual([SITE, 'data:']);
    });

    it('S22: allows no frames, plugins, base element or form posts, and no wildcard host', () => {
      expect(csp.get('frame-src')).toEqual(["'none'"]);
      expect(csp.get('object-src')).toEqual(["'none'"]);
      expect(csp.get('base-uri')).toEqual(["'none'"]);
      expect(csp.get('form-action')).toEqual(["'none'"]);
      for (const sources of csp.values()) expect(sources).not.toContain('*');
    });

    it('builds the same policy for another site, such as the test server', () => {
      expect(cspDirectives(contentSecurityPolicy('http://localhost:4173/flashcards/')).get('script-src')).toEqual(['http://localhost:4173/flashcards/']);
    });
  });
  ```

  Create `e2e/csp.spec.ts`:

  ```ts
  // The built site carries the Content Security Policy as the first thing in <head>, scoped to the
  // app's own path, the pages load without breaking it, and the page can't send a request to another
  // host. `make e2e` builds with APP_SITE set to this test server's address.
  import { expect, test } from '@playwright/test';

  const SITE = 'http://localhost:4173/flashcards/';

  test('the policy is the first element of <head>, scoped to the app path, with no referrer sent', async ({ page }) => {
    await page.goto('./');
    const first = await page.evaluate(() => {
      const meta = document.head.firstElementChild;
      return meta ? [meta.tagName, meta.getAttribute('http-equiv'), meta.getAttribute('content')] : null;
    });
    expect(first?.[0]).toBe('META');
    expect(first?.[1]).toBe('Content-Security-Policy');
    expect(first?.[2]).toContain(`script-src ${SITE};`);
    expect(first?.[2]).toContain(`connect-src ${SITE} https://api.github.com`);
    expect(first?.[2]).not.toContain("'self'");
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  });

  test('every page loads with no policy violation', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) violations.push(message.text());
    });
    for (const route of ['#/study', '#/library', '#/guide', '#/about', '#/settings']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
    }
    expect(violations).toEqual([]);
  });

  test('a request to another host is refused by the browser', async ({ page }) => {
    await page.goto('./');
    const outcome = await page.evaluate(async () => {
      try {
        await fetch('https://example.org/');
        return 'sent';
      } catch {
        return 'refused';
      }
    });
    expect(outcome).toBe('refused');
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/csp.test.ts`. Expected: FAIL, `Failed to resolve import "./csp"`. The kickoff run printed: `Error: Failed to resolve import "./csp" from "src/csp.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** GitHub Pages serves every site of the account from one origin, so `'self'` would let any sibling site's scripts in: the policy names the app's own path instead (council S1; Dan keeps the app at this address, so this is the mitigation). The built page's sources come from `APP_SITE` (the test server, in `make e2e`) or `PAGES_SITE` (`make build`), so CI tests one build and deploys another that differs only in that string; a CI step checks the deployed one names the Pages site. `style-src-elem` allows the site's CSS only; `style-src-attr 'unsafe-inline'` is for KaTeX's and the SMILES drawing's style attributes, which deck HTML can't carry (Task 10 drops them). `font-src` keeps `data:` because Vite inlines KaTeX's small fonts, and `img-src` keeps it for SVG media (Task 15). `frame-src 'none'`, `base-uri 'none'` (council S22).

  Create `src/csp.ts`:

  ```ts
  // The Content Security Policy, set in a <meta> tag because GitHub Pages can't send headers (D3, D6).
  // GitHub Pages serves every site of an account from one origin, so the policy names the app's own
  // path rather than 'self' (council S1): scripts, styles, fonts, workers and the manifest come from
  // it only; requests go to it and api.github.com only; images and audio may load from any https
  // address (Q&A 5). Deck HTML carries no style attribute (the sanitiser drops them); KaTeX's and the
  // SMILES drawing's own style attributes are why style-src-attr allows inline. Changing this is Tier 1.

  /** The site the app is published at: the path every source is scoped to in the built page. */
  export const PAGES_SITE = 'https://chendaniely.github.io/flashcards/';

  /** The policy for a site: an https path such as PAGES_SITE, the test server's, or "'self'". */
  export function contentSecurityPolicy(site: string): string {
    return [
      `default-src ${site}`,
      `script-src ${site}`,
      `style-src-elem ${site}`,
      "style-src-attr 'unsafe-inline'",
      // data: for SVG media (shown from data: URLs, never blob: documents) and KaTeX's inlined fonts.
      `img-src ${site} https: data: blob:`,
      `media-src ${site} https: blob:`,
      `font-src ${site} data:`,
      `connect-src ${site} https://api.github.com`,
      `worker-src ${site}`,
      `manifest-src ${site}`,
      "frame-src 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
  }

  /** A policy as directive → sources, for tests and for anyone reading it. */
  export function cspDirectives(policy: string): Map<string, string[]> {
    return new Map(
      policy
        .split(';')
        .map((part) => part.trim().split(/\s+/))
        .filter((words) => words[0])
        .map(([name, ...sources]) => [name, sources]),
    );
  }
  ```

  Replace `vite.config.ts` with:

  ```ts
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
  ```

  In `tsconfig.json`, replace:

  ```json
      "skipLibCheck": true,
  ```

  with:

  ```json
      "allowImportingTsExtensions": true,
      "skipLibCheck": true,
  ```

  In `index.html`, replace:

  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  ```

  with:

  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="referrer" content="no-referrer">
  ```

  In `.github/workflows/ci.yml`, replace:

  ```yaml
        - run: make e2e
  ```

  with:

  ```yaml
        # The browser tests run on a build whose policy names the test server; the site deployed is
        # then built for the Pages address, and checked to say so.
        - run: make e2e
        - run: make build
        - name: the deployed build's policy names the Pages site
          run: grep -F "script-src https://chendaniely.github.io/flashcards/" dist/index.html
  ```

  In `.github/workflows/ci.yml`, replace:

  ```yaml
    # Builds the site and runs the browser tests against that build; on main, the same dist/ becomes
    # the artifact the pages job deploys.
  ```

  with:

  ```yaml
    # Runs the browser tests against a build, then builds the site for Pages; on main, that dist/
    # becomes the artifact the pages job deploys.
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(security): 🤖 set a Content Security Policy scoped to the app's path

  GitHub Pages can't send headers, so the policy is a <meta> tag, put first
  in <head> by a build-only Vite plugin. Every source names the app's own
  path, not 'self', because the github.io origin is shared by the account's
  other sites. Scripts and style elements come from the app only; requests
  go to it and api.github.com only; images and audio may load from any
  https address; no frames, plugins, base element or form posts. The page
  sends no referrer. make e2e builds for the test server's address; CI then
  builds the deployed site for the Pages address and checks the policy says
  so.

  The new test failed first: Error: Failed to resolve import "./csp" from "src/csp.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/csp.ts src/csp.test.ts e2e/csp.spec.ts vite.config.ts tsconfig.json index.html .github/workflows/ci.yml
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist covers the policy directive by directive: no `'self'` anywhere (S1); `script-src` and `style-src-elem` are the site only; `connect-src` the site and `https://api.github.com` only; `img-src` and `media-src` allow `https:` as Q&A 5 asks; `data:` only where something needs it (SVG media, KaTeX's inlined fonts); `frame-src`, `object-src`, `form-action` and `base-uri` are `'none'`. Known limits, for the spec's open items: a `<meta>` policy can't forbid framing, and a sibling site on the shared origin can still reach the app's storage (S1, Dan's call). Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 4: The deck model, its settings and its checks, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S07, S16 set to "Phase 1, Task 3" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 3: The Content Security Policy, scoped to the app's path

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 3: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 3: CI red`).

***

### Task 4: The deck model, its settings and its checks

**Tier:** 2 · **Scenarios:** S05 (the checks), S57, S64 (the key)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./validate" from "src/format/errors.test.ts". Does the file exist?`), then `make test` (33 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** `Issue` also carries `flag?: true` (ledger ruling after the build, S05 and S57): `validateDeck` sets it on an empty key, a repeated key and two directions that share a prompt and first revealed side, and on nothing else, so `parseDeck` routes by it; the listing's issues were unmarked. `cardKey` returns `""` when any key side is empty, as the check does. Commits c710268.

**Files:**
- Create: `src/format/types.ts`, `src/format/settings.ts`, `src/format/validate.ts`
- Test: `src/format/errors.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: the types in `src/format/types.ts`, as `docs/architecture.md` gives them (`DeckSettings.key: string[]`), plus: `Issue { line: number; message: string; card?: number; setting?: SettingName; flag?: true }` (`card` is the 0-based card index, `setting` names the setting a deck-level issue is about, `flag` marks an issue that flags the deck instead of refusing it, `line` is 0 for a deck in memory); `type SettingName = 'deck' | 'sides' | 'key' | 'directions' | 'tags'`; `ParseResult`'s ok branch carries `flagged: Issue[]`; `interface SourceLines { cards: number[]; settings: Partial<Record<SettingName, number>> }`; `type ReadResult = { ok: true; deck: Deck; warnings: Issue[]; lines: SourceLines } | { ok: false; errors: Issue[] }`.
  In `validate.ts`: `validateDeck(deck: Deck): Issue[]` (the one side-name rule, council Y3), `studySides(deck: Deck): string[]`, `cardKey(deck: Deck, card: Card): string` (the key sides' values joined with " · "; "" when all are empty). In `settings.ts`: `nameFromFile`, `extensionOf`, `normalValue(value: string): string` (trimmed, line breaks as \n), `studiedSides`, `defaultDirections`, `parseKey(input: string | string[]): string[]`, `KEY_JOINER = ' · '`, `formatDirection`, `parseDirection`, `parseDirections(input: string | string[]): { directions: Direction[] } | { bad: string }`, `sameDirections`, `hasDefaultDirections`, `separatorFromHeader`, `separatorName`, `SIDE_NAME_FORBIDDEN`, `SIDE_NAME_FORBIDDEN_START`.
  The messages are exact, and later phases assert them: `The deck has no name.`; `Side ${i} has no name.`; `The side ${side} appears twice.`; `The side name "${side}" can't hold : > , ; | or a tab or line break, or start with #, " or \.`; `The side name "${side}" holds the deck's separator.`; `The key ${k} is not a side.`; `The key ${k} is the tags side; a key must be a studied side.`; `The tags side ${tags} is not a side.`; `The direction ${label} names ${side}, which is not a side.`; `Two directions start ${prompt}>${first}; a prompt side and the first side it reveals may lead only one direction.`; `Card ${n} has an empty key (${keySides.join(', ')}).`; `Card ${n} repeats the key "${key}" of card ${m}.`

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** Decks built in memory, so the checks are tested without a parser: composite keys telling homographs apart (council G1), directions told apart by prompt and first revealed side (G9), and the one side-name rule with a blank deck name and a key that is the tags side (Y3).

  Create `src/format/errors.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import type { Deck } from './types';
  import { cardKey, studySides, validateDeck } from './validate';

  function deck(overrides: Partial<Deck['settings']> = {}, cards: Deck['cards'] = []): Deck {
    return {
      format: 'table',
      settings: {
        deck: 'HSK 1',
        sides: ['English', 'Hanzi', 'Pinyin'],
        key: ['Hanzi'],
        directions: [{ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] }],
        ...overrides,
      },
      cards,
      table: { separator: '|', html: false, headerLines: true },
    };
  }

  const card = (english: string, hanzi: string, pinyin: string) => ({
    values: { English: english, Hanzi: hanzi, Pinyin: pinyin },
    tags: [],
  });

  describe('validateDeck', () => {
    it('passes a deck with unique keys and known sides', () => {
      expect(validateDeck(deck({}, [card('hello', '你好', 'nǐ hǎo'), card('tea', '茶', 'chá')]))).toEqual([]);
    });

    it('flags an empty key, naming the card and the key side', () => {
      expect(validateDeck(deck({}, [card('hello', '你好', 'nǐ hǎo'), card('tea', '', 'chá')]))).toEqual([
        { line: 0, card: 1, message: 'Card 2 has an empty key (Hanzi).' },
      ]);
    });

    it('flags a duplicate key, naming both cards', () => {
      expect(validateDeck(deck({}, [card('tea', '茶', 'chá'), card('hello', '你好', 'nǐ hǎo'), card('tea (drink)', '茶', 'chá')]))).toEqual([
        { line: 0, card: 2, message: 'Card 3 repeats the key "茶" of card 1.' },
      ]);
    });

    it('G1: a key of two sides tells homographs apart, and joins its parts with a middle dot', () => {
      const homographs = deck({ key: ['Hanzi', 'Pinyin'] }, [card('OK', '行', 'xíng'), card('row', '行', 'háng')]);
      expect(validateDeck(homographs)).toEqual([]);
      expect(cardKey(homographs, homographs.cards[1])).toBe('行 · háng');
      const sameTwice = deck({ key: ['Hanzi', 'Pinyin'] }, [card('OK', '行', 'xíng'), card('all right', '行', 'xíng'), card('row', '行', '')]);
      expect(validateDeck(sameTwice).map((issue) => issue.message)).toEqual([
        'Card 2 repeats the key "行 · xíng" of card 1.',
        'Card 3 has an empty key (Hanzi, Pinyin).',
      ]);
    });

    it('S57: flags two directions with the same prompt and first revealed side', () => {
      const issues = validateDeck(
        deck({
          directions: [
            { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] },
            { prompt: 'Hanzi', reveal: ['English'] },
          ],
        }),
      );
      expect(issues).toEqual([
        {
          line: 0,
          setting: 'directions',
          message: 'Two directions start Hanzi>English; a prompt side and the first side it reveals may lead only one direction.',
        },
      ]);
    });

    it('G9: lets one prompt lead two directions that reveal different sides first', () => {
      expect(
        validateDeck(
          deck({
            directions: [
              { prompt: 'Hanzi', reveal: ['Pinyin'] },
              { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] },
            ],
          }),
        ),
      ).toEqual([]);
    });

    it('flags a direction naming a missing side', () => {
      expect(validateDeck(deck({ directions: [{ prompt: 'English', reveal: ['Audio'] }] }))).toEqual([
        { line: 0, setting: 'directions', message: 'The direction English>Audio names Audio, which is not a side.' },
      ]);
    });

    it('flags a key or tags side that is not a side, and a key that is the tags side', () => {
      expect(validateDeck(deck({ key: ['Word'], tags: 'Labels' })).map((issue) => issue.message)).toEqual([
        'The tags side Labels is not a side.',
        'The key Word is not a side.',
      ]);
      expect(validateDeck(deck({ sides: ['English', 'Hanzi', 'Pinyin', 'Tags'], key: ['Tags'], tags: 'Tags' })).map((issue) => issue.message)).toEqual([
        'The key Tags is the tags side; a key must be a studied side.',
      ]);
    });

    it('Y3: one side-name rule, a blank deck name, and the separator', () => {
      const issues = validateDeck(deck({ deck: ' ', sides: ['English', 'Hanzi', 'Pinyin', 'English', 'Q:A', '#tag', 'Notes [1]', 'C#', ''] }));
      expect(issues.map((issue) => issue.message)).toEqual([
        'The deck has no name.',
        'The side English appears twice.',
        'The side name "Q:A" can\'t hold : > , ; | or a tab or line break, or start with #, " or \\.',
        'The side name "#tag" can\'t hold : > , ; | or a tab or line break, or start with #, " or \\.',
        'Side 9 has no name.',
      ]);
      const spaced = { ...deck({ sides: ['English word', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English word'] }] }), table: { separator: ' ', html: false, headerLines: true } };
      expect(validateDeck(spaced).map((issue) => issue.message)).toEqual(['The side name "English word" holds the deck\'s separator.']);
    });
  });

  describe('studySides and cardKey', () => {
    it('leaves the tags side out of the studied sides', () => {
      const tagged = deck({ sides: ['English', 'Hanzi', 'Pinyin', 'Tags'], tags: 'Tags' });
      expect(studySides(tagged)).toEqual(['English', 'Hanzi', 'Pinyin']);
    });

    it("reads a card's key from the key side", () => {
      expect(cardKey(deck(), card('tea', '茶', 'chá'))).toBe('茶');
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/errors.test.ts`. Expected: FAIL, `Failed to resolve import "./validate"`. The kickoff run printed: `Error: Failed to resolve import "./validate" from "src/format/errors.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** The model, the settings helpers both formats share, and the checks. A deck-level problem carries `setting` (it will stop the deck being read); an empty or repeated key carries `card` (it only flags the card, Task 7).

  Create `src/format/types.ts`:

  ```ts
  // The deck model both formats read into and write from (docs/deck-format.md).

  export type DeckFormat = 'table' | 'blocks';

  /** One study direction: the side shown first, and the sides it reveals. */
  export interface Direction {
    prompt: string;
    reveal: string[];
  }

  export interface DeckSettings {
    /** The display name; defaults to the file name without its extension. */
    deck: string;
    /** The side names, in order (table: #columns; blocks: sides). Includes the tags side. */
    sides: string[];
    /** The sides that identify a card, joined into one key; defaults to [the first studied side]. */
    key: string[];
    /** The BCP 47 language `tts:` values are spoken in, e.g. "zh-CN". */
    tts?: string;
    /** Defaults to [{ prompt: first studied side, reveal: the other studied sides }]. */
    directions: Direction[];
    /** The side holding each card's space-separated tags; never studied or shown. */
    tags?: string;
  }

  /** A card: its value for each studied side, and its tags (the tags side lives only here). */
  export interface Card {
    values: Record<string, string>;
    tags: string[];
  }

  /** How a table deck was laid out, so writing it again keeps its separator and header style. */
  export interface TableLayout {
    /** The separator character itself: '|', '\t', ',', ';', ':' or ' '. */
    separator: string;
    /** Anki's #html header. */
    html: boolean;
    /** False for a plain spreadsheet whose first row names the sides. */
    headerLines: boolean;
  }

  export interface Deck {
    format: DeckFormat;
    settings: DeckSettings;
    cards: Card[];
    table?: TableLayout;
  }

  /** The settings a deck-level issue is about, so a parser can point at the line that holds it. */
  export type SettingName = 'deck' | 'sides' | 'key' | 'directions' | 'tags';

  /**
   * A problem found in a deck. `line` is 1-based in the file, or 0 when the deck has no file
   * (validateDeck on a deck in memory); `card` is the 0-based index of the card it is about;
   * `setting` names the setting a deck-level issue is about.
   */
  export interface Issue {
    line: number;
    message: string;
    card?: number;
    setting?: SettingName;
  }

  /**
   * A deck that fails a deck-level check is not read (ok: false). A card whose key is empty or
   * repeated is `flagged` instead: the deck is still studied in Practice, and Review leaves those
   * cards out.
   */
  export type ParseResult =
    | { ok: true; deck: Deck; warnings: Issue[]; flagged: Issue[] }
    | { ok: false; errors: Issue[] };

  /** Where things sit in the file a reader read: each card's first line, and each setting's line. */
  export interface SourceLines {
    cards: number[];
    settings: Partial<Record<SettingName, number>>;
  }

  /** What readTable and readBlocks return: the deck before validateDeck, with its source lines. */
  export type ReadResult =
    | { ok: true; deck: Deck; warnings: Issue[]; lines: SourceLines }
    | { ok: false; errors: Issue[] };
  ```

  Create `src/format/settings.ts`:

  ```ts
  // Settings shared by both formats: defaults, the directions text, separator names.
  import type { Deck, DeckSettings, Direction } from './types';

  /** The deck name a file gets when it names none: its base name without the extension. */
  export function nameFromFile(fileName: string): string {
    const base = fileName.split('/').pop() ?? fileName;
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(0, dot) : base;
  }

  /** The file's extension, lower-cased, with its dot: ".txt", ".md"; "" when it has none. */
  export function extensionOf(fileName: string): string {
    const base = fileName.split('/').pop() ?? fileName;
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(dot).toLowerCase() : '';
  }

  /** The side names that are studied: every side but the tags side. */
  export function studiedSides(settings: Pick<DeckSettings, 'sides' | 'tags'>): string[] {
    return settings.sides.filter((side) => side !== settings.tags);
  }

  /** A value as the readers give it back: trimmed, with line breaks as \n. */
  export function normalValue(value: string): string {
    return value.replace(/\r\n?/g, '\n').trim();
  }

  /** The default direction: the first studied side reveals the rest. */
  export function defaultDirections(settings: Pick<DeckSettings, 'sides' | 'tags'>): Direction[] {
    const [first, ...rest] = studiedSides(settings);
    return first === undefined ? [] : [{ prompt: first, reveal: rest }];
  }

  /** Reads a key setting: one side name, or several joined by commas ("Hanzi,Pinyin"), or a list. */
  export function parseKey(input: string | string[]): string[] {
    return (Array.isArray(input) ? input : input.split(',')).map((side) => side.trim()).filter(Boolean);
  }

  /** What joins the values of a key's sides into one key: "行 · xíng". */
  export const KEY_JOINER = ' · ';

  /** "Hanzi>English,Pinyin" for one direction. */
  export function formatDirection(direction: Direction): string {
    return `${direction.prompt}>${direction.reveal.join(',')}`;
  }

  /** Reads one "Prompt>Side,Side" direction; null when it has no ">" or no prompt. */
  export function parseDirection(text: string): Direction | null {
    const arrow = text.indexOf('>');
    if (arrow < 0) return null;
    const prompt = text.slice(0, arrow).trim();
    if (!prompt) return null;
    const reveal = text
      .slice(arrow + 1)
      .split(',')
      .map((side) => side.trim())
      .filter(Boolean);
    return { prompt, reveal };
  }

  /**
   * Reads directions written as "A>B,C; B>A" (one string) or as a list of "A>B,C" strings.
   * Returns the directions, or the first piece that isn't one.
   */
  export function parseDirections(input: string | string[]): { directions: Direction[] } | { bad: string } {
    const pieces = (Array.isArray(input) ? input : input.split(';')).map((piece) => piece.trim()).filter(Boolean);
    const directions: Direction[] = [];
    for (const piece of pieces) {
      const direction = parseDirection(piece);
      if (!direction) return { bad: piece };
      directions.push(direction);
    }
    return { directions };
  }

  export function sameDirections(a: Direction[], b: Direction[]): boolean {
    return a.map(formatDirection).join(';') === b.map(formatDirection).join(';');
  }

  /** True when the deck's directions are the default ones, so a writer may leave them out. */
  export function hasDefaultDirections(deck: Deck): boolean {
    return sameDirections(deck.settings.directions, defaultDirections(deck.settings));
  }

  /** Anki's separator names, as #separator writes them. */
  const SEPARATOR_NAMES: Record<string, string> = {
    pipe: '|',
    tab: '\t',
    comma: ',',
    semicolon: ';',
    colon: ':',
    space: ' ',
  };

  /** The separator a #separator value means: an Anki name (any case) or one literal character. */
  export function separatorFromHeader(value: string): string | null {
    const named = SEPARATOR_NAMES[value.trim().toLowerCase()];
    if (named) return named;
    if (value === '\t' || value.length === 1) return value;
    return null;
  }

  /** The Anki name the writer gives a separator character. */
  export function separatorName(separator: string): string {
    const entry = Object.entries(SEPARATOR_NAMES).find(([, char]) => char === separator);
    return entry ? entry[0][0].toUpperCase() + entry[0].slice(1) : separator;
  }

  /** Characters a side name may not hold: they separate sides, keys, directions or columns. */
  export const SIDE_NAME_FORBIDDEN = /[:>,;|\t\r\n]/;

  /** Characters a side name may not start with: a header line, a quoted cell, an escaped line. */
  export const SIDE_NAME_FORBIDDEN_START = /^[#"\\]/;
  ```

  Create `src/format/validate.ts`:

  ```ts
  // The checks every deck must pass (docs/deck-format.md, "Checks"). A deck-level problem stops the
  // deck being read; an empty or repeated key only flags its card (Practice still studies the deck).
  import { formatDirection, KEY_JOINER, SIDE_NAME_FORBIDDEN, SIDE_NAME_FORBIDDEN_START, studiedSides } from './settings';
  import type { Card, Deck, Issue } from './types';

  /** The sides that are studied: settings.sides without the tags side. */
  export function studySides(deck: Deck): string[] {
    return studiedSides(deck.settings);
  }

  /** The card's key: the values of the key's sides, joined with " · " ("" when every one is empty). */
  export function cardKey(deck: Deck, card: Card): string {
    const parts = deck.settings.key.map((side) => (card.values[side] ?? '').trim());
    return parts.every((part) => !part) ? '' : parts.join(KEY_JOINER);
  }

  /**
   * Every problem in a deck, the one side-name rule included. Deck-level issues carry `setting`;
   * card-level ones (an empty or repeated key) carry `card`, the 0-based card index. Lines are 0:
   * this sees the deck, not its file (parseDeck adds the lines).
   */
  export function validateDeck(deck: Deck): Issue[] {
    const issues: Issue[] = [];
    const { settings } = deck;
    const sides = settings.sides;
    const deckIssue = (setting: Issue['setting'], message: string) => issues.push({ line: 0, setting, message });

    if (!settings.deck.trim()) deckIssue('deck', 'The deck has no name.');
    if (sides.length === 0) deckIssue('sides', 'The deck names no sides.');
    const separator = deck.format === 'table' ? deck.table?.separator : undefined;
    const seenSides = new Set<string>();
    sides.forEach((side, index) => {
      if (!side.trim()) deckIssue('sides', `Side ${index + 1} has no name.`);
      else if (seenSides.has(side)) deckIssue('sides', `The side ${side} appears twice.`);
      else if (SIDE_NAME_FORBIDDEN.test(side) || SIDE_NAME_FORBIDDEN_START.test(side)) {
        deckIssue('sides', `The side name "${side}" can't hold : > , ; | or a tab or line break, or start with #, " or \\.`);
      } else if (separator && side.includes(separator)) {
        deckIssue('sides', `The side name "${side}" holds the deck's separator.`);
      }
      seenSides.add(side);
    });

    const studied = studiedSides(settings);
    if (settings.tags !== undefined && !sides.includes(settings.tags)) deckIssue('tags', `The tags side ${settings.tags} is not a side.`);
    if (settings.key.length === 0) deckIssue('key', 'The deck names no key side.');
    for (const side of settings.key) {
      if (side === settings.tags) deckIssue('key', `The key ${side} is the tags side; a key must be a studied side.`);
      else if (!studied.includes(side)) deckIssue('key', `The key ${side} is not a side.`);
    }

    // A direction's history is tied to its prompt and its first revealed side (council G9).
    const starts = new Set<string>();
    for (const direction of settings.directions) {
      const label = formatDirection(direction);
      for (const side of [direction.prompt, ...direction.reveal]) {
        if (!studied.includes(side)) deckIssue('directions', `The direction ${label} names ${side}, which is not a side.`);
      }
      const start = `${direction.prompt}>${direction.reveal[0] ?? ''}`;
      if (starts.has(start)) {
        deckIssue('directions', `Two directions start ${start}; a prompt side and the first side it reveals may lead only one direction.`);
      }
      starts.add(start);
    }

    const keyUsable = settings.key.length > 0 && settings.key.every((side) => studied.includes(side));
    if (keyUsable) {
      const firstCardWithKey = new Map<string, number>();
      deck.cards.forEach((card, index) => {
        const empty = settings.key.some((side) => !(card.values[side] ?? '').trim());
        if (empty) {
          issues.push({ line: 0, card: index, message: `Card ${index + 1} has an empty key (${settings.key.join(', ')}).` });
          return;
        }
        const key = cardKey(deck, card);
        const first = firstCardWithKey.get(key);
        if (first !== undefined) {
          issues.push({ line: 0, card: index, message: `Card ${index + 1} repeats the key "${key}" of card ${first + 1}.` });
        } else {
          firstCardWithKey.set(key, index);
        }
      });
    }
    return issues;
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 add the deck model, its settings and its checks

  The Deck model from docs/architecture.md: a key of one or more sides,
  joined with " · " (council G1). Issue gains a card index and a setting
  name so a parser can point at the right line, and ParseResult a list of
  flagged cards. validateDeck applies one side-name rule (Y3), checks the
  key and tags sides, and tells directions apart by prompt and first
  revealed side (G9, S57); an empty or repeated key is a card-level issue
  (S05).

  The new test failed first: Error: Failed to resolve import "./validate" from "src/format/errors.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/types.ts src/format/settings.ts src/format/validate.ts src/format/errors.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 5: Read the table format, the one table reader, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S05, S57, S64 set to "Phase 1, Task 4" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 4: The deck model, its settings and its checks

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 4: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 4: CI red`).

> **Ledger note** (phase end step 2, from the run ledger): Task 4's close message says its Forward line is "Task 22's DeckList"; the DeckList edit is in Task 23, not Task 22.

***

### Task 5: Read the table format, the one table reader

**Tier:** 2 · **Scenarios:** S01, S04, S58 (table), S64

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./table" from "src/format/table.test.ts". Does the file exist?`), then `make test` (44 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the byte-order-mark regex in `readTable` is written as an escape (`/^\uFEFF/`), not a literal U+FEFF, because ESLint's `no-irregular-whitespace` refuses the literal; same behaviour. Commit f1695c4.

**Files:**
- Create: `src/format/table.ts` (`readTable`, `readRows`, `deckFromRows`; Task 8 adds the writer)
- Test: `src/format/table.test.ts`

**Interfaces:**
- Consumes: Task 4: the types, `defaultDirections`, `extensionOf`, `nameFromFile`, `parseDirections`, `parseKey`, `separatorFromHeader`.
- Produces: `readTable(input: string, fileName: string): ReadResult`: the deck before `validateDeck`, with each card's first line and the line of each setting. A leading U+FEFF and CRLF are accepted; `table.separator` is the separator character itself; values are trimmed; the tags column fills `card.tags` and never `card.values`.
  The one table reader (council Y1), for Phase 3's spreadsheets and Anki text too: `readRows(text: string, separator: string): { cells: string[][]; lines: number[] }` (quoted cells across lines, cells trimmed, blank and all-empty rows skipped, `lines[i]` the 1-based line row i starts on; `#` has no special meaning) and `deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string): ReadResult` (header names lower-case without `#`; with no `columns`, the first non-empty row names the sides whatever other headers there are; lines are 1-based indexes into `rows`). readTable alone adds the spreadsheet tolerances: a `.csv` whose first row holds `;` and no `,` uses `;`, and `#` lines lose trailing `,`, `;` and tabs.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S01's quoted cell (a pipe, a doubled quote and a line break), S04's plain CSV (with the byte-order mark and CRLF a spreadsheet writes: Review Focus 1), a semicolon CSV with padded `#` lines and an empty row (Y1), S58's tags column, a key of two sides, and the shared reader's two halves.

  Create `src/format/table.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { deckFromRows, readRows, readTable } from './table';

  const HSK = [
    '#separator:Pipe',
    '#html:false',
    '#deck:HSK 1 · first words',
    '#key:Hanzi,Pinyin',
    '#tts:zh-CN',
    '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
    '#columns:English|Hanzi|Pinyin|Audio|Example',
    'hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。',
    '"to say ""hi"" | greet"|"打招呼"|dǎ zhāohu|tts:打招呼|"第一行',
    '第二行"',
    'tea|茶|chá|tts:茶|',
  ].join('\n');

  function read(text: string, fileName: string) {
    const result = readTable(text, fileName);
    if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
    return result;
  }

  describe('readTable', () => {
    it('S01: reads Anki headers, the app headers and every side of every card', () => {
      const { deck, lines } = read(HSK, 'hsk1.txt');
      expect(deck.format).toBe('table');
      expect(deck.settings).toEqual({
        deck: 'HSK 1 · first words',
        sides: ['English', 'Hanzi', 'Pinyin', 'Audio', 'Example'],
        key: ['Hanzi', 'Pinyin'],
        tts: 'zh-CN',
        directions: [
          { prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] },
          { prompt: 'English', reveal: ['Hanzi', 'Pinyin', 'Audio'] },
        ],
      });
      expect(deck.table).toEqual({ separator: '|', html: false, headerLines: true });
      expect(deck.cards).toHaveLength(3);
      for (const card of deck.cards) {
        expect(Object.keys(card.values)).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio', 'Example']);
      }
      expect(lines.cards).toEqual([8, 9, 11]);
    });

    it('S01: a quoted cell keeps the separator, a doubled quote and a line break', () => {
      const { deck } = read(HSK, 'hsk1.txt');
      expect(deck.cards[1].values.English).toBe('to say "hi" | greet');
      expect(deck.cards[1].values.Example).toBe('第一行\n第二行');
      expect(deck.cards[2].values.Example).toBe('');
    });

    it('S04: a CSV whose first row names the sides is a deck named after the file, keyed on the first side', () => {
      const { deck, lines } = read('\uFEFFTerm,Meaning\r\nmean,"the sum, divided by the count"\r\nmedian,the middle value\r\n', 'stats/week-1.csv');
      expect(deck.settings).toEqual({
        deck: 'week-1',
        sides: ['Term', 'Meaning'],
        key: ['Term'],
        directions: [{ prompt: 'Term', reveal: ['Meaning'] }],
      });
      expect(deck.table).toEqual({ separator: ',', html: false, headerLines: false });
      expect(deck.cards.map((card) => card.values)).toEqual([
        { Term: 'mean', Meaning: 'the sum, divided by the count' },
        { Term: 'median', Meaning: 'the middle value' },
      ]);
      expect(lines.cards).toEqual([2, 3]);
    });

    it('S04: a TSV uses tabs, and a .txt without #separator finds its separator in the first row', () => {
      expect(read('Front\tBack\ncat\tmāo\n', 'animals.tsv').deck.table?.separator).toBe('\t');
      expect(read('#columns:Front;Back\ncat;māo\n', 'animals.txt').deck.table?.separator).toBe(';');
    });

    it('S58: the tags column becomes each card\'s tags and is never a studied value', () => {
      const { deck } = read('#separator:Tab\n#columns:Front\tBack\tTags\n#tags column:3\ncat\tmāo\tanimals hsk1\n', 'animals.txt');
      expect(deck.settings.tags).toBe('Tags');
      expect(deck.settings.directions).toEqual([{ prompt: 'Front', reveal: ['Back'] }]);
      expect(deck.cards[0]).toEqual({ values: { Front: 'cat', Back: 'māo' }, tags: ['animals', 'hsk1'] });
    });

    it("Y1: reads a spreadsheet's CSV: semicolons where commas are decimals, padded # lines, empty rows", () => {
      const { deck } = read('#deck:Week 1;;;\r\n#columns:Term;Meaning;;\r\nmean;"sum; divided"\r\n;;\r\nmode;most common\r\n', 'stats.csv');
      expect(deck.settings.deck).toBe('Week 1');
      expect(deck.settings.sides).toEqual(['Term', 'Meaning']);
      expect(deck.table?.separator).toBe(';');
      expect(deck.cards.map((card) => card.values.Term)).toEqual(['mean', 'mode']);
      expect(deck.cards[0].values.Meaning).toBe('sum; divided');
    });

    it('reports a row with more cells than sides, with its line', () => {
      expect(readTable('#columns:A|B\none|two|three\n', 'x.txt')).toEqual({
        ok: false,
        errors: [{ line: 2, message: 'Line 2 has 3 cells, but there are 2 sides.' }],
      });
    });

    it('reports a quoted cell that never closes, and an unknown header as a warning', () => {
      expect(readTable('#columns:A|B\n"one|two\n', 'x.txt')).toEqual({
        ok: false,
        errors: [{ line: 2, message: 'Line 2 opens a quoted cell that never closes.' }],
      });
      const result = read('#notetype:Basic\n#columns:A|B\none|two\n', 'x.txt');
      expect(result.warnings).toEqual([
        { line: 1, message: "Line 1: #notetype isn't a header this app reads; it is left out when the deck is saved." },
      ]);
    });
  });

  describe('readRows and deckFromRows: the one table reader for spreadsheets and Anki text', () => {
    it('readRows splits quoted cells over lines, trims them, and skips blank and all-empty rows', () => {
      expect(readRows('a|"b\nc"\n\n | \n# not special|x\n', '|')).toEqual({
        cells: [
          ['a', 'b\nc'],
          ['# not special', 'x'],
        ],
        lines: [1, 5],
      });
    });

    it('deckFromRows builds a deck from header values and cells, with rows as lines', () => {
      const result = deckFromRows({ deck: 'Animals', key: 'Hanzi,Pinyin', columns: 'English|Hanzi|Pinyin' }, [['cat', '猫', 'māo'], ['', '', ''], ['dog ', ' 狗', 'gǒu']], 'animals.xlsx');
      expect(result).toMatchObject({ ok: true, lines: { cards: [1, 3] } });
      if (result.ok) {
        expect(result.deck.settings).toMatchObject({ deck: 'Animals', sides: ['English', 'Hanzi', 'Pinyin'], key: ['Hanzi', 'Pinyin'] });
        expect(result.deck.cards[1].values).toEqual({ English: 'dog', Hanzi: '狗', Pinyin: 'gǒu' });
      }
    });

    it('deckFromRows reads the first row as the side names when no columns are given, other settings or not', () => {
      const result = deckFromRows({}, [['Front', 'Back'], ['cat', 'māo']], 'sheet.xlsx');
      expect(result).toMatchObject({ ok: true, deck: { settings: { deck: 'sheet', sides: ['Front', 'Back'], key: ['Front'] } } });
      const named = deckFromRows({ deck: 'X' }, [['Hanzi', 'English'], [], ['你好', 'hello']], 'x.xlsx');
      expect(named).toMatchObject({ ok: true, deck: { settings: { deck: 'X', sides: ['Hanzi', 'English'] } }, lines: { cards: [3] } });
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/table.test.ts`. Expected: FAIL, `Failed to resolve import "./table"`. The kickoff run printed: `Error: Failed to resolve import "./table" from "src/format/table.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** A character scanner for the rows (a quoted cell may span lines), after the header lines; `buildDeck` turns header values and cells into a deck, for readTable and deckFromRows alike.

  Create `src/format/table.ts`:

  ```ts
  // The table format: one card per line, Anki's text-import headers plus the app's own
  // (docs/deck-format.md, "The table format"). One reader for every table: deck files, CSV and TSV
  // from spreadsheets, and (through readRows and deckFromRows) the rows of .xlsx and Anki text.
  import { defaultDirections, extensionOf, nameFromFile, parseDirections, parseKey, separatorFromHeader } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName } from './types';

  /** The headers this app reads; any other #name: line is reported and left out on save. */
  const KNOWN_HEADERS = new Set(['separator', 'html', 'deck', 'columns', 'tags column', 'key', 'tts', 'directions']);
  const HEADER = /^#([^:]+):(.*)$/;
  /** Excel pads a saved sheet's short rows with separators, so `#deck:HSK,,,` means `HSK`. */
  const PADDING = /[,;\t]+$/;

  /**
   * Splits text into rows of cells, honouring double-quoted cells ("" for a quote, line breaks
   * allowed). Cells are trimmed; blank lines and rows whose cells are all empty are skipped. `lines`
   * gives each row's first line, 1-based, in `text`. Lines starting with # get no special meaning.
   */
  export function readRows(text: string, separator: string): { cells: string[][]; lines: number[] } {
    const result = scanRows(text, 1, separator);
    if ('error' in result) throw new Error(result.error.message);
    return result;
  }

  function scanRows(text: string, startLine: number, separator: string): { cells: string[][]; lines: number[] } | { error: Issue } {
    const cells: string[][] = [];
    const lines: number[] = [];
    let line = startLine;
    let i = 0;
    while (i < text.length) {
      // Skip blank (or whitespace-only) lines between rows.
      const lineEnd = text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i);
      if (!text.slice(i, lineEnd).trim()) {
        line += 1;
        i = lineEnd + 1;
        continue;
      }
      const rowLine = line;
      const row: string[] = [];
      let atRowEnd = false;
      while (!atRowEnd) {
        // Leading spaces before a quote don't count.
        let j = i;
        while (text[j] === ' ' && separator !== ' ') j += 1;
        if (text[j] === '"') {
          let value = '';
          j += 1;
          for (;;) {
            if (j >= text.length) {
              return { error: { line: rowLine, message: `Line ${rowLine} opens a quoted cell that never closes.` } };
            }
            if (text[j] === '"') {
              if (text[j + 1] === '"') {
                value += '"';
                j += 2;
                continue;
              }
              j += 1;
              break;
            }
            if (text[j] === '\n') line += 1;
            value += text[j];
            j += 1;
          }
          // After the closing quote: spaces, then the separator or the end of the row.
          while (text[j] === ' ' && separator !== ' ') j += 1;
          if (j < text.length && text[j] !== separator && text[j] !== '\n') {
            return { error: { line, message: `Line ${line} has text after a quoted cell's closing quote.` } };
          }
          row.push(value.trim());
          i = j;
        } else {
          let end = i;
          while (end < text.length && text[end] !== separator && text[end] !== '\n') end += 1;
          row.push(text.slice(i, end).trim());
          i = end;
        }
        if (i >= text.length || text[i] === '\n') {
          atRowEnd = true;
          if (i < text.length) {
            line += 1;
            i += 1;
          }
        } else {
          i += 1; // past the separator
        }
      }
      if (row.some((cell) => cell)) {
        cells.push(row);
        lines.push(rowLine);
      }
    }
    return { cells, lines };
  }

  /** The first of tab, pipe, comma and semicolon a line holds; tab when it holds none. */
  function guessSeparator(line: string): string {
    return ['\t', '|', ',', ';'].find((char) => line.includes(char)) ?? '\t';
  }

  /** A spreadsheet's CSV uses commas, or semicolons where the comma is the decimal mark. */
  function csvSeparator(line: string): string {
    return line.includes(';') && !line.includes(',') ? ';' : ',';
  }

  interface Headers {
    values: Record<string, string>;
    lines: Record<string, number>;
    /** False for a plain spreadsheet: no header lines at all. */
    present: boolean;
    /** With no `columns`, whether the first row names the sides (a plain spreadsheet, deckFromRows). */
    firstRowNamesSides: boolean;
  }

  /** Builds a deck from header values and rows of cells; the shared half of every table reader. */
  function buildDeck(headers: Headers, rows: string[][], rowLines: number[], fileName: string, fallbackSeparator: string, warnings: Issue[]): ReadResult {
    const header = (name: string) => headers.values[name];
    const lineOf = (name: string) => headers.lines[name] ?? 0;
    const hasHeaders = headers.present;

    let separator = fallbackSeparator;
    if (header('separator') !== undefined) {
      const parsed = separatorFromHeader(header('separator') ?? '');
      if (!parsed) {
        const line = lineOf('separator');
        return { ok: false, errors: [{ line, message: `Line ${line}: "${header('separator')}" isn't a separator; use Pipe, Tab, Comma, Semicolon, Colon, Space or one character.` }] };
      }
      separator = parsed;
    }

    let sides: string[];
    let sidesLine: number;
    let cardRows = rows;
    let cardLines = rowLines;
    if (header('columns') !== undefined) {
      sides = (header('columns') ?? '').split(separator).map((side) => side.trim());
      sidesLine = lineOf('columns');
    } else if (headers.firstRowNamesSides && rows.length > 0) {
      sides = rows[0];
      sidesLine = rowLines[0];
      cardRows = rows.slice(1);
      cardLines = rowLines.slice(1);
    } else {
      return { ok: false, errors: [{ line: 1, message: 'No side names: add a #columns: line naming the sides, or make the first row name them.' }] };
    }
    if (sides.every((side) => !side)) return { ok: false, errors: [{ line: sidesLine, message: `Line ${sidesLine} names no sides.` }] };

    const settingLines: Partial<Record<SettingName, number>> = { sides: sidesLine };
    let tags: string | undefined;
    if (header('tags column') !== undefined) {
      const column = Number(header('tags column'));
      const line = lineOf('tags column');
      if (!Number.isInteger(column) || column < 1 || column > sides.length) {
        return { ok: false, errors: [{ line, message: `Line ${line}: #tags column:${header('tags column')} isn't one of the ${sides.length} columns.` }] };
      }
      tags = sides[column - 1];
      settingLines.tags = line;
    }

    const studied = sides.filter((side) => side !== tags);
    let key = studied.length > 0 ? [studied[0]] : [];
    if (header('key') !== undefined) {
      const parsed = parseKey(header('key') ?? '');
      if (parsed.length > 0) key = parsed;
      settingLines.key = lineOf('key');
    }

    let directions = defaultDirections({ sides, tags });
    if (header('directions') !== undefined) {
      const line = lineOf('directions');
      const parsed = parseDirections(header('directions') ?? '');
      if ('bad' in parsed) return { ok: false, errors: [{ line, message: `Line ${line}: "${parsed.bad}" isn't a direction; write Prompt>Side,Side.` }] };
      directions = parsed.directions;
      settingLines.directions = line;
    }
    if (header('deck') !== undefined) settingLines.deck = lineOf('deck');

    const cards: Card[] = [];
    for (const [index, row] of cardRows.entries()) {
      if (row.length > sides.length) {
        const line = cardLines[index];
        return { ok: false, errors: [{ line, message: `Line ${line} has ${row.length} cells, but there are ${sides.length} sides.` }] };
      }
      const values: Record<string, string> = {};
      let cardTags: string[] = [];
      sides.forEach((side, column) => {
        const cell = (row[column] ?? '').trim();
        if (side === tags) cardTags = cell.split(/\s+/).filter(Boolean);
        else values[side] = cell;
      });
      cards.push({ values, tags: cardTags });
    }
    if (cards.length === 0) warnings.push({ line: sidesLine, message: 'The deck has no cards yet.' });

    const tts = header('tts');
    const deck: Deck = {
      format: 'table',
      settings: {
        deck: header('deck') || nameFromFile(fileName),
        sides,
        key,
        ...(tts ? { tts } : {}),
        directions,
        ...(tags !== undefined ? { tags } : {}),
      },
      cards,
      table: { separator, html: header('html')?.toLowerCase() === 'true', headerLines: hasHeaders },
    };
    return { ok: true, deck, warnings, lines: { cards: cardLines, settings: settingLines } };
  }

  /**
   * Builds a deck from header values (names without #, lower-case: `separator`, `html`, `deck`,
   * `columns`, `tags column`, `key`, `tts`, `directions`) and rows of cells, as an .xlsx sheet or
   * Anki text gives them. With no `columns`, the first non-empty row names the sides, whatever other
   * headers there are. Lines in the result are 1-based indexes into `rows` (empty rows are skipped
   * but still counted).
   */
  export function deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string): ReadResult {
    const warnings: Issue[] = [];
    const values: Record<string, string> = {};
    for (const [name, value] of Object.entries(headerLines)) {
      const key = name.trim().toLowerCase();
      if (KNOWN_HEADERS.has(key)) values[key] = value.trim();
      else warnings.push({ line: 0, message: `${name} isn't a setting this app reads; it is left out when the deck is saved.` });
    }
    const trimmed = rows.map((row) => row.map((cell) => cell.trim()));
    const keptIndexes = trimmed.flatMap((row, index) => (row.some((cell) => cell) ? [index] : []));
    const present = Object.keys(headerLines).length > 0;
    const fallback = values.columns !== undefined ? guessSeparator(values.columns) : '|';
    return buildDeck(
      { values, lines: {}, present, firstRowNamesSides: true },
      keptIndexes.map((index) => trimmed[index]),
      keptIndexes.map((index) => index + 1),
      fileName,
      fallback,
      warnings,
    );
  }

  /** Reads a table deck (.txt, .tsv, .csv) into a Deck, before validateDeck. */
  export function readTable(input: string, fileName: string): ReadResult {
    const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const values: Record<string, string> = {};
    const headerLineNumbers: Record<string, number> = {};
    const warnings: Issue[] = [];

    // Header lines: #name:value lines at the top, blank lines allowed among them.
    let bodyStart = 0;
    let sawHeader = false;
    for (; bodyStart < lines.length; bodyStart += 1) {
      const raw = lines[bodyStart];
      if (!raw.trim()) continue;
      const match = HEADER.exec(raw.replace(PADDING, ''));
      if (!match) break;
      sawHeader = true;
      const name = match[1].trim().toLowerCase();
      const lineNumber = bodyStart + 1;
      if (!KNOWN_HEADERS.has(name)) {
        warnings.push({ line: lineNumber, message: `Line ${lineNumber}: #${match[1].trim()} isn't a header this app reads; it is left out when the deck is saved.` });
        continue;
      }
      values[name] = match[2].trim();
      headerLineNumbers[name] = lineNumber;
    }

    const firstLine = values.columns ?? lines.slice(bodyStart).find((line) => line.trim()) ?? '';
    const ext = extensionOf(fileName);
    const fallback = ext === '.csv' ? csvSeparator(firstLine) : ext === '.tsv' ? '\t' : guessSeparator(firstLine);
    const separator = values.separator !== undefined ? (separatorFromHeader(values.separator) ?? fallback) : fallback;

    const read = scanRows(lines.slice(bodyStart).join('\n'), bodyStart + 1, separator);
    if ('error' in read) return { ok: false, errors: [read.error] };
    return buildDeck({ values, lines: headerLineNumbers, present: sawHeader, firstRowNamesSides: !sawHeader }, read.cells, read.lines, fileName, separator, warnings);
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 read the table deck format, with one reader for every table

  readTable reads Anki's header lines (#separator, #html, #deck, #columns,
  #tags column) and the app's (#key, one or more sides; #tts; #directions),
  quoted cells that hold the separator, "" or a line break (S01), a plain
  CSV or TSV whose first row names the sides, named after the file (S04),
  and the tags column into each card's tags (S58). A spreadsheet's CSV may
  use semicolons, pad its # lines and hold empty rows. readRows and
  deckFromRows are exported so spreadsheets and Anki text use this same
  reader (council Y1).

  The new test failed first: Error: Failed to resolve import "./table" from "src/format/table.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/table.ts src/format/table.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 6: Read the block format, with its backslash escapes, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S01, S04, S58, S64 set to "Phase 1, Task 5" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 5: Read the table format, the one table reader

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 5: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 5: CI red`).

***

### Task 6: Read the block format, with its backslash escapes

**Tier:** 2 · **Scenarios:** S02, S58 (blocks)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./blocks" from "src/format/blocks.test.ts". Does the file exist?`), then `make test` (54 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/format/blocks.ts` (`readBlocks`; Task 8 adds the writer)
- Modify: `package.json`, `package-lock.json` (`yaml` 2.9.1)
- Test: `src/format/blocks.test.ts`

**Interfaces:**
- Consumes: Task 4: the types, `defaultDirections`, `nameFromFile`, `parseDirections`, `parseKey`.
- Produces: `readBlocks(input: string, fileName: string): ReadResult`. A side starts only at a declared side name and a colon, outside a fenced code block; a line of `---` outside a fence ends the card. A value line (outside a fence) that, with its leading backslashes taken away, would start a side or end the card loses exactly one backslash (council R6, Y2): `\---` reads as `---`, `\\---` as `\---`. `key` reads as one side, a comma-joined string, or a YAML list.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S02's split at declared side names only, a fenced code block holding `Name:` and `---` (Review Focus 2), the escapes, CRLF and a byte-order mark (Review Focus 1), a key of two sides, and S58's tags side.

  Create `src/format/blocks.test.ts`:

  ````ts
  import { describe, expect, it } from 'vitest';
  import { readBlocks } from './blocks';

  const REACTIONS = [
    '---',
    'deck: Named reactions',
    'sides: [Name, Conditions, Steps, Reaction]',
    'key: Name',
    '---',
    'Name: Fischer esterification',
    '',
    'Conditions: Carboxylic acid and alcohol, catalytic H₂SO₄, heat.',
    'Note: reversible; excess alcohol pushes it forward.',
    '',
    'Steps:',
    '1. Protonate the carbonyl oxygen.',
    '2. The alcohol attacks the carbonyl carbon.',
    '',
    'Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O',
    '',
    '---',
    'Name: SN2 substitution',
    '',
    'Steps:',
    '```text',
    'Name: not a side inside a code block',
    '---',
    '```',
    '',
    '---',
  ].join('\n');

  function read(text: string, fileName = 'reactions.md') {
    const result = readBlocks(text, fileName);
    if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
    return result;
  }

  describe('readBlocks', () => {
    it('S02: reads the front matter settings', () => {
      const { deck } = read(REACTIONS);
      expect(deck.format).toBe('blocks');
      expect(deck.settings).toEqual({
        deck: 'Named reactions',
        sides: ['Name', 'Conditions', 'Steps', 'Reaction'],
        key: ['Name'],
        directions: [{ prompt: 'Name', reveal: ['Conditions', 'Steps', 'Reaction'] }],
      });
    });

    it('S02: splits sides only at declared side names; a multi-line side keeps its lines', () => {
      const { deck, lines } = read(REACTIONS);
      expect(deck.cards).toHaveLength(2);
      expect(deck.cards[0].values).toEqual({
        Name: 'Fischer esterification',
        Conditions: 'Carboxylic acid and alcohol, catalytic H₂SO₄, heat.\nNote: reversible; excess alcohol pushes it forward.',
        Steps: '1. Protonate the carbonyl oxygen.\n2. The alcohol attacks the carbonyl carbon.',
        Reaction: 'smiles:CC(=O)O.OCC>>CC(=O)OCC.O',
      });
      expect(lines.cards).toEqual([6, 18]);
    });

    it('S02: a side name or --- inside a fenced code block belongs to the value', () => {
      const { deck } = read(REACTIONS);
      expect(deck.cards[1].values).toEqual({
        Name: 'SN2 substitution',
        Conditions: '',
        Steps: '```text\nName: not a side inside a code block\n---\n```',
        Reaction: '',
      });
    });

    it('S58: the tags setting names a side whose words become the card\'s tags', () => {
      const { deck } = read(['---', 'sides: [Term, Formula, Tags]', 'tags: Tags', '---', 'Term: sigmoid', '', 'Formula: $\\sigma(z) = 1/(1+e^{-z})$', '', 'Tags: ml activation', '', '---', ''].join('\n'), 'ml.md');
      expect(deck.settings.deck).toBe('ml');
      expect(deck.settings.tags).toBe('Tags');
      expect(deck.settings.key).toEqual(['Term']);
      expect(deck.settings.directions).toEqual([{ prompt: 'Term', reveal: ['Formula'] }]);
      expect(deck.cards).toEqual([{ values: { Term: 'sigmoid', Formula: '$\\sigma(z) = 1/(1+e^{-z})$' }, tags: ['ml', 'activation'] }]);
    });

    it('reads a file saved with Windows line endings and a byte-order mark the same way', () => {
      const windows = read('\uFEFF' + REACTIONS.replace(/\n/g, '\r\n'));
      expect(windows.deck).toEqual(read(REACTIONS).deck);
    });

    it('R6: a value line written with a leading backslash reads as the text after it', () => {
      const { deck } = read(['---', 'sides: [Name, Steps]', '---', 'Name: Escapes', '', 'Steps:', 'First line', '\\Name: not a side', '\\---', '\\\\Steps: one backslash kept', '\\plain', '', '---', ''].join('\n'));
      expect(deck.cards[0].values.Steps).toBe('First line\nName: not a side\n---\n\\Steps: one backslash kept\n\\plain');
    });

    it('G1: reads a key of several sides, as a list or a comma-joined string', () => {
      const list = read(['---', 'sides: [English, Hanzi, Pinyin]', 'key: [Hanzi, Pinyin]', '---', 'English: OK', '', 'Hanzi: 行', '', 'Pinyin: xíng', ''].join('\n'));
      const joined = read(['---', 'sides: [English, Hanzi, Pinyin]', 'key: Hanzi,Pinyin', '---', 'English: OK', ''].join('\n'));
      expect(list.deck.settings.key).toEqual(['Hanzi', 'Pinyin']);
      expect(joined.deck.settings.key).toEqual(['Hanzi', 'Pinyin']);
    });

    it('reads directions as a YAML list or one ;-joined string', () => {
      const list = read(['---', 'sides: [A, B]', 'directions:', '  - A>B', '  - B>A', '---', 'A: 1', '', 'B: 2', ''].join('\n'));
      const joined = read(['---', 'sides: [A, B]', 'directions: A>B; B>A', '---', 'A: 1', '', 'B: 2', ''].join('\n'));
      expect(list.deck.settings.directions).toEqual([
        { prompt: 'A', reveal: ['B'] },
        { prompt: 'B', reveal: ['A'] },
      ]);
      expect(joined.deck.settings.directions).toEqual(list.deck.settings.directions);
      expect(list.lines.settings.directions).toBe(3);
    });

    it('reports a file without front matter, and text outside any side, with the line', () => {
      expect(readBlocks('# Decks\n\nThis folder holds decks.\n', 'README.md')).toEqual({
        ok: false,
        errors: [{ line: 1, message: 'No front matter: a block deck starts with a line of ---, its settings, then another ---.' }],
      });
      expect(readBlocks('---\nsides: [A, B]\n---\nA: 1\n---\nstray text\n', 'x.md')).toEqual({
        ok: false,
        errors: [{ line: 6, message: 'Line 6 is outside any side; start a side with one of: A, B.' }],
      });
    });

    it('reports a side given twice in one card, and front matter with no sides', () => {
      expect(readBlocks('---\nsides: [A, B]\n---\nA: 1\n\nA: 2\n', 'x.md')).toEqual({
        ok: false,
        errors: [{ line: 6, message: 'Line 6: A appears twice in one card; end the card with --- first.' }],
      });
      expect(readBlocks('---\ndeck: Empty\n---\n', 'x.md')).toEqual({
        ok: false,
        errors: [{ line: 1, message: 'No side names: add sides: [Side, Side] to the front matter.' }],
      });
    });
  });
  ````

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/blocks.test.ts`. Expected: FAIL, `Failed to resolve import "./blocks"`. The kickoff run printed: `Error: Failed to resolve import "./blocks" from "src/format/blocks.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** The YAML front matter through `yaml`, then a line scanner that tracks fences and takes one backslash off an escaped line.

  Run:

  ```bash
  npm install --ignore-scripts --save-exact yaml@2.9.1
  ```

  Create `src/format/blocks.ts`:

  ```ts
  // The block format: YAML front matter, then cards of "Side: value" lines, each card ended by a
  // line of --- (docs/deck-format.md, "The block format").
  import { parse as parseYaml, YAMLParseError } from 'yaml';
  import { defaultDirections, nameFromFile, parseDirections, parseKey } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName } from './types';

  const KNOWN_SETTINGS = new Set(['deck', 'sides', 'key', 'tts', 'directions', 'tags']);
  const FENCE = /^ {0,3}(`{3,}|~{3,})/;
  const CARD_END = /^---\s*$/;

  function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** The line that starts a side: a declared side name, a colon, then a space, a tab or the line's end. */
  function sideStartPattern(sides: string[]): RegExp {
    return new RegExp(`^(${sides.filter(Boolean).map(escapeRegExp).join('|')}):(?:[ \\t]|$)`);
  }

  /**
   * A value line that would read as a side's start or a card's end, possibly already escaped: the
   * writer puts one more backslash in front, the reader takes one away (council R6, Y2).
   */
  function escapable(line: string, sideStart: RegExp): boolean {
    const bare = line.replace(/^\\+/, '');
    return sideStart.test(bare) || CARD_END.test(bare);
  }

  /** Tracks fenced code blocks line by line, as the reader does: nothing inside one is escaped. */
  function fenceAfter(line: string, fence: string | null): string | null {
    const match = FENCE.exec(line);
    if (!match) return fence;
    if (fence === null) return match[1];
    return match[1][0] === fence[0] && match[1].length >= fence.length ? null : fence;
  }

  /** Reads a block deck (.md) into a Deck, before validateDeck. */
  export function readBlocks(input: string, fileName: string): ReadResult {
    const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const fail = (line: number, message: string): ReadResult => ({ ok: false, errors: [{ line, message }] });

    if (!CARD_END.test(lines[0] ?? '')) {
      return fail(1, 'No front matter: a block deck starts with a line of ---, its settings, then another ---.');
    }
    const close = lines.findIndex((line, index) => index > 0 && CARD_END.test(line));
    if (close < 0) return fail(1, 'The front matter never ends: add a line of --- after the settings.');

    let raw: unknown;
    try {
      raw = parseYaml(lines.slice(1, close).join('\n'));
    } catch (error) {
      const line = error instanceof YAMLParseError && error.linePos ? error.linePos[0].line + 1 : 1;
      return fail(line, `Line ${line}: the front matter isn't valid YAML.`);
    }
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      return fail(1, 'The front matter must be settings, one "name: value" per line.');
    }
    const front = raw as Record<string, unknown>;
    const warnings: Issue[] = [];
    const settingLines: Partial<Record<SettingName, number>> = {};
    const lineOf = (name: string): number => {
      const index = lines.slice(1, close).findIndex((line) => line.startsWith(`${name}:`));
      return index < 0 ? 1 : index + 2;
    };
    for (const name of Object.keys(front)) {
      if (!KNOWN_SETTINGS.has(name)) {
        const line = lineOf(name);
        warnings.push({ line, message: `Line ${line}: ${name} isn't a setting this app reads; it is left out when the deck is saved.` });
      }
    }

    const asText = (value: unknown): string | undefined =>
      typeof value === 'string' || typeof value === 'number' ? String(value).trim() : undefined;

    const sidesValue = front.sides;
    const sides = Array.isArray(sidesValue) ? sidesValue.map((side) => asText(side) ?? '') : [];
    if (sides.length === 0) {
      return fail(lineOf('sides'), 'No side names: add sides: [Side, Side] to the front matter.');
    }
    settingLines.sides = lineOf('sides');

    const tags = asText(front.tags);
    if (tags !== undefined) settingLines.tags = lineOf('tags');
    const studied = sides.filter((side) => side !== tags);
    const keyInput = Array.isArray(front.key) ? front.key.map((side) => asText(side) ?? '') : asText(front.key);
    const parsedKey = keyInput === undefined ? [] : parseKey(keyInput);
    const key = parsedKey.length > 0 ? parsedKey : studied.length > 0 ? [studied[0]] : [];
    if (front.key !== undefined) settingLines.key = lineOf('key');
    if (front.deck !== undefined) settingLines.deck = lineOf('deck');

    let directions = defaultDirections({ sides, tags });
    if (front.directions !== undefined) {
      const line = lineOf('directions');
      settingLines.directions = line;
      const input = Array.isArray(front.directions) ? front.directions.map((item) => asText(item) ?? '') : asText(front.directions);
      if (input === undefined) return fail(line, `Line ${line}: directions must be a list of Prompt>Side,Side.`);
      const parsed = parseDirections(input);
      if ('bad' in parsed) return fail(line, `Line ${line}: "${parsed.bad}" isn't a direction; write Prompt>Side,Side.`);
      directions = parsed.directions;
    }

    // The cards: a side starts at "Name:" for a declared side name, outside a fenced code block.
    const sideStart = sideStartPattern(sides);
    const cards: Card[] = [];
    const cardLines: number[] = [];
    let current: { line: number; values: Map<string, string[]> } | null = null;
    let side: string | null = null;
    let fence: string | null = null;

    const finishCard = (): ReadResult | null => {
      if (current && current.values.size > 0) {
        const values: Record<string, string> = {};
        let cardTags: string[] = [];
        for (const name of sides) {
          const value = (current.values.get(name) ?? []).join('\n').trim();
          if (name === tags) cardTags = value.split(/\s+/).filter(Boolean);
          else values[name] = value;
        }
        cards.push({ values, tags: cardTags });
        cardLines.push(current.line);
      }
      current = null;
      side = null;
      return null;
    };

    for (let index = close + 1; index < lines.length; index += 1) {
      const line = lines[index];
      const lineNumber = index + 1;
      if (fence === null && CARD_END.test(line)) {
        finishCard();
        continue;
      }
      const wasInFence = fence !== null;
      if (fence === null) {
        const match = sideStart.exec(line);
        if (match) {
          current ??= { line: lineNumber, values: new Map() };
          if (current.values.has(match[1])) {
            return fail(lineNumber, `Line ${lineNumber}: ${match[1]} appears twice in one card; end the card with --- first.`);
          }
          side = match[1];
          current.values.set(side, [line.slice(match[0].length)]);
          continue;
        }
      }
      fence = fenceAfter(line, fence);
      if (side === null || current === null) {
        if (line.trim()) {
          return fail(lineNumber, `Line ${lineNumber} is outside any side; start a side with one of: ${sides.join(', ')}.`);
        }
        continue;
      }
      // An escaped line (\Steps: or \---) loses one backslash.
      current.values.get(side)?.push(!wasInFence && escapable(line, sideStart) ? line.slice(1) : line);
    }
    finishCard();
    if (cards.length === 0) warnings.push({ line: settingLines.sides ?? 1, message: 'The deck has no cards yet.' });

    const deckName = asText(front.deck);
    const tts = asText(front.tts);
    const deck: Deck = {
      format: 'blocks',
      settings: {
        deck: deckName || nameFromFile(fileName),
        sides,
        key,
        ...(tts ? { tts } : {}),
        directions,
        ...(tags !== undefined ? { tags } : {}),
      },
      cards,
    };
    return { ok: true, deck, warnings, lines: { cards: cardLines, settings: settingLines } };
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 read the block deck format, with backslash escapes

  readBlocks reads YAML front matter (deck, sides, key as one side or
  several, tts, tags, directions as a list or one ;-joined string), then
  cards of "Side: value" lines ended by ---. A side starts only at a
  declared side name and a colon, so "Note: …" stays in its value (S02), and
  nothing inside a fenced code block starts a side or ends a card. A value
  line written with a backslash before a side name or --- loses that one
  backslash (council R6, Y2). The tags side becomes each card's tags (S58).

  The new test failed first: Error: Failed to resolve import "./blocks" from "src/format/blocks.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/blocks.ts src/format/blocks.test.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 7: parseDeck: either format, checked, with lines, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S02, S58 set to "Phase 1, Task 6" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 6: Read the block format, with its backslash escapes

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 6: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 6: CI red`).

**Built differently:** an unclosed fence is refused with its line ("A code fence opened on line N never closes."), and a fence opened on a side's first line is tracked, beyond the listing; `docs/deck-format.md` already required both. Commit 54f97e9.

***

### Task 7: parseDeck: either format, checked, with lines

**Tier:** 2 · **Scenarios:** S05, S15, S57

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./deck" from "src/format/errors.test.ts". Does the file exist?`), then `make test` (70 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the new `spec-examples.test.ts` insertion is dedented two spaces to match the file; `checkRead`'s missing-line fallback is 1 through a named `lineOf` (the listing's 0 left a message with no `Line N:`), the "Task 8 adds the writer" pointer is out of `deck.ts`'s header, and `docs/deck-format.md` says a clashing-directions flag names the `directions` setting's line, as the code does. Also added: a table-format S57 test, and an `escapes.md` assertion that checks `ok` first. Fix 1a6c26b; `docs/architecture.md` now draws `src/format` solid.

**Files:**
- Create: `src/format/deck.ts` (`readDeck`, `checkRead`, `parseDeck`, `formatOf`, `DECK_EXTENSIONS`; Task 8 adds `writeDeck` and `readsBack`), `src/format/index.ts`
- Modify: `src/format/errors.test.ts`, `src/format/spec-examples.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6: `readTable`, `readBlocks`, `validateDeck`, `extensionOf`.
- Produces: `readDeck(text: string, fileName: string): ReadResult` (by extension, no checks); `checkRead(read: ReadResult): ParseResult` (an issue without `flag` is a refusal: it makes the result ok: false, with errors sorted by line; an issue with `flag` (an empty or repeated key, two directions with one start) goes into `flagged`, and the deck is still read; both prefixed `Line N: `, N from the card's first line or the setting's line, or 1); `parseDeck(text: string, fileName: string): ParseResult` = `checkRead(readDeck(…))`; `formatOf(fileName: string): DeckFormat | null`; `DECK_EXTENSIONS: Record<string, DeckFormat>`; the `src/format` barrel (`src/format/index.ts`), which later modules import from.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S05 (no side names in either format; an empty and a duplicate key flagged on their cards' lines while the deck still reads, council G1), S57 (two directions with one start flagged at the directions line, the deck still read), and S15: every example in `docs/deck-format.md` parses as the doc says, its cards, key, sides and flags included (G11).

  In `src/format/errors.test.ts`, replace:

  ```ts
  import type { Deck } from './types';
  ```

  with:

  ```ts
  import { checkRead, parseDeck, readDeck } from './deck';
  import type { Deck } from './types';
  ```

  Append to `src/format/errors.test.ts`:

  ```ts
  describe('parseDeck errors', () => {
    it('S05: a file with no side names gives a message with its line, in either format', () => {
      expect(parseDeck('#separator:Pipe\nhello|你好\n', 'hsk.txt')).toEqual({
        ok: false,
        errors: [{ line: 1, message: 'No side names: add a #columns: line naming the sides, or make the first row name them.' }],
      });
      expect(parseDeck('---\ndeck: Empty\n---\n', 'empty.md')).toEqual({
        ok: false,
        errors: [{ line: 1, message: 'No side names: add sides: [Side, Side] to the front matter.' }],
      });
    });

    it('S05, G1: an empty or duplicate key flags the card on its line, and the deck is still read', () => {
      const text = '#columns:English|Hanzi\n#key:Hanzi\nhello|你好\ntea|\nthank you|谢谢\nhi|你好\n';
      const result = parseDeck(text, 'hsk.txt');
      expect(result).toMatchObject({ ok: true, warnings: [] });
      if (result.ok) {
        expect(result.deck.cards).toHaveLength(4);
        expect(result.flagged).toEqual([
          { line: 4, card: 1, flag: true, message: 'Line 4: Card 2 has an empty key (Hanzi).' },
          { line: 6, card: 3, flag: true, message: 'Line 6: Card 4 repeats the key "你好" of card 1.' },
        ]);
      }
    });

    it('S57: two directions with the same start flag the deck at the directions line, and it is still read', () => {
      const text = '---\nsides: [Hanzi, English, Pinyin]\ndirections:\n  - Hanzi>English\n  - Hanzi>English,Pinyin\n---\nHanzi: 茶\n\nEnglish: tea\n\nPinyin: chá\n';
      const result = parseDeck(text, 'hsk.md');
      expect(result).toMatchObject({ ok: true });
      if (result.ok) {
        expect(result.deck.cards).toHaveLength(1);
        expect(result.flagged).toEqual([
          {
            line: 3,
            setting: 'directions',
            flag: true,
            message: 'Line 3: Two directions start Hanzi>English; a prompt side and the first side it reveals may lead only one direction.',
          },
        ]);
      }
    });

    it('S05: a file whose extension holds no deck is refused by name', () => {
      expect(parseDeck('{}', 'decks/notes.json')).toEqual({
        ok: false,
        errors: [{ line: 0, message: "decks/notes.json isn't a deck file: decks end in .txt, .tsv, .csv or .md." }],
      });
    });

    it('passes a good deck through with its warnings, and readDeck plus checkRead is parseDeck', () => {
      const text = '#notetype:Basic\n#columns:Front|Back\ncat|māo\n';
      const result = parseDeck(text, 'animals.txt');
      expect(result).toMatchObject({ ok: true, flagged: [] });
      if (result.ok) {
        expect(result.deck.cards).toHaveLength(1);
        expect(result.warnings).toHaveLength(1);
      }
      expect(checkRead(readDeck(text, 'animals.txt'))).toEqual(result);
    });
  });
  ```

  In `src/format/spec-examples.test.ts`, replace:

  ```ts
  import { describe, expect, it } from 'vitest';
  ```

  with:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { parseDeck } from './deck';
  ```

  In `src/format/spec-examples.test.ts`, replace:

  ```ts
      expect(example.text.trim().length).toBeGreaterThan(0);
    });
  ```

  with:

  ```ts
      expect(example.text.trim().length).toBeGreaterThan(0);
    });

    it.each(all.map((example) => [example.file, example] as const))('%s parses as the doc says', (_file, example) => {
      const result = parseDeck(example.text, example.file);
      if (example.errorLine !== undefined) {
        expect(result).toMatchObject({ ok: false });
        if (!result.ok) expect(result.errors[0].line).toBe(example.errorLine);
        return;
      }
      expect(result).toMatchObject({ ok: true });
      if (!result.ok) return;
      expect(result.deck.cards).toHaveLength(example.cards ?? -1);
      expect(result.deck.settings.key).toEqual(example.key);
      expect(result.deck.settings.sides).toEqual(example.sides);
      expect(result.flagged.map((issue) => issue.line)).toEqual(example.flaggedLine === undefined ? [] : [example.flaggedLine]);
    });

    it('escapes.md reads back as the doc says, each escape losing one backslash', () => {
      const escapes = all.find((example) => example.file === 'escapes.md');
      const result = parseDeck(escapes?.text ?? '', 'escapes.md');
      expect(result.ok && result.deck.cards[0].values.Steps).toBe('1. Mix.\n---\nName: this line belongs to Steps\n\\---');
    });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS="src/format/errors.test.ts src/format/spec-examples.test.ts"`. Expected: FAIL, `Failed to resolve import "./deck"`. The kickoff run printed: `Error: Failed to resolve import "./deck" from "src/format/errors.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** The dispatch by extension, and the mapping of `validateDeck`'s issues to lines: a card issue to its card's first line, a setting issue to its setting's line (or line 1).

  Create `src/format/deck.ts`:

  ```ts
  // The entry points every other module uses: readDeck and parseDeck read either format, and
  // parseDeck also checks it (Task 8 adds the writer).
  import { readBlocks } from './blocks';
  import { extensionOf } from './settings';
  import { readTable } from './table';
  import type { DeckFormat, Issue, ParseResult, ReadResult } from './types';
  import { validateDeck } from './validate';

  /** The file extensions that can hold a deck, and the format each one is read as. */
  export const DECK_EXTENSIONS: Record<string, DeckFormat> = {
    '.txt': 'table',
    '.tsv': 'table',
    '.csv': 'table',
    '.md': 'blocks',
  };

  /** The format a file name's extension means, or null when it can't hold a deck. */
  export function formatOf(fileName: string): DeckFormat | null {
    return DECK_EXTENSIONS[extensionOf(fileName)] ?? null;
  }

  /** Reads a deck file of either format, chosen by the extension, without the checks. */
  export function readDeck(text: string, fileName: string): ReadResult {
    const format = formatOf(fileName);
    if (!format) {
      return { ok: false, errors: [{ line: 0, message: `${fileName} isn't a deck file: decks end in .txt, .tsv, .csv or .md.` }] };
    }
    return format === 'table' ? readTable(text, fileName) : readBlocks(text, fileName);
  }

  /**
   * Runs validateDeck on a read deck and puts each problem on its line: an issue without `flag`
   * makes the result ok: false; an issue with `flag` (an empty or repeated key, two directions with
   * one start) is listed in `flagged`, and the deck is still read.
   */
  export function checkRead(read: ReadResult): ParseResult {
    if (!read.ok) return read;
    const placed: Issue[] = validateDeck(read.deck).map((issue) => {
      const line =
        issue.card !== undefined ? (read.lines.cards[issue.card] ?? 0) : (issue.setting && read.lines.settings[issue.setting]) || 1;
      return { ...issue, line, message: line > 0 ? `Line ${line}: ${issue.message}` : issue.message };
    });
    const errors = placed.filter((issue) => !issue.flag).sort((a, b) => a.line - b.line);
    if (errors.length > 0) return { ok: false, errors };
    return { ok: true, deck: read.deck, warnings: read.warnings, flagged: placed.filter((issue) => issue.flag) };
  }

  /** Reads a deck file of either format, then checks it (checkRead). */
  export function parseDeck(text: string, fileName: string): ParseResult {
    return checkRead(readDeck(text, fileName));
  }
  ```

  Create `src/format/index.ts`:

  ```ts
  // src/format: both deck formats. Pure: no DOM, no network.
  export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadResult, SettingName, SourceLines, TableLayout } from './types';
  export { checkRead, DECK_EXTENSIONS, formatOf, parseDeck, readDeck } from './deck';
  export { readBlocks } from './blocks';
  export { deckFromRows, readRows, readTable } from './table';
  export { cardKey, studySides, validateDeck } from './validate';
  export { defaultDirections, formatDirection, KEY_JOINER, nameFromFile, normalValue, parseDirections, parseKey } from './settings';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 parse either deck format and check it, with lines

  readDeck picks the format by extension; checkRead runs validateDeck and
  puts each problem on its line. A deck-level problem stops the
  deck; an issue marked flag (an empty or duplicate key, S05, council G1, or
  two directions starting from the same pair, S57) only flags it, so Practice
  can still study the deck. parseDeck is the two together. Every example in
  docs/deck-format.md now parses as the doc says, cards, key and sides
  included (S15). The src/format barrel exports what other modules use.

  The new test failed first: Error: Failed to resolve import "./deck" from "src/format/errors.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/deck.ts src/format/index.ts src/format/errors.test.ts src/format/spec-examples.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 8: Write both formats, in one standard layout, and prove it reads back, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S05, S15, S57 set to "Phase 1, Task 7" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 7: parseDeck: either format, checked, with lines

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 7: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 7: CI red`).

***

### Task 8: Write both formats, in one standard layout, and prove it reads back

**Tier:** 2 · **Scenarios:** S03, S58 (writing)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`TypeError: writeDeck is not a function`), then `make test` (81 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the brief's full replacement of `table.test.ts` was stale and would have deleted earlier tests (Y1 separator, S64, short row, explicit and bad separators); the file is kept and only the `newTableLayout` test is added. The `architecture.md` anchor was split differently; the actual text was edited and tidied in the fix d58a1aa. The fix also adds `roundtrip.test.ts` cases for `readsBack`'s settings, card-and-side and card-count branches, names the setting that differs (`SettingName` gains `'tts'`), builds `DEFAULT_LAYOUT` from `newTableLayout`, and asks `hasDefaultDirections` once in `writeTable`.

**Files:**
- Modify: `src/format/table.ts` (`writeTable`, `newTableLayout`), `src/format/blocks.ts` (`writeBlocks`, with escapes), `src/format/deck.ts` (`writeDeck`, `readsBack`), `src/format/index.ts`, `src/format/table.test.ts`
- Modify: `docs/architecture.md` (src/format built)
- Test: `src/format/roundtrip.test.ts`

**Interfaces:**
- Consumes: Tasks 4–7: `readDeck`, `parseDeck`, `formatDirection`, `hasDefaultDirections`, `normalValue`, `separatorName`, `cardKey`.
- Produces: `writeDeck(deck: Deck, format?: DeckFormat): string` (stable: `writeDeck(parse(writeDeck(d))) === writeDeck(d)`; values written trimmed); `writeTable(deck: Deck): string`; `writeBlocks(deck: Deck): string` (a value line that would read as a side's start or the card's end, after any leading backslashes, gains one backslash; `key` written as one name or a flow list); `readsBack(deck: Deck, format?: DeckFormat): Issue[]` (writes, reads back, and names the first card and side that differ, `[]` when the same: the check every writer path in Phases 3 and 5 runs before saving, council R6); `newTableLayout(fileName: string): TableLayout` (tab for .tsv, comma for .csv, else pipe; header lines on). A table cell is quoted when it holds the separator, a double quote or a line break, or is a first cell starting with `#`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S03's property on decks of both formats, tricky values, a plain CSV, a deck written in the other format, a hand-written deck tidied once; a block value holding `---`, a side-like line and an already-escaped line (council R6, Y2); a key of two sides; S58's `#tags column:N`; and readsBack catching a value that can't read back (a fence left open).

  Create `src/format/roundtrip.test.ts`:

  ````ts
  import { describe, expect, it } from 'vitest';
  import { parseDeck, readsBack, writeDeck } from './deck';
  import type { Deck } from './types';

  function parse(text: string, fileName: string): Deck {
    const result = parseDeck(text, fileName);
    if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
    return result.deck;
  }

  /** S03's property: read(write(d)) is d, and writing it again changes nothing. */
  function expectRoundTrip(deck: Deck, fileName: string): string {
    const written = writeDeck(deck);
    const reread = parse(written, fileName);
    expect(reread).toEqual(deck);
    expect(writeDeck(reread)).toBe(written);
    return written;
  }

  const HSK = [
    '#separator:Pipe',
    '#deck:HSK 1 · first words',
    '#key:Hanzi',
    '#tts:zh-CN',
    '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
    '#columns:English|Hanzi|Pinyin|Audio|Example',
    'hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。',
    '"to say ""hi"" | greet"|打招呼|dǎ zhāohu|tts:打招呼|"第一行',
    '第二行"',
    '"#1 fan"|粉丝|fěnsī||',
  ].join('\n');

  const REACTIONS = [
    '---',
    'deck: Named reactions',
    'sides: [Name, Conditions, Steps, Reaction, Tags]',
    'tags: Tags',
    '---',
    'Name: Fischer esterification',
    '',
    'Steps:',
    '1. Protonate the carbonyl oxygen.',
    '2. The alcohol attacks the carbonyl carbon.',
    '',
    'Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O',
    '',
    'Tags: carbonyl esters',
    '',
    '---',
    'Name: Code side',
    '',
    'Steps:',
    '```python',
    'df.groupby("g").agg(n=("x", "size"))',
    '```',
    '',
    '---',
    'Name: Lines that look like structure',
    '',
    'Steps:',
    'A horizontal rule:',
    '\\---',
    '\\Conditions: a line that looks like a side',
    '\\\\Name: already escaped once',
    '',
    '---',
  ].join('\n');

  describe('S03: any deck written, then read back', () => {
    it('a table deck with headers, quotes, a line break and a # first cell', () => {
      const written = expectRoundTrip(parse(HSK, 'hsk1.txt'), 'hsk1.txt');
      expect(written.split('\n').slice(0, 7)).toEqual([
        '#separator:Pipe',
        '#html:false',
        '#deck:HSK 1 · first words',
        '#columns:English|Hanzi|Pinyin|Audio|Example',
        '#key:Hanzi',
        '#tts:zh-CN',
        '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
      ]);
      expect(written).toContain('"#1 fan"|粉丝|fěnsī||\n');
    });

    it('a plain CSV stays a plain CSV', () => {
      const written = expectRoundTrip(parse('Term,Meaning\nmean,"sum, divided by count"\n', 'stats.csv'), 'stats.csv');
      expect(written).toBe('Term,Meaning\nmean,"sum, divided by count"\n');
    });

    it('a block deck with tags, a multi-line side and a code block', () => {
      const written = expectRoundTrip(parse(REACTIONS, 'reactions.md'), 'reactions.md');
      expect(written.startsWith('---\ndeck: Named reactions\nsides: [Name, Conditions, Steps, Reaction, Tags]\nkey: Name\ntags: Tags\n---\nName: Fischer esterification\n\nSteps:\n1. Protonate')).toBe(true);
    });

    it('R6: a block value holding --- or a side-like line is escaped on write and comes back the same', () => {
      const deck = parse(REACTIONS, 'reactions.md');
      expect(deck.cards[2].values.Steps).toBe('A horizontal rule:\n---\nConditions: a line that looks like a side\n\\Name: already escaped once');
      const written = expectRoundTrip(deck, 'reactions.md');
      expect(written).toContain('A horizontal rule:\n\\---\n\\Conditions: a line that looks like a side\n\\\\Name: already escaped once\n');
      expect(readsBack(deck)).toEqual([]);
    });

    it('S58: a table deck with a tags side writes #tags column:N and reads the tags back', () => {
      const deck = parse('#columns:Front|Tags|Back\n#tags column:2\ncat|animals hsk1|māo\n', 'animals.txt');
      const written = expectRoundTrip(deck, 'animals.txt');
      expect(written).toContain('#tags column:2\n');
      expect(written).toContain('cat|animals hsk1|māo\n');
    });

    it('a deck written in the other format keeps its settings and cards', () => {
      const table = parse(HSK, 'hsk1.txt');
      const asBlocks = parse(writeDeck(table, 'blocks'), 'hsk1.md');
      expect(asBlocks.settings).toEqual(table.settings);
      expect(asBlocks.cards).toEqual(table.cards);
      const blocks = parse(REACTIONS, 'reactions.md');
      const asTable = parse(writeDeck(blocks, 'table'), 'reactions.txt');
      expect(asTable.settings).toEqual(blocks.settings);
      expect(asTable.cards).toEqual(blocks.cards);
    });

    it('tricky table values survive: separators, quotes, line breaks and a leading #', () => {
      const tricky = ['a|b', 'say "hi"', 'one\ntwo', '#tag', '""', 'tab\there', 'plain'];
      const deck: Deck = {
        format: 'table',
        settings: { deck: 'Tricky', sides: ['A', 'B'], key: ['A'], directions: [{ prompt: 'A', reveal: ['B'] }] },
        cards: tricky.map((value, index) => ({ values: { A: `${value} ${index}`.trim(), B: value }, tags: [] })),
        table: { separator: '|', html: false, headerLines: true },
      };
      expectRoundTrip(deck, 'tricky.txt');
      expectRoundTrip({ ...deck, table: { separator: '\t', html: false, headerLines: true } }, 'tricky.tsv');
    });

    it('G1: a key of several sides is written as #key:Hanzi,Pinyin and as a YAML list', () => {
      const table = parse('#columns:English|Hanzi|Pinyin\n#key:Hanzi,Pinyin\nOK|行|xíng\nrow|行|háng\n', 'hsk.txt');
      expect(expectRoundTrip(table, 'hsk.txt')).toContain('#key:Hanzi,Pinyin\n');
      const blocks = parse(writeDeck(table, 'blocks'), 'hsk.md');
      expect(writeDeck(blocks)).toContain('key: [Hanzi, Pinyin]\n');
      expectRoundTrip(blocks, 'hsk.md');
    });

    it('readsBack names a card and side that would not read back, and passes a good deck', () => {
      const deck = parse(HSK, 'hsk1.txt');
      expect(readsBack(deck)).toEqual([]);
      expect(readsBack(deck, 'blocks')).toEqual([]);
      const unclosed = parse(REACTIONS, 'reactions.md');
      unclosed.cards[0].values.Steps = '```python\nprint(1)';
      expect(readsBack(unclosed)).toEqual([
        { line: 0, message: expect.stringMatching(/^The deck doesn't read back: A code fence opened on line \d+ never closes\.$/) },
      ]);
    });

    it("a hand-written deck may be tidied once; the writer's own output never changes", () => {
      const messy = '#columns:A|B\n\n\n  one  |  two  \n#deck:not a header here|x\n';
      const first = writeDeck(parse(messy, 'messy.txt'));
      expect(first).toBe('#separator:Pipe\n#html:false\n#deck:messy\n#columns:A|B\n#key:A\none|two\n"#deck:not a header here"|x\n');
      expect(writeDeck(parse(first, 'messy.txt'))).toBe(first);
    });
  });
  ````

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/roundtrip.test.ts`. Expected: FAIL, `TypeError: writeDeck is not a function` (one per test). The kickoff run printed: `TypeError: writeDeck is not a function`

- [x] **Step 3: Write the code.** The writers, appended to each reader's file, and `writeDeck` and `readsBack` beside `parseDeck`.

  In `src/format/table.ts`, replace:

  ```ts
  import { defaultDirections, extensionOf, nameFromFile, parseDirections, parseKey, separatorFromHeader } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName } from './types';
  ```

  with:

  ```ts
  import {
    defaultDirections,
    extensionOf,
    formatDirection,
    hasDefaultDirections,
    nameFromFile,
    normalValue,
    parseDirections,
    parseKey,
    separatorFromHeader,
    separatorName,
  } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName, TableLayout } from './types';
  ```

  Append to `src/format/table.ts`:

  ```ts
  /** The layout a new table deck gets from its file name: tabs for .tsv, commas for .csv, else pipes. */
  export function newTableLayout(fileName: string): TableLayout {
    const ext = extensionOf(fileName);
    return { separator: ext === '.tsv' ? '\t' : ext === '.csv' ? ',' : '|', html: false, headerLines: true };
  }

  const DEFAULT_LAYOUT: TableLayout = { separator: '|', html: false, headerLines: true };

  /** One cell, double-quoted when it holds the separator, a quote or a line break. */
  function writeCell(value: string, separator: string, firstInRow: boolean): string {
    const needsQuotes =
      value.includes(separator) || value.includes('"') || value.includes('\n') || (firstInRow && value.startsWith('#'));
    return needsQuotes ? `"${value.replaceAll('"', '""')}"` : value;
  }

  function writeRow(cells: string[], separator: string): string {
    return cells.map((cell, index) => writeCell(cell, separator, index === 0)).join(separator);
  }

  /**
   * Writes a deck in the table format, in the one standard layout: Anki's headers, then the app's,
   * then one card per line. A deck read without header lines is written without them, unless a
   * setting other than the name needs one.
   */
  export function writeTable(deck: Deck): string {
    const layout = deck.table ?? DEFAULT_LAYOUT;
    const { settings } = deck;
    const { separator } = layout;
    const studied = settings.sides.filter((side) => side !== settings.tags);
    const needsHeaders =
      layout.headerLines ||
      layout.html ||
      settings.key.join(',') !== (studied[0] ?? '') ||
      settings.tts !== undefined ||
      settings.tags !== undefined ||
      !hasDefaultDirections(deck);

    const out: string[] = [];
    if (needsHeaders) {
      out.push(`#separator:${separatorName(separator)}`);
      out.push(`#html:${layout.html ? 'true' : 'false'}`);
      out.push(`#deck:${settings.deck}`);
      out.push(`#columns:${settings.sides.join(separator)}`);
      if (settings.tags !== undefined) out.push(`#tags column:${settings.sides.indexOf(settings.tags) + 1}`);
      out.push(`#key:${settings.key.join(',')}`);
      if (settings.tts !== undefined) out.push(`#tts:${settings.tts}`);
      if (!hasDefaultDirections(deck)) out.push(`#directions:${settings.directions.map(formatDirection).join('; ')}`);
    } else {
      out.push(writeRow(settings.sides, separator));
    }
    for (const card of deck.cards) {
      const cells = settings.sides.map((side) => normalValue(side === settings.tags ? card.tags.join(' ') : (card.values[side] ?? '')));
      out.push(writeRow(cells, separator));
    }
    return out.join('\n') + '\n';
  }
  ```

  In `src/format/blocks.ts`, replace:

  ```ts
  import { parse as parseYaml, YAMLParseError } from 'yaml';
  import { defaultDirections, nameFromFile, parseDirections, parseKey } from './settings';
  ```

  with:

  ```ts
  import { Document, parse as parseYaml, YAMLParseError } from 'yaml';
  import { defaultDirections, formatDirection, hasDefaultDirections, nameFromFile, normalValue, parseDirections, parseKey } from './settings';
  ```

  Append to `src/format/blocks.ts`:

  ```ts
  /** A multi-line value as written: each line that would start a side or end the card gains a backslash. */
  function escapeValue(value: string, sideStart: RegExp): string {
    let fence: string | null = null;
    return value
      .split('\n')
      .map((line) => {
        const written = fence === null && escapable(line, sideStart) ? `\\${line}` : line;
        fence = fenceAfter(line, fence);
        return written;
      })
      .join('\n');
  }

  /**
   * Writes a deck in the block format, in the one standard layout: front matter (deck, sides, key,
   * then tts, tags and directions when set), then each card's non-empty sides in side order, a
   * blank line between sides, and a blank line and --- after each card. A value line that would read
   * as a side's start or a card's end is written with a leading backslash.
   */
  export function writeBlocks(deck: Deck): string {
    const { settings } = deck;
    const front: Record<string, unknown> = {
      deck: settings.deck,
      sides: settings.sides,
      key: settings.key.length === 1 ? settings.key[0] : settings.key,
    };
    if (settings.tts !== undefined) front.tts = settings.tts;
    if (settings.tags !== undefined) front.tags = settings.tags;
    if (!hasDefaultDirections(deck)) front.directions = settings.directions.map(formatDirection);
    const doc = new Document(front);
    for (const name of ['sides', 'key']) {
      const node = doc.get(name, true) as { flow?: boolean } | undefined;
      if (node && typeof node === 'object' && 'items' in node) node.flow = true;
    }

    const sideStart = sideStartPattern(settings.sides);
    const out: string[] = ['---', doc.toString({ lineWidth: 0, flowCollectionPadding: false }).trimEnd(), '---'];
    for (const card of deck.cards) {
      const parts: string[] = [];
      for (const name of settings.sides) {
        const value = normalValue(name === settings.tags ? card.tags.join(' ') : (card.values[name] ?? ''));
        if (!value) continue;
        parts.push(value.includes('\n') ? `${name}:\n${escapeValue(value, sideStart)}` : `${name}: ${value}`);
      }
      out.push(parts.join('\n\n'), '', '---');
    }
    return out.join('\n') + '\n';
  }
  ```

  In `src/format/deck.ts`, replace:

  ```ts
  // The entry points every other module uses: readDeck and parseDeck read either format, and
  // parseDeck also checks it.
  ```

  with:

  ```ts
  // The entry points every other module uses: readDeck and parseDeck read either format (parseDeck
  // also checks it), writeDeck writes one in the standard layout, and readsBack proves a deck
  // survives being written.
  ```

  In `src/format/deck.ts`, replace:

  ```ts
  import { readBlocks } from './blocks';
  import { extensionOf } from './settings';
  import { readTable } from './table';
  import type { DeckFormat, Issue, ParseResult, ReadResult } from './types';
  import { validateDeck } from './validate';
  ```

  with:

  ```ts
  import { readBlocks, writeBlocks } from './blocks';
  import { extensionOf, normalValue } from './settings';
  import { readTable, writeTable } from './table';
  import type { Deck, DeckFormat, Issue, ParseResult, ReadResult } from './types';
  import { cardKey, validateDeck } from './validate';
  ```

  Append to `src/format/deck.ts`:

  ```ts
  /**
   * Writes a deck in its own format, or in `format` when given. Stable: writing a deck read from the
   * writer's own output gives the same text again; values are written trimmed.
   */
  export function writeDeck(deck: Deck, format: DeckFormat = deck.format): string {
    return format === 'table' ? writeTable(deck) : writeBlocks(deck);
  }

  /**
   * Writes the deck, reads it back, and names what came back different: [] when it reads back as
   * the same deck (values compared trimmed). Every path that saves a deck calls this first.
   */
  export function readsBack(deck: Deck, format: DeckFormat = deck.format): Issue[] {
    const fileName = `${deck.settings.deck || 'deck'}${format === 'table' ? '.txt' : '.md'}`;
    const read = readDeck(writeDeck(deck, format), fileName);
    if (!read.ok) return read.errors.map((error) => ({ line: 0, message: `The deck doesn't read back: ${error.message}` }));
    const back = read.deck;
    const { settings } = deck;
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    if (
      back.settings.deck !== settings.deck.trim() ||
      !same(back.settings.sides, settings.sides) ||
      !same(back.settings.key, settings.key) ||
      back.settings.tts !== settings.tts ||
      back.settings.tags !== settings.tags ||
      !same(back.settings.directions, settings.directions)
    ) {
      return [{ line: 0, setting: 'sides', message: "The deck's settings don't read back the same." }];
    }
    for (const [index, card] of deck.cards.entries()) {
      const other = back.cards[index] ?? { values: {}, tags: [] };
      for (const side of settings.sides) {
        const want = side === settings.tags ? card.tags.join(' ') : normalValue(card.values[side] ?? '');
        const got = side === settings.tags ? other.tags.join(' ') : (other.values[side] ?? '');
        if (want !== got) {
          const key = cardKey(deck, card);
          return [{ line: 0, card: index, message: `Card ${index + 1}${key ? ` (${key})` : ''}: its ${side} side doesn't read back the same.` }];
        }
      }
    }
    if (back.cards.length !== deck.cards.length) {
      return [{ line: 0, message: `The deck reads back with ${back.cards.length} cards, not ${deck.cards.length}.` }];
    }
    return [];
  }
  ```

  Replace `src/format/index.ts` with:

  ```ts
  // src/format: both deck formats. Pure: no DOM, no network.
  export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadResult, SettingName, SourceLines, TableLayout } from './types';
  export { checkRead, DECK_EXTENSIONS, formatOf, parseDeck, readDeck, readsBack, writeDeck } from './deck';
  export { readBlocks, writeBlocks } from './blocks';
  export { deckFromRows, newTableLayout, readRows, readTable, writeTable } from './table';
  export { cardKey, studySides, validateDeck } from './validate';
  export { defaultDirections, formatDirection, KEY_JOINER, nameFromFile, normalValue, parseDirections, parseKey } from './settings';
  ```

  Replace `src/format/table.test.ts` with:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { deckFromRows, newTableLayout, readRows, readTable } from './table';

  const HSK = [
    '#separator:Pipe',
    '#html:false',
    '#deck:HSK 1 · first words',
    '#key:Hanzi,Pinyin',
    '#tts:zh-CN',
    '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
    '#columns:English|Hanzi|Pinyin|Audio|Example',
    'hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。',
    '"to say ""hi"" | greet"|"打招呼"|dǎ zhāohu|tts:打招呼|"第一行',
    '第二行"',
    'tea|茶|chá|tts:茶|',
  ].join('\n');

  function read(text: string, fileName: string) {
    const result = readTable(text, fileName);
    if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
    return result;
  }

  describe('readTable', () => {
    it('S01: reads Anki headers, the app headers and every side of every card', () => {
      const { deck, lines } = read(HSK, 'hsk1.txt');
      expect(deck.format).toBe('table');
      expect(deck.settings).toEqual({
        deck: 'HSK 1 · first words',
        sides: ['English', 'Hanzi', 'Pinyin', 'Audio', 'Example'],
        key: ['Hanzi', 'Pinyin'],
        tts: 'zh-CN',
        directions: [
          { prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] },
          { prompt: 'English', reveal: ['Hanzi', 'Pinyin', 'Audio'] },
        ],
      });
      expect(deck.table).toEqual({ separator: '|', html: false, headerLines: true });
      expect(deck.cards).toHaveLength(3);
      for (const card of deck.cards) {
        expect(Object.keys(card.values)).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio', 'Example']);
      }
      expect(lines.cards).toEqual([8, 9, 11]);
    });

    it('S01: a quoted cell keeps the separator, a doubled quote and a line break', () => {
      const { deck } = read(HSK, 'hsk1.txt');
      expect(deck.cards[1].values.English).toBe('to say "hi" | greet');
      expect(deck.cards[1].values.Example).toBe('第一行\n第二行');
      expect(deck.cards[2].values.Example).toBe('');
    });

    it('S04: a CSV whose first row names the sides is a deck named after the file, keyed on the first side', () => {
      const { deck, lines } = read('\uFEFFTerm,Meaning\r\nmean,"the sum, divided by the count"\r\nmedian,the middle value\r\n', 'stats/week-1.csv');
      expect(deck.settings).toEqual({
        deck: 'week-1',
        sides: ['Term', 'Meaning'],
        key: ['Term'],
        directions: [{ prompt: 'Term', reveal: ['Meaning'] }],
      });
      expect(deck.table).toEqual({ separator: ',', html: false, headerLines: false });
      expect(deck.cards.map((card) => card.values)).toEqual([
        { Term: 'mean', Meaning: 'the sum, divided by the count' },
        { Term: 'median', Meaning: 'the middle value' },
      ]);
      expect(lines.cards).toEqual([2, 3]);
    });

    it('S04: a TSV uses tabs, and a .txt without #separator finds its separator in the first row', () => {
      expect(read('Front\tBack\ncat\tmāo\n', 'animals.tsv').deck.table?.separator).toBe('\t');
      expect(read('#columns:Front;Back\ncat;māo\n', 'animals.txt').deck.table?.separator).toBe(';');
    });

    it('S58: the tags column becomes each card\'s tags and is never a studied value', () => {
      const { deck } = read('#separator:Tab\n#columns:Front\tBack\tTags\n#tags column:3\ncat\tmāo\tanimals hsk1\n', 'animals.txt');
      expect(deck.settings.tags).toBe('Tags');
      expect(deck.settings.directions).toEqual([{ prompt: 'Front', reveal: ['Back'] }]);
      expect(deck.cards[0]).toEqual({ values: { Front: 'cat', Back: 'māo' }, tags: ['animals', 'hsk1'] });
    });

    it("Y1: reads a spreadsheet's CSV: semicolons where commas are decimals, padded # lines, empty rows", () => {
      const { deck } = read('#deck:Week 1;;;\r\n#columns:Term;Meaning;;\r\nmean;"sum; divided"\r\n;;\r\nmode;most common\r\n', 'stats.csv');
      expect(deck.settings.deck).toBe('Week 1');
      expect(deck.settings.sides).toEqual(['Term', 'Meaning']);
      expect(deck.table?.separator).toBe(';');
      expect(deck.cards.map((card) => card.values.Term)).toEqual(['mean', 'mode']);
      expect(deck.cards[0].values.Meaning).toBe('sum; divided');
    });

    it('reports a row with more cells than sides, with its line', () => {
      expect(readTable('#columns:A|B\none|two|three\n', 'x.txt')).toEqual({
        ok: false,
        errors: [{ line: 2, message: 'Line 2 has 3 cells, but there are 2 sides.' }],
      });
    });

    it('reports a quoted cell that never closes, and an unknown header as a warning', () => {
      expect(readTable('#columns:A|B\n"one|two\n', 'x.txt')).toEqual({
        ok: false,
        errors: [{ line: 2, message: 'Line 2 opens a quoted cell that never closes.' }],
      });
      const result = read('#notetype:Basic\n#columns:A|B\none|two\n', 'x.txt');
      expect(result.warnings).toEqual([
        { line: 1, message: "Line 1: #notetype isn't a header this app reads; it is left out when the deck is saved." },
      ]);
    });
  });

  describe('readRows and deckFromRows: the one table reader for spreadsheets and Anki text', () => {
    it('readRows splits quoted cells over lines, trims them, and skips blank and all-empty rows', () => {
      expect(readRows('a|"b\nc"\n\n | \n# not special|x\n', '|')).toEqual({
        cells: [
          ['a', 'b\nc'],
          ['# not special', 'x'],
        ],
        lines: [1, 5],
      });
    });

    it('deckFromRows builds a deck from header values and cells, with rows as lines', () => {
      const result = deckFromRows({ deck: 'Animals', key: 'Hanzi,Pinyin', columns: 'English|Hanzi|Pinyin' }, [['cat', '猫', 'māo'], ['', '', ''], ['dog ', ' 狗', 'gǒu']], 'animals.xlsx');
      expect(result).toMatchObject({ ok: true, lines: { cards: [1, 3] } });
      if (result.ok) {
        expect(result.deck.settings).toMatchObject({ deck: 'Animals', sides: ['English', 'Hanzi', 'Pinyin'], key: ['Hanzi', 'Pinyin'] });
        expect(result.deck.cards[1].values).toEqual({ English: 'dog', Hanzi: '狗', Pinyin: 'gǒu' });
      }
    });

    it('deckFromRows reads the first row as the side names when no columns are given, other settings or not', () => {
      const result = deckFromRows({}, [['Front', 'Back'], ['cat', 'māo']], 'sheet.xlsx');
      expect(result).toMatchObject({ ok: true, deck: { settings: { deck: 'sheet', sides: ['Front', 'Back'], key: ['Front'] } } });
      const named = deckFromRows({ deck: 'X' }, [['Hanzi', 'English'], [], ['你好', 'hello']], 'x.xlsx');
      expect(named).toMatchObject({ ok: true, deck: { settings: { deck: 'X', sides: ['Hanzi', 'English'] } }, lines: { cards: [3] } });
    });

    it('newTableLayout picks the separator from the file name', () => {
      expect(newTableLayout('a.tsv').separator).toBe('\t');
      expect(newTableLayout('a.csv').separator).toBe(',');
      expect(newTableLayout('a.txt')).toEqual({ separator: '|', html: false, headerLines: true });
    });
  });
  ```

  In `docs/architecture.md`, replace:

  ```markdown
  In `src/format` the
  readers are built (Phase 1, Tasks 4 to 7); everything else below is planned, so dashed.
  ```

  with:

  ```markdown
  Parts built so far are
  solid; the rest is planned, so dashed.
  ```

  In `docs/architecture.md`, replace:

  ```markdown
      FMT["src/format: read and write decks<br/>(Phase 1: readers built; writer Task 8)"]
  ```

  with:

  ```markdown
      FMT["src/format: read and write decks<br/>(Phase 1, built)"]
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 write both deck formats in one standard layout

  writeTable writes Anki's headers then the app's, in a fixed order, and
  quotes only the cells that need it; writeBlocks writes the front matter
  with sides (and a key of several sides) as flow lists, then each card's
  non-empty sides, escaping any value line that would read as a side or as
  --- with a backslash (council R6, Y2). writeDeck picks the deck's own
  format or the one asked for; readsBack writes, reads back and names the
  first card and side that differ. Writing is stable (S03), a tags side
  becomes #tags column:N (S58), and src/format is now drawn as built.

  The new test failed first: TypeError: writeDeck is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/table.ts src/format/blocks.ts src/format/deck.ts src/format/index.ts src/format/table.test.ts src/format/roundtrip.test.ts docs/architecture.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 9: Classify values and resolve their URLs, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S03, S58 set to "Phase 1, Task 8" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 8: Write both formats, in one standard layout, and prove it reads back

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 8: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 8: CI red`).

***

### Task 9: Classify values and resolve their URLs

**Tier:** 1 · **Scenarios:** S06 (kinds and relative URLs), S07 (URLs)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./classify" from "src/render/classify.test.ts". Does the file exist?`), then `make test` (99 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/classify.ts`
- Test: `src/render/classify.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown'`; `classifyValue(value: string): ValueKind`; `valueBody(value: string): string` (the text after `tts:` or `smiles:`, the URL inside `[sound:…]`); `resolveUrl(url: string, deckUrl: string): string` (resolves first, then keeps only an `https:` result, or one on the app's own origin when the deck's URL is too, for bundled decks; anything else `''`, council S4); `mediaRefs(value: string): string[]` (image and audio URLs a value names, unresolved, each once). The module imports nothing from the DOM, React or DOMPurify, so `src/convert` may import it directly.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** Each kind, the six-character Hanzi limit, relative URLs against a GitHub deck and a bundled one, and every way a scheme could hide: tabs, newlines and control characters inside it, and a backslash or `//` start (council S4).

  Create `src/render/classify.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';

  describe('classifyValue', () => {
    it.each([
      ['tts:你好', 'tts'],
      ['TTS: 谢谢', 'tts'],
      ['[sound:audio/nihao.mp3]', 'sound'],
      ['smiles:CC(=O)O.OCC>>CC(=O)OCC.O', 'smiles'],
      ['茶', 'hanzi'],
      ['中华人民共和', 'hanzi'],
      ['中华人民共和国', 'markdown'],
      ['你好！', 'markdown'],
      ['nǐ hǎo', 'markdown'],
      ['$\\sigma(z)$', 'markdown'],
      ['![a cat](media/cat.png)', 'markdown'],
    ])('%s is %s', (value, kind) => {
      expect(classifyValue(value)).toBe(kind);
    });

    it('gives the body after the prefix', () => {
      expect(valueBody('tts: 你好')).toBe('你好');
      expect(valueBody('[sound:a b.mp3]')).toBe('a b.mp3');
      expect(valueBody('smiles:CCO')).toBe('CCO');
    });
  });

  describe('resolveUrl', () => {
    const deck = 'https://raw.githubusercontent.com/learner/decks/main/hsk1/chapter-3.txt';

    it('S06: resolves a relative URL against the deck file', () => {
      expect(resolveUrl('audio/nihao.mp3', deck)).toBe('https://raw.githubusercontent.com/learner/decks/main/hsk1/audio/nihao.mp3');
      expect(resolveUrl('../shared/bell.mp3', deck)).toBe('https://raw.githubusercontent.com/learner/decks/main/shared/bell.mp3');
    });

    it('keeps a full https address and drops every other scheme', () => {
      expect(resolveUrl('https://example.org/cat.png', deck)).toBe('https://example.org/cat.png');
      expect(resolveUrl('http://example.org/cat.png', deck)).toBe('');
      expect(resolveUrl('javascript:alert(1)', deck)).toBe('');
      expect(resolveUrl('JavaScript:alert(1)', deck)).toBe('');
      expect(resolveUrl('data:image/png;base64,AAAA', deck)).toBe('');
      expect(resolveUrl('', deck)).toBe('');
    });

    it('S4: resolves first, so control characters and backslashes hide nothing', () => {
      expect(resolveUrl('java\tscript:alert(1)', deck)).toBe('');
      expect(resolveUrl('java\nscript:alert(1)', deck)).toBe('');
      expect(resolveUrl('\u0001javascript:alert(1)', deck)).toBe('');
      expect(resolveUrl(' \u0000data:text/html,x', deck)).toBe('');
      expect(resolveUrl('htt\tp://example.org/x.png', deck)).toBe('');
      // A backslash or // start is another https host: allowed as a picture, never as the deck's own file.
      expect(resolveUrl('\\\\evil.example/x.png', deck)).toBe('https://evil.example/x.png');
      expect(resolveUrl('//evil.example/x.png', deck)).toBe('https://evil.example/x.png');
    });

    it("drops a relative path when the deck isn't https and isn't on the app's site", () => {
      expect(resolveUrl('media/x.png', 'http://example.org/deck.txt')).toBe('');
    });

    it("resolves a built-in deck's relative path against the site", () => {
      const site = `${window.location.origin}/flashcards/decks/ml/ml-concepts.md`;
      expect(resolveUrl('media/sigmoid.svg', site)).toBe(`${window.location.origin}/flashcards/decks/ml/media/sigmoid.svg`);
    });
  });

  describe('mediaRefs', () => {
    it('lists the images and sounds a value names, unresolved, once each', () => {
      expect(mediaRefs('[sound:audio/nihao.mp3]')).toEqual(['audio/nihao.mp3']);
      expect(mediaRefs('See ![cat](media/cat.png "a cat") and ![](<media/dog 2.png>) and ![cat](media/cat.png)')).toEqual([
        'media/cat.png',
        'media/dog 2.png',
      ]);
      expect(mediaRefs('<img alt="x" src="media/x.png"><audio src=\'a.mp3\'></audio>')).toEqual(['media/x.png', 'a.mp3']);
      expect(mediaRefs('plain text')).toEqual([]);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/classify.test.ts`. Expected: FAIL, `Failed to resolve import "./classify"`. The kickoff run printed: `Error: Failed to resolve import "./classify" from "src/render/classify.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** Regular expressions for the kinds (`\p{Script=Han}` for the Hanzi grid); `resolveUrl` lets the URL parser resolve first, then judges only the result, so nothing the parser strips can smuggle a scheme past it.

  Create `src/render/classify.ts`:

  ```ts
  // What kind of value a side holds, and where its URLs point. Pure: no DOM, React or DOMPurify, so
  // src/convert may import it too.

  export type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown';

  const TTS = /^tts:/i;
  const SOUND = /^\[sound:([^\]]+)\]$/;
  const SMILES = /^smiles:/i;
  const HANZI = /^\p{Script=Han}{1,6}$/u;

  /** The kind of a side's value (docs/deck-format.md, "Side values"). */
  export function classifyValue(value: string): ValueKind {
    const text = value.trim();
    if (TTS.test(text)) return 'tts';
    if (SOUND.test(text)) return 'sound';
    if (SMILES.test(text)) return 'smiles';
    if (HANZI.test(text)) return 'hanzi';
    return 'markdown';
  }

  /** The text after a `tts:` or `smiles:` prefix, or the URL inside `[sound:…]`. */
  export function valueBody(value: string): string {
    const text = value.trim();
    const sound = SOUND.exec(text);
    if (sound) return sound[1].trim();
    if (TTS.test(text)) return text.slice(4).trim();
    if (SMILES.test(text)) return text.slice(7).trim();
    return text;
  }

  /**
   * A URL a deck names, made absolute: resolved against the deck file's URL first, then kept only if
   * it is https, or on the app's own site for a bundled deck (whose site is http on a test server).
   * Anything else (http:, javascript:, data:, whatever control characters hid) gives "".
   */
  export function resolveUrl(url: string, deckUrl: string): string {
    const text = url.trim();
    if (!text) return '';
    let resolved: URL;
    let base: URL;
    try {
      base = new URL(deckUrl);
      resolved = new URL(text, base);
    } catch {
      return '';
    }
    if (resolved.protocol === 'https:') return resolved.href;
    const app = globalThis.location?.origin;
    return app && base.origin === app && resolved.origin === app ? resolved.href : '';
  }

  const MARKDOWN_IMAGE = /!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g;
  const HTML_SRC = /<(?:img|audio|source|video)\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

  /** The image and audio URLs a value names, as written (unresolved), each once, in order. */
  export function mediaRefs(value: string): string[] {
    const found: string[] = [];
    const sound = SOUND.exec(value.trim());
    if (sound) found.push(sound[1].trim());
    for (const match of value.matchAll(MARKDOWN_IMAGE)) found.push(match[1] ?? match[2]);
    for (const match of value.matchAll(HTML_SRC)) found.push(match[1] ?? match[2] ?? match[3]);
    return [...new Set(found.filter(Boolean))];
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 classify side values and resolve their URLs, https only

  classifyValue names a value's kind: tts:, [sound:], smiles:, one to six
  Hanzi and nothing else, or Markdown. resolveUrl resolves a URL against the
  deck file's URL first, then keeps it only if it is https (or, for a
  bundled deck, on the app's own site), so a tab, newline or control
  character can't hide a javascript: or data: scheme (council S4). mediaRefs
  lists the images and sounds a value names. Pure, so src/convert can use it.

  The new test failed first: Error: Failed to resolve import "./classify" from "src/render/classify.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/classify.ts src/render/classify.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on `resolveUrl`, a sanitising boundary (council S9): failing closed (an unparseable URL gives ""), injection (each hiding trick in the test), network exposure (only https leaves the page; bundled decks stay on the site), the rest not applicable, with why. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 10: Render Markdown and code, clean it, then put the formulas in, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06, S07 set to "Phase 1, Task 9" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 9: Classify values and resolve their URLs

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 9: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 9: CI red`).

***

### Task 10: Render Markdown and code, clean it, then put the formulas in

**Tier:** 1 · **Scenarios:** S06 (formulas, code, images), S07

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./markdown" from "src/render/markdown.test.ts". Does the file exist?`), then `make test` (115 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the brief's post-sanitise string replacement became text-node insertion into a sanitised DOM fragment (DOMPurify with `RETURN_DOM_FRAGMENT`), with an app-made `span.math` around each formula and placeholders in attributes turned into TeX text; `overflow` is also a forbidden attribute and `mpadded` a forbidden tag; the forged-placeholder test fixes the nonce. Fix 75926e6, after the reviews and an automated security check.

**Ruling:** Co-Authored-By names the committing model.

**Ruling:** at the Tier 1 re-review cap, N1 and N5 (a formula placed under non-ordinary parents; TeX into `alt` outside DOMPurify's checks) and N2 (`renderMarkdown` fetching images itself) go to the phase-end list as Important, to be fixed before the phase PR: nothing deploys before the merge and no token exists until Phase 2. If confirmed exploitable on a real browser, Critical to Dan.

**Files:**
- Create: `src/render/markdown.ts`
- Modify: `package.json`, `package-lock.json` (marked 18.2.1, marked-highlight 2.2.4, DOMPurify 3.4.18, KaTeX 0.19.1, highlight.js 11.12.0)
- Test: `src/render/markdown.test.ts`, `src/render/sanitize.test.ts`

**Interfaces:**
- Consumes: Task 9: `resolveUrl`.
- Produces: `renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string`: marked (GFM, line breaks) with fenced code through highlight.js (bash, javascript, json, plaintext, python, r, sql, typescript, yaml), then DOMPurify with no `style` attribute, `SANITIZE_NAMED_PROPS` (ids and names prefixed `user-content-`), and forms, frames, embeds, styles, dialogs, image maps and SVG references removed; a hook passes every URL attribute through `resolveUrl`, adds `referrerpolicy="no-referrer"` to media and `target="_blank" rel="noopener noreferrer"` to links, and holds back the media `holdMedia` names (no `src`; `data-media-key` and `data-media-path` instead, for Task 15). Then each `$…$` and `$$…$$` goes in as KaTeX output (trust off, `maxSize: 10`) in place of a placeholder word carrying a random nonce. Importing the module calls `DOMPurify(window)`, so it needs a DOM (import `src/render/classify` from node-environment code instead).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S07's hostile deck (a script, an `onerror`, `javascript:` links in any case, KaTeX's `\href` and `\url`, iframes, forms, styles, SVG scripts and handlers), and the council's cases: style attributes, SVG and image-map links, dialogs, filter images and other URL attributes (S2), ids and names (S24), a formula too large (S12), and a forged formula placeholder. Then what must still render: formulas with their own styles, prices that aren't formulas (Review Focus 5), highlighted code, a relative image.

  Create `src/render/sanitize.test.ts`:

  ```ts
  // S07: a hostile deck. Nothing in it may run: no script, no event attribute, no javascript: link,
  // and KaTeX's \href stays text.
  import { describe, expect, it } from 'vitest';
  import { renderMarkdown } from './markdown';

  const DECK = 'https://raw.githubusercontent.com/someone/decks/main/evil.txt';

  function render(md: string): HTMLElement {
    const box = document.createElement('div');
    box.innerHTML = renderMarkdown(md, DECK);
    return box;
  }

  describe('S07: renderMarkdown removes everything that could run', () => {
    it('drops a <script> element and its content', () => {
      const html = renderMarkdown('hello <script>window.pwned = 1</script> world', DECK);
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toContain('pwned');
    });

    it('drops an onerror attribute but keeps the image', () => {
      const box = render('<img src="cat.png" onerror="window.pwned = 1">');
      const img = box.querySelector('img');
      expect(img?.getAttribute('onerror')).toBeNull();
      expect(img?.getAttribute('src')).toBe('https://raw.githubusercontent.com/someone/decks/main/cat.png');
      expect(box.innerHTML).not.toContain('pwned');
    });

    it('drops a javascript: link target, in Markdown and in HTML, whatever its case', () => {
      const box = render('[click](javascript:alert(1)) <a href="JaVaScRiPt:alert(2)">two</a> <a href="data:text/html,<b>x</b>">three</a>');
      const links = [...box.querySelectorAll('a')];
      expect(links).toHaveLength(3);
      for (const link of links) expect(link.getAttribute('href')).toBeNull();
      expect(box.innerHTML.toLowerCase()).not.toContain('javascript:');
    });

    it("renders KaTeX's \\href as text, with no link", () => {
      const box = render('$\\href{javascript:alert(1)}{click}$ and $\\url{javascript:alert(2)}$');
      expect(box.querySelector('a')).toBeNull();
      expect(box.innerHTML.toLowerCase()).not.toContain('href="javascript');
    });

    it('drops iframes, forms, styles, SVG scripts and SVG event handlers', () => {
      const html = renderMarkdown(
        '<iframe src="https://evil.example"></iframe><form action="https://evil.example"><input name="token"></form>' +
          '<style>body{display:none}</style><svg><script>alert(1)</script><a onclick="alert(2)"><text>x</text></a></svg>' +
          '<div onmouseover="alert(3)">hover</div>',
        DECK,
      );
      expect(html).not.toMatch(/<(iframe|form|input|style|script)/i);
      expect(html).not.toMatch(/on(click|mouseover)=/i);
      expect(html).toContain('hover');
    });

    it('opens kept links in a new tab without a referrer, and drops http: media', () => {
      const box = render('[docs](https://example.org/docs) ![x](http://example.org/x.png)');
      const link = box.querySelector('a');
      expect(link?.getAttribute('target')).toBe('_blank');
      expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(box.querySelector('img')?.getAttribute('src')).toBeNull();
    });

    it('S2: drops style attributes, so a deck cannot lay a fake prompt over the app', () => {
      const box = render('<div style="position:fixed;inset:0;z-index:9;background:url(https://evil.example/x.png)">Session expired</div>');
      expect(box.innerHTML).not.toMatch(/style=/i);
      expect(box.textContent).toBe('Session expired');
    });

    it('S2: SVG links, image maps, dialogs and filter images go; other URL attributes are resolved or dropped', () => {
      const box = render(
        '<svg><a href="javascript:alert(1)"><text>one</text></a><a xlink:href="http://evil.example"><text>two</text></a>' +
          '<filter><feImage href="https://evil.example/x.png"/></filter></svg>' +
          '<map name="m"><area href="https://evil.example" shape="rect"></map><dialog open>fake</dialog>' +
          '<video poster="javascript:alert(2)"></video><table background="poster.png"><tr><td>x</td></tr></table>',
      );
      const html = box.innerHTML.toLowerCase();
      expect(html).not.toContain('javascript:');
      expect(html).not.toContain('http://evil.example');
      expect(html).not.toMatch(/<(feimage|area|map|dialog)/);
      for (const link of box.querySelectorAll('a')) expect(link.getAttribute('href')).toBeNull();
      expect(box.querySelector('video')?.getAttribute('poster')).toBeNull();
      expect(box.querySelector('table')?.getAttribute('background')).toBe('https://raw.githubusercontent.com/someone/decks/main/poster.png');
    });

    it("S24: prefixes ids and names, so a deck's elements can't stand in for the app's", () => {
      const box = render('<div id="root">a</div><img name="root" src="x.png">');
      expect(box.querySelector('div')?.id).toBe('user-content-root');
      expect(box.querySelector('img')?.getAttribute('name')).toBe('user-content-root');
    });

    it('S12: caps the size of what a formula can draw', () => {
      const html = renderMarkdown('$\\rule{1000em}{1000em}$', DECK);
      const sizes = [...html.matchAll(/(?:width|height|border-right-width|border-top-width):\s*([\d.]+)em/g)].map((match) => Number(match[1]));
      expect(sizes.length).toBeGreaterThan(0);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(10);
    });

    it('puts formulas in after the cleaning, and a deck cannot name a formula slot', () => {
      const box = render('$x^2$ and MATHSLOT00N0X');
      expect(box.querySelector('.katex')).toBeTruthy();
      expect(box.querySelector('.katex [style]')).toBeTruthy();
      expect(box.textContent).toContain('MATHSLOT00N0X');
    });
  });
  ```

  Create `src/render/markdown.test.ts`:

  ````ts
  import { describe, expect, it } from 'vitest';
  import { renderMarkdown } from './markdown';

  const DECK = 'https://raw.githubusercontent.com/learner/decks/main/ml/concepts.md';

  describe('renderMarkdown', () => {
    it('S06: draws $…$ and $$…$$ formulas with KaTeX', () => {
      const inline = renderMarkdown('the sigmoid $\\sigma(z) = \\frac{1}{1+e^{-z}}$ squashes', DECK);
      expect(inline).toContain('class="katex"');
      expect(inline).toContain('squashes');
      const display = renderMarkdown('$$\nL = -\\sum_i y_i \\log \\hat{y}_i\n$$', DECK);
      expect(display).toContain('katex-display');
    });

    it('leaves prices alone: "$5 and $6" is not a formula', () => {
      const html = renderMarkdown('costs $5 and $6', DECK);
      expect(html).not.toContain('katex');
      expect(html).toContain('$5 and $6');
    });

    it('S06: highlights a fenced code block by its language', () => {
      const html = renderMarkdown('```python\ndf.groupby("g").size()\n```', DECK);
      expect(html).toContain('class="hljs language-python"');
      expect(html).toContain('<span class="hljs-string">"g"</span>');
    });

    it('S06: resolves a relative image against the deck file', () => {
      const box = document.createElement('div');
      box.innerHTML = renderMarkdown('![sigmoid](media/sigmoid.svg)', DECK);
      expect(box.querySelector('img')?.getAttribute('src')).toBe('https://raw.githubusercontent.com/learner/decks/main/ml/media/sigmoid.svg');
      expect(box.querySelector('img')?.getAttribute('alt')).toBe('sigmoid');
    });

    it('renders lists, emphasis and line breaks', () => {
      const html = renderMarkdown('1. *Protonate* the oxygen.\n2. Attack.', DECK);
      expect(html).toContain('<ol>');
      expect(html).toContain('<em>Protonate</em>');
      expect(renderMarkdown('one\ntwo', DECK)).toContain('<br>');
    });
  });
  ````

- [x] **Step 2: Run it; watch it fail.** `make test ARGS="src/render/sanitize.test.ts src/render/markdown.test.ts"`. Expected: FAIL, `Failed to resolve import "./markdown"`. The kickoff run printed: `Error: Failed to resolve import "./markdown" from "src/render/markdown.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** Deck HTML can't carry a style attribute (a deck could otherwise lay a fake sign-in prompt over the app, council S2), but KaTeX's output needs them: so the maths is rendered aside while marked runs, each formula's place kept by a placeholder word the cleaning leaves alone, and KaTeX's output goes in after DOMPurify. The placeholder carries a random nonce per render, so deck text can't name one. A small marked extension handles `$`/`$$` (marked-katex-extension 5.1.13 caps KaTeX below 0.19).

  Run:

  ```bash
  npm install --ignore-scripts --save-exact marked@18.2.1 marked-highlight@2.2.4 dompurify@3.4.18 katex@0.19.1 highlight.js@11.12.0
  ```

  Create `src/render/markdown.ts`:

  ```ts
  // Deck text to cleaned HTML: Markdown (marked) with code (highlight.js), then DOMPurify, then the
  // formulas (KaTeX, trust off), which go in after the cleaning so deck HTML can't carry the style
  // attributes KaTeX needs. Nothing a deck writes reaches the page any other way (Tier 1).
  import DOMPurify from 'dompurify';
  import hljs from 'highlight.js/lib/core';
  import bash from 'highlight.js/lib/languages/bash';
  import javascript from 'highlight.js/lib/languages/javascript';
  import json from 'highlight.js/lib/languages/json';
  import plaintext from 'highlight.js/lib/languages/plaintext';
  import python from 'highlight.js/lib/languages/python';
  import r from 'highlight.js/lib/languages/r';
  import sql from 'highlight.js/lib/languages/sql';
  import typescript from 'highlight.js/lib/languages/typescript';
  import yaml from 'highlight.js/lib/languages/yaml';
  import katex from 'katex';
  import { Marked, type TokenizerAndRendererExtension } from 'marked';
  import { markedHighlight } from 'marked-highlight';
  import { resolveUrl } from './classify';

  const LANGUAGES = { bash, javascript, json, plaintext, python, r, sql, typescript, yaml };
  for (const [name, language] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, language);

  /**
   * KaTeX with trust off (\href, \url, \includegraphics and \html… render as plain text) and its
   * sizes capped at 10em, so a formula can't cover the page.
   */
  function renderMath(tex: string, displayMode: boolean): string {
    return katex.renderToString(tex, { displayMode, throwOnError: false, trust: false, strict: 'ignore', maxSize: 10, output: 'htmlAndMathml' });
  }

  /**
   * The formulas of the render in progress. Each becomes a placeholder word the cleaning leaves
   * alone; the word carries a random nonce, so deck text can't name a slot.
   */
  let slots: { nonce: string; html: string[] } | null = null;

  function slot(tex: string, displayMode: boolean): string {
    if (!slots) return '';
    slots.html.push(renderMath(tex, displayMode));
    return `MATHSLOT${slots.nonce}N${slots.html.length - 1}X`;
  }

  const blockMath: TokenizerAndRendererExtension = {
    name: 'blockMath',
    level: 'block',
    start: (src) => src.match(/^\$\$/m)?.index,
    tokenizer(src) {
      const match = /^\$\$([\s\S]+?)\$\$[^\S\n]*(?:\n|$)/.exec(src);
      return match ? { type: 'blockMath', raw: match[0], text: match[1].trim() } : undefined;
    },
    renderer: (token) => `<div class="math-display">${slot(token.text as string, true)}</div>\n`,
  };

  const inlineMath: TokenizerAndRendererExtension = {
    name: 'inlineMath',
    level: 'inline',
    start: (src) => {
      const index = src.indexOf('$');
      return index < 0 ? undefined : index;
    },
    tokenizer(src) {
      const display = /^\$\$([^$]+?)\$\$/.exec(src);
      if (display) return { type: 'inlineMath', raw: display[0], text: display[1].trim(), display: true };
      // $…$ with no space just inside either $, and no digit right after the closing one ("$5 and $6").
      const inline = /^\$(?!\s)((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/.exec(src);
      return inline ? { type: 'inlineMath', raw: inline[0], text: inline[1], display: false } : undefined;
    },
    renderer: (token) => slot(token.text as string, token.display as boolean),
  };

  const marked = new Marked(
    markedHighlight({
      emptyLangClass: 'hljs',
      langPrefix: 'hljs language-',
      highlight(code, lang) {
        const language = hljs.getLanguage(lang) ? lang : 'plaintext';
        return hljs.highlight(code, { language }).value;
      },
    }),
    { gfm: true, breaks: true, extensions: [blockMath, inlineMath] },
  );

  /** Tags removed outright, with their content: forms, frames, embeds, styles, dialogs, image maps and SVG references. */
  const FORBID_TAGS = [
    'style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link',
    'meta', 'base', 'use', 'image', 'feImage', 'foreignObject', 'dialog', 'map', 'area',
  ];
  /** Attributes that hold a URL: each one goes through resolveUrl, and is dropped when that refuses it. */
  const URL_ATTRIBUTES = new Set(['src', 'href', 'xlink:href', 'poster', 'background', 'cite', 'action', 'formaction', 'data', 'longdesc', 'ping']);

  const purify = DOMPurify(window);
  let deckUrlForHook = '';
  /** For the render in progress: which resolved URLs are the deck's own media (held back, not loaded). */
  let holdForHook: ((url: string) => { key: string; path: string } | null) | null = null;
  const MEDIA_ELEMENTS = new Set(['img', 'audio', 'source', 'video']);

  // After DOMPurify has removed every dangerous attribute: resolve each URL attribute against the
  // deck file (dropping it when it isn't https), and open links in a new tab without a referrer.
  purify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return;
    node.removeAttribute('srcset');
    for (const name of node.getAttributeNames()) {
      if (!URL_ATTRIBUTES.has(name.toLowerCase())) continue;
      const resolved = resolveUrl(node.getAttribute(name) ?? '', deckUrlForHook);
      if (resolved) node.setAttribute(name, resolved);
      else node.removeAttribute(name);
    }
    if (node.hasAttribute('src')) node.setAttribute('referrerpolicy', 'no-referrer');
    // The deck's own media never loads from its URL: SideValue puts the device's copy in its place.
    const src = node.getAttribute('src');
    const held = src && holdForHook && MEDIA_ELEMENTS.has(node.localName) ? holdForHook(src) : null;
    if (held) {
      node.removeAttribute('src');
      node.setAttribute('data-media-key', held.key);
      node.setAttribute('data-media-path', held.path);
    }
    if (node.localName === 'a' && (node.hasAttribute('href') || node.hasAttribute('xlink:href'))) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });

  function nonce(): string {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  /**
   * A side's Markdown as HTML that is safe to insert: rendered, cleaned (no style attribute, no
   * script, every URL resolved, ids and names prefixed so they can't clash with the app's), and then
   * the formulas put back in their placeholders. `holdMedia` names the deck's own media: those
   * elements lose their src and carry data-media-key and data-media-path instead.
   */
  export function renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string {
    slots = { nonce: nonce(), html: [] };
    holdForHook = holdMedia ?? null;
    const current = slots;
    try {
      const html = marked.parse(md, { async: false });
      deckUrlForHook = deckUrl;
      const clean = purify.sanitize(html, { FORBID_TAGS, FORBID_ATTR: ['style'], ALLOW_DATA_ATTR: false, SANITIZE_NAMED_PROPS: true });
      return clean.replace(new RegExp(`MATHSLOT${current.nonce}N(\\d+)X`, 'g'), (_, index: string) => current.html[Number(index)] ?? '');
    } finally {
      slots = null;
      deckUrlForHook = '';
      holdForHook = null;
    }
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 render Markdown and code, clean it, then add the formulas

  renderMarkdown turns a side's Markdown into HTML with marked and
  highlight.js, and cleans it with DOMPurify: no script, event attribute,
  style attribute, form, frame, dialog or image map survives, every URL
  attribute is resolved against the deck file or dropped, and ids and names
  are prefixed (S07; council S2, S24). The formulas, drawn by KaTeX with
  trust off and sizes capped (S12), go in after the cleaning, so they keep
  their own styles. Prices like "$5 and $6" stay text.

  The new test failed first: Error: Failed to resolve import "./markdown" from "src/render/markdown.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/markdown.ts src/render/markdown.test.ts src/render/sanitize.test.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on the sanitising: injection (every path from deck text to HTML goes through `purify.sanitize`; KaTeX's output is the only HTML inserted after it, from `trust: false` with `maxSize`; the placeholder can't be forged without the nonce), failing closed (an unresolvable URL is removed, not kept), network exposure (`referrerpolicy` on media, `noopener noreferrer` on links), secrets and logging (not applicable: no token or log here, and why). Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 11: Speech: on-device voices unless online ones are allowed, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06, S07 set to "Phase 1, Task 10" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 10: Render Markdown and code, clean it, then put the formulas in

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 10: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 10: CI red`).

> **Ledger note** (phase end step 2, from the run ledger): Task 9's push was refused by the permission check (subagent), not retried, and Dan was asked; Dan approved a project-local allow rule, `Bash(git push)`, in the git-ignored `.claude/settings.local.json`. Task 10's push was refused again because it was chained (`cd && git push 2>&1 | tail`); a bare `git push` then succeeded, and the dispatch contract now says to push with exactly `git push`.

***

### Task 11: Speech: on-device voices unless online ones are allowed

**Tier:** 2 · **Scenarios:** S59

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./speech" from "src/render/speech.test.ts". Does the file exist?`), then `make test` (121 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the Cantonese guard and the local-first voice choice go beyond the listing, after review: the guard treats any tag whose language is `yue`, or that is `zh` with a `HK` or `MO` region (`zh-Hant-HK`, `yue-CN`, `zh-MO`), as Cantonese, and `pickVoice` sorts on-device voices ahead of online ones, so allowing online voices never displaces an on-device voice of the same language. The tests cover both and pin the utterance's `lang` and `rate`. Fix 8d2ce61.

**Ruling:** Co-Authored-By names the committing model; bb6e753's trailer says Opus 5.5, copied from the brief, and stays as it is (no history rewrites).

**Ruling:** when online voices are allowed, an on-device voice of the same language still wins.

**Files:**
- Create: `src/render/speech.ts`
- Test: `src/render/speech.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `type SpeakResult = 'spoken' | 'no-voice' | 'unsupported'`; `speak(text: string, lang: string, allowOnline: boolean): SpeakResult`; `pickVoice(voices: readonly SpeechSynthesisVoice[], lang: string, allowOnline: boolean): SpeechSynthesisVoice | null` (exact language first, then the same primary language, never a Cantonese voice for Mandarin); `loadVoices(timeoutMs?: number): Promise<SpeechSynthesisVoice[]>`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S59 with a fake `speechSynthesis` whose only Chinese voice is online; the Cantonese guard (Review Focus 4: a zh-HK voice must not read Mandarin); late-loading voices.

  Create `src/render/speech.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { loadVoices, pickVoice, speak } from './speech';

  const voice = (lang: string, localService: boolean, name = lang) => ({ lang, localService, name }) as SpeechSynthesisVoice;

  class FakeUtterance {
    voice: SpeechSynthesisVoice | null = null;
    lang = '';
    rate = 1;
    constructor(public text: string) {}
  }

  function fakeSpeech(voices: SpeechSynthesisVoice[]) {
    const synth = {
      getVoices: () => voices,
      speak: vi.fn(),
      cancel: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    return synth;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('S59: tts: on a browser whose only Chinese voice is online', () => {
    it('says "no-voice" while "Allow online voices" is off, and speaks nothing', () => {
      const synth = fakeSpeech([voice('zh-CN', false, 'Google 普通话'), voice('en-US', true)]);
      expect(speak('你好', 'zh-CN', false)).toBe('no-voice');
      expect(synth.speak).not.toHaveBeenCalled();
    });

    it('speaks with the online voice once it is allowed', () => {
      const synth = fakeSpeech([voice('zh-CN', false, 'Google 普通话'), voice('en-US', true)]);
      expect(speak('你好', 'zh-CN', true)).toBe('spoken');
      const utterance = synth.speak.mock.calls[0][0] as FakeUtterance;
      expect(utterance.text).toBe('你好');
      expect(utterance.voice?.name).toBe('Google 普通话');
    });
  });

  describe('pickVoice', () => {
    it('prefers an exact on-device match, then the same language in another region', () => {
      expect(pickVoice([voice('zh-TW', true), voice('zh-CN', true)], 'zh-CN', false)?.lang).toBe('zh-CN');
      expect(pickVoice([voice('zh_TW', true)], 'zh-CN', false)?.lang).toBe('zh_TW');
    });

    it('never reads Mandarin with a Cantonese voice', () => {
      expect(pickVoice([voice('zh-HK', true)], 'zh-CN', false)).toBeNull();
      expect(pickVoice([voice('zh-HK', true)], 'zh-HK', false)?.lang).toBe('zh-HK');
    });
  });

  describe('speak and loadVoices without speech synthesis', () => {
    it('says "unsupported"', () => {
      vi.stubGlobal('speechSynthesis', undefined);
      expect(speak('你好', 'zh-CN', true)).toBe('unsupported');
    });

    it('waits for voices that load late', async () => {
      let listener: (() => void) | undefined;
      let voices: SpeechSynthesisVoice[] = [];
      vi.stubGlobal('speechSynthesis', {
        getVoices: () => voices,
        addEventListener: (_: string, fn: () => void) => {
          listener = fn;
        },
        removeEventListener: vi.fn(),
      });
      const loading = loadVoices();
      voices = [voice('zh-CN', true)];
      listener?.();
      expect((await loading).map((v) => v.lang)).toEqual(['zh-CN']);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/speech.test.ts`. Expected: FAIL, `Failed to resolve import "./speech"`. The kickoff run printed: `Error: Failed to resolve import "./speech" from "src/render/speech.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** `localService` tells on-device voices from online ones.

  Create `src/render/speech.ts`:

  ```ts
  // tts: values, spoken by the browser's speech synthesis. On-device voices only, unless Settings'
  // "Allow online voices" is on: some browsers' voices send the text to an online service.

  export type SpeakResult = 'spoken' | 'no-voice' | 'unsupported';

  const norm = (tag: string): string => tag.replace(/_/g, '-').toLowerCase();

  /** Cantonese voices, which would read Mandarin text wrongly. */
  const CANTONESE = new Set(['zh-hk', 'yue', 'yue-hk']);

  /**
   * The voice to speak `lang` with: an exact language match first, then one with the same primary
   * language (never a Cantonese voice for Mandarin). Voices that aren't on the device count only
   * when allowOnline is true.
   */
  export function pickVoice(voices: readonly SpeechSynthesisVoice[], lang: string, allowOnline: boolean): SpeechSynthesisVoice | null {
    const want = norm(lang);
    const primary = want.split('-')[0];
    const usable = voices.filter((voice) => allowOnline || voice.localService);
    return (
      usable.find((voice) => norm(voice.lang) === want) ??
      usable.find((voice) => {
        const tag = norm(voice.lang);
        if (primary === 'zh' && !CANTONESE.has(want) && CANTONESE.has(tag)) return false;
        return tag.split('-')[0] === primary;
      }) ??
      null
    );
  }

  /** Speaks text in lang. 'no-voice' when no allowed voice speaks it; 'unsupported' without speech. */
  export function speak(text: string, lang: string, allowOnline: boolean): SpeakResult {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof globalThis.SpeechSynthesisUtterance === 'undefined') return 'unsupported';
    const voice = pickVoice(synth.getVoices(), lang, allowOnline);
    if (!voice) return 'no-voice';
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.85;
    synth.speak(utterance);
    return 'spoken';
  }

  /** The device's voices, waiting (up to timeoutMs) for browsers that load them after the page. */
  export function loadVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
    const synth = globalThis.speechSynthesis;
    if (!synth) return Promise.resolve([]);
    const now = synth.getVoices();
    if (now.length > 0) return Promise.resolve(now);
    return new Promise((resolve) => {
      const done = () => {
        synth.removeEventListener('voiceschanged', done);
        clearTimeout(timer);
        resolve(synth.getVoices());
      };
      const timer = setTimeout(done, timeoutMs);
      synth.addEventListener('voiceschanged', done);
    });
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 speak tts: values with on-device voices only

  speak uses only voices that run on the device (localService) unless
  "Allow online voices" is on, and says no-voice rather than falling back
  (S59). pickVoice prefers an exact language, then the same language in
  another region, and never reads Mandarin with a Cantonese voice.
  loadVoices waits for browsers that load their voices late.

  The new test failed first: Error: Failed to resolve import "./speech" from "src/render/speech.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 11
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/speech.ts src/render/speech.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 12: Draw SMILES, and clean the drawing, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S59 set to "Phase 1, Task 11" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 11: Speech: on-device voices unless online ones are allowed

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 11
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 11: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 11: CI red`).

***

### Task 12: Draw SMILES, and clean the drawing

**Tier:** 1 · **Scenarios:** S06 (SMILES)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./smiles" from "src/render/smiles.test.ts". Does the file exist?`), then `make test` (124 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/smiles.ts`
- Modify: `src/render/markdown.ts` (`cleanSvg`), `package.json`, `package-lock.json` (smiles-drawer 2.4.1)
- Test: `src/render/smiles.test.ts`

**Interfaces:**
- Consumes: Task 10: the module's DOMPurify instance and `FORBID_TAGS` in `src/render/markdown.ts`.
- Produces: `drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string>`: cleaned SVG markup that scales with its box (the drawn width becomes `max-width`), with no `<style>` element (smiles-drawer's fonts move to the app's CSS in Task 18, as the policy's `style-src-elem` requires); it rejects text that isn't SMILES. smiles-drawer loads on first use, as its own chunk. `cleanSvg(svg: Element): string` in `src/render/markdown.ts`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** A reaction drawn as one scalable SVG with no `<style>`; settings smuggled after a space never reach smiles-drawer; text that isn't SMILES is refused. jsdom has no canvas: smiles-drawer measures text with one and copes without it, so the test stubs `getContext`.

  Create `src/render/smiles.test.ts`:

  ```ts
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { drawSmiles } from './smiles';

  beforeEach(() => {
    // jsdom has no canvas; smiles-drawer only uses it to measure text, and copes without it.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  function parse(markup: string): SVGElement {
    const box = document.createElement('div');
    box.innerHTML = markup;
    const svg = box.querySelector('svg');
    if (!svg) throw new Error('no svg drawn');
    return svg;
  }

  describe('drawSmiles', () => {
    it('S06: draws a reaction as one scalable SVG', async () => {
      const svg = parse(await drawSmiles('CC(=O)O.OCC>>CC(=O)OCC.O', 'light'));
      expect(svg.getAttribute('width')).toBeNull();
      expect(svg.getAttribute('style')).toMatch(/^max-width:\d+px$/);
      expect(svg.querySelectorAll('svg').length).toBeGreaterThan(1);
      // The Content Security Policy allows no <style> element from deck text: the fonts are in the app's CSS.
      expect(svg.querySelector('style')).toBeNull();
    });

    it('draws only the first word, so text after a space is never read as settings', async () => {
      const markup = await drawSmiles('CCO>>CC=O __{"textAboveArrow":"INJECTED <img src=x onerror=alert(1)>"}__', 'dark');
      expect(markup).not.toContain('INJECTED');
      expect(markup).not.toContain('onerror');
    });

    it('refuses text that is not SMILES', async () => {
      await expect(drawSmiles('<img src=x onerror=alert(1)>', 'light')).rejects.toThrow();
      await expect(drawSmiles('   ', 'light')).rejects.toThrow('There is no SMILES to draw.');
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/smiles.test.ts`. Expected: FAIL, `Failed to resolve import "./smiles"`. The kickoff run printed: `Error: Failed to resolve import "./smiles" from "src/render/smiles.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** smiles-drawer's `SmiDrawer.draw(smiles, 'svg', theme, onDrawn, onError)`; only the first word of the value is passed, because smiles-drawer reads JSON settings (text above the arrow, say) from anything after a space. The `<style>` elements it writes go with the cleaning.

  Run:

  ```bash
  npm install --ignore-scripts --save-exact smiles-drawer@2.4.1
  ```

  Append to `src/render/markdown.ts`:

  ```ts
  /**
   * Cleans an SVG the app drew from deck text (a SMILES drawing): SVG only, no scripts, event
   * attributes or <style> elements (the drawing's fonts are in the app's own CSS).
   */
  export function cleanSvg(svg: Element): string {
    return purify.sanitize(svg.outerHTML, { USE_PROFILES: { svg: true }, FORBID_TAGS });
  }
  ```

  Create `src/render/smiles.ts`:

  ```ts
  // smiles: values, drawn as SVG by smiles-drawer, then cleaned before they reach the page.
  // smiles-drawer loads the first time a structure is drawn, so the first page loads faster.
  import type SmilesDrawerType from 'smiles-drawer';
  import { cleanSvg } from './markdown';

  let drawer: InstanceType<typeof SmilesDrawerType.SmiDrawer> | null = null;

  /**
   * Draws a SMILES string (a molecule, or with >> a reaction) as cleaned SVG markup. Only the first
   * word is drawn: smiles-drawer would read settings, as JSON, from text after a space.
   */
  export async function drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string> {
    const smiles = code.trim().split(/\s+/)[0] ?? '';
    if (!smiles) throw new Error('There is no SMILES to draw.');
    const { default: SmilesDrawer } = await import('smiles-drawer');
    const smilesDrawer = (drawer ??= new SmilesDrawer.SmiDrawer({}, {}));
    return new Promise((resolve, reject) => {
      try {
        smilesDrawer.draw(
          smiles,
          'svg',
          theme,
          (svg: SVGElement) => {
            // Scale with the card: the drawn width becomes a maximum, not a fixed size.
            const width = Math.round(Number.parseFloat(svg.getAttribute('width') ?? '')) || 400;
            svg.removeAttribute('width');
            svg.removeAttribute('height');
            svg.setAttribute('style', `max-width:${width}px`);
            resolve(cleanSvg(svg));
          },
          (error: unknown) => reject(error instanceof Error ? error : new Error(String(error))),
        );
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 draw SMILES structures and reactions, cleaned

  drawSmiles draws a smiles: value with smiles-drawer, loaded on first use,
  and passes the SVG through DOMPurify's SVG profile before it reaches the
  page, style elements removed (the policy allows only the app's CSS). Only
  the first word is drawn, so settings after a space can't reach the
  library. The drawing scales with the card.

  The new test failed first: Error: Failed to resolve import "./smiles" from "src/render/smiles.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/smiles.ts src/render/smiles.test.ts src/render/markdown.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on `drawSmiles` and `cleanSvg`: injection (the SVG is built by the library from parsed SMILES, then cleaned; the JSON-settings path is closed by taking the first word), failing closed (a parse error rejects; the caller shows text), the rest not applicable, each with its reason. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 13: Read public repos from GitHub, with one fake GitHub for every test, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06 set to "Phase 1, Task 12" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 12: Draw SMILES, and clean the drawing

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 12: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 12: CI red`).

**Built differently:** `drawSmiles` refuses a SMILES over 400 characters, or with more than 20 ring-closure numbers, before drawing (limits above the listing; `docs/deck-format.md` says so), after a hostile SMILES froze the tab for 94 s in review; the first-word test also draws `CCO __{not json}__`, which fails without the split; `cleanSvg`'s comment says it is only for smiles-drawer's own output. Fix 64cc8cc.

**Ruling:** Co-Authored-By names the committing model.

**Ruling:** SMILES limits: 400 characters and 20 ring-closure numbers; real recipe molecules are at most 88 characters and 16. Cost if wrong: a large natural product or a reaction with six or more ring systems shows as text, not a drawing.

***

### Task 13: Read public repos from GitHub, with one fake GitHub for every test

**Tier:** 1 · **Scenarios:** S11 (reading)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "../test/fake-github" from "src/github/read.test.ts". Does the file exist?`), then `make test` (139 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** `request()` refuses control characters and spaces in the raw path (before `new URL`), the deadline covers the body (one `send()` behind `request` and `requestJson`), a missing size is refused and the bytes read are checked against the cap, the blob sha is encoded in its path, and a body that isn't JSON gets a fixed sentence, not a quote of it, after review (commit 3522203). The code listing below is the first build; the repo's `src/github/client.ts` and `repo.ts` are the current ones.

**Ruling:** Co-Authored-By names the committing model.

**Ruling:** A fixed 30-second total per request stays for now; an idle deadline for big media on slow links is on the phase-end list. Cost if wrong: a 10 MB file on a link under about 3.6 Mbit/s is refused.

**Files:**
- Create: `src/github/types.ts`, `src/github/errors.ts`, `src/github/client.ts`, `src/github/raw.ts`, `src/github/repo.ts`, `src/github/index.ts`, `src/test/fake-github.ts`
- Test: `src/github/read.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `interface RepoRef { owner: string; repo: string; branch?: string; folder?: string }`; `interface RepoFile { path: string; sha: string; size: number }`; errors: `RateLimitError` (`readonly resetAt: Date`; `constructor(resetAt: Date)`), `NotFoundError(message)`, `StatusError` (`readonly status: number`; `constructor(status: number, path: string)`, message `GitHub answered ${status} for ${path}.`), `RequestTimeoutError()` (message `GitHub didn't answer within 30 seconds. Check the connection, then try again.`), `FileTooLargeError(path: string, bytes: number)`.
  `API_ORIGIN`, `REQUEST_TIMEOUT_MS = 30_000`; `request(path: string, init?: RequestInit): Promise<Response>`, which every request goes through: it refuses, before sending, a path that could leave the API (another host, a `//` start, a backslash, a `.` or `..` segment, council S17), sends `Accept: application/vnd.github+json` (unless given), `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`, gives up after REQUEST_TIMEOUT_MS (council R10), and maps 404 to `NotFoundError`, a rate-limit 403 or 429 to `RateLimitError`, anything else to `StatusError`; `requestJson<T>(path, init?): Promise<T>`.
  `APP_REPO`; `MAX_FILE_BYTES = 10_000_000`; `defaultBranch(ref: RepoRef): Promise<string>`; `listTree(ref: RepoRef): Promise<{ files: RepoFile[]; truncated: boolean }>` (one trees request; an empty repo, GitHub's 409, has no files; `truncated` is GitHub's word that the list is partial, council R19); `listFiles(ref)` (its files); `readBytes(ref, path): Promise<{ bytes: Uint8Array; sha: string }>` (the contents API; over 1 MB the blobs API; over MAX_FILE_BYTES `FileTooLargeError`, council S16); `readText(ref, path): Promise<{ text: string; sha: string }>`. In `raw.ts`: `rawPrefix(ref & { branch })`, `rawUrl(ref & { branch }, path)`, `repoPathFromRawUrl(url, ref & { branch }): string | null` (null outside the branch, for a climbing path, or a malformed `%`).
  `src/test/fake-github.ts` (council Y5; test-only, Phase 2 extends it): `FakeFile`, `FakeRepo`, `FakeResponse { status; body; headers? }`, `blobSha(bytes)`, `fakeToken()`, `class FakeGitHub` with `constructor({ repos })`, `requests`, `fetch`, `handle(method, url, headers, body): FakeResponse`, `file(owner, repo, path)`, `sha(owner, repo, path)`, `setFile(owner, repo, path, text | null)` and `answer(path, response)` (the next request for that path gets that answer, once). It answers GET for the repo, `git/trees/{branch|treeSha}?recursive=1`, `contents/{path}?ref=`, `git/blobs/{sha}`, `git/ref/heads/{b}` and `git/commits/{sha}`; 404 otherwise.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The reads against the shared fake GitHub, which the unit tests and (Task 23) the browser tests both use. The rate-limit cases are Review Focus 3's other half: GitHub's 60 an hour runs out, and the message says when it resets. Then the council's: a 30-second timeout (R10), an empty repo and a truncated tree (R19), a file over the size cap (S16), dot segments and backslashes refused (S17).

  Create `src/github/read.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub } from '../test/fake-github';
  import { request, REQUEST_TIMEOUT_MS } from './client';
  import { FileTooLargeError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
  import { rawPrefix, rawUrl, repoPathFromRawUrl } from './raw';
  import { defaultBranch, listFiles, listTree, readBytes, readText } from './repo';

  /** A fake api.github.com with these repos, in place of the global fetch. */
  function github(...repos: ConstructorParameters<typeof FakeGitHub>[0]['repos']): FakeGitHub {
    const fake = new FakeGitHub({ repos });
    vi.stubGlobal('fetch', vi.fn(fake.fetch));
    return fake;
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('listFiles', () => {
    it('S11: lists the files in a folder of the default branch, from one tree request', async () => {
      const fake = github({
        owner: 'learner',
        repo: 'chinese-decks',
        branch: 'main',
        files: [
          { path: 'README.md', text: '# Decks\n' },
          { path: 'hsk1/chapter-1.txt', text: '#columns:A|B\n' },
          { path: 'hsk1/audio/nihao.mp3', text: 'ID3' },
          { path: 'hsk10/x.txt', text: 'x' },
        ],
      });
      expect((await listFiles({ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1/' })).map((file) => file.path)).toEqual([
        'hsk1/audio/nihao.mp3',
        'hsk1/chapter-1.txt',
      ]);
      expect(fake.requests).toEqual(['/repos/learner/chinese-decks', '/repos/learner/chinese-decks/git/trees/main?recursive=1']);
    });

    it('asks for the default branch once per repo', async () => {
      const fake = github({ owner: 'learner', repo: 'once', branch: 'trunk', files: [] });
      expect(await defaultBranch({ owner: 'learner', repo: 'once' })).toBe('trunk');
      expect(await defaultBranch({ owner: 'Learner', repo: 'Once' })).toBe('trunk');
      expect(fake.requests).toHaveLength(1);
    });

    it('R19: an empty repo has no files, and a truncated tree says so', async () => {
      const fake = github({ owner: 'learner', repo: 'new', branch: 'main', files: [] });
      fake.answer('/repos/learner/new/git/trees/main', { status: 409, body: { message: 'Git Repository is empty.' } });
      expect(await listFiles({ owner: 'learner', repo: 'new', branch: 'main' })).toEqual([]);
      fake.answer('/repos/learner/new/git/trees/main', { status: 200, body: { truncated: true, tree: [{ path: 'a.txt', type: 'blob', sha: 's1', size: 3 }] } });
      expect(await listTree({ owner: 'learner', repo: 'new', branch: 'main' })).toEqual({ files: [{ path: 'a.txt', sha: 's1', size: 3 }], truncated: true });
    });
  });

  describe('readText and readBytes', () => {
    it('decode a UTF-8 file from the contents API, with its sha', async () => {
      const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/chapter 1.txt', text: '#columns:English|Hanzi\nhello|你好\n' }] });
      expect(await readText({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/chapter 1.txt')).toEqual({
        text: '#columns:English|Hanzi\nhello|你好\n',
        sha: fake.sha('learner', 'decks', 'hsk1/chapter 1.txt'),
      });
      expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/chapter%201.txt?ref=main']);
    });

    it('fall back to the blobs API for a file over 1 MB', async () => {
      const big = Buffer.alloc(1_100_000, 7);
      const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'media/big.png', bytes: big }] });
      const { bytes, sha } = await readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'media/big.png');
      expect(bytes.length).toBe(big.length);
      expect(sha).toBe(fake.sha('learner', 'decks', 'media/big.png'));
      expect(fake.requests[1]).toBe(`/repos/learner/decks/git/blobs/${sha}`);
    });

    it('S16: refuse a file over 10 MB before asking for its bytes', async () => {
      const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [] });
      fake.answer('/repos/learner/decks/contents/media/huge.mp3', { status: 200, body: { type: 'file', sha: 'h1', size: 12_000_000, encoding: 'none', content: '' } });
      await expect(readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'media/huge.mp3')).rejects.toBeInstanceOf(FileTooLargeError);
      expect(fake.requests).toHaveLength(1);
    });

    it('refuse a folder', async () => {
      const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [] });
      fake.answer('/repos/learner/decks/contents/hsk1', { status: 200, body: [{ type: 'file' }] });
      await expect(readText({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1')).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('request', () => {
    it('sends to api.github.com only, with no cookies and no referrer', async () => {
      const fetch = vi.fn(async () => new Response('{}'));
      vi.stubGlobal('fetch', fetch);
      await request('/rate_limit');
      const [input, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
      expect(String(input)).toBe('https://api.github.com/rate_limit');
      expect(init.credentials).toBe('omit');
      expect(init.referrerPolicy).toBe('no-referrer');
      expect(new Headers(init.headers).get('Accept')).toBe('application/vnd.github+json');
    });

    it('S17: refuses, before sending, a path that could leave the API: another host, a backslash, . or ..', async () => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      for (const path of ['//evil.example/x', 'https://evil.example/x', '/repos/a/../../user', '/repos/a/%2e%2e/b', '/repos/./b', '/repos\\a']) {
        await expect(request(path)).rejects.toThrow('Refused a request outside https://api.github.com.');
      }
      expect(fetch).not.toHaveBeenCalled();
    });

    it('maps a 404 to NotFoundError', async () => {
      github();
      await expect(listFiles({ owner: 'learner', repo: 'missing', branch: 'main' })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('maps the hourly limit to RateLimitError with the reset time', async () => {
      const fake = github();
      fake.answer('/repos/learner/busy', { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' } });
      const error = await defaultBranch({ owner: 'learner', repo: 'busy' }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(RateLimitError);
      expect((error as RateLimitError).resetAt.toISOString()).toBe('2025-12-01T00:00:00.000Z');
    });

    it('maps a 429 with retry-after to RateLimitError', async () => {
      vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z'), toFake: ['Date'] });
      const fake = github();
      fake.answer('/repos/learner/slow', { status: 429, body: {}, headers: { 'retry-after': '60' } });
      const error = await defaultBranch({ owner: 'learner', repo: 'slow' }).catch((e: unknown) => e);
      expect((error as RateLimitError).resetAt.toISOString()).toBe('2026-11-30T12:01:00.000Z');
    });

    it('names the status and path of any other failure, as StatusError', async () => {
      const fake = github();
      fake.answer('/repos/learner/broken', { status: 500, body: {} });
      const error = await defaultBranch({ owner: 'learner', repo: 'broken' }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(StatusError);
      expect((error as StatusError).status).toBe(500);
      expect((error as Error).message).toBe('GitHub answered 500 for /repos/learner/broken.');
    });

    it('R10: gives up after 30 seconds with RequestTimeoutError', async () => {
      vi.useFakeTimers();
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_input: URL, init: RequestInit) =>
            new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
        ),
      );
      const pending = request('/repos/learner/stalled').catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
      const error = await pending;
      expect(error).toBeInstanceOf(RequestTimeoutError);
      expect((error as Error).message).toBe("GitHub didn't answer within 30 seconds. Check the connection, then try again.");
    });
  });

  describe('raw URLs', () => {
    const ref = { owner: 'learner', repo: 'decks', branch: 'feature/x' };

    it('name a branch\'s files, and map a URL back to its repo path only inside that branch', () => {
      expect(rawPrefix(ref)).toBe('https://raw.githubusercontent.com/learner/decks/feature/x/');
      expect(rawUrl(ref, 'hsk 1/a.txt')).toBe('https://raw.githubusercontent.com/learner/decks/feature/x/hsk%201/a.txt');
      expect(repoPathFromRawUrl('https://raw.githubusercontent.com/learner/decks/feature/x/media/cat%201.png', ref)).toBe('media/cat 1.png');
      expect(repoPathFromRawUrl('https://raw.githubusercontent.com/someone/else/main/cat.png', ref)).toBeNull();
      expect(repoPathFromRawUrl('https://raw.githubusercontent.com/learner/decks/feature/x/bad%E0%A4%A.png', ref)).toBeNull();
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/read.test.ts`. Expected: FAIL, `Failed to resolve import "../test/fake-github"`. The kickoff run printed: `Error: Failed to resolve import "../test/fake-github" from "src/github/read.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** The only module that calls `fetch`. No `X-GitHub-Api-Version` header: it would make every public read a CORS preflight, and the API defaults to the same version. The timeout is an AbortController and a timer, joined to any signal the caller passes, so fake timers can test it. The fake is Phase 2's design minus sign-in and writes, so Phase 2 only adds members.

  Create `src/github/types.ts`:

  ```ts
  /** A deck repo in the Library: owner/repo, with an optional branch and folder. */
  export interface RepoRef {
    owner: string;
    repo: string;
    /** The default branch when absent. */
    branch?: string;
    /** A folder inside the repo, e.g. "hsk1"; the whole repo when absent. */
    folder?: string;
  }

  /** A file in a repo's tree. */
  export interface RepoFile {
    /** The path from the repo's root. */
    path: string;
    /** The git blob SHA: it changes exactly when the file's content does. */
    sha: string;
    size: number;
  }
  ```

  Create `src/github/errors.ts`:

  ```ts
  // The errors src/github throws, so screens can say what happened.

  /** GitHub's hourly request limit is used up (60 an hour per device without a token). */
  export class RateLimitError extends Error {
    readonly resetAt: Date;

    constructor(resetAt: Date) {
      super(`GitHub's hourly request limit is used up; it resets at ${resetAt.toISOString()}.`);
      this.name = 'RateLimitError';
      this.resetAt = resetAt;
    }
  }

  /** The repo, branch or file isn't there (or, for a private repo, can't be seen). */
  export class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'NotFoundError';
    }
  }

  /** Any other answer GitHub refused with: its status and the path, never a header or the body. */
  export class StatusError extends Error {
    readonly status: number;

    constructor(status: number, path: string) {
      super(`GitHub answered ${status} for ${path}.`);
      this.name = 'StatusError';
      this.status = status;
    }
  }

  /** GitHub didn't answer in time (REQUEST_TIMEOUT_MS); the request was abandoned. */
  export class RequestTimeoutError extends Error {
    constructor() {
      super("GitHub didn't answer within 30 seconds. Check the connection, then try again.");
      this.name = 'RequestTimeoutError';
    }
  }

  /** A file over MAX_FILE_BYTES, which the app won't read. */
  export class FileTooLargeError extends Error {
    readonly bytes: number;

    constructor(path: string, bytes: number) {
      super(`${path} is ${(bytes / 1_000_000).toFixed(1)} MB; the app reads files up to 10 MB.`);
      this.name = 'FileTooLargeError';
      this.bytes = bytes;
    }
  }
  ```

  Create `src/github/client.ts`:

  ```ts
  // The only code in the app that makes network requests. Every request goes through request(),
  // which can reach api.github.com and nowhere else (Tier 1).
  import { NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';

  export const API_ORIGIN = 'https://api.github.com';
  /** How long a request may wait for GitHub's answer before it is abandoned. */
  export const REQUEST_TIMEOUT_MS = 30_000;

  const REFUSED = `Refused a request outside ${API_ORIGIN}.`;

  /** True when a path would leave the API's own paths: a // start, a backslash, or a . or .. segment. */
  function unsafePath(path: string): boolean {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return true;
    const segments = path.split(/[?#]/)[0].split('/');
    return segments.some((segment) => {
      try {
        const decoded = decodeURIComponent(segment);
        return decoded === '.' || decoded === '..';
      } catch {
        return true;
      }
    });
  }

  /**
   * Sends one request to GitHub's API. `path` starts with "/" and may carry a query; anything that
   * could leave the API's paths is refused before it is sent. No cookies, no referrer, and at most
   * REQUEST_TIMEOUT_MS for the answer. Errors: a 404 is NotFoundError; a 403 or 429 for the rate
   * limit is RateLimitError; a timeout is RequestTimeoutError; any other failure is StatusError,
   * naming the status and the path, never a header or the response body.
   */
  export async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const url = new URL(path, API_ORIGIN);
    if (unsafePath(path) || url.origin !== API_ORIGIN) throw new Error(REFUSED);
    const headers = new Headers(init.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');

    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(new RequestTimeoutError()), REQUEST_TIMEOUT_MS);
    const outer = init.signal;
    if (outer) {
      if (outer.aborted) timeout.abort(outer.reason);
      else outer.addEventListener('abort', () => timeout.abort(outer.reason), { once: true });
    }
    let response: Response;
    try {
      response = await fetch(url, { ...init, headers, credentials: 'omit', referrerPolicy: 'no-referrer', signal: timeout.signal });
    } catch (error) {
      if (timeout.signal.reason instanceof RequestTimeoutError) throw timeout.signal.reason;
      throw error;
    } finally {
      clearTimeout(timer);
    }
    if (response.ok) return response;

    if (response.status === 404) throw new NotFoundError(`GitHub has nothing at ${url.pathname}.`);
    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      const retryAfter = Number(response.headers.get('retry-after'));
      if (remaining === '0' && reset > 0) throw new RateLimitError(new Date(reset * 1000));
      if (retryAfter > 0) throw new RateLimitError(new Date(Date.now() + retryAfter * 1000));
    }
    throw new StatusError(response.status, url.pathname);
  }

  /** request(), then the body as JSON. */
  export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    return (await request(path, init)).json() as Promise<T>;
  }
  ```

  Create `src/github/raw.ts`:

  ```ts
  // Where a repo's files live on raw.githubusercontent.com. Only names are built here: the app never
  // fetches these URLs (relative media goes through the API, readBytes); they are the URLs a deck's
  // relative links resolve against, and the keys media is stored under come from them.
  import type { RepoRef } from './types';

  const encodeSegments = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

  /** "https://raw.githubusercontent.com/{owner}/{repo}/{branch}/": the root of a branch's files. */
  export function rawPrefix(ref: RepoRef & { branch: string }): string {
    return `https://raw.githubusercontent.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/${encodeSegments(ref.branch)}/`;
  }

  /** The raw URL of a file in a branch. */
  export function rawUrl(ref: RepoRef & { branch: string }, path: string): string {
    return `${rawPrefix(ref)}${encodeSegments(path)}`;
  }

  /**
   * The repo path an absolute URL names, when it lies inside this branch's files; null for anything
   * else (another repo, another branch, a path that climbs out, or a malformed % escape).
   */
  export function repoPathFromRawUrl(url: string, ref: RepoRef & { branch: string }): string | null {
    const prefix = rawPrefix(ref);
    if (!url.startsWith(prefix)) return null;
    const rest = url.slice(prefix.length).split(/[?#]/)[0];
    try {
      const path = rest.split('/').map(decodeURIComponent).join('/');
      return path && !path.split('/').some((segment) => segment === '..' || segment === '.' || segment === '') ? path : null;
    } catch {
      return null;
    }
  }
  ```

  Create `src/github/repo.ts`:

  ```ts
  // Reading public deck repos: the default branch, the file list, and file contents.
  import { requestJson } from './client';
  import { FileTooLargeError, NotFoundError, StatusError } from './errors';
  import type { RepoFile, RepoRef } from './types';

  /** This app's own repo, whose decks/ folder the Library always lists (bundled with the app). */
  export const APP_REPO: RepoRef = { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' };

  /** The largest file the app reads, deck or media. */
  export const MAX_FILE_BYTES = 10_000_000;

  const repoPath = (ref: RepoRef): string => `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
  const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

  const branches = new Map<string, Promise<string>>();

  /** The repo's default branch, asked once per repo per session. */
  export function defaultBranch(ref: RepoRef): Promise<string> {
    const key = `${ref.owner}/${ref.repo}`.toLowerCase();
    let branch = branches.get(key);
    if (!branch) {
      branch = requestJson<{ default_branch: string }>(repoPath(ref)).then((repo) => repo.default_branch);
      branch.catch(() => branches.delete(key));
      branches.set(key, branch);
    }
    return branch;
  }

  /**
   * Every file in the repo's branch (the default one when the ref names none), inside its folder,
   * from one trees request. `truncated` is GitHub's word that the list is incomplete (a very large
   * repo), so a caller must not treat a missing file as deleted. An empty repo has no files.
   */
  export async function listTree(ref: RepoRef): Promise<{ files: RepoFile[]; truncated: boolean }> {
    const branch = ref.branch ?? (await defaultBranch(ref));
    let tree: { tree: { path: string; type: string; sha: string; size?: number }[]; truncated?: boolean };
    try {
      tree = await requestJson(`${repoPath(ref)}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    } catch (error) {
      // GitHub answers 409 for a repo with no commits yet.
      if (error instanceof StatusError && error.status === 409) return { files: [], truncated: false };
      throw error;
    }
    const folder = ref.folder?.replace(/^\/+|\/+$/g, '');
    const prefix = folder ? `${folder}/` : '';
    const files = tree.tree
      .filter((entry) => entry.type === 'blob' && entry.path.startsWith(prefix))
      .map((entry) => ({ path: entry.path, sha: entry.sha, size: entry.size ?? 0 }));
    return { files, truncated: tree.truncated === true };
  }

  /** listTree's files only. */
  export async function listFiles(ref: RepoRef): Promise<RepoFile[]> {
    return (await listTree(ref)).files;
  }

  function fromBase64(base64: string): Uint8Array {
    const binary = atob(base64.replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /**
   * A file's bytes and blob SHA, through the contents API; files over 1 MB through the blobs API.
   * A file over MAX_FILE_BYTES is refused with FileTooLargeError before its bytes are asked for.
   */
  export async function readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }> {
    const query = ref.branch ? `?ref=${encodeURIComponent(ref.branch)}` : '';
    const file = await requestJson<{ type?: string; sha: string; size?: number; encoding?: string; content?: string }>(
      `${repoPath(ref)}/contents/${encodePath(path)}${query}`,
    );
    if (Array.isArray(file) || file.type !== 'file') throw new NotFoundError(`${path} isn't a file.`);
    if ((file.size ?? 0) > MAX_FILE_BYTES) throw new FileTooLargeError(path, file.size ?? 0);
    if (file.encoding === 'base64' && file.content !== undefined) return { bytes: fromBase64(file.content), sha: file.sha };
    const blob = await requestJson<{ content: string }>(`${repoPath(ref)}/git/blobs/${file.sha}`);
    return { bytes: fromBase64(blob.content), sha: file.sha };
  }

  /** A text file (a deck), decoded as UTF-8, and its blob SHA. */
  export async function readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }> {
    const { bytes, sha } = await readBytes(ref, path);
    return { text: new TextDecoder('utf-8').decode(bytes), sha };
  }
  ```

  Create `src/github/index.ts`:

  ```ts
  // src/github: the only network code. Phase 1 reads public repos; Phase 2 adds the token and commits.
  export type { RepoFile, RepoRef } from './types';
  export { FileTooLargeError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
  export { API_ORIGIN, request, REQUEST_TIMEOUT_MS, requestJson } from './client';
  export { APP_REPO, defaultBranch, listFiles, listTree, MAX_FILE_BYTES, readBytes, readText } from './repo';
  export { rawPrefix, rawUrl, repoPathFromRawUrl } from './raw';
  ```

  Create `src/test/fake-github.ts`:

  ```ts
  // A stateful stand-in for api.github.com, shared by the unit tests (`vi.stubGlobal('fetch',
  // github.fetch)`) and the browser tests (e2e/fake-github.ts routes the page through `handle`). It
  // answers the reads src/github makes: the repo, trees, contents, blobs, the branch ref and commits.
  // Phase 2 adds sign-in, private repos and the Git Data API writes to this same class. Test-only:
  // nothing in the app imports it.
  import { createHash, randomUUID } from 'node:crypto';

  export interface FakeFile { path: string; text?: string; bytes?: Buffer }
  export interface FakeRepo { owner: string; repo: string; branch: string; files: FakeFile[] }
  export interface FakeResponse { status: number; body: unknown; headers?: Record<string, string> }

  /** A token made fresh for each test, so a search of the page's storage can't match anything else. */
  export function fakeToken(): string {
    return `fake-token-${randomUUID()}`;
  }

  /** Git's blob id: SHA-1 of "blob <size>\0" and the bytes. */
  export function blobSha(bytes: Uint8Array): string {
    return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  }

  const ONE_MB = 1024 * 1024;
  type Tree = Map<string, string>; // path → blob sha
  interface CommitObject { tree: string; parents: string[]; message: string }
  interface RepoState { def: FakeRepo; head: string }

  export class FakeGitHub {
    readonly requests: string[] = [];
    private readonly repos = new Map<string, RepoState>();
    private readonly blobs = new Map<string, Buffer>();
    private readonly trees = new Map<string, Tree>();
    private readonly commitObjects = new Map<string, CommitObject>();
    private readonly answers = new Map<string, FakeResponse>();

    constructor(opts: { repos: FakeRepo[] }) {
      for (const def of opts.repos) {
        const tree: Tree = new Map();
        for (const f of def.files) tree.set(f.path, this.putBlob(f.bytes ?? Buffer.from(f.text ?? '', 'utf8')));
        const head = this.putCommit({ tree: this.putTree(tree), parents: [], message: 'initial' });
        this.repos.set(this.repoKey(def.owner, def.repo), { def, head });
      }
    }

    /** The same handler as `handle`, as a drop-in for the global fetch. */
    readonly fetch: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      const headers: Record<string, string> = {};
      request.headers.forEach((value, name) => {
        headers[name] = value;
      });
      const body = request.method === 'GET' ? null : await request.text();
      const res = this.handle(request.method, request.url, headers, body);
      return new Response(res.status === 204 ? null : JSON.stringify(res.body), {
        status: res.status,
        headers: { 'content-type': 'application/json', ...res.headers },
      });
    };

    /** The text of a file at the branch head, or undefined. */
    file(owner: string, repo: string, path: string): string | undefined {
      const sha = this.sha(owner, repo, path);
      return sha === undefined ? undefined : this.blobs.get(sha)?.toString('utf8');
    }

    /** The blob sha of a file at the branch head, or undefined. */
    sha(owner: string, repo: string, path: string): string | undefined {
      const state = this.repos.get(this.repoKey(owner, repo));
      return state ? this.headTree(state).get(path) : undefined;
    }

    /** Another device's commit: sets (or, with null, deletes) one file and moves the head. */
    setFile(owner: string, repo: string, path: string, text: string | null): void {
      const state = this.mustRepo(owner, repo);
      const tree = new Map(this.headTree(state));
      if (text === null) tree.delete(path);
      else tree.set(path, this.putBlob(Buffer.from(text, 'utf8')));
      state.head = this.putCommit({ tree: this.putTree(tree), parents: [state.head], message: `edit ${path}` });
    }

    /** The next request for exactly this path (no query) gets this answer, once: a 403, a 409, a truncated tree. */
    answer(path: string, response: FakeResponse): void {
      this.answers.set(path, response);
    }

    handle(method: string, url: string, headers: Record<string, string>, body: string | null): FakeResponse {
      void headers;
      void body;
      const u = new URL(url);
      if (u.origin !== 'https://api.github.com') throw new TypeError(`fake GitHub: no route to ${u.origin}`);
      this.requests.push(`${u.pathname}${u.search}`);
      const canned = this.answers.get(u.pathname);
      if (canned) {
        this.answers.delete(u.pathname);
        return canned;
      }
      const path = decodeURIComponent(u.pathname);
      const m = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(path);
      if (!m || method !== 'GET') return notFound();
      const [, owner = '', repoName = '', rest = ''] = m;
      const state = this.repos.get(this.repoKey(owner, repoName));
      if (!state) return notFound();

      if (rest === '') {
        return { status: 200, body: { name: state.def.repo, full_name: `${state.def.owner}/${state.def.repo}`, private: false, default_branch: state.def.branch } };
      }
      let g = /^\/git\/trees\/(.+)$/.exec(rest);
      if (g) {
        const ref = g[1] ?? '';
        const tree = ref === state.def.branch ? this.headTree(state) : this.trees.get(ref);
        if (!tree) return notFound();
        const sha = ref === state.def.branch ? this.commit(state.head).tree : ref;
        return { status: 200, body: { sha, truncated: false, tree: treeEntries(tree, this.blobs, u.searchParams.has('recursive')) } };
      }
      g = /^\/git\/ref\/heads\/(.+)$/.exec(rest);
      if (g) {
        if (g[1] !== state.def.branch) return notFound();
        return { status: 200, body: { ref: `refs/heads/${state.def.branch}`, object: { type: 'commit', sha: state.head } } };
      }
      g = /^\/git\/commits\/([0-9a-f]{40})$/.exec(rest);
      if (g) {
        const c = this.commitObjects.get(g[1] ?? '');
        return c ? { status: 200, body: { sha: g[1], tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })), message: c.message } } : notFound();
      }
      g = /^\/git\/blobs\/([0-9a-f]{40})$/.exec(rest);
      if (g) {
        const b = this.blobs.get(g[1] ?? '');
        return b ? { status: 200, body: { sha: g[1], size: b.length, encoding: 'base64', content: b.toString('base64') } } : notFound();
      }
      g = /^\/contents\/(.+)$/.exec(rest);
      if (g) {
        const filePath = g[1] ?? '';
        const ref = u.searchParams.get('ref') ?? state.def.branch;
        if (ref !== state.def.branch) return notFound();
        const sha = this.headTree(state).get(filePath);
        const b = sha === undefined ? undefined : this.blobs.get(sha);
        if (sha === undefined || !b) return notFound();
        const big = b.length > ONE_MB;
        return {
          status: 200,
          body: { type: 'file', name: filePath.split('/').pop(), path: filePath, sha, size: b.length, encoding: big ? 'none' : 'base64', content: big ? '' : b.toString('base64') },
        };
      }
      return notFound();
    }

    private repoKey(owner: string, repo: string): string {
      return `${owner}/${repo}`.toLowerCase();
    }

    private mustRepo(owner: string, repo: string): RepoState {
      const state = this.repos.get(this.repoKey(owner, repo));
      if (!state) throw new Error(`fake GitHub: no repo ${owner}/${repo}`);
      return state;
    }

    private commit(sha: string): CommitObject {
      const c = this.commitObjects.get(sha);
      if (!c) throw new Error(`fake GitHub: no commit ${sha}`);
      return c;
    }

    private headTree(state: RepoState): Tree {
      return this.trees.get(this.commit(state.head).tree) ?? new Map();
    }

    private putBlob(bytes: Buffer): string {
      const sha = blobSha(bytes);
      this.blobs.set(sha, bytes);
      return sha;
    }

    private putTree(tree: Tree): string {
      const sha = createHash('sha1').update(JSON.stringify([...tree].sort())).digest('hex');
      this.trees.set(sha, new Map(tree));
      return sha;
    }

    private putCommit(c: CommitObject): string {
      const sha = createHash('sha1').update(JSON.stringify(c)).update(randomUUID()).digest('hex');
      this.commitObjects.set(sha, c);
      return sha;
    }
  }

  function notFound(): FakeResponse {
    return { status: 404, body: { message: 'Not Found' } };
  }

  function treeEntries(tree: Tree, blobs: Map<string, Buffer>, recursive: boolean): object[] {
    const entries: object[] = [];
    const dirs = new Set<string>();
    for (const [path, sha] of [...tree].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const parts = path.split('/');
      if (!recursive && parts.length > 1) {
        dirs.add(parts[0] ?? '');
        continue;
      }
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
      entries.push({ path, mode: '100644', type: 'blob', sha, size: blobs.get(sha)?.length ?? 0 });
    }
    for (const dir of [...dirs].sort()) entries.push({ path: dir, mode: '040000', type: 'tree', sha: createHash('sha1').update(dir).digest('hex') });
    return entries;
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(github): 🤖 read public deck repos through one request function

  src/github is the app's only network code: request() builds every URL
  from https://api.github.com and refuses, before sending, anything that
  could leave it (another host, a backslash, a . or .. segment); it sends no
  cookies and no referrer, and gives up after 30 seconds. listTree reads a
  folder's files from one trees request, saying when GitHub's list is
  partial; readText and readBytes read a file through the contents API (the
  blobs API over 1 MB), refusing files over 10 MB. A 404 is NotFoundError,
  the hourly limit RateLimitError with its reset time, anything else
  StatusError. One fake GitHub serves every test.

  The new test failed first: Error: Failed to resolve import "../test/fake-github" from "src/github/read.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/github/types.ts src/github/errors.ts src/github/client.ts src/github/raw.ts src/github/repo.ts src/github/index.ts src/test/fake-github.ts src/github/read.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on `src/github`: network exposure (one origin; other hosts, `//`, backslashes and dot segments refused before `fetch`, as the test shows), secrets (none in Phase 1; Phase 2 adds the token inside `request`), failing closed (any non-OK answer throws; a stalled request is abandoned), logging (errors name the status and path only, never a header or body), permissions (not applicable: public reads, no token). `raw.ts` only builds names: nothing fetches a raw URL. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 14: Keep decks, media and settings on the device, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S11 set to "Phase 1, Task 13" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 13: Read public repos from GitHub, with one fake GitHub for every test

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 13: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 13: CI red`).

***

### Task 14: Keep decks, media and settings on the device

**Tier:** 2 · **Scenarios:** S12 (storage)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "." from "src/store/store.test.ts". Does the file exist?`), then `make test` (150 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/store/types.ts`, `src/store/db.ts`, `src/store/decks.ts`, `src/store/media.ts`, `src/store/settings.ts`, `src/store/persist.ts`, `src/store/index.ts`
- Modify: `src/test/setup.ts` (fake-indexeddb), `package.json`, `package-lock.json` (idb 8.0.4; fake-indexeddb 6.2.8, dev)
- Test: `src/store/store.test.ts`

**Interfaces:**
- Consumes: Task 4: `Deck`; Task 13: `RepoRef`.
- Produces: `interface LoadedDeck` as `docs/architecture.md` gives it, plus `media?: Record<string, string>` (the relative media the deck names that its repo holds: repo path → blob SHA, from the last refresh); `interface Settings` and `DEFAULT_SETTINGS = { newPerDay: 20, retention: 0.9, autoplay: true, allowOnlineVoices: false, theme: 'system', autoSave: true }` in `src/store/settings.ts`, with `getSettings`, `saveSettings`, `listRepos`, `saveRepos`; `putDeck`, `getDeck`, `listDecks`, `removeDeck`.
  Media (council S3, S5): `mediaKey(repo: RepoRef | null, path: string, sha: string | null, deckId?: string): string` (`${owner}/${repo}@${branch}:${path}#${sha}`, no `#…` when the SHA isn't known; `local:${deckId}:${path}`); `MEDIA_TYPES` (`['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'] as const`); `sniffMediaType(bytes: Uint8Array): string | null` (by content only); `class MediaTypeError extends Error`; `putMedia(key: string, blob: Blob): Promise<void>` (stores the sniffed type; throws MediaTypeError for anything off the list); `getMedia(key)`, `hasMedia(key)`.
  In `src/store/db.ts`: `DB_NAME = 'flashcards'`, `DB_VERSION = 1`, `interface FlashcardsDB extends DBSchema` (stores `decks` keyed by `id`, `media` keyed by `url`, the key path holding the media key, `meta` with the keys `'settings'` and `'repos'`), `openDb()` whose upgrade creates each version's stores under `if (oldVersion < N)` (Phase 2 appends `if (oldVersion < 2)`), `type DbTrouble = 'blocking' | 'blocked' | 'failed'` and `onDbTrouble(listener): () => void` (on `blocking`, a newer version in another tab, this tab closes its connection so the upgrade goes through; council R4), `resetDb()` for tests. `askPersistentStorage(): Promise<boolean>` in `src/store/persist.ts` (council R22).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** fake-indexeddb behind every test (in `src/test/setup.ts`); each store test starts from `resetDb()`. The media key and allowlist (council S3, S5); a newer version opened elsewhere (`DB_VERSION + 1`, so the test holds in later phases) and a refused open (R4); the request for persistent storage (R22).

  Create `src/store/store.test.ts`:

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import type { Deck } from '../format';
  import {
    askPersistentStorage,
    DB_NAME,
    DB_VERSION,
    DEFAULT_SETTINGS,
    getDeck,
    getMedia,
    getSettings,
    hasMedia,
    listDecks,
    listRepos,
    mediaKey,
    MediaTypeError,
    onDbTrouble,
    openDb,
    putDeck,
    putMedia,
    removeDeck,
    resetDb,
    saveRepos,
    saveSettings,
    sniffMediaType,
  } from '.';
  import type { LoadedDeck } from '.';

  const deck: Deck = {
    format: 'table',
    settings: { deck: 'HSK 1', sides: ['English', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'English', reveal: ['Hanzi'] }] },
    cards: [{ values: { English: 'tea', Hanzi: '茶' }, tags: [] }],
    table: { separator: '|', html: false, headerLines: true },
  };

  const loaded = (path: string): LoadedDeck => ({
    id: `learner/decks@main:${path}`,
    repo: { owner: 'learner', repo: 'decks', branch: 'main' },
    path,
    url: `https://raw.githubusercontent.com/learner/decks/main/${path}`,
    sha: 'b1',
    deck,
    fetchedAt: '2026-11-30T12:00:00.000Z',
  });

  beforeEach(async () => {
    await resetDb();
  });

  describe('decks', () => {
    it('keeps a deck and gives it back as it was', async () => {
      await putDeck(loaded('hsk1.txt'));
      expect(await getDeck('learner/decks@main:hsk1.txt')).toEqual(loaded('hsk1.txt'));
      expect(await getDeck('nope')).toBeUndefined();
    });

    it('lists, replaces and removes decks', async () => {
      await putDeck(loaded('b.txt'));
      await putDeck(loaded('a.txt'));
      await putDeck({ ...loaded('a.txt'), sha: 'b2' });
      expect((await listDecks()).map((d) => [d.path, d.sha])).toEqual([
        ['a.txt', 'b2'],
        ['b.txt', 'b1'],
      ]);
      await removeDeck('learner/decks@main:a.txt');
      expect((await listDecks()).map((d) => d.path)).toEqual(['b.txt']);
    });
  });

  describe('media', () => {
    const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0]);

    it('S3: keys a file by repo, branch, path and blob sha, or by local deck', () => {
      expect(mediaKey({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/audio/nihao.mp3', 'abc123')).toBe('learner/decks@main:hsk1/audio/nihao.mp3#abc123');
      expect(mediaKey({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/audio/nihao.mp3', null)).toBe('learner/decks@main:hsk1/audio/nihao.mp3');
      expect(mediaKey(null, 'media/cat.png', null, 'local:pasted.txt')).toBe('local:local:pasted.txt:media/cat.png');
    });

    it('keeps a file by its key and gives back a Blob typed by its bytes', async () => {
      const key = mediaKey({ owner: 'learner', repo: 'decks', branch: 'main' }, 'audio/nihao.mp3', 'abc123');
      expect(await hasMedia(key)).toBe(false);
      await putMedia(key, new Blob([MP3], { type: 'text/html' }));
      const blob = await getMedia(key);
      expect(blob?.type).toBe('audio/mpeg');
      expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([...MP3]);
      expect(await hasMedia(key)).toBe(true);
    });

    it('S5: refuses anything that is not a picture or sound on the list, whatever it claims', async () => {
      await expect(putMedia('k', new Blob(['<html><script>alert(1)</script>'], { type: 'image/png' }))).rejects.toBeInstanceOf(MediaTypeError);
      expect(await hasMedia('k')).toBe(false);
    });

    it('S5: knows each allowed type by its bytes', () => {
      const bytes = (...values: (number | string)[]) => new Uint8Array(values.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));
      expect(sniffMediaType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
      expect(sniffMediaType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
      expect(sniffMediaType(bytes('GIF89a'))).toBe('image/gif');
      expect(sniffMediaType(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('image/webp');
      expect(sniffMediaType(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).toBe('audio/wav');
      expect(sniffMediaType(bytes('OggS'))).toBe('audio/ogg');
      expect(sniffMediaType(bytes(0, 0, 0, 0x20, 'ftypM4A '))).toBe('audio/mp4');
      expect(sniffMediaType(bytes('ID3'))).toBe('audio/mpeg');
      expect(sniffMediaType(bytes('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe('image/svg+xml');
      expect(sniffMediaType(bytes('<html><svg>'))).toBeNull();
      expect(sniffMediaType(bytes('%PDF-1.7'))).toBeNull();
    });
  });

  describe('trouble opening the database', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('R4: a newer version opened in another tab is let in, and the app is told to reload', async () => {
      const troubles: string[] = [];
      const stop = onDbTrouble((trouble) => troubles.push(trouble));
      await putDeck(loaded('a.txt'));
      const newer = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(DB_NAME, DB_VERSION + 1);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      expect(troubles).toEqual(['blocking']);
      newer.close();
      stop();
    });

    it('R4: a refused open is reported, and the next call tries again', async () => {
      const troubles: string[] = [];
      const stop = onDbTrouble((trouble) => troubles.push(trouble));
      const real = indexedDB;
      vi.stubGlobal('indexedDB', {
        open: () => {
          throw new DOMException('refused', 'InvalidStateError');
        },
      });
      await expect(openDb()).rejects.toThrow();
      await Promise.resolve();
      expect(troubles).toEqual(['failed']);
      vi.stubGlobal('indexedDB', real);
      await expect(openDb()).resolves.toBeTruthy();
      stop();
    });
  });

  describe('persistent storage', () => {
    it('R22: asks the browser to keep the storage, once it is not kept already', async () => {
      const persist = vi.fn(async () => true);
      vi.stubGlobal('navigator', { storage: { persisted: async () => false, persist } });
      expect(await askPersistentStorage()).toBe(true);
      expect(persist).toHaveBeenCalledTimes(1);
      vi.unstubAllGlobals();
    });
  });

  describe('settings and repos', () => {
    it('starts from the defaults and keeps what is saved', async () => {
      expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
      expect(DEFAULT_SETTINGS).toEqual({ newPerDay: 20, retention: 0.9, autoplay: true, allowOnlineVoices: false, theme: 'system', autoSave: true });
      await saveSettings({ ...DEFAULT_SETTINGS, allowOnlineVoices: true, theme: 'dark' });
      expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, allowOnlineVoices: true, theme: 'dark' });
    });

    it('keeps the Library repo list, empty at first', async () => {
      expect(await listRepos()).toEqual([]);
      await saveRepos([{ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1' }]);
      expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1' }]);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/store/store.test.ts`. Expected: FAIL, `Failed to resolve import "."` (no `src/store/index.ts` yet). The kickoff run printed: `Error: Failed to resolve import "." from "src/store/store.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** idb over IndexedDB. Media are stored as bytes and their sniffed type, not as a Blob or the type a file claims. `indexedDB.open` throwing (storage switched off) counts as a failed open, and a failed open isn't cached, so the next call tries again.

  Run:

  ```bash
  npm install --ignore-scripts --save-exact idb@8.0.4
  npm install --ignore-scripts --save-exact --save-dev fake-indexeddb@6.2.8
  ```

  Replace `src/test/setup.ts` with:

  ```ts
  // Runs before every test file: an in-memory IndexedDB (fake-indexeddb) for src/store, and React
  // Testing Library unmounting what a test rendered.
  import 'fake-indexeddb/auto';
  import { cleanup } from '@testing-library/react';
  import { afterEach } from 'vitest';

  afterEach(() => {
    cleanup();
  });
  ```

  Create `src/store/types.ts`:

  ```ts
  // A deck as the device keeps it: where it came from, and the deck itself.
  import type { Deck } from '../format';
  import type { RepoRef } from '../github';

  export interface LoadedDeck {
    /** `${owner}/${repo}@${branch}:${path}`, or `local:${name}` for a deck on this device only. */
    id: string;
    /** null for a deck imported to this device only. */
    repo: RepoRef | null;
    /** The file's path in its repo. */
    path: string;
    /** The deck file's own URL: relative media resolve against it. */
    url: string;
    /** The file's git blob SHA when read from GitHub; null otherwise. */
    sha: string | null;
    /** The relative media the deck names that its repo holds: repo path → blob SHA, from the last refresh. */
    media?: Record<string, string>;
    deck: Deck;
    /** When it was read, ISO 8601. */
    fetchedAt: string;
  }
  ```

  Create `src/store/db.ts`:

  ```ts
  // The IndexedDB database every store function opens. Each version's stores are created under
  // `if (oldVersion < N)`, so a later phase adds its version below without touching this one. A
  // newer version opened in another tab, a blocked open and a failed one are reported to listeners
  // (the app shows a banner), and this tab lets the newer version through (council R4).
  import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
  import type { RepoRef } from '../github';
  import type { Settings } from './settings';
  import type { LoadedDeck } from './types';

  export const DB_NAME = 'flashcards';
  export const DB_VERSION = 1;

  export interface MediaRecord {
    /** The media key (mediaKey); the store's key path keeps its first name. */
    url: string;
    type: string;
    bytes: Uint8Array;
  }

  export interface FlashcardsDB extends DBSchema {
    decks: { key: string; value: LoadedDeck };
    media: { key: string; value: MediaRecord };
    meta: { key: 'settings' | 'repos'; value: Settings | RepoRef[] };
  }

  /**
   * What can go wrong opening the database: `blocking`, a newer version of the app wants it (this
   * tab closes its connection and should reload); `blocked`, an older tab holds it open; `failed`,
   * the browser refused (private browsing, storage full, a newer database after a rollback).
   */
  export type DbTrouble = 'blocking' | 'blocked' | 'failed';

  const listeners = new Set<(trouble: DbTrouble) => void>();

  /** Calls the listener on each DbTrouble; returns the unsubscribe. */
  export function onDbTrouble(listener: (trouble: DbTrouble) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function report(trouble: DbTrouble) {
    for (const listener of listeners) listener(trouble);
  }

  let opening: Promise<IDBPDatabase<FlashcardsDB>> | null = null;

  export function openDb(): Promise<IDBPDatabase<FlashcardsDB>> {
    if (!opening) {
      // indexedDB.open itself may throw (a browser with storage turned off): that's a failed open too.
      const open = () => openDB<FlashcardsDB>(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion) {
          if (oldVersion < 1) {
            db.createObjectStore('decks', { keyPath: 'id' });
            db.createObjectStore('media', { keyPath: 'url' });
            db.createObjectStore('meta');
          }
        },
        blocked() {
          report('blocked');
        },
        blocking() {
          // A newer version is waiting: let it in, and open again (at this version) on the next call.
          void attempt.then((db) => db.close());
          opening = null;
          report('blocking');
        },
        terminated() {
          opening = null;
        },
      });
      let attempt: Promise<IDBPDatabase<FlashcardsDB>>;
      try {
        attempt = open();
      } catch (error) {
        attempt = Promise.reject(error);
      }
      opening = attempt;
      attempt.catch(() => {
        if (opening === attempt) opening = null;
        report('failed');
      });
    }
    return opening;
  }

  /** Closes and deletes the database: for tests, so each starts empty. */
  export async function resetDb(): Promise<void> {
    const current = opening;
    opening = null;
    if (current) (await current.catch(() => null))?.close();
    await deleteDB(DB_NAME);
  }
  ```

  Create `src/store/decks.ts`:

  ```ts
  import { openDb } from './db';
  import type { LoadedDeck } from './types';

  export async function putDeck(deck: LoadedDeck): Promise<void> {
    await (await openDb()).put('decks', deck);
  }

  export async function getDeck(id: string): Promise<LoadedDeck | undefined> {
    return (await openDb()).get('decks', id);
  }

  /** Every deck on the device, ordered by id. */
  export async function listDecks(): Promise<LoadedDeck[]> {
    return (await openDb()).getAll('decks');
  }

  export async function removeDeck(id: string): Promise<void> {
    await (await openDb()).delete('decks', id);
  }
  ```

  Create `src/store/media.ts`:

  ```ts
  // Media files kept for offline study. Only pictures and sounds on one allowlist are kept, checked
  // by their bytes, never by name or by the type a file claims (council S5); each is stored under a
  // key naming where it came from (repo, branch, path and blob SHA; council S3).
  import type { RepoRef } from '../github';
  import { openDb } from './db';

  /** The media types the app keeps, everywhere media is stored. */
  export const MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'] as const;

  /** A file whose bytes aren't one of MEDIA_TYPES. */
  export class MediaTypeError extends Error {
    constructor(key: string) {
      super(`${key} isn't a picture or sound the app keeps (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV).`);
      this.name = 'MediaTypeError';
    }
  }

  const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
  const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

  /** The media type a file's bytes show, or null when it isn't one the app keeps. */
  export function sniffMediaType(bytes: Uint8Array): string | null {
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
    if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'image/gif';
    if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
    if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WAVE'), 8)) return 'audio/wav';
    if (startsWith(bytes, ascii('OggS'))) return 'audio/ogg';
    if (startsWith(bytes, ascii('ftyp'), 4)) return 'audio/mp4';
    if (startsWith(bytes, ascii('ID3')) || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return 'audio/mpeg';
    const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 1024)).replace(/^\uFEFF/, '').trimStart();
    if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml';
    return null;
  }

  /**
   * Where a media file came from: `${owner}/${repo}@${branch}:${path}#${sha}` for a repo's file
   * (no `#…` when the SHA isn't known yet), `local:${deckId}:${path}` for a deck on this device only.
   * `path` is the file's path from the repo's (or the local deck's) root.
   */
  export function mediaKey(repo: RepoRef | null, path: string, sha: string | null, deckId?: string): string {
    if (!repo) return `local:${deckId ?? ''}:${path}`;
    return `${repo.owner}/${repo.repo}@${repo.branch ?? ''}:${path}${sha ? `#${sha}` : ''}`;
  }

  /** Keeps a media file under its key, typed by its bytes; MediaTypeError for anything else. */
  export async function putMedia(key: string, blob: Blob): Promise<void> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const type = sniffMediaType(bytes);
    if (!type) throw new MediaTypeError(key);
    await (await openDb()).put('media', { url: key, type, bytes });
  }

  export async function getMedia(key: string): Promise<Blob | undefined> {
    const record = await (await openDb()).get('media', key);
    return record ? new Blob([record.bytes as Uint8Array<ArrayBuffer>], { type: record.type }) : undefined;
  }

  /** True when the media file is kept already, without reading its bytes into a Blob. */
  export async function hasMedia(key: string): Promise<boolean> {
    return (await (await openDb()).getKey('media', key)) !== undefined;
  }
  ```

  Create `src/store/settings.ts`:

  ```ts
  // The app's settings and the Library's list of deck repos, each one record in the meta store.
  import type { RepoRef } from '../github';
  import { openDb } from './db';

  export interface Settings {
    /** New cards a day in Review (Phase 2). */
    newPerDay: number;
    /** FSRS's target retention (Phase 2). */
    retention: number;
    /** Play audio when it appears. */
    autoplay: boolean;
    /** Let tts: use voices that send the text to an online service. */
    allowOnlineVoices: boolean;
    theme: 'system' | 'light' | 'dark';
    /** Commit progress automatically (Phase 2). */
    autoSave: boolean;
  }

  export const DEFAULT_SETTINGS: Settings = {
    newPerDay: 20,
    retention: 0.9,
    autoplay: true,
    allowOnlineVoices: false,
    theme: 'system',
    autoSave: true,
  };

  /** The saved settings, with any setting a newer version added filled from the defaults. */
  export async function getSettings(): Promise<Settings> {
    const saved = (await (await openDb()).get('meta', 'settings')) as Partial<Settings> | undefined;
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  export async function saveSettings(settings: Settings): Promise<void> {
    await (await openDb()).put('meta', settings, 'settings');
  }

  /** The deck repos the Library lists, besides this app's own decks. */
  export async function listRepos(): Promise<RepoRef[]> {
    return ((await (await openDb()).get('meta', 'repos')) as RepoRef[] | undefined) ?? [];
  }

  export async function saveRepos(repos: RepoRef[]): Promise<void> {
    await (await openDb()).put('meta', repos, 'repos');
  }
  ```

  Create `src/store/persist.ts`:

  ```ts
  // Asks the browser to keep this site's storage (decks, media, unsaved reviews) rather than clear
  // it when space runs low or the site goes unused (council R22). Phones may say no; the app works
  // either way.
  export async function askPersistentStorage(): Promise<boolean> {
    const storage = globalThis.navigator?.storage;
    if (!storage?.persist) return false;
    try {
      return (await storage.persisted?.()) || (await storage.persist());
    } catch {
      return false;
    }
  }
  ```

  Create `src/store/index.ts`:

  ```ts
  // src/store: what the device keeps, in IndexedDB (idb).
  export type { LoadedDeck } from './types';
  export type { Settings } from './settings';
  export { DB_NAME, DB_VERSION, onDbTrouble, openDb, resetDb, type DbTrouble } from './db';
  export { getDeck, listDecks, putDeck, removeDeck } from './decks';
  export { getMedia, hasMedia, MEDIA_TYPES, mediaKey, MediaTypeError, putMedia, sniffMediaType } from './media';
  export { askPersistentStorage } from './persist';
  export { DEFAULT_SETTINGS, getSettings, listRepos, saveRepos, saveSettings } from './settings';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(store): 🤖 keep decks, media and settings in IndexedDB

  src/store keeps what the device needs offline: decks as loaded, the
  settings with their defaults, the Library's repo list, and media under a
  key naming its repo, branch, path and blob SHA, stored only when its bytes
  show a picture or sound on one allowlist (council S3, S5). Version 1 of
  the database creates its stores under "if (oldVersion < 1)"; a newer
  version in another tab is let in and reported, and a failed open is
  reported too (R4). The app can ask the browser to keep the storage (R22).
  Tests run on fake-indexeddb.

  The new test failed first: Error: Failed to resolve import "." from "src/store/store.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/store/types.ts src/store/db.ts src/store/decks.ts src/store/media.ts src/store/settings.ts src/store/persist.ts src/store/index.ts src/store/store.test.ts src/test/setup.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 15: SideValue: draw any side by its kind, with the deck's media from the device, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S12 set to "Phase 1, Task 14" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 14: Keep decks, media and settings on the device

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 14: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 14: CI red`).

**Built differently:** the BOM regex in `media.ts` is the `\uFEFF` escape, not a literal character (ESLint's `no-irregular-whitespace`). After review, `mediaKey` percent-encodes its parts (slashes in a path kept), so a missing branch, or a `#` or `@` in a path, can't make two files share a key; the `ftyp` check takes only the audio brands (`M4A `, `M4B `, `M4P `, `F4A `, `F4B `), so an MP4 video is refused; `sniffMediaType` returns `MediaType`, the type of `MEDIA_TYPES`' members; the R22 test unstubs in `afterEach`. Commits def3ba7, 750a25c.

***

### Task 15: SideValue: draw any side by its kind, with the deck's media from the device

**Tier:** 1 · **Scenarios:** S06, S12 (media), S61 (media on first show)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./SideValue" from "src/render/render.test.tsx". Does the file exist?`), then `make test` (160 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/deckMedia.ts`, `src/render/SideValue.tsx`, `src/render/index.ts`
- Modify: `docs/architecture.md` (src/render built)
- Test: `src/render/render.test.tsx`

**Interfaces:**
- Consumes: Tasks 9–12: `classifyValue`, `valueBody`, `resolveUrl`, `renderMarkdown`, `drawSmiles`, `speak`; Task 13: `readBytes`, `repoPathFromRawUrl`, `FakeGitHub`; Task 14: `getMedia`, `putMedia`, `mediaKey`, `LoadedDeck`.
- Produces: `LOCAL_MEDIA_ROOT = 'https://local.invalid/'` and `localDeckUrl(deckId: string, path: string): string` (the URL a device-only deck's links resolve against); `interface DeckMediaRef { key: string; path: string }`; `deckMediaRef(deck: LoadedDeck, url: string): DeckMediaRef | null` (the key for a URL that is one of the deck's own files, inside its repo branch or local root; null otherwise, a path climbing into another repo included, council S3); `getDeckMedia(deck: LoadedDeck, ref: string): Promise<Blob | undefined>` (a stored file, from a link as the side writes it); `fetchDeckMedia(deck, ref): Promise<Blob | undefined>` (stored, or, for a repo deck online, fetched through the API on first show, checked and kept, council G8); `displayUrl(blob): Promise<{ url: string; revoke: boolean }>` (SVG as a `data:` URL, never a `blob:` document; anything else an object URL, council S5). `interface SideValueProps { value: string; deck: LoadedDeck; autoplay?: boolean; allowOnlineVoices?: boolean }` and `SideValue(props): JSX.Element`: a Play button for `tts:`, an audio player for `[sound:]`, a drawing for `smiles:` (a wrapper with `role="img"` named `Structure drawn from the SMILES <code>`), a 田字格 cell per Hanzi, cleaned Markdown otherwise. The `src/render` barrel.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S06 with every kind; the deck's own media held back, never loading from its URL; S12's media from the device, kept across a re-render; G8's first showing, fetched through the API and kept, an SVG shown as `data:`; G5's offline card whose picture was never shown, marked; and S3's climbing path, not the deck's media.

  Create `src/render/render.test.tsx`:

  ````tsx
  // S06: every kind of side drawn as its kind; a relative URL resolves against the deck file, and
  // media the store keeps is shown from the device.
  import { render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import type { Deck } from '../format';
  import { FakeGitHub } from '../test/fake-github';
  import { getMedia, mediaKey, putMedia, resetDb, type LoadedDeck } from '../store';
  import { SideValue } from './SideValue';

  vi.mock('./smiles', () => ({
    drawSmiles: vi.fn(async (code: string) => {
      if (code === 'not-smiles') throw new Error('bad');
      return `<svg viewBox="0 0 10 10"><style>.element{}</style></svg>`;
    }),
  }));

  const deckFile = 'https://raw.githubusercontent.com/learner/decks/main/hsk1/chapter-1.txt';
  const deck: Deck = {
    format: 'table',
    settings: { deck: 'HSK', sides: ['English', 'Hanzi'], key: ['Hanzi'], tts: 'zh-CN', directions: [{ prompt: 'English', reveal: ['Hanzi'] }] },
    cards: [],
  };
  const repo = { owner: 'learner', repo: 'decks', branch: 'main' };
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const loaded: LoadedDeck = {
    id: 'learner/decks@main:hsk1/chapter-1.txt',
    repo,
    path: 'hsk1/chapter-1.txt',
    url: deckFile,
    sha: 'b1',
    media: { 'hsk1/media/cat.png': 'catsha', 'hsk1/audio/nihao.mp3': 'mp3sha' },
    deck,
    fetchedAt: '2026-11-30T00:00:00Z',
  };

  beforeEach(async () => {
    await resetDb();
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:https://app/1'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  });

  describe('S06: SideValue draws each kind of value', () => {
    it('tts: a Play button that speaks in the deck language, or says why it can\'t', async () => {
      const synth = { getVoices: () => [{ lang: 'zh-CN', localService: false, name: 'online' }], speak: vi.fn(), cancel: vi.fn() };
      vi.stubGlobal('speechSynthesis', synth);
      vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
      const { rerender } = render(<SideValue value="tts:你好" deck={loaded} />);
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(screen.getByRole('status').textContent).toBe('No on-device voice speaks zh-CN. Settings can allow online voices.');
      rerender(<SideValue value="tts:你好" deck={loaded} allowOnlineVoices />);
      await userEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(synth.speak).toHaveBeenCalledTimes(1);
    });

    it("[sound:]: the deck's own sound waits for the device's copy, never loading from its URL", () => {
      const { container } = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} />);
      const audio = container.querySelector('audio');
      expect(audio?.getAttribute('src')).toBeNull();
      expect(audio?.dataset.mediaPath).toBe('hsk1/audio/nihao.mp3');
    });

    it("an image at a full address loads from it; the deck's own image is held back", () => {
      render(<SideValue value="![a cat](https://example.org/cat.png) ![a dog](media/cat.png)" deck={loaded} />);
      expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('https://example.org/cat.png');
      expect(screen.getByRole('img', { name: 'a dog' }).getAttribute('src')).toBeNull();
      expect(screen.getByRole('img', { name: 'a dog' }).dataset.mediaKey).toBe('learner/decks@main:hsk1/media/cat.png#catsha');
    });

    it('smiles: a drawn structure, or a message when it is not SMILES', async () => {
      render(<SideValue value="smiles:CCO" deck={loaded} />);
      expect(await screen.findByRole('img', { name: 'Structure drawn from the SMILES CCO' })).toBeTruthy();
      render(<SideValue value="smiles:not-smiles" deck={loaded} />);
      expect(await screen.findByText("Couldn't draw the SMILES not-smiles")).toBeTruthy();
    });

    it('1 to 6 Hanzi: one 田字格 cell per character', () => {
      const { container } = render(<SideValue value="谢谢" deck={loaded} />);
      expect([...container.querySelectorAll('.tzg')].map((cell) => cell.textContent)).toEqual(['谢', '谢']);
    });

    it('a formula and a code block', () => {
      const { container } = render(<SideValue value={'$e^{i\\pi} + 1 = 0$\n\n```sql\nSELECT 1;\n```'} deck={loaded} />);
      expect(container.querySelector('.katex')).toBeTruthy();
      expect(container.querySelector('code.hljs.language-sql')).toBeTruthy();
    });

    it('S12: media the device keeps is shown from it, and a re-render keeps it', async () => {
      await putMedia(mediaKey(repo, 'hsk1/media/cat.png', 'catsha'), new Blob([PNG]));
      const { rerender } = render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
      await waitFor(() => expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('blob:https://app/1'));
      // A re-render (the card revealing another side) keeps the device copy.
      rerender(<SideValue value="![a cat](media/cat.png)" deck={loaded} autoplay />);
      expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('blob:https://app/1');
    });

    it('G8: fetches a deck file through the API the first time it shows, keeps it, and shows an SVG as data:', async () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"/>';
      const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/media/dot.svg', text: svg }] }] });
      vi.stubGlobal('fetch', fake.fetch);
      const sha = fake.sha('learner', 'decks', 'hsk1/media/dot.svg') ?? '';
      const withSvg = { ...loaded, media: { 'hsk1/media/dot.svg': sha } };
      render(<SideValue value="![a dot](media/dot.svg)" deck={withSvg} />);
      await waitFor(() => expect(screen.getByRole('img', { name: 'a dot' }).getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/));
      expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/media/dot.svg?ref=main']);
      expect((await getMedia(mediaKey(repo, 'hsk1/media/dot.svg', sha)))?.type).toBe('image/svg+xml');
    });

    it("G5: offline, a deck file never shown isn't there, and says so", async () => {
      vi.stubGlobal('navigator', { ...navigator, onLine: false });
      render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
      const img = screen.getByRole('img', { name: 'a cat' });
      await waitFor(() => expect(img.classList.contains('media-missing')).toBe(true));
      expect(img.getAttribute('src')).toBeNull();
    });

    it("S3: a link climbing out of the repo is not the deck's media, and keeps its own URL", () => {
      render(<SideValue value="![elsewhere](../../../../other/repo/main/cat.png)" deck={loaded} />);
      const img = screen.getByRole('img', { name: 'elsewhere' });
      expect(img.dataset.mediaKey).toBeUndefined();
      expect(img.getAttribute('src')).toBe('https://raw.githubusercontent.com/other/repo/main/cat.png');
    });
  });
  ````

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/render.test.tsx`. Expected: FAIL, `Failed to resolve import "./SideValue"`. The kickoff run printed: `Error: Failed to resolve import "./SideValue" from "src/render/render.test.tsx". Does the file exist?`

- [x] **Step 3: Write the code.** Deck text reaches the DOM only as `renderMarkdown`'s or `cleanSvg`'s output, or as React text. The deck's own media never loads from its URL: `renderMarkdown` holds the `src` back, and an effect puts in a URL to the device's copy, fetching it through the API the first time. Each `dangerouslySetInnerHTML` object is memoised: React re-sets `innerHTML` whenever that prop is a new object, which would undo the media URLs on every re-render (a bug the listing run caught in the browser).

  Create `src/render/deckMedia.ts`:

  ```ts
  // A deck's own media: the files its relative links name, beside the deck. They are fetched through
  // GitHub's API the first time a card shows them, kept on the device under their media key, and
  // shown from there, online or not (council G8, S3). Media at a full address is left to the browser.
  import { readBytes, repoPathFromRawUrl } from '../github';
  import { getMedia, mediaKey, putMedia, type LoadedDeck } from '../store';
  import { resolveUrl } from './classify';

  /** The URL root of decks kept on this device only. `.invalid` never resolves, and SideValue never lets it load. */
  export const LOCAL_MEDIA_ROOT = 'https://local.invalid/';

  /** The URL a device-only deck's relative links resolve against. */
  export function localDeckUrl(deckId: string, path: string): string {
    return `${LOCAL_MEDIA_ROOT}${encodeURIComponent(deckId)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  export interface DeckMediaRef {
    key: string;
    path: string;
  }

  function decodePath(rest: string): string | null {
    try {
      const path = rest.split(/[?#]/)[0].split('/').map(decodeURIComponent).join('/');
      return path && !path.split('/').some((segment) => segment === '..' || segment === '.' || segment === '') ? path : null;
    } catch {
      return null; // a malformed % escape skips this one reference (council S3)
    }
  }

  /**
   * The media key and path for an absolute URL a deck names, when the URL is one of the deck's own
   * files: inside its repo branch (for a repo deck) or under its local root (for a device-only deck).
   * Null for anything else, a URL climbing into another repo included.
   */
  export function deckMediaRef(deck: LoadedDeck, url: string): DeckMediaRef | null {
    if (deck.repo) {
      const branch = deck.repo.branch;
      if (!branch) return null;
      const path = repoPathFromRawUrl(url, { ...deck.repo, branch });
      return path ? { path, key: mediaKey(deck.repo, path, deck.media?.[path] ?? null) } : null;
    }
    const prefix = `${LOCAL_MEDIA_ROOT}${encodeURIComponent(deck.id)}/`;
    if (!url.startsWith(prefix)) return null;
    const path = decodePath(url.slice(prefix.length));
    return path ? { path, key: mediaKey(null, path, null, deck.id) } : null;
  }

  /** A stored media file, from a link as the side writes it ("media/cat.png"). */
  export async function getDeckMedia(deck: LoadedDeck, ref: string): Promise<Blob | undefined> {
    const url = resolveUrl(ref, deck.url);
    const found = url ? deckMediaRef(deck, url) : null;
    return found ? getMedia(found.key) : undefined;
  }

  /**
   * The deck's media file: from the device if it's kept, otherwise (a repo deck, online, a file the
   * last refresh saw) fetched through the API, checked by its bytes, kept, and returned. Undefined
   * when it can't be had now.
   */
  export async function fetchDeckMedia(deck: LoadedDeck, ref: DeckMediaRef): Promise<Blob | undefined> {
    const kept = await getMedia(ref.key);
    if (kept) return kept;
    const branch = deck.repo?.branch;
    if (!deck.repo || !branch || deck.media?.[ref.path] === undefined) return undefined;
    if (globalThis.navigator?.onLine === false) return undefined;
    try {
      const { bytes, sha } = await readBytes({ ...deck.repo, branch }, ref.path);
      const key = mediaKey(deck.repo, ref.path, sha);
      await putMedia(key, new Blob([bytes as Uint8Array<ArrayBuffer>]));
      return await getMedia(key);
    } catch {
      return undefined; // over the size cap, not an allowed type, or GitHub unreachable
    }
  }

  /** A URL to show a kept file from: a data: URL for SVG (never a blob: document), an object URL otherwise. */
  export async function displayUrl(blob: Blob): Promise<{ url: string; revoke: boolean }> {
    if (blob.type !== 'image/svg+xml') return { url: URL.createObjectURL(blob), revoke: true };
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { url: `data:image/svg+xml;base64,${btoa(binary)}`, revoke: false };
  }
  ```

  Create `src/render/SideValue.tsx`:

  ```tsx
  // Draws one side's value by its kind (docs/deck-format.md, "Side values"). Deck text reaches the
  // DOM only as cleaned HTML from renderMarkdown or cleanSvg, or as React text. The deck's own media
  // never loads from its URL: renderMarkdown holds its src back, and SideValue puts in a URL to the
  // copy on the device, fetching it first if this is its first showing.
  import 'katex/dist/katex.min.css';
  import { useEffect, useMemo, useRef, useState } from 'react';
  import type { LoadedDeck } from '../store';
  import { classifyValue, resolveUrl, valueBody } from './classify';
  import { deckMediaRef, displayUrl, fetchDeckMedia } from './deckMedia';
  import { renderMarkdown } from './markdown';
  import { drawSmiles } from './smiles';
  import { speak, type SpeakResult } from './speech';

  export interface SideValueProps {
    value: string;
    deck: LoadedDeck;
    /** Speak a tts: value, or play a sound, as soon as it is drawn. */
    autoplay?: boolean;
    /** Settings' "Allow online voices". */
    allowOnlineVoices?: boolean;
  }

  const SPEECH_NOTES: Record<Exclude<SpeakResult, 'spoken'>, (lang: string) => string> = {
    'no-voice': (lang) => `No on-device voice speaks ${lang}. Settings can allow online voices.`,
    unsupported: () => "This browser can't speak text.",
  };

  function currentTheme(): 'light' | 'dark' {
    const chosen = document.documentElement.dataset.theme;
    if (chosen === 'light' || chosen === 'dark') return chosen;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /** Puts a URL to the device's copy into every held media element; marks the ones it can't have yet. */
  function useDeckMedia(box: React.RefObject<HTMLElement | null>, deck: LoadedDeck, key: string) {
    useEffect(() => {
      const root = box.current;
      if (!root) return;
      const made: string[] = [];
      let cancelled = false;
      for (const element of root.querySelectorAll<HTMLElement>('[data-media-key]')) {
        const ref = { key: element.dataset.mediaKey ?? '', path: element.dataset.mediaPath ?? '' };
        void fetchDeckMedia(deck, ref).then(async (blob) => {
          if (cancelled) return;
          if (!blob) {
            element.classList.add('media-missing');
            element.title = 'Not on this device yet: it is kept the first time it shows while online.';
            return;
          }
          const shown = await displayUrl(blob);
          if (shown.revoke) made.push(shown.url);
          if (!cancelled) element.setAttribute('src', shown.url);
        });
      }
      return () => {
        cancelled = true;
        for (const url of made) URL.revokeObjectURL(url);
      };
    }, [box, deck, key]);
  }

  function Speech({ text, lang, autoplay, allowOnlineVoices }: { text: string; lang: string; autoplay: boolean; allowOnlineVoices: boolean }) {
    const [note, setNote] = useState('');
    const say = () => {
      const result = speak(text, lang, allowOnlineVoices);
      setNote(result === 'spoken' ? '' : SPEECH_NOTES[result](lang));
    };
    // Autoplay stays quiet when it can't speak; pressing Play says why.
    useEffect(() => {
      if (autoplay) speak(text, lang, allowOnlineVoices);
    }, [autoplay, text, lang, allowOnlineVoices]);
    return (
      <>
        <button
          type="button"
          className="play"
          onClick={(event) => {
            event.stopPropagation();
            say();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
          </svg>
          <span>Play</span>
        </button>
        {note && <p className="note" role="status">{note}</p>}
      </>
    );
  }

  function Smiles({ code }: { code: string }) {
    const [drawn, setDrawn] = useState<{ code: string; svg: string | null; reason?: string } | null>(null);
    const markup = useMemo(() => ({ __html: drawn?.svg ?? '' }), [drawn]);
    useEffect(() => {
      let cancelled = false;
      drawSmiles(code, currentTheme()).then(
        (svg) => !cancelled && setDrawn({ code, svg }),
        (error: unknown) => !cancelled && setDrawn({ code, svg: null, reason: error instanceof Error ? error.message : undefined }),
      );
      return () => {
        cancelled = true;
      };
    }, [code]);
    if (!drawn || drawn.code !== code) return <code className="smiles-source">{code}</code>;
    if (drawn.svg === null) {
      // drawSmiles refuses a value over 400 characters or 20 ring closures (Task 12): its message says why.
      return (
        <p className="note">
          {`Couldn't draw the SMILES ${code}`}
          {drawn.reason ? <span className="note-reason">{` (${drawn.reason})`}</span> : null}
        </p>
      );
    }
    return <div className="smiles-drawing" role="img" aria-label={`Structure drawn from the SMILES ${code}`} dangerouslySetInnerHTML={markup} />;
  }

  /** One side's value, drawn as its kind. */
  export function SideValue({ value, deck, autoplay = false, allowOnlineVoices = false }: SideValueProps) {
    const box = useRef<HTMLDivElement>(null);
    const kind = classifyValue(value);
    const body = valueBody(value);
    const html = useMemo(() => (kind === 'markdown' ? renderMarkdown(value, deck.url, (url) => deckMediaRef(deck, url)) : ''), [kind, value, deck]);
    // One object per html: React re-sets innerHTML whenever this prop is a new object, which would
    // undo the media URLs on every re-render.
    const markup = useMemo(() => ({ __html: html }), [html]);
    const soundUrl = kind === 'sound' ? resolveUrl(body, deck.url) : '';
    const soundRef = soundUrl ? deckMediaRef(deck, soundUrl) : null;
    useDeckMedia(box, deck, `${kind}:${html}:${soundUrl}`);

    useEffect(() => {
      if (!autoplay || kind !== 'sound') return;
      void box.current?.querySelector('audio')?.play().catch(() => undefined);
    }, [autoplay, kind, soundUrl]);

    return (
      <div className={`value v-${kind}`} ref={box}>
        {kind === 'tts' && <Speech text={body} lang={deck.deck.settings.tts ?? 'en'} autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} />}
        {kind === 'sound' &&
          (soundRef ? (
            <audio controls preload="none" data-media-key={soundRef.key} data-media-path={soundRef.path} />
          ) : soundUrl ? (
            <audio controls preload="none" src={soundUrl} />
          ) : (
            <p className="note">{`Can't play ${body}: use an https address or a path beside the deck.`}</p>
          ))}
        {kind === 'smiles' && <Smiles code={body} />}
        {kind === 'hanzi' && (
          <span className="hanzi-grid" lang="zh">
            {[...body].map((character, index) => (
              <span className="tzg" key={index}>
                {character}
              </span>
            ))}
          </span>
        )}
        {kind === 'markdown' && <div className="md" dangerouslySetInnerHTML={markup} />}
      </div>
    );
  }
  ```

  Create `src/render/index.ts`:

  ```ts
  // src/render: deck values to what the page shows. Importing this barrel loads DOMPurify, which
  // needs a DOM: pure code (src/convert) imports src/render/classify directly.
  export type { ValueKind } from './classify';
  export { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';
  export { deckMediaRef, displayUrl, fetchDeckMedia, getDeckMedia, LOCAL_MEDIA_ROOT, localDeckUrl, type DeckMediaRef } from './deckMedia';
  export { renderMarkdown } from './markdown';
  export { loadVoices, pickVoice, speak, type SpeakResult } from './speech';
  export { drawSmiles } from './smiles';
  export { SideValue, type SideValueProps } from './SideValue';
  ```

  In `docs/architecture.md`, replace:

  ```markdown
      REN["src/render: cleaned Markdown, KaTeX,<br/>code, SMILES, Hanzi grid, speech<br/>(Phase 1)"]:::planned
  ```

  with:

  ```markdown
      REN["src/render: cleaned Markdown, KaTeX,<br/>code, SMILES, Hanzi grid, speech<br/>(Phase 1, built)"]
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 draw any side by its kind, the deck's media from the device

  SideValue draws one side: a Play button for tts: (saying why when no
  allowed voice speaks the language), an audio player for [sound:], a
  SMILES drawing, a practice-grid cell per Hanzi, or cleaned Markdown with
  formulas and code (S06). A deck's own picture or sound never loads from
  its URL: the first time a card shows it, it is fetched through the API,
  checked by its bytes and kept (council G8, S5), then shown from the
  device, an SVG as a data: URL. Offline, one never shown is marked as not
  here yet (G5). src/render is now drawn as built.

  The new test failed first: Error: Failed to resolve import "./SideValue" from "src/render/render.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 15
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/deckMedia.ts src/render/SideValue.tsx src/render/index.ts src/render/render.test.tsx docs/architecture.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on the insertion points: the two `dangerouslySetInnerHTML` take only `renderMarkdown` and `cleanSvg` output; media keys come from `deckMediaRef`, which accepts only the deck's own branch or local root (a climbing path can't plant a file under another repo's key); stored media are typed by their bytes, and SVG is shown only through `data:` in an `<img>`; object URLs are revoked on unmount; secrets, permissions and logging not applicable, with why. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 16: Typed answers and pinyin tone numbers, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06, S12, S61 set to "Phase 1, Task 15" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 15: SideValue: draw any side by its kind, with the deck's media from the device

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 15
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 15: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 15: CI red`).

**Built differently:** after review (commit 2c9ff2b), a deck's own `[sound:]` audio autoplays when its device `src` is set, not at mount (it has none then); a fetched file is kept and looked up under the sha the deck names, not the sha the API returned; and a file refused by its bytes or size, or not found, is remembered for the session and not fetched again, its reason shown as the element's title (`mediaFailure`, `forgetMediaFailures` in `deckMedia.ts`). The code was written before its test; RED was shown afterwards by moving `SideValue.tsx` aside. Commits c49d617, 2c9ff2b.

***

### Task 16: Typed answers and pinyin tone numbers

**Tier:** 2 · **Scenarios:** S10

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./pinyin" from "src/study/typing.test.ts". Does the file exist?`), then `make test` (196 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/study/types.ts`, `src/study/pinyin.ts`, `src/study/typing.ts`
- Test: `src/study/typing.test.ts`

**Interfaces:**
- Consumes: Task 9: `classifyValue`.
- Produces: In `src/study/types.ts`: `StudyItem` as `docs/architecture.md` gives it plus `cardIndex: number` (the card's index in its deck: a flagged deck may repeat a key), `StartSide`, `PracticeOptions`, `Suggestion`, and `type Grade = 'again' | 'hard' | 'good' | 'easy'` already in Phase 1 (Phase 2 uses it, not a second copy). `pinyinFromNumbers(input: string): string`; `checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string }`; `typeable(value: string): boolean` (one line, Markdown or Hanzi, no media, code or formula, at most 60 characters).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S10 exactly as the spec gives it, then the conversion rules (the tone mark on a or e, the o of ou, else the last vowel; v and u: as ü after l and n; tone 5 neutral) and which sides can be typed.

  Create `src/study/typing.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { pinyinFromNumbers } from './pinyin';
  import { checkTyped, typeable } from './typing';

  describe('pinyinFromNumbers', () => {
    it.each([
      ['cha2', 'chá'],
      ['ni3 hao3', 'nǐ hǎo'],
      ['ni3hao3', 'nǐhǎo'],
      ['Zhong1guo2', 'Zhōngguó'],
      ['xie4xie5', 'xièxie'],
      ['xie4xie', 'xièxie'],
      ['gui4', 'guì'],
      ['liu2', 'liú'],
      ['dou1', 'dōu'],
      ['lv4', 'lǜ'],
      ['nu:3', 'nǚ'],
      ['xue2sheng', 'xuésheng'],
      ['er4', 'èr'],
      ['LAO3SHI1', 'LǍOSHĪ'],
      ['H2O', 'H2O'],
      ['tea', 'tea'],
    ])('%s → %s', (input, output) => {
      expect(pinyinFromNumbers(input)).toBe(output);
    });
  });

  describe('S10: typing the Pinyin for 茶 (chá)', () => {
    it('cha2 shows chá and suggests Good', () => {
      expect(checkTyped('cha2', 'chá')).toEqual({ suggestion: 'good', shown: 'chá' });
    });

    it('cha4, a wrong tone, shows chà and suggests Hard', () => {
      expect(checkTyped('cha4', 'chá')).toEqual({ suggestion: 'hard', shown: 'chà' });
    });

    it('tea suggests Again', () => {
      expect(checkTyped('tea', 'chá')).toEqual({ suggestion: 'again', shown: 'tea' });
    });
  });

  describe('checkTyped', () => {
    it('ignores case, spaces and punctuation', () => {
      expect(checkTyped('Thank you!', 'thank you').suggestion).toBe('good');
      expect(checkTyped('ni3hao3', 'nǐ hǎo').suggestion).toBe('good');
    });

    it('calls a one-letter slip Hard, but not in a two-letter answer', () => {
      expect(checkTyped('teacher', 'teachar').suggestion).toBe('hard');
      expect(checkTyped('goodby', 'goodbye').suggestion).toBe('hard');
      expect(checkTyped('ox', 'on').suggestion).toBe('again');
    });

    it('calls missing tone marks Hard', () => {
      expect(checkTyped('xiexie', 'xièxie').suggestion).toBe('hard');
    });

    it('keeps an answer with digits as typed when that matches better', () => {
      expect(checkTyped('Python3', 'Python3')).toEqual({ suggestion: 'good', shown: 'Python3' });
    });

    it('calls an empty answer Again', () => {
      expect(checkTyped('  ', 'chá').suggestion).toBe('again');
    });
  });

  describe('typeable', () => {
    it.each([
      ['nǐ hǎo', true],
      ['tea', true],
      ['茶', true],
      ['tts:茶', false],
      ['[sound:a.mp3]', false],
      ['smiles:CCO', false],
      ['1. one\n2. two', false],
      ['$\\sigma(z)$', false],
      ['`df.head()`', false],
      ['![cat](cat.png)', false],
      ['x'.repeat(61), false],
      ['', false],
    ])('%s → %s', (value, expected) => {
      expect(typeable(value)).toBe(expected);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/study/typing.test.ts`. Expected: FAIL, `Failed to resolve import "./pinyin"`. The kickoff run printed: `Error: Failed to resolve import "./pinyin" from "src/study/typing.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** Comparison ignores case, spaces, punctuation and Markdown emphasis; "close" is a tone-only difference or one edit (Levenshtein) in an answer of three or more characters. An answer is read both as typed and with tone numbers converted, and the better reading wins, so `Python3` stays `Python3`.

  Create `src/study/types.ts`:

  ```ts
  // The shapes Practice (Phase 1) and Review (Phase 2) share.

  /**
   * One card to study: which deck, which card (its index in the deck, since a flagged deck can
   * repeat a key, and its key), the side shown first, and the rest in order.
   */
  export interface StudyItem {
    deckId: string;
    cardIndex: number;
    key: string;
    prompt: string;
    reveal: string[];
  }

  export type StartSide = { kind: 'random' } | { kind: 'first' } | { kind: 'side'; side: string };

  export interface PracticeOptions {
    start: StartSide;
    /** Sides left out of play, by name, across every deck. */
    hidden: string[];
    order: 'shuffle' | 'deck';
  }

  /** The grade a typed answer suggests. */
  export type Suggestion = 'again' | 'hard' | 'good';

  /** The four grades, on keys 1 to 4 in Review. Practice shows Again and Got it (Good). */
  export type Grade = 'again' | 'hard' | 'good' | 'easy';
  ```

  Create `src/study/pinyin.ts`:

  ```ts
  // Pinyin typed with tone numbers ("ni3 hao3") becomes tone marks ("nǐ hǎo").

  const MARKS: Record<string, string> = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };

  /**
   * Marks one syllable with tone 1 to 4 (5 or none is neutral). The mark goes on a or e if there is
   * one, on the o of "ou", and otherwise on the last vowel.
   */
  function markSyllable(syllable: string, tone: number): string {
    const lower = syllable.toLowerCase();
    let index = lower.indexOf('a');
    if (index < 0) index = lower.indexOf('e');
    if (index < 0 && lower.includes('ou')) index = lower.indexOf('o');
    if (index < 0) {
      for (let i = lower.length - 1; i >= 0; i -= 1) {
        if ('iouü'.includes(lower[i])) {
          index = i;
          break;
        }
      }
    }
    if (index < 0 || tone < 1 || tone > 4) return syllable;
    const vowel = syllable[index];
    const marked = MARKS[vowel.toLowerCase()][tone - 1];
    return syllable.slice(0, index) + (vowel === vowel.toLowerCase() ? marked : marked.toUpperCase()) + syllable.slice(index + 1);
  }

  /** "cha2" → "chá", "Zhong1guo2" → "Zhōngguó", "lv4" and "lu:4" → "lǜ", "xie4xie5" → "xièxie". */
  export function pinyinFromNumbers(input: string): string {
    return input.replace(/([a-zA-ZüÜ:]+)([1-5])/g, (whole, letters: string, digit: string) => {
      const syllable = letters.replace(/u:/g, 'ü').replace(/U:/g, 'Ü').replace(/([lnLN])v/g, '$1ü').replace(/([lnLN])V/g, '$1Ü');
      if (!/[aeiouü]/i.test(syllable)) return whole;
      return markSyllable(syllable, Number(digit));
    });
  }
  ```

  Create `src/study/typing.ts`:

  ```ts
  // Typed answers: which sides can be typed, and how close a typed answer is (Q&A 8).
  import { classifyValue } from '../render/classify';
  import { pinyinFromNumbers } from './pinyin';
  import type { Suggestion } from './types';

  /** A short text side: one line, no media, code or formula, at most 60 characters. */
  export function typeable(value: string): boolean {
    const kind = classifyValue(value);
    if (kind !== 'markdown' && kind !== 'hanzi') return false;
    const text = value.trim();
    return text.length > 0 && text.length <= 60 && !/[\n$`<]|!\[|\[sound:/.test(text);
  }

  /** Spaces, punctuation and Markdown emphasis don't count, nor does case. */
  const IGNORED = /[\s.,!?;:'"`*_~()[\]{}\-–—’‘“”。，！？、；：（）《》·]/g;
  const compact = (text: string): string => text.normalize('NFC').toLowerCase().replace(IGNORED, '');
  const toneless = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');

  function distance(a: string, b: string): number {
    const x = [...a];
    const y = [...b];
    let previous = Array.from({ length: y.length + 1 }, (_, j) => j);
    for (let i = 1; i <= x.length; i += 1) {
      const row = [i];
      for (let j = 1; j <= y.length; j += 1) {
        row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      }
      previous = row;
    }
    return previous[y.length];
  }

  const RANK: Record<Suggestion, number> = { again: 0, hard: 1, good: 2 };

  function suggest(answer: string, expected: string): Suggestion {
    const a = compact(answer);
    const b = compact(expected);
    if (!a) return 'again';
    if (a === b) return 'good';
    if (toneless(a) === toneless(b)) return 'hard';
    if ([...b].length >= 3 && distance(a, b) <= 1) return 'hard';
    return 'again';
  }

  /**
   * Checks a typed answer: exact (ignoring case, spaces and punctuation) suggests Good; a wrong tone
   * or a one-letter slip, Hard; anything else, Again. Tone numbers are read as pinyin when that
   * scores at least as well, and `shown` is the answer as it was read ("cha2" → "chá").
   */
  export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string } {
    const converted = pinyinFromNumbers(typed);
    const asPinyin = suggest(converted, expected);
    const asTyped = suggest(typed, expected);
    return RANK[asPinyin] >= RANK[asTyped] ? { suggestion: asPinyin, shown: converted.trim() } : { suggestion: asTyped, shown: typed.trim() };
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(study): 🤖 check typed answers, with pinyin tone numbers

  pinyinFromNumbers turns tone numbers into marks (cha2 → chá, lv4 → lǜ,
  xie4xie5 → xièxie). checkTyped suggests Good for an exact answer, Hard for
  a wrong tone or a one-letter slip, Again otherwise, and shows the answer
  as it was read (S10); the grade stays the learner's. typeable picks the
  short text sides that can be typed; audio, diagrams, steps and code stay
  flip-only.

  The new test failed first: Error: Failed to resolve import "./pinyin" from "src/study/typing.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 16
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/study/types.ts src/study/pinyin.ts src/study/typing.ts src/study/typing.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 17: Practice sessions, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S10 set to "Phase 1, Task 16" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 16: Typed answers and pinyin tone numbers

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 16
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 16: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 16: CI red`).

***

### Task 17: Practice sessions

**Tier:** 2 · **Scenarios:** S08, S09

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./practice" from "src/study/practice.test.ts". Does the file exist?`), then `make test` (204 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/study/practice.ts`, `src/study/index.ts`
- Test: `src/study/practice.test.ts`

**Interfaces:**
- Consumes: Task 7: `studySides`, `cardKey` (the `src/format` barrel); Task 14: `LoadedDeck`; Task 16: the study types.
- Produces: `buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[]` (flagged decks included: Practice needs no keys, council G1); `requeueAgain(queue: StudyItem[], index: number): StudyItem[]` (a copy of `queue[index]` at `index + 4`, or at the end); `decksMissingSide(decks: LoadedDeck[], side: string): LoadedDeck[]`; the `src/study` barrel. Pure: nothing here reads or writes the store.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S08 and S09 with a seeded random source, so starts and shuffles repeat exactly; a flagged deck whose cards share a key, told apart by index.

  Create `src/study/practice.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import type { Deck } from '../format';
  import type { LoadedDeck } from '../store';
  import { buildPractice, decksMissingSide, requeueAgain } from './practice';
  import type { StudyItem } from './types';

  function loaded(id: string, sides: string[], rows: string[][], tags?: string): LoadedDeck {
    const deck: Deck = {
      format: 'table',
      settings: { deck: id, sides, key: [sides[0]], directions: [{ prompt: sides[0], reveal: sides.slice(1) }], ...(tags ? { tags } : {}) },
      cards: rows.map((row) => ({ values: Object.fromEntries(sides.filter((side) => side !== tags).map((side, i) => [side, row[i] ?? ''])), tags: [] })),
    };
    return { id, repo: null, path: `${id}.txt`, url: `https://example.org/${id}.txt`, sha: null, deck, fetchedAt: '2026-11-30T00:00:00Z' };
  }

  const hsk = loaded('hsk', ['English', 'Hanzi', 'Pinyin', 'Audio'], [
    ['hello', '你好', 'nǐ hǎo', 'tts:你好'],
    ['tea', '茶', 'chá', 'tts:茶'],
    ['thank you', '谢谢', 'xièxie', ''],
  ]);
  const reactions = loaded('reactions', ['Name', 'Steps'], [
    ['Fischer esterification', '1. Protonate.'],
    ['SN2', '1. Attack.'],
  ]);

  /** A seeded generator, so random starts and shuffles repeat exactly. */
  function seeded(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  describe('S08: Practice across two decks, starting from a side only one deck has', () => {
    it("starts that deck's cards from the named side and the other's from its first side", () => {
      const items = buildPractice([hsk, reactions], { start: { kind: 'side', side: 'Hanzi' }, hidden: [], order: 'deck' }, seeded(1));
      expect(items.map((item) => [item.deckId, item.prompt])).toEqual([
        ['hsk', 'Hanzi'],
        ['hsk', 'Hanzi'],
        ['hsk', 'Hanzi'],
        ['reactions', 'Name'],
        ['reactions', 'Name'],
      ]);
      expect(items[0]).toEqual({ deckId: 'hsk', cardIndex: 0, key: 'hello', prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] });
    });

    it('names the decks without that side, for the settings to say so', () => {
      expect(decksMissingSide([hsk, reactions], 'Hanzi').map((deck) => deck.id)).toEqual(['reactions']);
      expect(decksMissingSide([hsk, reactions], 'English').map((deck) => deck.id)).toEqual(['reactions']);
    });
  });

  describe('S09: random start side, Pinyin out of play, an Again', () => {
    const items = buildPractice([hsk], { start: { kind: 'random' }, hidden: ['Pinyin'], order: 'shuffle' }, seeded(7));

    it('draws prompts and reveals only from the sides in play that have a value', () => {
      expect(items).toHaveLength(3);
      for (const item of items) {
        expect(item.prompt).not.toBe('Pinyin');
        expect(item.reveal).not.toContain('Pinyin');
        expect([item.prompt, ...item.reveal].sort()).toEqual(item.key === 'thank you' ? ['English', 'Hanzi'] : ['Audio', 'English', 'Hanzi']);
      }
    });

    it('uses more than one start side over many cards', () => {
      const many = loaded('many', ['A', 'B', 'C'], Array.from({ length: 30 }, (_, i) => [`a${i}`, `b${i}`, `c${i}`]));
      const prompts = new Set(buildPractice([many], { start: { kind: 'random' }, hidden: [], order: 'deck' }, seeded(3)).map((item) => item.prompt));
      expect(prompts).toEqual(new Set(['A', 'B', 'C']));
    });

    it('brings an Again card back three cards later', () => {
      const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((key, cardIndex) => ({ deckId: 'x', cardIndex, key, prompt: 'A', reveal: [] }));
      expect(requeueAgain(queue, 1).map((item) => item.key)).toEqual(['a', 'b', 'c', 'd', 'e', 'b', 'f']);
    });

    it('puts an Again card at the end when fewer than three cards are left', () => {
      const queue: StudyItem[] = ['a', 'b', 'c'].map((key, cardIndex) => ({ deckId: 'x', cardIndex, key, prompt: 'A', reveal: [] }));
      expect(requeueAgain(queue, 1).map((item) => item.key)).toEqual(['a', 'b', 'c', 'b']);
    });
  });

  describe('buildPractice', () => {
    it('G1: studies a flagged deck whose cards repeat a key, telling the cards apart by index', () => {
      const repeated = loaded('repeated', ['Hanzi', 'English'], [['行', 'OK'], ['行', 'row']]);
      expect(buildPractice([repeated], { start: { kind: 'first' }, hidden: [], order: 'deck' }, seeded(1)).map((item) => [item.cardIndex, item.key])).toEqual([
        [0, '行'],
        [1, '行'],
      ]);
    });

    it('keeps deck order, never studies the tags side, and drops cards with no side in play', () => {
      const tagged = loaded('tagged', ['Front', 'Back', 'Tags'], [['cat', 'māo'], ['', '']], 'Tags');
      expect(buildPractice([tagged], { start: { kind: 'first' }, hidden: [], order: 'deck' }, seeded(1))).toEqual([
        { deckId: 'tagged', cardIndex: 0, key: 'cat', prompt: 'Front', reveal: ['Back'] },
      ]);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/study/practice.test.ts`. Expected: FAIL, `Failed to resolve import "./practice"`. The kickoff run printed: `Error: Failed to resolve import "./practice" from "src/study/practice.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** A card offers only the sides in play that have a value; a card with none is left out.

  Create `src/study/practice.ts`:

  ```ts
  // Practice: the spike's free mode. Pure, and it writes nothing: no schedule, no log (D4).
  import { cardKey, studySides } from '../format';
  import type { LoadedDeck } from '../store';
  import type { PracticeOptions, StudyItem } from './types';

  function shuffle<T>(items: T[], rand: () => number): T[] {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  /**
   * One study item per card of the ticked decks, flagged decks included (Practice needs no keys). Each card starts from the side the options name
   * (a random one, the first, or a named side; a card without the named side starts from its first),
   * among the sides in play that have a value, and reveals the others in deck order.
   */
  export function buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[] {
    const items: StudyItem[] = [];
    for (const loaded of decks) {
      const inPlay = studySides(loaded.deck).filter((side) => !opts.hidden.includes(side));
      for (const [cardIndex, card] of loaded.deck.cards.entries()) {
        const sides = inPlay.filter((side) => card.values[side]?.trim());
        if (sides.length === 0) continue;
        let prompt = sides[0];
        if (opts.start.kind === 'random') prompt = sides[Math.floor(rand() * sides.length)];
        else if (opts.start.kind === 'side' && sides.includes(opts.start.side)) prompt = opts.start.side;
        items.push({ deckId: loaded.id, cardIndex, key: cardKey(loaded.deck, card), prompt, reveal: sides.filter((side) => side !== prompt) });
      }
    }
    return opts.order === 'shuffle' ? shuffle(items, rand) : items;
  }

  /** Again: the card comes back three cards later (a copy goes in at index + 4, or at the end). */
  export function requeueAgain(queue: StudyItem[], index: number): StudyItem[] {
    const next = [...queue];
    next.splice(Math.min(index + 4, next.length), 0, { ...queue[index] });
    return next;
  }

  /** The ticked decks that have no side of this name, so the settings can say they start elsewhere. */
  export function decksMissingSide(decks: LoadedDeck[], side: string): LoadedDeck[] {
    return decks.filter((loaded) => !studySides(loaded.deck).includes(side));
  }
  ```

  Create `src/study/index.ts`:

  ```ts
  // src/study: practice sessions and typed answers (Phase 1); the FSRS queue comes in Phase 2.
  export type { Grade, PracticeOptions, StartSide, StudyItem, Suggestion } from './types';
  export { buildPractice, decksMissingSide, requeueAgain } from './practice';
  export { pinyinFromNumbers } from './pinyin';
  export { checkTyped, typeable } from './typing';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(study): 🤖 build Practice sessions across decks

  buildPractice makes one study item per card of the ticked decks, flagged
  decks included (council G1), each carrying its card's index: it starts
  from a random, first or named side among the sides in play that have a
  value (a deck without the named side starts from its first, and
  decksMissingSide names those decks for the settings; S08), reveals the
  rest in deck order, and shuffles or keeps deck order. requeueAgain brings
  an Again card back three cards later (S09). Nothing here writes anywhere.

  The new test failed first: Error: Failed to resolve import "./practice" from "src/study/practice.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 17
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/study/practice.ts src/study/index.ts src/study/practice.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 18: The app shell: routes, header, notices, shared data, Settings and About, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S08, S09 set to "Phase 1, Task 17" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 17: Practice sessions

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 17
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 17: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 17: CI red`).

***

### Task 18: The app shell: routes, header, notices, shared data, Settings and About

**Tier:** 2 · **Scenarios:** S59 (the setting)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./notices" from "src/ui/App.test.tsx". Does the file exist?`), then `make test` (210 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** the containment test (Step 3b) injects a card into the built page with `page.evaluate`, because no page draws cards yet, rather than loading a bundled test deck; Task 19 re-points it at a real Practice card. The code was written before its test, and RED was shown afterwards by moving `notices.ts` aside. A review fix (commit 349441c) made `setSettings` show the storage notice when the save is refused, and tests the `blocking`, `blocked` and `failed` notices (`src/ui/AppData.test.tsx`, `src/ui/notices.test.tsx`). Commits 54823ef, 349441c.

**Ruling:** Co-Authored-By names the committing model.

**Files:**
- Create: `src/ui/router.ts`, `src/ui/AppData.tsx`, `src/ui/Header.tsx`, `src/ui/notices.ts`, `src/ui/pages.tsx`, `src/ui/styles.css`, `src/ui/settings/SettingsPage.tsx`, `src/ui/about/AboutPage.tsx`
- Modify: `src/ui/App.tsx`
- Test: `src/ui/App.test.tsx` (replaces Task 1's)

**Interfaces:**
- Consumes: Task 14: `getSettings`, `saveSettings`, `listDecks`, `DEFAULT_SETTINGS`, `onDbTrouble`, `LoadedDeck`, `Settings`.
- Produces: `interface Route { path: string; params: URLSearchParams }`, `parseRoute(hash: string): Route` (default `/study`), `useRoute(): Route`, `href(path: string): string`, `navigate(path: string): void` in `src/ui/router.ts`; `interface Page { path: string; label: string; nav: boolean; Component: ComponentType }` and `PAGES: Page[]` in `src/ui/pages.tsx` (a later page is one entry, and may be `lazy(() => import(…))`: App renders it inside Suspense; an unknown route shows the first page); `Header({ current }: { current: string })` with an empty `<div className="header-end" />` for Phase 2's sign-in; `type Notice = 'update-ready' | 'close-other-tabs' | 'storage-failed' | 'stale-app'`, `NOTICE_TEXT`, `notify(notice | null)`, `useNotice()` and `watchForTrouble(): () => void` in `src/ui/notices.ts` (a banner with Reload for a newer version in another tab, an older one holding the database, storage refused, council R4, and a lazily loaded part of the app gone after an update, `vite:preloadError`, R18; nothing reloads on its own); `AppDataProvider` and `useAppData(): { decks: LoadedDeck[]; settings: Settings; ready: boolean; reloadDecks(): Promise<void>; setSettings(s: Settings): Promise<void> }` (storage refused: ready, with the defaults); `SettingsPage` (autoplay, Allow online voices, theme; Phase 2 adds its own fields) and `AboutPage` (what leaves the device, and the offline limits of media at a full address, council G5). The theme setting sets `data-theme` on `<html>` (none for "system").

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** Routing by hash, the nav, S59's setting (off at first, saved when turned on), the theme, and the two kinds of reload notice (council R4, R18).

  Replace `src/ui/App.test.tsx` with:

  ```tsx
  import { act, render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { DB_NAME, DB_VERSION, getSettings, openDb, resetDb } from '../store';
  import { App } from './App';
  import { notify } from './notices';
  import { parseRoute } from './router';

  beforeEach(async () => {
    notify(null);
    await resetDb();
    window.location.hash = '';
    delete document.documentElement.dataset.theme;
  });

  async function go(hash: string) {
    await act(async () => {
      window.location.hash = hash;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  }

  describe('App', () => {
    it('shows the app name as the page heading, and a nav of the pages', () => {
      render(<App />);
      expect(screen.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeTruthy();
      const nav = screen.getByRole('navigation', { name: 'Pages' });
      expect([...nav.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toContain('#/about');
    });

    it('shows the page the hash route names, and marks it in the nav', async () => {
      render(<App />);
      await go('#/about');
      expect(screen.getByRole('heading', { level: 2, name: 'About' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'About' }).getAttribute('aria-current')).toBe('page');
    });

    it('S59: "Allow online voices" is off at first, and saved on this device when turned on', async () => {
      render(<App />);
      await go('#/settings');
      const box = (await screen.findByRole('checkbox', { name: /Allow online voices/ })) as HTMLInputElement;
      await waitFor(() => expect(box.checked).toBe(false));
      await userEvent.click(box);
      await waitFor(async () => expect((await getSettings()).allowOnlineVoices).toBe(true));
    });

    it('applies the theme setting to the page', async () => {
      render(<App />);
      await go('#/settings');
      await userEvent.click(await screen.findByRole('radio', { name: 'Dark' }));
      expect(document.documentElement.dataset.theme).toBe('dark');
      await userEvent.click(screen.getByRole('radio', { name: 'Same as this device' }));
      expect(document.documentElement.dataset.theme).toBeUndefined();
    });
  });

  describe('notices that need a reload', () => {
    it('R18: a part of the app gone after an update offers a reload, and nothing reloads on its own', async () => {
      render(<App />);
      const event = new Event('vite:preloadError', { cancelable: true });
      await act(async () => {
        window.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
      expect(screen.getByRole('alert').textContent).toContain('The app was updated while this page was open. Reload to finish loading it.');
      expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    });

    it('R4: a newer version in another tab gets the database, and this tab is told to reload', async () => {
      render(<App />);
      await openDb();
      const newer = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(DB_NAME, DB_VERSION + 1);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('A newer version of the app is open in another tab.'));
      newer.close();
    });
  });

  describe('parseRoute', () => {
    it('reads the path and query after the #, defaulting to /study', () => {
      expect(parseRoute('')).toEqual({ path: '/study', params: new URLSearchParams() });
      const route = parseRoute('#/study?deck=learner%2Fdecks%40main%3Ahsk1.txt');
      expect(route.path).toBe('/study');
      expect(route.params.get('deck')).toBe('learner/decks@main:hsk1.txt');
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/App.test.tsx`. Expected: FAIL, `Failed to resolve import "./router"`. The kickoff run printed: `Error: Failed to resolve import "./notices" from "src/ui/App.test.tsx". Does the file exist?`

- [x] **Step 3: Write the code.** The spike's look, with system fonts only (nothing loads from another site), and smiles-drawer's fonts (Task 12 removed its `<style>` elements). Settings waits for the saved settings before it shows, so a change can't be overwritten by the first read (a race the listing run found).

  Create `src/ui/router.ts`:

  ```ts
  // Hash routes (#/study, #/library?…): GitHub Pages can't redirect paths, so addresses live after #.
  import { useSyncExternalStore } from 'react';

  export interface Route {
    path: string;
    params: URLSearchParams;
  }

  const subscribe = (onChange: () => void) => {
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  };

  /** The route in the address bar: "#/library?x=1" → { path: "/library", params: x=1 }. */
  export function parseRoute(hash: string): Route {
    const raw = hash.replace(/^#/, '') || '/study';
    const [path, query = ''] = raw.split('?');
    return { path: path.startsWith('/') ? path : `/${path}`, params: new URLSearchParams(query) };
  }

  /** The current route, re-rendering on every change of the hash. */
  export function useRoute(): Route {
    const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
    return parseRoute(hash);
  }

  /** The href for a route: href('/library') → "#/library". */
  export function href(path: string): string {
    return `#${path}`;
  }

  export function navigate(path: string): void {
    window.location.hash = path;
  }
  ```

  Create `src/ui/AppData.tsx`:

  ```tsx
  // The decks on the device and the settings, shared by every page.
  import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
  import { DEFAULT_SETTINGS, getSettings, listDecks, saveSettings, type LoadedDeck, type Settings } from '../store';

  export interface AppData {
    decks: LoadedDeck[];
    settings: Settings;
    /** False until the first read from the device has finished. */
    ready: boolean;
    reloadDecks(): Promise<void>;
    setSettings(settings: Settings): Promise<void>;
  }

  const AppDataContext = createContext<AppData | null>(null);

  /** Applies the theme setting: "system" follows the device; light and dark are fixed. */
  function applyTheme(theme: Settings['theme']) {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }

  export function AppDataProvider({ children }: { children: ReactNode }) {
    const [decks, setDecks] = useState<LoadedDeck[]>([]);
    const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
    const [ready, setReady] = useState(false);

    const reloadDecks = useCallback(async () => {
      setDecks(await listDecks().catch(() => []));
    }, []);

    const setSettings = useCallback(async (next: Settings) => {
      setSettingsState(next);
      await saveSettings(next);
    }, []);

    useEffect(() => {
      let cancelled = false;
      Promise.all([getSettings(), listDecks()]).then(
        ([savedSettings, savedDecks]) => {
          if (cancelled) return;
          setSettingsState(savedSettings);
          setDecks(savedDecks);
          setReady(true);
        },
        // Storage refused: the notice says so (watchForTrouble), and the app runs with the defaults.
        () => !cancelled && setReady(true),
      );
      return () => {
        cancelled = true;
      };
    }, []);

    useEffect(() => {
      applyTheme(settings.theme);
    }, [settings.theme]);

    const value = useMemo(() => ({ decks, settings, ready, reloadDecks, setSettings }), [decks, settings, ready, reloadDecks, setSettings]);
    return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
  }

  export function useAppData(): AppData {
    const data = useContext(AppDataContext);
    if (!data) throw new Error('useAppData needs an AppDataProvider above it.');
    return data;
  }
  ```

  Create `src/ui/Header.tsx`:

  ```tsx
  // The banner: the app's name and the nav. `header-end` is where later phases add sign-in.
  import { PAGES } from './pages';
  import { href } from './router';

  export function Header({ current }: { current: string }) {
    return (
      <header className="bar">
        <h1 className="brand">
          <a href={href('/study')}>Flashcards</a>
        </h1>
        <nav aria-label="Pages">
          {PAGES.filter((page) => page.nav).map((page) => (
            <a key={page.path} href={href(page.path)} aria-current={page.path === current ? 'page' : undefined}>
              {page.label}
            </a>
          ))}
        </nav>
        <div className="header-end" />
      </header>
    );
  }
  ```

  Create `src/ui/notices.ts`:

  ```ts
  // App-wide notices that need a reload: a newer version in another tab, an older one holding the
  // database, storage refused, or a part of the app that went missing after an update (council R4,
  // R18). The banner offers the reload; nothing reloads on its own, so no draft is lost.
  import { useSyncExternalStore } from 'react';
  import { onDbTrouble } from '../store';

  export type Notice = 'update-ready' | 'close-other-tabs' | 'storage-failed' | 'stale-app';

  export const NOTICE_TEXT: Record<Notice, string> = {
    'update-ready': 'A newer version of the app is open in another tab. Reload this one to keep going.',
    'close-other-tabs': 'An older copy of the app is open in another tab. Close it, then reload.',
    'storage-failed': "This browser won't let the app keep decks on the device (private browsing can do this). Decks you open won't be kept.",
    'stale-app': 'The app was updated while this page was open. Reload to finish loading it.',
  };

  let current: Notice | null = null;
  const listeners = new Set<() => void>();

  export function notify(notice: Notice | null): void {
    current = notice;
    for (const listener of listeners) listener();
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  /** The notice showing now, if any. */
  export function useNotice(): Notice | null {
    return useSyncExternalStore(subscribe, () => current, () => null);
  }

  /** Starts turning database trouble and failed lazy loads into notices; returns the stop. */
  export function watchForTrouble(): () => void {
    const stopDb = onDbTrouble((trouble) =>
      notify(trouble === 'blocking' ? 'update-ready' : trouble === 'blocked' ? 'close-other-tabs' : 'storage-failed'),
    );
    // Vite fires this when a lazily loaded part of the app is gone (an older build's file).
    const onPreloadError = (event: Event) => {
      event.preventDefault();
      notify('stale-app');
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => {
      stopDb();
      window.removeEventListener('vite:preloadError', onPreloadError);
    };
  }
  ```

  Create `src/ui/settings/SettingsPage.tsx`:

  ```tsx
  // Settings: each change is saved at once, on this device only.
  import { useAppData } from '../AppData';
  import type { Settings } from '../../store';

  export function SettingsPage() {
    const { settings, setSettings, ready } = useAppData();
    const change = (patch: Partial<Settings>) => void setSettings({ ...settings, ...patch });
    // Until the saved settings are read, a change could be overwritten by them.
    if (!ready) return <p className="note">Loading settings…</p>;
    return (
      <section className="page">
        <h2>Settings</h2>
        <p className="note">Saved on this device as you change them.</p>
        <label className="opt">
          <input type="checkbox" checked={settings.autoplay} onChange={(event) => change({ autoplay: event.target.checked })} />
          <span>
            Play audio when it appears
            <small>Speaks tts: sides and plays sounds as they are shown.</small>
          </span>
        </label>
        <label className="opt">
          <input type="checkbox" checked={settings.allowOnlineVoices} onChange={(event) => change({ allowOnlineVoices: event.target.checked })} />
          <span>
            Allow online voices
            <small>Some browsers' voices send the text to an online service to speak it. Off: only voices on this device are used.</small>
          </span>
        </label>
        <fieldset>
          <legend>Theme</legend>
          {(['system', 'light', 'dark'] as const).map((theme) => (
            <label className="opt" key={theme}>
              <input type="radio" name="theme" value={theme} checked={settings.theme === theme} onChange={() => change({ theme })} />
              <span>{theme === 'system' ? 'Same as this device' : theme === 'light' ? 'Light' : 'Dark'}</span>
            </label>
          ))}
        </fieldset>
      </section>
    );
  }
  ```

  Create `src/ui/about/AboutPage.tsx`:

  ```tsx
  // About: what the app is, and what leaves the device.
  import { href } from '../router';

  export function AboutPage() {
    return (
      <section className="page prose">
        <h2>About</h2>
        <p>
          Flashcards with any number of sides, studied from plain-text decks kept in GitHub repos. A word can carry its English,
          Hanzi, Pinyin and a recording; a reaction its name, conditions, steps and a drawn structure. Any side can be the
          question.
        </p>
        <h3>What leaves this device</h3>
        <ul>
          <li>
            The app itself sends requests only to GitHub (<code>api.github.com</code>), to list and read the deck repos in your{' '}
            <a href={href('/library')}>Library</a>. There is no server, no account and no tracking.
          </li>
          <li>Images and sounds a deck names by a full address load from that address, as on any web page.</li>
          <li>
            Speaking <code>tts:</code> sides uses the voices on this device. Some browsers' voices send the text to an online
            service instead; those are used only if you turn on <a href={href('/settings')}>Allow online voices</a>.
          </li>
        </ul>
        <h3>What stays on this device</h3>
        <p>
          Decks you have loaded, your settings, and each picture or sound beside a deck (once its card has shown it) are kept
          in this browser, so studying works offline. An image a deck names by a full address works offline once it has been
          shown; a sound named by a full address needs the network. The app asks the browser to keep this storage; a phone may
          still clear it after weeks without use.
        </p>
        <h3>Source and format</h3>
        <p>
          The code and the four recipe decks are at{' '}
          <a href="https://github.com/chendaniely/flashcards" target="_blank" rel="noopener noreferrer">github.com/chendaniely/flashcards</a>.
          Decks are plain text: <a href="https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md" target="_blank" rel="noopener noreferrer">the deck format</a>{' '}
          says how to write them.
        </p>
      </section>
    );
  }
  ```

  Create `src/ui/pages.tsx`:

  ```tsx
  // Every page and its hash route. The header's nav lists the pages with nav: true, in this order;
  // an unknown route shows the first page.
  import type { ComponentType } from 'react';
  import { AboutPage } from './about/AboutPage';
  import { SettingsPage } from './settings/SettingsPage';

  export interface Page {
    path: string;
    label: string;
    nav: boolean;
    /** A component, or a lazy one (`lazy(() => import(…))`): App renders it inside Suspense. */
    Component: ComponentType;
  }

  export const PAGES: Page[] = [
    { path: '/settings', label: 'Settings', nav: true, Component: SettingsPage },
    { path: '/about', label: 'About', nav: true, Component: AboutPage },
  ];
  ```

  Replace `src/ui/App.tsx` with:

  ```tsx
  // The app's root: the shared data, the header, any notice that needs a reload, and the page the
  // hash route names (a page may load lazily, behind Suspense).
  import { Suspense, useEffect } from 'react';
  import { AppDataProvider } from './AppData';
  import { Header } from './Header';
  import { NOTICE_TEXT, useNotice, watchForTrouble } from './notices';
  import { PAGES } from './pages';
  import { useRoute } from './router';
  import './styles.css';

  function NoticeBanner() {
    const notice = useNotice();
    if (!notice) return null;
    return (
      <div className="notice" role="alert">
        <span>{NOTICE_TEXT[notice]}</span>
        <button type="button" className="btn small" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }

  export function App() {
    const route = useRoute();
    const page = PAGES.find((candidate) => candidate.path === route.path) ?? PAGES[0];
    useEffect(() => watchForTrouble(), []);
    return (
      <AppDataProvider>
        <div className="wrap">
          <Header current={page.path} />
          <NoticeBanner />
          <main>
            <Suspense fallback={<p className="note">Loading…</p>}>
              <page.Component />
            </Suspense>
          </main>
        </div>
      </AppDataProvider>
    );
  }
  ```

  Create `src/ui/styles.css`:

  ```css
  /* The spike's look: a desk with one index card on it (red header rule, pale blue lines), settings
     beside it on wide screens and folded above it on phones. System fonts only: nothing loads from
     another site. */
  :root {
    --desk: #e4e9f0;
    --card: #ffffff;
    --ink: #18212c;
    --muted: #586577;
    --line: #c9d2dd;
    --rule-red: #cf4a42;
    --rule-blue: #c4daee;
    --accent: #1e4f8f;
    --accent-ink: #ffffff;
    --good: #2c7a4c;
    --hard: #8a6d1c;
    --again: #a9522b;
    --code-bg: #f3f5f8;
    --tok-keyword: #8f2fa0;
    --tok-string: #2c7a4c;
    --tok-number: #a9522b;
    --tok-comment: #6b7686;
    --tok-title: #1e4f8f;
    --f-ui: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --f-han: "Noto Serif SC", "Songti SC", "SimSun", serif;
    --f-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    color-scheme: light;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --desk: #10141a; --card: #1a2029; --ink: #e5eaf1; --muted: #98a4b4; --line: #2d3746;
      --rule-red: #d06a63; --rule-blue: #263445; --accent: #8fb6f2; --accent-ink: #0d1522;
      --good: #72c593; --hard: #d9b75a; --again: #e59c76; --code-bg: #11161d;
      --tok-keyword: #d7a2e6; --tok-string: #72c593; --tok-number: #e59c76; --tok-comment: #8592a3; --tok-title: #8fb6f2;
      color-scheme: dark;
    }
  }
  :root[data-theme="dark"] {
    --desk: #10141a; --card: #1a2029; --ink: #e5eaf1; --muted: #98a4b4; --line: #2d3746;
    --rule-red: #d06a63; --rule-blue: #263445; --accent: #8fb6f2; --accent-ink: #0d1522;
    --good: #72c593; --hard: #d9b75a; --again: #e59c76; --code-bg: #11161d;
    --tok-keyword: #d7a2e6; --tok-string: #72c593; --tok-number: #e59c76; --tok-comment: #8592a3; --tok-title: #8fb6f2;
    color-scheme: dark;
  }

  * { box-sizing: border-box; }
  html, body { min-height: 100%; margin: 0; }
  body {
    background: var(--desk); color: var(--ink); font: 16px/1.45 var(--f-ui);
    padding: 12px max(16px, env(safe-area-inset-right, 0px)) 32px max(16px, env(safe-area-inset-left, 0px));
  }
  a { color: var(--accent); }
  .wrap { max-width: 1080px; margin: 0 auto; display: grid; gap: 16px; }
  button:focus-visible, select:focus-visible, input:focus-visible, textarea:focus-visible, a:focus-visible,
  .card:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  /* Header */
  header.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
  .brand { margin: 0; font-size: 1.35rem; }
  .brand a { color: inherit; text-decoration: none; }
  header nav { display: flex; flex-wrap: wrap; gap: 4px; background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 3px; }
  header nav a { color: var(--muted); font-weight: 600; padding: 6px 12px; border-radius: 7px; text-decoration: none; }
  header nav a[aria-current="page"] { background: var(--accent); color: var(--accent-ink); }
  .header-end { margin-left: auto; display: flex; gap: 8px; align-items: center; }

  /* Pages and shared controls */
  .visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .page { display: grid; gap: 16px; align-content: start; }
  .page h2 { margin: 0; font-size: 1.3rem; }
  .prose { max-width: 72ch; }
  .prose h3 { margin: 8px 0 0; font-size: 1.05rem; }
  .panel { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 14px; display: grid; gap: 10px; min-width: 0; }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 6px; min-width: 0; }
  legend, .lbl { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); font-weight: 600; padding: 0; margin-bottom: 4px; }
  .opt { display: flex; gap: 8px; align-items: flex-start; cursor: pointer; }
  .opt input { margin-top: 4px; accent-color: var(--accent); }
  .opt small { color: var(--muted); display: block; }
  select, input[type="text"], textarea { font: inherit; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); color: var(--ink); width: 100%; }
  .note { font-size: 0.85rem; color: var(--muted); margin: 0; }
  .error { color: var(--again); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips label { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); border-radius: 999px; padding: 3px 10px 3px 8px; cursor: pointer; font-size: 0.92rem; }
  .chips input { accent-color: var(--accent); margin: 0; }
  .chips label:has(input:not(:checked)) { color: var(--muted); text-decoration: line-through; }
  .btn { font: 600 1rem var(--f-ui); border-radius: 10px; padding: 10px 16px; cursor: pointer; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
  .btn.small { padding: 4px 10px; font-size: 0.9rem; }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  kbd { font: 0.78rem var(--f-mono); border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 0 4px; color: var(--muted); }
  code { font: 0.9em var(--f-mono); }
  pre { background: var(--code-bg); border: 1px solid var(--line); border-radius: 8px; padding: 10px; overflow-x: auto; }

  /* Study */
  .study { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); align-items: start; }
  @media (min-width: 860px) { .study { grid-template-columns: 300px minmax(0, 1fr); } }
  details.settings { background: var(--card); border: 1px solid var(--line); border-radius: 12px; }
  details.settings summary { cursor: pointer; padding: 12px 14px; font-weight: 600; list-style: none; display: flex; justify-content: space-between; gap: 8px; }
  details.settings summary::-webkit-details-marker { display: none; }
  details.settings summary .sum { color: var(--muted); font-weight: 400; font-size: 0.88rem; text-align: right; }
  .set-body { display: grid; gap: 16px; padding: 4px 14px 16px; }
  .stage { display: grid; gap: 12px; min-width: 0; }
  .progress { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 0.9rem; color: var(--muted); font-variant-numeric: tabular-nums; }
  .meter { height: 4px; background: var(--line); border-radius: 2px; overflow: hidden; }
  .meter i { display: block; height: 100%; background: var(--accent); transition: width 0.25s; }

  .card {
    position: relative; background-color: var(--card); color: var(--ink); border-radius: 6px; border: 1px solid var(--line);
    box-shadow: 0 1px 0 rgba(0, 0, 0, 0.04), 0 8px 24px -12px rgba(16, 24, 40, 0.25);
    padding: 22px clamp(16px, 4vw, 32px) 18px; min-height: 340px; display: flex; flex-direction: column; gap: 14px;
    background-image: linear-gradient(var(--rule-red), var(--rule-red)), repeating-linear-gradient(to bottom, transparent 0 31px, var(--rule-blue) 31px 32px);
    background-size: 100% 2px, 100% 100%; background-position: 0 58px, 0 60px; background-repeat: no-repeat;
    cursor: pointer; touch-action: pan-y; min-width: 0; overflow-wrap: anywhere;
  }
  .card .deckname { font-size: 0.8rem; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; min-height: 28px; align-items: center; }
  .side { display: grid; gap: 4px; min-width: 0; }
  .side .name { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--rule-red); font-weight: 700; }
  .side.prompt .value { font-size: clamp(1.4rem, 4.5vw, 2.1rem); line-height: 1.25; }
  .side.rest { padding-top: 10px; border-top: 1px dashed var(--line); animation: show 0.2s ease-out; }
  .side.rest .value { font-size: 1.15rem; }
  @keyframes show { from { opacity: 0.3; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .side.rest { animation: none; } .meter i { transition: none; } }
  .next-hint { margin-top: auto; font-size: 0.88rem; color: var(--muted); }
  .typed { display: grid; gap: 6px; }
  .result { font-size: 0.95rem; }
  .result.good { color: var(--good); }
  .result.hard { color: var(--hard); }
  .result.again { color: var(--again); }
  .grades { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .grades .btn { padding: 12px 6px; }
  .grades .again { color: var(--again); border-color: var(--again); }
  .grades .hard { color: var(--hard); border-color: var(--hard); }
  .grades .good { color: var(--good); border-color: var(--good); }
  .grades .suggested { box-shadow: 0 0 0 3px var(--accent); }
  .grades kbd, .reveal kbd { margin-left: 4px; }
  @media (hover: none) { .grades kbd, .reveal kbd { display: none; } }
  .done { display: grid; gap: 10px; align-content: center; }
  .done h2 { margin: 0; }

  /* Values */
  /* Stops deck content painting outside its card: clips negative \kern/\raisebox and MathML/SVG overflow. overflow-clip-margin keeps focus rings; .math must be a box for contain to apply. */
  .value, .math { min-width: 0; contain: paint; overflow: clip; overflow-clip-margin: 4px; }
  span.math { display: inline-block; max-width: 100%; vertical-align: baseline; }
  .value .md > :first-child { margin-top: 0; }
  .value .md > :last-child { margin-bottom: 0; }
  .value img { max-width: 100%; height: auto; }
  .side.rest .value .md, .side.prompt .v-markdown { font-size: inherit; }
  .hanzi-grid { display: inline-flex; flex-wrap: wrap; gap: 6px; font-family: var(--f-han); }
  .side.prompt .hanzi-grid { font-size: clamp(2.6rem, 10vw, 3.6rem); }
  .side.rest .hanzi-grid { font-size: 2rem; }
  /* 田字格: the square practice grid with a dashed cross. */
  .tzg {
    width: 1.7em; height: 1.7em; display: inline-grid; place-items: center; line-height: 1; border: 1.5px solid var(--rule-red);
    background:
      repeating-linear-gradient(to right, var(--rule-red) 0 4px, transparent 4px 8px) center / 100% 1px no-repeat,
      repeating-linear-gradient(to bottom, var(--rule-red) 0 4px, transparent 4px 8px) center / 1px 100% no-repeat;
  }
  .play { display: inline-flex; align-items: center; gap: 8px; font: 600 1rem var(--f-ui); padding: 8px 16px 8px 12px; border-radius: 999px; border: 1.5px solid var(--accent); color: var(--accent); background: transparent; cursor: pointer; }
  .play svg { width: 1.1em; height: 1.1em; fill: currentColor; }
  .smiles-drawing svg { width: 100%; height: auto; display: block; }
  .v-smiles { max-width: 100%; overflow-x: auto; }
  .math-display { overflow-x: auto; }
  .hljs-keyword, .hljs-built_in, .hljs-type { color: var(--tok-keyword); }
  .hljs-string, .hljs-regexp { color: var(--tok-string); }
  .hljs-number, .hljs-literal { color: var(--tok-number); }
  .hljs-comment { color: var(--tok-comment); font-style: italic; }
  .hljs-title, .hljs-function, .hljs-attr { color: var(--tok-title); }

  /* Library and Guide */
  .repo { display: grid; gap: 8px; }
  .repo header { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; justify-content: space-between; }
  .repo h3 { margin: 0; font-size: 1.05rem; }
  .repo ul { margin: 0; padding-left: 18px; }
  .skipped { color: var(--muted); }
  .addrepo { display: grid; gap: 8px; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto; align-items: end; }
  @media (max-width: 640px) { .addrepo { grid-template-columns: minmax(0, 1fr); } }
  .addrepo label { display: grid; gap: 4px; font-size: 0.9rem; }
  .recipe pre { max-height: 320px; }
  .prompt-text { white-space: pre-wrap; font: 0.88rem/1.5 var(--f-mono); }

  /* smiles-drawer's own fonts, moved here from the <style> elements it writes into each drawing
     (the Content Security Policy allows style elements from the app's CSS only). */
  .smiles-drawing .element { font: 11pt Arial, Helvetica, sans-serif; }
  .smiles-drawing .sub { font: 3pt Arial, Helvetica, sans-serif; }
  .smiles-drawing .text { font: 8.8pt Arial, Helvetica, sans-serif; dominant-baseline: alphabetic; }

  /* A notice that needs a reload */
  .notice { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; justify-content: space-between; background: var(--card); border: 1.5px solid var(--again); border-radius: 10px; padding: 10px 14px; }
  .media-missing { outline: 1px dashed var(--line); min-width: 2em; min-height: 1em; }
  ```

- [x] **Step 3b: A browser test that containment clips deck overlays (carried from Task 10's review).** CSS containment on `.value` and `.math` is the only real defence against deck SVG and MathML painting over the app, and jsdom has no layout, so prove it in Chromium. Create `e2e/containment.spec.ts`: load a bundled test deck whose one card's prompt holds `<svg width="10" height="10">` (an SVG with `overflow="visible"`, a `transform="translate(-2000 -2000)"` rect 4000 wide, and a `<filter>`), an `<math><mpadded voffset="5em">` banner, and `$\kern{-1000em}\rule{9999em}{9999em}$`; then assert, at three points across the header, that `document.elementFromPoint(x, y)` is inside `header` (not the deck's SVG or MathML), and that `getComputedStyle(value).contain` includes `paint`. Fix the listing's CSS, not the test, if it fails.

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(ui): 🤖 add the app shell, its notices, Settings and About

  Hash routes (#/settings, #/about…), because Pages can't redirect paths;
  a header whose nav lists the pages, with a slot for Phase 2's sign-in;
  pages that may load lazily; the decks and settings shared through
  AppDataProvider; the theme applied to the page. A banner offers a reload
  when another tab holds a newer or older database, when storage is
  refused (council R4), or when part of the app went missing after an
  update (R18). Settings saves each change on the device, "Allow online
  voices" off at first (S59); About says what leaves the device and what
  works offline. The spike's index-card look.

  The new test failed first: Error: Failed to resolve import "./notices" from "src/ui/App.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 18
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/router.ts src/ui/AppData.tsx src/ui/Header.tsx src/ui/notices.ts src/ui/pages.tsx src/ui/App.tsx src/ui/App.test.tsx src/ui/styles.css src/ui/settings/SettingsPage.tsx src/ui/about/AboutPage.tsx
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 19: Study: Practice with reveal, Again or Got it, and typing, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S59 set to "Phase 1, Task 18" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 18: The app shell: routes, header, notices, shared data, Settings and About

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 18
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 18: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 18: CI red`).

> **Ledger note** (phase end step 2, from the run ledger): the implementer wrote code before its test here for the second time (after Task 15); RED was shown afterwards. Dispatches from Task 19 stress test-first. Ruling: keep both containment tests (the real card in Task 19 and the raw injection) as defence in depth.

***

### Task 19: Study: Practice with reveal, Again or Got it, and typing

**Tier:** 2 · **Scenarios:** S08, S09, S10

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./usePractice" from "src/ui/study/usePractice.test.ts". Does the file exist?`), then `make test` (221 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Built differently:** after review (commit 9652090), the key handler returns on `event.repeat`, so a held key does not repeat a reveal or grade, and the typed result's colours are `.result.good`, `.result.hard` and `.result.again`, not scoped under `.typed`, which is gone by the time the result shows (the Task 18 `styles.css` listing is updated to match). Page tests were added for both, for `cha4` (Close, Got it suggested), `tea` (Again suggested) and for autoplay waiting for the first tap and following the setting; the last three passed on first run, as they pin behaviour already built. `e2e/containment.spec.ts` is committed with the Step 5 files (Step 3c edits it). Commits a698565, 9652090.

**Files:**
- Create: `src/ui/study/usePractice.ts`, `src/ui/study/CardView.tsx`, `src/ui/study/PracticeSettings.tsx`, `src/ui/study/StudyPage.tsx`
- Modify: `src/ui/pages.tsx` (Study first)
- Test: `src/ui/study/usePractice.test.ts`, `src/ui/study/StudyPage.test.tsx`
- Modify: `e2e/containment.spec.ts` (Step 3c)

**Interfaces:**
- Consumes: Task 15: `SideValue`; Tasks 16–17: `buildPractice`, `requeueAgain`, `decksMissingSide`, `checkTyped`, `typeable`, `Grade`; Task 18: `useAppData`, `useRoute`, `href`.
- Produces: `interface PracticeState { queue; index; revealed; cards; firstTry; agains; againIds }`, `startPractice(decks, opts, rand): PracticeState`, `revealSides(state, all: boolean): PracticeState`, `answerItem(state, grade: Grade): PracticeState`, `usePractice(decks, opts, rand?)` in `src/ui/study/usePractice.ts` (memory only: Phase 2's S26 tests that Practice writes nothing here); `interface GradeButton { grade: Grade; label: string }`, `PRACTICE_GRADES` (Again, Got it; council G15) and `REVIEW_GRADES` (Again, Hard, Good, Easy) in `CardView.tsx`; `CardView(props: CardViewProps)` with `{ item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, again, grades, onReveal(all: boolean), onGrade(grade: Grade, typed?: Record<string, string>) }` (keys 1..n follow `grades`; a typed answer's suggestion marks its own button, or Got it for Hard when there's no Hard); `interface StudyChoices extends PracticeOptions { deckIds: string[]; reveal: 'one' | 'all'; typed: string[] }`, `unionSides(decks): string[]`, `PracticeSettings`; `StudyPage` at `#/study` (`#/study?deck=<id>` starts afresh with only that deck ticked). Labels other phases' tests use: deck checkboxes named by the deck name first; "Start each card from"; "Show next", "Show all"; "Again" and "Got it" on keys 1 and 2; "Type <Side>" checkboxes, a "Type the <Side>" field and "Check".

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The session logic without React, then the page through `App`: S08 with its note, S09's one-side reveal and an Again on key 1, S10 typed through the page with Got it suggested and Again chosen, Practice's two answers (council G15), a flagged deck whose cards share a key (G1), and a new address after the settings changed.

  Create `src/ui/study/usePractice.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import type { StudyItem } from '../../study';
  import { answerItem, revealSides, type PracticeState } from './usePractice';

  const item = (key: string): StudyItem => ({ deckId: 'hsk', cardIndex: key.charCodeAt(0) - 97, key, prompt: 'Hanzi', reveal: ['English', 'Pinyin'] });
  const start = (keys: string[]): PracticeState => ({ queue: keys.map(item), index: 0, revealed: 0, cards: keys.length, firstTry: 0, agains: 0, againIds: [] });

  describe('a Practice session', () => {
    it('reveals one side at a time, or all at once', () => {
      const one = revealSides(start(['a']), false);
      expect(one.revealed).toBe(1);
      expect(revealSides(revealSides(one, false), false).revealed).toBe(2);
      expect(revealSides(start(['a']), true).revealed).toBe(2);
    });

    it('S09: an Again brings the card back three cards later, and it no longer counts as first try', () => {
      let state = answerItem(start(['a', 'b', 'c', 'd', 'e']), 'again');
      expect(state.queue.map((x) => x.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
      expect(state).toMatchObject({ index: 1, revealed: 0, agains: 1, againIds: ['hsk␟0'] });
      for (let i = 0; i < 3; i += 1) state = answerItem(state, 'good');
      expect(state.queue[state.index].key).toBe('a');
      state = answerItem(state, 'good');
      expect(state.firstTry).toBe(3);
      expect(state.queue[state.index].key).toBe('e');
    });

    it('ends when the queue is used up, and ignores grades after that', () => {
      const done = answerItem(start(['a']), 'good');
      expect(done.queue[done.index]).toBeUndefined();
      expect(answerItem(done, 'again')).toBe(done);
    });
  });
  ```

  Create `src/ui/study/StudyPage.test.tsx`:

  ```tsx
  import { act, render, screen, waitFor, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { parseDeck } from '../../format';
  import { putDeck, resetDb, type LoadedDeck } from '../../store';
  import { App } from '../App';

  function loaded(id: string, fileName: string, text: string): LoadedDeck {
    const result = parseDeck(text, fileName);
    if (!result.ok) throw new Error(result.errors[0].message);
    return { id, repo: null, path: fileName, url: `https://example.org/${fileName}`, sha: null, deck: result.deck, fetchedAt: '2026-11-30T00:00:00Z' };
  }

  const HSK = loaded('hsk', 'hsk.txt', '#deck:HSK 1\n#columns:English|Hanzi|Pinyin\n#key:Hanzi\ntea|茶|chá\nhello|你好|nǐ hǎo\n');
  // A flagged deck (two cards share the key 行): Practice still studies it.
  const FLAGGED = loaded('flagged', 'flagged.txt', '#deck:Homographs\n#columns:Hanzi|English\n#key:Hanzi\n行|OK\n行|row\n');
  const REACTIONS = loaded('rx', 'rx.md', '---\ndeck: Named reactions\nsides: [Name, Steps]\n---\nName: SN2\n\nSteps: 1. Backside attack.\n\n---\n');

  beforeEach(async () => {
    await resetDb();
    await putDeck(HSK);
    await putDeck(REACTIONS);
    window.location.hash = '#/study';
  });

  async function openStudy() {
    render(<App />);
    await screen.findByText('Study settings');
    // Deck order and the Hanzi side first, so the test knows which card shows.
    await userEvent.click(screen.getByRole('radio', { name: 'Deck order' }));
    await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'Hanzi');
  }

  const card = () => screen.getByRole('article');

  describe('Study: Practice', () => {
    it('S08: starts each card from the named side, and says which deck lacks it', async () => {
      await openStudy();
      expect(screen.getByText('Named reactions has no Hanzi side, so its cards start from the first side.')).toBeTruthy();
      expect(within(card()).getByText('Hanzi')).toBeTruthy();
      expect([...card().querySelectorAll('.tzg')].map((cell) => cell.textContent).join('')).toBe('茶');
    });

    it('S09: reveals one side per tap, and an Again brings the card back three cards later', async () => {
      await openStudy();
      await userEvent.click(screen.getByRole('button', { name: /Show next/ }));
      expect(within(card()).getByText('English')).toBeTruthy();
      expect(within(card()).queryByText('Pinyin')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: /Show next/ }));
      expect(within(card()).getByText('chá')).toBeTruthy();
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
      });
      expect(screen.getByText('Card 2 · 3 left')).toBeTruthy();
      expect(screen.getByText('0 first try · 1 again')).toBeTruthy();
    });

    it('S10: typing cha2 for the Pinyin shows chá and suggests Got it; Again still counts', async () => {
      await openStudy();
      await userEvent.click(screen.getByRole('checkbox', { name: 'Type Pinyin' }));
      await userEvent.type(screen.getByLabelText('Type the Pinyin'), 'cha2');
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      expect(screen.getByText('Right: you typed chá')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Got it/ }).className).toContain('suggested');
      await userEvent.click(screen.getByRole('button', { name: /Again/ }));
      expect(screen.getByText('0 first try · 1 again')).toBeTruthy();
    });

    it('G15: Practice answers with Again and Got it only', async () => {
      await openStudy();
      const grades = screen.getByRole('group', { name: 'Grade this card' });
      expect([...grades.querySelectorAll('button')].map((button) => button.firstChild?.textContent)).toEqual(['Again', 'Got it']);
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
      });
      expect(screen.getByText('1 first try · 0 again')).toBeTruthy();
    });

    it('G1: studies a flagged deck, telling apart cards that share a key', async () => {
      await putDeck(FLAGGED);
      window.location.hash = '#/study?deck=flagged';
      render(<App />);
      await screen.findByText('Study settings');
      await userEvent.click(screen.getByRole('radio', { name: 'Deck order' }));
      await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'English');
      expect(within(card()).getByText('OK')).toBeTruthy();
      await userEvent.click(screen.getByRole('button', { name: /Got it/ }));
      expect(within(card()).getByText('row')).toBeTruthy();
    });

    it("opens with only the deck the address names, as the Guide's Study this does", async () => {
      window.location.hash = '#/study?deck=rx';
      render(<App />);
      await screen.findByText('Study settings');
      await waitFor(() => expect((screen.getByRole('checkbox', { name: /HSK 1/ }) as HTMLInputElement).checked).toBe(false));
      expect((screen.getByRole('checkbox', { name: /Named reactions/ }) as HTMLInputElement).checked).toBe(true);
    });

    it('a new address starts afresh with only the deck it names, after settings were changed', async () => {
      await openStudy();
      await act(async () => {
        window.location.hash = '#/study?deck=rx';
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
      await waitFor(() => expect((screen.getByRole('checkbox', { name: /Named reactions/ }) as HTMLInputElement).checked).toBe(true));
      expect((screen.getByRole('checkbox', { name: /HSK 1/ }) as HTMLInputElement).checked).toBe(false);
    });

    it('says there is nothing to study when no deck is ticked', async () => {
      await openStudy();
      await userEvent.click(screen.getByRole('checkbox', { name: /HSK 1/ }));
      await userEvent.click(screen.getByRole('checkbox', { name: /Named reactions/ }));
      expect(screen.getByRole('heading', { name: 'No cards to study' })).toBeTruthy();
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS="src/ui/study/usePractice.test.ts src/ui/study/StudyPage.test.tsx"`. Expected: FAIL, `Failed to resolve import "./usePractice"`, and StudyPage.test.tsx can't find "Study settings". The kickoff run printed: `Error: Failed to resolve import "./usePractice" from "src/ui/study/usePractice.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** A change to any study setting starts a new session: the session is keyed by the settings, so React remounts it (no effect resets state), and the deck ticks stay the address's until a deck is ticked or unticked. A new address remounts the whole page state (it once kept the old deck ticked, a bug the listing run found). Cards are found by index, since a flagged deck can repeat a key. Autoplay waits for the first tap or key, as browsers require.

  Create `src/ui/study/usePractice.ts`:

  ```ts
  // A Practice session's state. It lives in memory only: Practice never writes to the store, the
  // schedule or a review log (D4), whatever the grade.
  import { useState } from 'react';
  import type { LoadedDeck } from '../../store';
  import { buildPractice, requeueAgain, type Grade, type PracticeOptions, type StudyItem } from '../../study';

  export interface PracticeState {
    queue: StudyItem[];
    /** The item being studied: queue[index]; past the end, the session is done. */
    index: number;
    /** How many of the item's reveal sides are showing. */
    revealed: number;
    /** Cards in the session when it started. */
    cards: number;
    /** Cards answered without an Again. */
    firstTry: number;
    agains: number;
    /** `${deckId}␟${cardIndex}` of every card that got an Again. */
    againIds: string[];
  }

  const itemId = (item: StudyItem) => `${item.deckId}␟${item.cardIndex}`;

  export function startPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): PracticeState {
    const queue = buildPractice(decks, opts, rand);
    return { queue, index: 0, revealed: 0, cards: queue.length, firstTry: 0, agains: 0, againIds: [] };
  }

  /** Shows the next reveal side, or all of them. */
  export function revealSides(state: PracticeState, all: boolean): PracticeState {
    const item = state.queue[state.index];
    if (!item) return state;
    return { ...state, revealed: all ? item.reveal.length : Math.min(state.revealed + 1, item.reveal.length) };
  }

  /** Grades the item: Again brings it back three cards later; any other grade moves on. */
  export function answerItem(state: PracticeState, grade: Grade): PracticeState {
    const item = state.queue[state.index];
    if (!item) return state;
    const id = itemId(item);
    const seenAgain = state.againIds.includes(id);
    if (grade === 'again') {
      return {
        ...state,
        queue: requeueAgain(state.queue, state.index),
        index: state.index + 1,
        revealed: 0,
        agains: state.agains + 1,
        againIds: seenAgain ? state.againIds : [...state.againIds, id],
      };
    }
    return { ...state, index: state.index + 1, revealed: 0, firstTry: state.firstTry + (seenAgain ? 0 : 1) };
  }

  /** The session for these decks and options; remount (a new React key) to start a new one. */
  export function usePractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number = Math.random) {
    const [state, setState] = useState(() => startPractice(decks, opts, rand));
    return {
      state,
      item: state.queue[state.index] as StudyItem | undefined,
      reveal: (all: boolean) => setState((current) => revealSides(current, all)),
      answer: (grade: Grade) => setState((current) => answerItem(current, grade)),
      restart: () => setState(startPractice(decks, opts, rand)),
    };
  }
  ```

  Create `src/ui/study/CardView.tsx`:

  ```tsx
  // One card on the desk: its prompt side, the sides revealed so far, typed answers, and the grades.
  import { useState } from 'react';
  import type { Card } from '../../format';
  import { SideValue } from '../../render';
  import type { LoadedDeck } from '../../store';
  import { checkTyped, type Grade, type StudyItem, type Suggestion } from '../../study';

  export interface CardViewProps {
    item: StudyItem;
    deck: LoadedDeck;
    card: Card;
    /** How many of item.reveal are showing. */
    revealed: number;
    /** The reveal sides to type before they show (already only typeable values). */
    typedSides: string[];
    autoplay: boolean;
    allowOnlineVoices: boolean;
    /** Shown in the corner when the card is back after an Again. */
    again: boolean;
    /** The grade buttons, in key order (1, 2, …): PRACTICE_GRADES or REVIEW_GRADES. */
    grades: GradeButton[];
    onReveal(all: boolean): void;
    onGrade(grade: Grade, typed?: Record<string, string>): void;
  }

  export interface GradeButton {
    grade: Grade;
    label: string;
  }

  /** Practice's two answers, as in the spike (council G15): Again brings the card back; Got it moves on. */
  export const PRACTICE_GRADES: GradeButton[] = [
    { grade: 'again', label: 'Again' },
    { grade: 'good', label: 'Got it' },
  ];

  /** Review's four grades, on keys 1 to 4. */
  export const REVIEW_GRADES: GradeButton[] = [
    { grade: 'again', label: 'Again' },
    { grade: 'hard', label: 'Hard' },
    { grade: 'good', label: 'Good' },
    { grade: 'easy', label: 'Easy' },
  ];

  const RANK: Record<Suggestion, number> = { again: 0, hard: 1, good: 2 };
  const SAID: Record<Suggestion, string> = { good: 'Right', hard: 'Close', again: 'Not this time' };

  function Side({ name, value, deck, prompt, autoplay, allowOnlineVoices }: { name: string; value: string; deck: LoadedDeck; prompt: boolean; autoplay: boolean; allowOnlineVoices: boolean }) {
    return (
      <div className={`side ${prompt ? 'prompt' : 'rest'}`}>
        <div className="name">{name}</div>
        <SideValue value={value} deck={deck} autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} />
      </div>
    );
  }

  /** The button a typed answer's suggestion marks: its own grade, or Got it for Hard when there's no Hard. */
  function suggestedGrade(suggestion: Suggestion | null, grades: GradeButton[]): Grade | null {
    if (!suggestion) return null;
    if (grades.some((button) => button.grade === suggestion)) return suggestion;
    return suggestion === 'again' ? 'again' : 'good';
  }

  export function CardView({ item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, again, grades, onReveal, onGrade }: CardViewProps) {
    const [typed, setTyped] = useState<Record<string, string>>({});
    const [checked, setChecked] = useState<Record<string, { suggestion: Suggestion; shown: string }> | null>(null);
    const waitingForTyping = typedSides.length > 0 && checked === null;
    const shownSides = waitingForTyping ? [] : item.reveal.slice(0, revealed);
    const left = item.reveal.length - shownSides.length;
    const suggestion = checked
      ? Object.values(checked).reduce<Suggestion>((lowest, result) => (RANK[result.suggestion] < RANK[lowest] ? result.suggestion : lowest), 'good')
      : null;
    const suggested = suggestedGrade(suggestion, grades);

    const check = () => {
      const results = Object.fromEntries(typedSides.map((side) => [side, checkTyped(typed[side] ?? '', card.values[side] ?? '')]));
      setChecked(results);
      onReveal(true);
    };

    return (
      <>
        <article
          className="card"
          tabIndex={0}
          aria-live="polite"
          aria-label={`Card from ${deck.deck.settings.deck}`}
          onClick={(event) => {
            if ((event.target as Element).closest('button, a, input, audio, summary')) return;
            if (!waitingForTyping) onReveal(false);
          }}
        >
          <div className="deckname">
            <span>{deck.deck.settings.deck}</span>
            <span>{again ? 'Again' : ''}</span>
          </div>
          <Side name={item.prompt} value={card.values[item.prompt] ?? ''} deck={deck} prompt autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} />
          {waitingForTyping && (
            <form
              className="typed"
              onSubmit={(event) => {
                event.preventDefault();
                check();
              }}
            >
              {typedSides.map((side, index) => (
                <label key={side} className="lbl">
                  {`Type the ${side}`}
                  <input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus={index === 0} value={typed[side] ?? ''} onChange={(event) => setTyped({ ...typed, [side]: event.target.value })} />
                </label>
              ))}
              <button type="submit" className="btn primary">Check</button>
            </form>
          )}
          {shownSides.map((side) => (
            <div key={side}>
              <Side name={side} value={card.values[side] ?? ''} deck={deck} prompt={false} autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} />
              {checked?.[side] && (
                <p className={`result ${checked[side].suggestion}`}>{`${SAID[checked[side].suggestion]}: you typed ${checked[side].shown}`}</p>
              )}
            </div>
          ))}
          <div className="next-hint">
            {waitingForTyping ? 'Type your answer, then Check.' : left === 0 ? 'Every side is showing. How did it go?' : `Tap to show ${item.reveal[shownSides.length]}${left > 1 ? ` (${left - 1} more after it)` : ''}`}
          </div>
        </article>
        <div className="row reveal">
          <button type="button" className="btn primary" disabled={waitingForTyping || left === 0} onClick={() => onReveal(false)}>
            Show next<kbd>Space</kbd>
          </button>
          <button type="button" className="btn" disabled={waitingForTyping || left === 0} onClick={() => onReveal(true)}>
            Show all
          </button>
        </div>
        <div className="grades" role="group" aria-label="Grade this card" style={{ gridTemplateColumns: `repeat(${grades.length}, 1fr)` }}>
          {grades.map(({ grade, label }, index) => (
            <button
              key={grade}
              type="button"
              className={`btn ${grade}${suggested === grade ? ' suggested' : ''}`}
              aria-describedby={suggested === grade ? 'suggested-grade' : undefined}
              onClick={() => onGrade(grade, checked ? Object.fromEntries(Object.entries(checked).map(([side, result]) => [side, result.shown])) : undefined)}
            >
              {label}
              <kbd>{index + 1}</kbd>
            </button>
          ))}
        </div>
        {suggested && (
          <p className="note" id="suggested-grade">{`Suggested: ${grades.find((button) => button.grade === suggested)?.label}. Any answer is yours to choose.`}</p>
        )}
      </>
    );
  }
  ```

  Create `src/ui/study/PracticeSettings.tsx`:

  ```tsx
  // The study settings beside the card (folded above it on phones): decks, start side, sides in play,
  // order, how much each tap shows, and which sides to type.
  import { studySides } from '../../format';
  import type { LoadedDeck } from '../../store';
  import { decksMissingSide, type PracticeOptions } from '../../study';

  export interface StudyChoices extends PracticeOptions {
    /** The ticked decks' ids. */
    deckIds: string[];
    /** Each tap shows the next side, or all of them. */
    reveal: 'one' | 'all';
    /** Sides answered by typing, where the card's value is short text. */
    typed: string[];
  }

  /** Every side name of these decks, in first-seen order. */
  export function unionSides(decks: LoadedDeck[]): string[] {
    return [...new Set(decks.flatMap((loaded) => studySides(loaded.deck)))];
  }

  const toggle = (list: string[], item: string, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

  export function PracticeSettings({ decks, choices, onChange, onRestart }: { decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }) {
    const ticked = decks.filter((loaded) => choices.deckIds.includes(loaded.id));
    const sides = unionSides(ticked);
    const startValue = choices.start.kind === 'side' ? `side:${choices.start.side}` : choices.start.kind;
    const missing = choices.start.kind === 'side' ? decksMissingSide(ticked, choices.start.side) : [];
    const startLabel = choices.start.kind === 'random' ? 'random side' : choices.start.kind === 'first' ? 'first side' : `from ${choices.start.side}`;

    return (
      <details className="settings" open={typeof window !== 'undefined' && window.matchMedia?.('(min-width: 860px)').matches}>
        <summary>
          <span>Study settings</span>
          <span className="sum">{`${ticked.length} ${ticked.length === 1 ? 'deck' : 'decks'} · ${startLabel} · ${choices.order === 'shuffle' ? 'shuffled' : 'in order'}`}</span>
        </summary>
        <div className="set-body">
          <fieldset>
            <legend>Decks</legend>
            {decks.map((loaded) => (
              <label className="opt" key={loaded.id}>
                <input type="checkbox" checked={choices.deckIds.includes(loaded.id)} onChange={(event) => onChange({ ...choices, deckIds: toggle(choices.deckIds, loaded.id, event.target.checked) })} />
                <span>
                  {loaded.deck.settings.deck}
                  <small>{`${loaded.deck.cards.length} cards · ${studySides(loaded.deck).join(', ')}`}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <label className="lbl" htmlFor="start-side">Start each card from</label>
            <select
              id="start-side"
              value={startValue}
              onChange={(event) => {
                const value = event.target.value;
                onChange({ ...choices, start: value === 'random' || value === 'first' ? { kind: value } : { kind: 'side', side: value.slice(5) } });
              }}
            >
              <option value="random">A random side of each card</option>
              <option value="first">Each deck's first side</option>
              {sides.map((side) => (
                <option key={side} value={`side:${side}`}>{side}</option>
              ))}
            </select>
            {missing.length > 0 && choices.start.kind === 'side' && (
              <p className="note">{`${missing.map((loaded) => loaded.deck.settings.deck).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no ${choices.start.side} side, so ${missing.length === 1 ? 'its' : 'their'} cards start from the first side.`}</p>
            )}
          </div>
          <fieldset>
            <legend>Sides in play</legend>
            <div className="chips">
              {sides.map((side) => (
                <label key={side}>
                  <input type="checkbox" checked={!choices.hidden.includes(side)} onChange={(event) => onChange({ ...choices, hidden: toggle(choices.hidden, side, !event.target.checked) })} />
                  <span>{side}</span>
                </label>
              ))}
            </div>
            <p className="note">Untick a side to leave it out, for example Pinyin to make Hanzi harder.</p>
          </fieldset>
          <fieldset>
            <legend>Order</legend>
            <label className="opt">
              <input type="radio" name="order" checked={choices.order === 'shuffle'} onChange={() => onChange({ ...choices, order: 'shuffle' })} />
              <span>Shuffle the cards</span>
            </label>
            <label className="opt">
              <input type="radio" name="order" checked={choices.order === 'deck'} onChange={() => onChange({ ...choices, order: 'deck' })} />
              <span>Deck order</span>
            </label>
          </fieldset>
          <fieldset>
            <legend>Each tap shows</legend>
            <label className="opt">
              <input type="radio" name="reveal" checked={choices.reveal === 'one'} onChange={() => onChange({ ...choices, reveal: 'one' })} />
              <span>The next side</span>
            </label>
            <label className="opt">
              <input type="radio" name="reveal" checked={choices.reveal === 'all'} onChange={() => onChange({ ...choices, reveal: 'all' })} />
              <span>All the other sides</span>
            </label>
          </fieldset>
          <fieldset>
            <legend>Type these sides</legend>
            <div className="chips">
              {sides.map((side) => (
                <label key={side}>
                  <input type="checkbox" aria-label={`Type ${side}`} checked={choices.typed.includes(side)} onChange={(event) => onChange({ ...choices, typed: toggle(choices.typed, side, event.target.checked) })} />
                  <span>{side}</span>
                </label>
              ))}
            </div>
            <p className="note">Only short text is typed; audio, diagrams, steps and code stay flip-only. Tone numbers become marks: cha2 is chá.</p>
          </fieldset>
          <button type="button" className="btn primary" onClick={onRestart}>Start a new session</button>
        </div>
      </details>
    );
  }
  ```

  Create `src/ui/study/StudyPage.tsx`:

  ```tsx
  // Study: Practice, the spike's free mode (Phase 2 adds Review beside it).
  import { useEffect, useState } from 'react';
  import { useAppData } from '../AppData';
  import { href, useRoute } from '../router';
  import type { LoadedDeck } from '../../store';
  import { typeable, type Grade } from '../../study';
  import { CardView, PRACTICE_GRADES } from './CardView';
  import { PracticeSettings, type StudyChoices } from './PracticeSettings';
  import { usePractice } from './usePractice';


  function PracticeSession({ decks, choices, autoplay, allowOnlineVoices }: { decks: LoadedDeck[]; choices: StudyChoices; autoplay: boolean; allowOnlineVoices: boolean }) {
    const { state, item, reveal, answer, restart } = usePractice(decks, choices);
    const [interacted, setInteracted] = useState(false);
    const deck = item && decks.find((loaded) => loaded.id === item.deckId);
    const card = item ? deck?.deck.cards[item.cardIndex] : undefined;
    const typedSides = item && card ? item.reveal.filter((side) => choices.typed.includes(side) && typeable(card.values[side] ?? '')) : [];

    const doReveal = (all: boolean) => {
      setInteracted(true);
      reveal(all || choices.reveal === 'all');
    };
    const doAnswer = (grade: Grade) => {
      setInteracted(true);
      answer(grade);
    };

    // Keys: Space or Enter shows the next side; 1 is Again, 2 is Got it. Not while typing in a field.
    useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest('input, select, textarea, summary') || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === ' ' || event.key === 'Enter') {
          if (target?.closest('button, a')) return;
          event.preventDefault();
          if (typedSides.length === 0) doReveal(false);
        } else if (PRACTICE_GRADES[Number(event.key) - 1]) {
          doAnswer(PRACTICE_GRADES[Number(event.key) - 1].grade);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    });

    if (state.queue.length === 0) {
      return (
        <div className="card done">
          <h2>No cards to study</h2>
          <p className="note">
            Tick a deck, or turn a side back on, in Study settings. Decks come from the <a href={href('/library')}>Library</a>; the{' '}
            <a href={href('/guide')}>Guide</a> has four to try.
          </p>
        </div>
      );
    }
    const remaining = Math.max(0, state.queue.length - state.index);
    return (
      <div className="stage">
        <div className="progress">
          <span>{item ? `Card ${state.index + 1} · ${remaining} left` : 'Done'}</span>
          <span>{`${state.firstTry} first try · ${state.agains} again`}</span>
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${(100 * state.index) / state.queue.length}%` }} />
        </div>
        {item && deck && card ? (
          <CardView
            key={state.index}
            item={item}
            deck={deck}
            card={card}
            revealed={state.revealed}
            typedSides={typedSides}
            autoplay={autoplay && interacted}
            allowOnlineVoices={allowOnlineVoices}
            again={state.againIds.includes(`${item.deckId}␟${item.cardIndex}`)}
            grades={PRACTICE_GRADES}
            onReveal={doReveal}
            onGrade={doAnswer}
          />
        ) : (
          <div className="card done">
            <h2>Session done</h2>
            <p>{`${state.firstTry} of ${state.cards} cards on the first try; ${state.agains} Again ${state.agains === 1 ? 'tap' : 'taps'}.`}</p>
            <div className="row">
              <button type="button" className="btn primary" onClick={restart}>Study these again</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  /** Practice with its study settings; a new address (Guide's "Study this") starts it afresh. */
  function Practice({ only }: { only: string | null }) {
    const { decks, settings, ready } = useAppData();
    const [choices, setChoices] = useState<Omit<StudyChoices, 'deckIds'> & { deckIds: string[] | null }>({
      deckIds: null,
      start: { kind: 'random' },
      hidden: [],
      order: 'shuffle',
      reveal: 'one',
      typed: [],
    });
    const [round, setRound] = useState(0);
    // Until a deck is ticked or unticked: the deck the address names, or all.
    const deckIds = choices.deckIds ?? (only ? [only] : decks.map((loaded) => loaded.id));
    const full: StudyChoices = { ...choices, deckIds };
    const ticked = decks.filter((loaded) => deckIds.includes(loaded.id));
    const change = (next: StudyChoices) => {
      const sameDecks = next.deckIds.length === deckIds.length && next.deckIds.every((id) => deckIds.includes(id));
      setChoices({ ...next, deckIds: sameDecks ? choices.deckIds : next.deckIds });
    };

    if (!ready) return <p className="note">Loading decks…</p>;
    const sessionKey = JSON.stringify([full, round, ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`)]);
    return (
      <section className="study">
        <h2 className="visually-hidden">Practice</h2>
        <PracticeSettings decks={decks} choices={full} onChange={change} onRestart={() => setRound(round + 1)} />
        <PracticeSession key={sessionKey} decks={ticked} choices={full} autoplay={settings.autoplay} allowOnlineVoices={settings.allowOnlineVoices} />
      </section>
    );
  }

  export function StudyPage() {
    const only = useRoute().params.get('deck');
    return <Practice key={only ?? ''} only={only} />;
  }
  ```

  In `src/ui/pages.tsx`, replace:

  ```tsx
  import { SettingsPage } from './settings/SettingsPage';
  ```

  with:

  ```tsx
  import { SettingsPage } from './settings/SettingsPage';
  import { StudyPage } from './study/StudyPage';
  ```

  In `src/ui/pages.tsx`, replace:

  ```tsx
  export const PAGES: Page[] = [
  ```

  with:

  ```tsx
  export const PAGES: Page[] = [
    { path: '/study', label: 'Study', nav: true, Component: StudyPage },
  ```

- [x] **Step 3c: Point the containment test at a real card (forward from Task 18).** `e2e/containment.spec.ts` injects a hand-made `.card` into the built page, because no page drew cards in Task 18, and the page then had no KaTeX CSS (only `SideValue` imports `katex/dist/katex.min.css`). Now Study draws cards through `SideValue`, so the CSS is bundled. Rewrite the test to open `#/study` with a deck seeded in IndexedDB (a card whose prompt holds the SVG with `overflow`, `transform` and `filter`, the MathML `mpadded` banner and `$\kern{-1000em}\rule{9999em}{9999em}$`) and start Practice, so the card on screen is the real one and the deck text goes through the real sanitiser and KaTeX. Keep the assertions: three points across the header hit the header, and `getComputedStyle(.value)` and `.math` include `paint`. Re-run it with the containment rule removed from `src/ui/styles.css` and see it fail, then restore the rule. Since the sanitiser now removes the SVG and `mpadded`, also keep the old raw-injection cases in the same file as a second test, so the stylesheet is still proved against content the sanitiser missed.

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(ui): 🤖 study in Practice: reveal, Again or Got it, and type

  The Study page is the spike's free mode: tick decks, start each card from
  a random, first or named side (with a note naming the decks that lack it;
  S08), leave sides out, shuffle or keep deck order, reveal one side or all
  per tap, and answer Again or Got it on keys 1 and 2, as the spike did
  (council G15); an Again comes back three cards later (S09). Short text
  sides can be typed, with tone numbers converted and a suggested answer
  the learner can overrule (S10). A flagged deck is studied too (G1).
  Practice keeps everything in memory.

  The new test failed first: Error: Failed to resolve import "./usePractice" from "src/ui/study/usePractice.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 19
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/study/usePractice.ts src/ui/study/CardView.tsx src/ui/study/PracticeSettings.tsx src/ui/study/StudyPage.tsx src/ui/pages.tsx src/ui/study/usePractice.test.ts src/ui/study/StudyPage.test.tsx
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 20: Recipe decks: HSK 1 words and named reactions, CC BY 4.0, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S08, S09, S10 set to "Phase 1, Task 19" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 19: Study: Practice with reveal, Again or Got it, and typing

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 19
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 19: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 19: CI red`).

***

### Task 20: Recipe decks: HSK 1 words and named reactions, CC BY 4.0

**Tier:** 2 · **Scenarios:** S14 (decks), S06 (in real decks), S64 (the HSK deck)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'`), then `make test` (228 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer. The facts were checked apart from the tests: RDKit (`uv run --with rdkit`) parsed every SMILES and balanced the atoms of the six reactions that show all their products.

**Built differently:** content polish after a factual review (SN2 conditions, Wittig wording, licensor, README) and the deck-format example (fix 79f6793).

**Ruling:** Co-Authored-By names the committing model; 340376c's trailer says Opus 5.5, copied from the brief, and stays.

**Ruling:** 行 stays in the HSK 1 deck to show homographs, noted as HSK 3–4.

**Files:**
- Create: `decks/chinese/hsk1-first-words.txt`, `decks/chemistry/named-reactions.md`, `decks/README.md`, `decks/LICENSE.md`
- Modify: `README.md` (its License section links `decks/LICENSE.md`)
- Test: `src/recipes.test.ts`

**Interfaces:**
- Consumes: Task 7: `parseDeck`, `studySides`, `validateDeck`; Task 9: `classifyValue`, `valueBody`; Task 12: `drawSmiles`.
- Produces: two of the four recipe decks the Guide offers (Task 24) and the Library bundles (Task 22): **HSK 1 · first words**, 30 cards keyed on Hanzi and Pinyin (council G1), spoken in `zh-CN`, three directions (Hanzi, English, Audio prompts), with the homograph 行 read two ways; **Named reactions**, 8 reactions with conditions, numbered steps, a `smiles:` reaction and tags, two directions (Name, Reaction prompts). `decks/README.md` describes the folder and `decks/LICENSE.md` licenses the decks CC BY 4.0 (Dan's choice; the code is MIT); neither is a deck (the Library shows them skipped).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** What code can check: each deck parses with no warning and nothing flagged; every Hanzi is drawn on the grid and spoken, every pinyin is tone-marked letters only, every example sentence holds its word; 行 is two cards; every reaction draws; the licence names CC BY 4.0 and the repo.

  Create `src/recipes.test.ts`:

  ```ts
  // The four recipe decks in decks/: each parses as the Guide says, and its content is checked as far
  // as code can check it (pinyin spelling, SMILES that draw, formulas that KaTeX renders).
  import { readFileSync } from 'node:fs';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck, studySides, validateDeck, type Deck } from './format';
  import { classifyValue, valueBody } from './render/classify';
  import { drawSmiles } from './render/smiles';

  function deck(path: string): Deck {
    const result = parseDeck(readFileSync(path, 'utf8'), path);
    if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
    expect(result.warnings).toEqual([]);
    return result.deck;
  }

  describe('HSK 1 · first words', () => {
    const hsk = deck('decks/chinese/hsk1-first-words.txt');

    it('is a table deck of 30 cards keyed on Hanzi and Pinyin, spoken in zh-CN, with three directions', () => {
      expect(hsk.format).toBe('table');
      expect(hsk.settings).toMatchObject({ deck: 'HSK 1 · first words', key: ['Hanzi', 'Pinyin'], tts: 'zh-CN' });
      expect(hsk.settings.directions.map((direction) => direction.prompt)).toEqual(['Hanzi', 'English', 'Audio']);
      expect(hsk.cards).toHaveLength(30);
    });

    it('G1: holds a homograph as two cards, and nothing is flagged', () => {
      expect(hsk.cards.filter((card) => card.values.Hanzi === '行').map((card) => card.values.Pinyin)).toEqual(['xíng', 'háng']);
      expect(validateDeck(hsk)).toEqual([]);
    });

    it('draws every Hanzi on the grid, speaks it, and spells the pinyin with tone marks only', () => {
      for (const card of hsk.cards) {
        expect(classifyValue(card.values.Hanzi)).toBe('hanzi');
        // tts: speaks the word, or (行 háng) a phrase that gives it the right reading.
        expect(card.values.Audio).toMatch(/^tts:/);
        expect(card.values.Audio).toContain(card.values.Hanzi);
        expect(card.values.Pinyin).toMatch(/^[a-zA-ZāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüĀÁǍÀĒÉĚÈŌÓǑÒ' ]+$/);
        expect(card.values.Pinyin).not.toMatch(/\d/);
        expect(card.values.Example).toContain(card.values.Hanzi);
      }
    });
  });

  describe('Named reactions', () => {
    const reactions = deck('decks/chemistry/named-reactions.md');

    beforeEach(() => {
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    });

    it('is a block deck of 8 reactions, each with conditions, numbered steps, a reaction and tags', () => {
      expect(reactions.format).toBe('blocks');
      expect(studySides(reactions)).toEqual(['Name', 'Conditions', 'Steps', 'Reaction']);
      expect(reactions.cards).toHaveLength(8);
      for (const card of reactions.cards) {
        expect(card.values.Conditions.length).toBeGreaterThan(20);
        expect(card.values.Steps).toMatch(/^1\. /);
        expect(classifyValue(card.values.Reaction)).toBe('smiles');
        expect(card.tags.length).toBeGreaterThan(0);
      }
    });

    it('draws every reaction', async () => {
      for (const card of reactions.cards) {
        await expect(drawSmiles(valueBody(card.values.Reaction), 'light')).resolves.toContain('<svg');
      }
    });
  });

  describe('decks/README.md and decks/LICENSE.md', () => {
    it('are not decks, so the Library lists them as skipped', () => {
      expect(parseDeck(readFileSync('decks/README.md', 'utf8'), 'decks/README.md')).toMatchObject({ ok: false });
      expect(parseDeck(readFileSync('decks/LICENSE.md', 'utf8'), 'decks/LICENSE.md')).toMatchObject({ ok: false });
    });

    it('license the decks CC BY 4.0, crediting the repo', () => {
      const license = readFileSync('decks/LICENSE.md', 'utf8');
      expect(license).toContain('https://creativecommons.org/licenses/by/4.0/');
      expect(license).toContain('https://github.com/chendaniely/flashcards');
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/recipes.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'`. The kickoff run printed: `Error: ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'`

- [x] **Step 3: Write the code.** The facts were checked when the plan was written. **HSK 1:** the HSK 1 list's standard pinyin, tone marks only, neutral tones unmarked (xièxie, xuésheng, péngyou, míngzi, māma), and 不客气 as bú kèqi (不 before a fourth tone); each example sentence uses the word and stays at HSK 1–2. The two 行 cards show why the key is Hanzi and Pinyin: 行 xíng ("OK; all right", 明天去，行吗？——行！) and 行 háng ("row; line", 这一行字很小。); the háng card speaks `tts:一行字`, since a voice reads 行 alone as xíng. **Reactions:** each SMILES was parsed with RDKit; Fischer, Diels–Alder, SN2, Wittig, aldol and Friedel–Crafts are atom-balanced, Grignard shows the alcohol after workup (Mg salts left out), and hydroboration–oxidation puts its reagents over the arrow (`CC=C>B.OO>CCCO`: BH₃, then H₂O₂). Keep the files exactly as given: the steps are the textbook mechanisms (Fischer's protonate–add–transfer–eliminate–deprotonate; Grignard addition then workup; Diels–Alder concerted [4+2], s-cis, stereochemistry kept; SN2 backside attack with inversion; hydroboration syn, anti-Markovnikov, retention on oxidation; Wittig via the oxaphosphetane; aldol via the enolate; Friedel–Crafts via the acylium ion, one acylation).

  Create `decks/chinese/hsk1-first-words.txt`:

  ```text
  #separator:Pipe
  #html:false
  #deck:HSK 1 · first words
  #columns:English|Hanzi|Pinyin|Audio|Example
  #key:Hanzi,Pinyin
  #tts:zh-CN
  #directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio; Audio>Hanzi,English,Pinyin
  hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。
  thank you|谢谢|xièxie|tts:谢谢|谢谢你！
  goodbye|再见|zàijiàn|tts:再见|老师，再见！
  you're welcome|不客气|bú kèqi|tts:不客气|谢谢你！——不客气。
  sorry|对不起|duìbuqǐ|tts:对不起|对不起！——没关系。
  it doesn't matter|没关系|méi guānxi|tts:没关系|没关系，明天见！
  teacher|老师|lǎoshī|tts:老师|她是我的老师。
  student|学生|xuésheng|tts:学生|我是学生。
  friend|朋友|péngyou|tts:朋友|他是我的好朋友。
  water|水|shuǐ|tts:水|我想喝水。
  tea|茶|chá|tts:茶|我喜欢喝茶。
  to eat|吃|chī|tts:吃|你吃饭了吗？
  to drink|喝|hē|tts:喝|你想喝什么？
  China|中国|Zhōngguó|tts:中国|我是中国人。
  Beijing|北京|Běijīng|tts:北京|我住在北京。
  to love|爱|ài|tts:爱|我爱我的妈妈。
  big|大|dà|tts:大|这个杯子很大。
  small|小|xiǎo|tts:小|我的猫很小。
  cat|猫|māo|tts:猫|我有一只猫。
  dog|狗|gǒu|tts:狗|我家有一只狗。
  today|今天|jīntiān|tts:今天|今天是星期一。
  tomorrow|明天|míngtiān|tts:明天|明天见！
  what|什么|shénme|tts:什么|你叫什么名字？
  name|名字|míngzi|tts:名字|我的名字是小明。
  to study|学习|xuéxí|tts:学习|我在学习汉语。
  Chinese (language)|汉语|Hànyǔ|tts:汉语|我会说汉语。
  mother|妈妈|māma|tts:妈妈|我妈妈是医生。
  father|爸爸|bàba|tts:爸爸|我爸爸是老师。
  OK; all right|行|xíng|tts:行|明天去，行吗？——行！
  row; line (of text)|行|háng|tts:一行字|这一行字很小。
  ```

  Create `decks/chemistry/named-reactions.md`:

  ```markdown
  ---
  deck: Named reactions
  sides: [Name, Conditions, Steps, Reaction, Tags]
  key: Name
  tags: Tags
  directions:
    - Name>Conditions,Steps,Reaction
    - Reaction>Name,Conditions,Steps
  ---
  Name: Fischer esterification

  Conditions: A carboxylic acid and an alcohol with a catalytic strong acid (H₂SO₄), heat. Reversible: excess alcohol, or removing water, drives it forward.

  Steps:
  1. The acid protonates the carbonyl oxygen, making the carbonyl carbon more electrophilic.
  2. The alcohol attacks the carbonyl carbon, giving a tetrahedral intermediate.
  3. A proton moves to one of the –OH groups.
  4. Water leaves, re-forming the C=O.
  5. Loss of a proton gives the ester and returns the acid catalyst.

  Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O

  Tags: carbonyl acid-catalysed

  ---
  Name: Grignard addition to a ketone

  Conditions: R–MgBr in dry diethyl ether or THF, then an aqueous acid workup (H₃O⁺). No water or alcohol before the workup: either destroys the Grignard reagent.

  Steps:
  1. The Grignard reagent is made first: CH₃Br and Mg in dry ether give CH₃MgBr.
  2. Its nucleophilic carbon attacks the carbonyl carbon.
  3. The C=O π bond breaks, giving a magnesium alkoxide.
  4. The acid workup protonates the alkoxide: a ketone gives a tertiary alcohol.

  Reaction: smiles:C[Mg]Br.CC(C)=O>>CC(C)(C)O

  Tags: carbonyl organometallic

  ---
  Name: Diels–Alder reaction

  Conditions: A conjugated diene and a dienophile, heat. A concerted [4+2] cycloaddition; the diene must be s-cis. Electron-poor dienophiles and electron-rich dienes react faster.

  Steps:
  1. The diene takes the s-cis conformation.
  2. Six π electrons move in one concerted step, through a cyclic six-membered transition state.
  3. Two new σ bonds form at the diene's ends (C1 and C4), and a new π bond forms between C2 and C3.
  4. The dienophile's stereochemistry is kept: cis groups stay cis in the ring.

  Reaction: smiles:C=CC=C.C=C>>C1=CCCCC1

  Tags: pericyclic cycloaddition

  ---
  Name: SN2 substitution

  Conditions: A strong nucleophile, a methyl or primary carbon with a good leaving group, a polar aprotic solvent (acetone, DMSO, DMF). Rate = k[substrate][nucleophile].

  Steps:
  1. The nucleophile approaches from the side opposite the leaving group (backside attack).
  2. In one step, the C–Nu bond forms as the C–leaving group bond breaks.
  3. The carbon's configuration inverts (Walden inversion).

  Reaction: smiles:CBr.[OH-]>>CO.[Br-]

  Tags: substitution

  ---
  Name: Hydroboration–oxidation

  Conditions: 1) BH₃·THF; 2) H₂O₂, NaOH. Anti-Markovnikov, syn addition, and no carbocation, so no rearrangements.

  Steps:
  1. BH₃ adds across the C=C in one concerted step: boron to the less substituted carbon, hydrogen to the more substituted one.
  2. Both add to the same face of the double bond (syn addition).
  3. H₂O₂ and NaOH replace the C–B bond with a C–OH bond, keeping the configuration.

  Reaction: smiles:CC=C>B.OO>CCCO

  Tags: alkenes addition

  ---
  Name: Wittig reaction

  Conditions: A phosphonium ylide (from a phosphonium salt and a strong base such as n-BuLi) and an aldehyde or ketone, in THF or ether. Unstabilised ylides give mostly Z-alkenes; stabilised ylides mostly E.

  Steps:
  1. The ylide's nucleophilic carbon adds to the carbonyl carbon.
  2. The carbon and oxygen join the phosphorus in a four-membered ring, an oxaphosphetane.
  3. The ring breaks apart into the alkene and triphenylphosphine oxide; the strong P=O bond drives the reaction.

  Reaction: smiles:O=Cc1ccccc1.C=P(c1ccccc1)(c1ccccc1)c1ccccc1>>C=Cc1ccccc1.O=P(c1ccccc1)(c1ccccc1)c1ccccc1

  Tags: carbonyl alkenes

  ---
  Name: Aldol addition

  Conditions: An aldehyde or ketone with α-hydrogens and a catalytic base (NaOH) in water or ethanol, cold. Heating instead dehydrates the product (aldol condensation) to an α,β-unsaturated carbonyl.

  Steps:
  1. The base removes an α-hydrogen, giving an enolate.
  2. The enolate's α-carbon attacks the carbonyl carbon of a second molecule.
  3. Water protonates the alkoxide, giving the β-hydroxy carbonyl and returning the hydroxide.

  Reaction: smiles:CC=O.CC=O>>CC(O)CC=O

  Tags: carbonyl enolates

  ---
  Name: Friedel–Crafts acylation

  Conditions: An aromatic ring and an acyl chloride with AlCl₃, at least one equivalent: the ketone product holds on to it. No rearrangements, and the ketone deactivates the ring, so it stops after one acylation.

  Steps:
  1. AlCl₃ takes the chloride from the acyl chloride, giving an acylium ion (R–C≡O⁺).
  2. The aromatic ring attacks the acylium ion, giving a resonance-stabilised arenium ion.
  3. AlCl₄⁻ removes the proton from the ring's sp³ carbon, restoring aromaticity and giving HCl and AlCl₃.

  Reaction: smiles:c1ccccc1.CC(=O)Cl>>CC(=O)c1ccccc1.Cl

  Tags: aromatic substitution

  ---
  ```

  Create `decks/README.md`:

  ```markdown
  # Recipe decks

  The four decks the app's Guide offers as recipes. The app bundles this folder, so its decks are
  always in the Library and study offline from the first visit. This README and the license aren't
  decks: the Library lists them as skipped, with the reason.

  The decks are licensed CC BY 4.0 ([`LICENSE.md`](LICENSE.md)): share and adapt them, crediting
  this repo.

  | Deck | Format | Shows |
  |---|---|---|
  | [`chinese/hsk1-first-words.txt`](chinese/hsk1-first-words.txt) | table | Hanzi on a 田字格 grid, tone-marked pinyin, `tts:` audio, three directions, a key of two sides (行 xíng and 行 háng are two cards) |
  | [`chemistry/named-reactions.md`](chemistry/named-reactions.md) | blocks | multi-line steps, SMILES reaction diagrams, tags |
  | [`data-science/wrangling-rosetta.md`](data-science/wrangling-rosetta.md) | blocks | the same task in pandas, dplyr and SQL, as highlighted code |
  | [`data-science/ml-concepts.md`](data-science/ml-concepts.md) | blocks | formulas drawn by KaTeX |

  The Rosetta works on the palmerpenguins data: `penguins` (species, island, bill_length_mm,
  body_mass_g, sex, year), and for the join, `islands` (island, area_km2). Each card's three answers
  give the same rows and columns, missing values included.

  How to write decks: [`docs/deck-format.md`](../docs/deck-format.md).
  ```

  Create `decks/LICENSE.md`:

  ```markdown
  # License for the decks in this folder

  The decks in this folder (`decks/`) are licensed under the Creative Commons Attribution 4.0
  International license (CC BY 4.0): <https://creativecommons.org/licenses/by/4.0/>.

  You may share and adapt them for any purpose, if you give credit: name the flashcards project and
  link to <https://github.com/chendaniely/flashcards>, say whether you changed them, and keep this
  license's link.

  The app's code is licensed separately, under the MIT license in the repo's root `LICENSE` file.
  ```

  In `README.md`, replace:

  ```markdown
  The code is MIT-licensed (`LICENSE`). The example decks in `decks/` are CC BY 4.0.
  ```

  with:

  ```markdown
  The code is MIT-licensed ([`LICENSE`](LICENSE)). The example decks in [`decks/`](decks/) are
  CC BY 4.0 ([`decks/LICENSE.md`](decks/LICENSE.md)): share and adapt them, crediting this repo.
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(decks): 🤖 add the HSK 1 and named reactions recipe decks, CC BY 4.0

  Two of the Guide's four recipes. HSK 1 · first words is a table deck of
  30 cards with English, Hanzi, tone-marked pinyin, a tts: side and an
  example sentence, keyed on Hanzi and Pinyin together so 行 xíng and 行 háng
  are two cards (council G1), studied in three directions. Named reactions
  is a block deck of eight reactions with conditions, numbered mechanism
  steps, a SMILES reaction diagram and tags. decks/README.md describes the
  folder and decks/LICENSE.md licenses the decks CC BY 4.0, which the
  README now links; the Library lists both as skipped.

  The new test failed first: Error: ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 20
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- decks/chinese/hsk1-first-words.txt decks/chemistry/named-reactions.md decks/README.md decks/LICENSE.md README.md src/recipes.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. The Spec axis checks the facts, not only the format: each pinyin against the HSK 1 list, each SMILES against its named reaction (RDKit: `uv run --with rdkit` can parse and balance them), each mechanism step against a standard organic chemistry text. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 21: Recipe decks: the data wrangling Rosetta and ML concepts, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S14, S06, S64 set to "Phase 1, Task 20" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 20: Recipe decks: HSK 1 words and named reactions, CC BY 4.0

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 20
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 20: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 20: CI red`).

***

### Task 21: Recipe decks: the data wrangling Rosetta and ML concepts

**Tier:** 2 · **Scenarios:** S14 (decks), S06 (in real decks)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'`), then `make test` (230 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer. The Rosetta was checked apart from the tests: each of the nine tasks ran in pandas, dplyr 1.2.1 and SQLite 3.54 on a ten-row `penguins` sample with missing values, and all three outputs were identical.

**Files:**
- Create: `decks/data-science/wrangling-rosetta.md`, `decks/data-science/ml-concepts.md`
- Modify: `src/recipes.test.ts`

**Interfaces:**
- Consumes: Task 7: `parseDeck`; KaTeX from Task 10.
- Produces: **Data wrangling Rosetta**: 9 tasks on the palmerpenguins `penguins` table (and `islands` for the join), each in pandas, dplyr and SQL as highlighted code, four directions (any language can be the prompt); **Machine learning concepts**: 14 formulas as `$$…$$` with what each means, two directions. Both CC BY 4.0, under Task 20's `decks/LICENSE.md`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** Each card has all three languages as fenced code in the right language; every ML formula, display and inline, renders with KaTeX's `throwOnError: true`.

  In `src/recipes.test.ts`, replace:

  ```ts
  import { readFileSync } from 'node:fs';
  ```

  with:

  ```ts
  import { readFileSync } from 'node:fs';
  import katex from 'katex';
  ```

  In `src/recipes.test.ts`, replace:

  ```ts
  describe('decks/README.md and decks/LICENSE.md'
  ```

  with:

  ````ts
  describe('Data wrangling Rosetta', () => {
    const rosetta = deck('decks/data-science/wrangling-rosetta.md');

    it('gives each of 9 tasks in pandas, dplyr and SQL, as highlighted code', () => {
      expect(rosetta.cards).toHaveLength(9);
      expect(rosetta.settings.directions.map((direction) => direction.prompt)).toEqual(['Task', 'pandas', 'dplyr', 'SQL']);
      for (const card of rosetta.cards) {
        expect(card.values.pandas).toMatch(/^```python\npenguins[\s\S]*\n```$/);
        expect(card.values.dplyr).toMatch(/^```r\npenguins \|>[\s\S]*\n```$/);
        expect(card.values.SQL).toMatch(/^```sql\nSELECT [\s\S]*;\n```$/);
      }
    });
  });

  describe('Machine learning concepts', () => {
    const ml = deck('decks/data-science/ml-concepts.md');

    it('has 14 concepts whose formulas KaTeX renders without an error', () => {
      expect(ml.cards).toHaveLength(14);
      for (const card of ml.cards) {
        const tex = /^\$\$\n([\s\S]+)\n\$\$$/.exec(card.values.Formula)?.[1];
        expect(tex, card.values.Concept).toBeTruthy();
        expect(() => katex.renderToString(tex ?? '', { displayMode: true, throwOnError: true, trust: false })).not.toThrow();
        for (const inline of card.values.Meaning.matchAll(/\$([^$]+)\$/g)) {
          expect(() => katex.renderToString(inline[1], { throwOnError: true, trust: false })).not.toThrow();
        }
      }
    });
  });

  describe('decks/README.md and decks/LICENSE.md'
  ````

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/recipes.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'`. The kickoff run printed: `Error: ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'`

- [x] **Step 3: Write the code.** **The Rosetta was run, not only read:** each task's pandas (2.x), dplyr (1.2.1) and SQLite (3.54) code was run on a ten-row `penguins` sample with missing values, and the three outputs compared after formatting numbers alike: all nine give the same rows and columns. Two details make them agree: `ORDER BY body_mass_g DESC NULLS LAST` (pandas and dplyr put missing values last; PostgreSQL would put NULLs first without it), and `/ 1000.0` (SQL integer division). **The ML formulas** are the standard ones (sigmoid and its derivative, softmax, ReLU, MSE, binary cross-entropy, the gradient step, OLS's normal equation, ridge, Bayes, precision and recall, F1, entropy in bits, the z-score, cosine similarity).

  Create `decks/data-science/wrangling-rosetta.md`:

  ````markdown
  ---
  deck: Data wrangling Rosetta
  sides: [Task, pandas, dplyr, SQL, Tags]
  key: Task
  tags: Tags
  directions:
    - Task>pandas,dplyr,SQL
    - pandas>Task,dplyr,SQL
    - dplyr>Task,pandas,SQL
    - SQL>Task,pandas,dplyr
  ---
  Task: Keep the rows that match a condition: Adelie penguins heavier than 4,000 g

  pandas:
  ```python
  penguins[(penguins["species"] == "Adelie") & (penguins["body_mass_g"] > 4000)]
  ```

  dplyr:
  ```r
  penguins |> filter(species == "Adelie", body_mass_g > 4000)
  ```

  SQL:
  ```sql
  SELECT *
  FROM penguins
  WHERE species = 'Adelie' AND body_mass_g > 4000;
  ```

  Tags: rows filter

  ---
  Task: Keep some columns: species, island and body mass

  pandas:
  ```python
  penguins[["species", "island", "body_mass_g"]]
  ```

  dplyr:
  ```r
  penguins |> select(species, island, body_mass_g)
  ```

  SQL:
  ```sql
  SELECT species, island, body_mass_g
  FROM penguins;
  ```

  Tags: columns select

  ---
  Task: Add a column: body mass in kilograms

  pandas:
  ```python
  penguins.assign(body_mass_kg=penguins["body_mass_g"] / 1000)
  ```

  dplyr:
  ```r
  penguins |> mutate(body_mass_kg = body_mass_g / 1000)
  ```

  SQL:
  ```sql
  SELECT *, body_mass_g / 1000.0 AS body_mass_kg
  FROM penguins;
  ```

  Tags: columns mutate

  ---
  Task: Sort the rows: heaviest first, missing masses last

  pandas:
  ```python
  penguins.sort_values("body_mass_g", ascending=False)
  ```

  dplyr:
  ```r
  penguins |> arrange(desc(body_mass_g))
  ```

  SQL:
  ```sql
  SELECT *
  FROM penguins
  ORDER BY body_mass_g DESC NULLS LAST;
  ```

  Tags: rows sorting

  ---
  Task: Count the rows in each group: penguins per species

  pandas:
  ```python
  penguins.groupby("species").size().reset_index(name="n")
  ```

  dplyr:
  ```r
  penguins |> count(species)
  ```

  SQL:
  ```sql
  SELECT species, COUNT(*) AS n
  FROM penguins
  GROUP BY species
  ORDER BY species;
  ```

  Tags: grouping counting

  ---
  Task: Summarise each group: mean body mass per species, skipping missing values

  pandas:
  ```python
  penguins.groupby("species", as_index=False).agg(mean_mass=("body_mass_g", "mean"))
  ```

  dplyr:
  ```r
  penguins |>
    group_by(species) |>
    summarise(mean_mass = mean(body_mass_g, na.rm = TRUE))
  ```

  SQL:
  ```sql
  SELECT species, AVG(body_mass_g) AS mean_mass
  FROM penguins
  GROUP BY species
  ORDER BY species;
  ```

  Tags: grouping summarising

  ---
  Task: Join two tables: add each island's area from `islands`, keeping every penguin

  pandas:
  ```python
  penguins.merge(islands, on="island", how="left")
  ```

  dplyr:
  ```r
  penguins |> left_join(islands, by = join_by(island))
  ```

  SQL:
  ```sql
  SELECT p.*, i.area_km2
  FROM penguins AS p
  LEFT JOIN islands AS i ON p.island = i.island;
  ```

  Tags: joins

  ---
  Task: Drop the rows with a missing body mass

  pandas:
  ```python
  penguins.dropna(subset=["body_mass_g"])
  ```

  dplyr:
  ```r
  penguins |> filter(!is.na(body_mass_g))
  ```

  SQL:
  ```sql
  SELECT *
  FROM penguins
  WHERE body_mass_g IS NOT NULL;
  ```

  Tags: rows missing-values

  ---
  Task: List the distinct combinations: each species and island seen together

  pandas:
  ```python
  penguins[["species", "island"]].drop_duplicates()
  ```

  dplyr:
  ```r
  penguins |> distinct(species, island)
  ```

  SQL:
  ```sql
  SELECT DISTINCT species, island
  FROM penguins;
  ```

  Tags: rows distinct

  ---
  ````

  Create `decks/data-science/ml-concepts.md`:

  ```markdown
  ---
  deck: Machine learning concepts
  sides: [Concept, Formula, Meaning, Tags]
  key: Concept
  tags: Tags
  directions:
    - Concept>Formula,Meaning
    - Formula>Concept,Meaning
  ---
  Concept: Sigmoid (logistic) function

  Formula:
  $$
  \sigma(z) = \frac{1}{1 + e^{-z}}
  $$

  Meaning: Squashes any real number into the interval $(0, 1)$, so a score becomes a probability. $\sigma(0) = 0.5$, and its slope is $\sigma(z)\,(1 - \sigma(z))$.

  Tags: activation classification

  ---
  Concept: Softmax

  Formula:
  $$
  \operatorname{softmax}(\mathbf{z})_i = \frac{e^{z_i}}{\sum_{j=1}^{K} e^{z_j}}
  $$

  Meaning: Turns $K$ scores into $K$ probabilities that are all positive and add up to 1; the largest score gets the largest probability.

  Tags: activation classification

  ---
  Concept: ReLU

  Formula:
  $$
  \operatorname{ReLU}(z) = \max(0, z)
  $$

  Meaning: Passes positive inputs through unchanged and sets negative ones to 0: the usual activation in hidden layers of neural networks.

  Tags: activation neural-networks

  ---
  Concept: Mean squared error

  Formula:
  $$
  \mathrm{MSE} = \frac{1}{n} \sum_{i=1}^{n} \left( y_i - \hat{y}_i \right)^2
  $$

  Meaning: The average squared gap between the true values $y_i$ and the predictions $\hat{y}_i$; squaring makes large errors count more.

  Tags: loss regression

  ---
  Concept: Binary cross-entropy (log loss)

  Formula:
  $$
  L = -\frac{1}{n} \sum_{i=1}^{n} \left[ y_i \log \hat{p}_i + (1 - y_i) \log \left( 1 - \hat{p}_i \right) \right]
  $$

  Meaning: The loss for yes/no labels $y_i \in \{0, 1\}$ and predicted probabilities $\hat{p}_i$: a confident wrong prediction costs the most.

  Tags: loss classification

  ---
  Concept: Gradient descent update

  Formula:
  $$
  \theta \leftarrow \theta - \eta \, \nabla_{\theta} L(\theta)
  $$

  Meaning: Move the parameters $\theta$ a small step against the gradient of the loss $L$; the learning rate $\eta$ sets the step size.

  Tags: optimisation

  ---
  Concept: Ordinary least squares

  Formula:
  $$
  \hat{\boldsymbol{\beta}} = \left( X^{\top} X \right)^{-1} X^{\top} \mathbf{y}
  $$

  Meaning: The coefficients that minimise the sum of squared residuals of a linear model $\mathbf{y} \approx X \boldsymbol{\beta}$, when $X^{\top} X$ is invertible.

  Tags: regression linear-models

  ---
  Concept: Ridge regression (L2 penalty)

  Formula:
  $$
  \hat{\boldsymbol{\beta}} = \arg\min_{\boldsymbol{\beta}} \sum_{i=1}^{n} \left( y_i - \mathbf{x}_i^{\top} \boldsymbol{\beta} \right)^2 + \lambda \lVert \boldsymbol{\beta} \rVert_2^2
  $$

  Meaning: Least squares plus a penalty on large coefficients; a bigger $\lambda$ shrinks them towards 0, trading a little bias for less variance.

  Tags: regression regularisation

  ---
  Concept: Bayes' theorem

  Formula:
  $$
  P(A \mid B) = \frac{P(B \mid A) \, P(A)}{P(B)}
  $$

  Meaning: Updates the prior $P(A)$ with the evidence $B$: the posterior is proportional to the likelihood times the prior.

  Tags: probability

  ---
  Concept: Precision and recall

  Formula:
  $$
  \text{precision} = \frac{TP}{TP + FP} \qquad \text{recall} = \frac{TP}{TP + FN}
  $$

  Meaning: Precision: of the cases predicted positive, the share that are positive. Recall: of the cases that are positive, the share that were found.

  Tags: evaluation classification

  ---
  Concept: F1 score

  Formula:
  $$
  F_1 = 2 \cdot \frac{\text{precision} \cdot \text{recall}}{\text{precision} + \text{recall}}
  $$

  Meaning: The harmonic mean of precision and recall: high only when both are high.

  Tags: evaluation classification

  ---
  Concept: Entropy

  Formula:
  $$
  H(X) = -\sum_{x} p(x) \log_2 p(x)
  $$

  Meaning: The average surprise of a random variable, in bits: 1 bit for a fair coin, 0 for a certain outcome. Decision trees split to reduce it.

  Tags: information-theory

  ---
  Concept: Standardisation (z-score)

  Formula:
  $$
  z = \frac{x - \mu}{\sigma}
  $$

  Meaning: Rescales a feature to mean 0 and standard deviation 1, so features measured in different units can be compared.

  Tags: preprocessing

  ---
  Concept: Cosine similarity

  Formula:
  $$
  \cos(\mathbf{a}, \mathbf{b}) = \frac{\mathbf{a} \cdot \mathbf{b}}{\lVert \mathbf{a} \rVert \, \lVert \mathbf{b} \rVert}
  $$

  Meaning: The cosine of the angle between two vectors: 1 when they point the same way, 0 when orthogonal, whatever their lengths. Common for comparing embeddings.

  Tags: similarity embeddings

  ---
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(decks): 🤖 add the data wrangling Rosetta and ML concepts decks

  The other two recipes. The Rosetta gives nine wrangling tasks on the
  palmerpenguins data in pandas, dplyr and SQL; each was run in all three
  and gives the same rows and columns, missing values included. The ML deck
  has fourteen formulas drawn by KaTeX, each with what it means.

  The new test failed first: Error: ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 21
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- decks/data-science/wrangling-rosetta.md decks/data-science/ml-concepts.md src/recipes.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. The Spec axis reruns the Rosetta check if it doubts a card: the three versions of each task must give the same rows and columns on data with missing values. The plan writer's check scripts are described in the task's run line. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 22: Refresh a repo's decks into the device, and bundle this repo's decks, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S14, S06 set to "Phase 1, Task 21" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 21: Recipe decks: the data wrangling Rosetta and ML concepts

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 21
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 21: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 21: CI red`).

**Built differently:** content fixes after a run of every Rosetta card on the real 344-row penguins data in pandas, dplyr and SQLite, and a KaTeX check of every formula. The pandas sort card passes `kind="stable"`, because `sort_values` is unstable by default and 262 of 344 rows landed differently from dplyr and SQLite; a test pins it. The README names the loaders, all eight columns, the SQL dialect and where the languages part on missing keys. The entropy card says trees can split on entropy, with Gini the usual default; the ridge card notes the intercept and standardising; six formula sides no longer name their term. Fix f189040.

**Ruling:** Co-Authored-By names the committing model.

**Ruling:** formula sides don't name their term, so a formula prompt doesn't give the answer away.

***

### Task 22: Refresh a repo's decks into the device, and bundle this repo's decks

**Tier:** 2 · **Scenarios:** S11, S12, S61

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./location" from "src/ui/library/refresh.test.ts". Does the file exist?`), then `make test` (243 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/library/location.ts`, `src/ui/library/refresh.ts`, `src/ui/library/builtin.ts`, `src/ui/library/messages.ts`
- Test: `src/ui/library/refresh.test.ts`

**Interfaces:**
- Consumes: Task 7: `parseDeck`, `formatOf`, `validateDeck`; Task 9: `mediaRefs`, `resolveUrl`; Task 13: `defaultBranch`, `listTree`, `readText`, `rawUrl`, `repoPathFromRawUrl`, `APP_REPO`, the errors, `FakeGitHub`; Task 14: the store; Tasks 20–21: the decks.
- Produces: `deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }>` (id `${owner}/${repo}@${branch}:${path}`, url its raw URL; Phase 5's editor uses it so its ids match), `repoPrefix(ref, branch): string`, `inFolder(ref, path): boolean`; `interface SkippedFile { path: string; reason: string; kept?: boolean }`, `interface RefreshReport { decks: LoadedDeck[]; skipped: SkippedFile[]; fetched: number; limited?: { resetAt: Date; unread: number }; truncated: boolean }`, `MAX_DECK_BYTES = 2_000_000`, `isDeckCandidate(path: string): boolean` (a deck extension, not `*.reviews.tsv`), `mediaShas(deck, deckUrl, ref, shas): Record<string, string>`, `refreshRepo(ref: RepoRef): Promise<RefreshReport>` (decks only, no media, council G8; each deck records its relative media's SHAs; a deck that no longer reads keeps its last copy, flagged as kept, R8; the hourly limit stops it partway, keeping what it read and saying when it can go on, G8; a truncated list deletes nothing, R19; a deck over 2 MB is skipped with the reason, S16), `forgetRepo(ref: RepoRef): Promise<void>`; `builtinDecks(): { decks: LoadedDeck[]; skipped: SkippedFile[] }`, `builtinFile(path: string): string | undefined`, `builtinId(path: string): string`, `isBuiltin(deck: LoadedDeck): boolean`, `syncBuiltinDecks(): Promise<void>`; `errorMessage(error: unknown): string` (a sentence for RateLimitError, NotFoundError and a network TypeError, else `error.message`).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** S11 against the shared fake GitHub: decks in the folder read, other files skipped with the reason, review logs and files outside the folder ignored, and no media fetched, only its SHA recorded (council G8). Then: a deck whose cards repeat a key listed and flagged (G12); only what changed fetched; a deleted deck dropped; a deck that stops reading kept (R8); the hourly limit midway (G8); a truncated tree and an empty repo (R19); a deck too large (S16); and GitHub unreachable mid-refresh, which leaves the decks on the device and says so in a sentence (Review Focus 3).

  Create `src/ui/library/refresh.test.ts`:

  ```ts
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { validateDeck } from '../../format';
  import { RateLimitError, RequestTimeoutError } from '../../github';
  import { getDeck, hasMedia, listDecks, resetDb } from '../../store';
  import { FakeGitHub, type FakeFile } from '../../test/fake-github';
  import { builtinDecks, syncBuiltinDecks } from './builtin';
  import { deckLocation } from './location';
  import { errorMessage } from './messages';
  import { forgetRepo, isDeckCandidate, MAX_DECK_BYTES, refreshRepo } from './refresh';

  /** A public repo on a fake api.github.com, in place of the global fetch. */
  function github(repo: string, files: FakeFile[]): FakeGitHub {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo, branch: 'main', files }] });
    vi.stubGlobal('fetch', vi.fn(fake.fetch));
    return fake;
  }

  const CHAPTER = '#deck:Chapter 1\n#columns:English|Hanzi|Picture\n#key:Hanzi\ncat|猫|![a cat](media/cat.svg)\ndog|狗|![a dog](https://example.org/dog.png)\n';
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';

  beforeEach(async () => {
    await resetDb();
  });

  describe('refreshRepo', () => {
    it('S11, G8: reads the decks in the folder, skips other files with the reason, and fetches no media', async () => {
      const fake = github('chinese', [
        { path: 'hsk1/chapter-1.txt', text: CHAPTER },
        { path: 'hsk1/README.md', text: '# HSK 1\n\nNotes.\n' },
        { path: 'hsk1/media/cat.svg', text: SVG },
        { path: 'hsk1/chapter-1.reviews.tsv', text: 'time\tkey\n' },
        { path: 'other/deck.txt', text: '#columns:A|B\nx|y\n' },
      ]);
      const report = await refreshRepo({ owner: 'learner', repo: 'chinese', folder: 'hsk1' });
      expect(report.decks.map((loaded) => [loaded.id, loaded.deck.settings.deck])).toEqual([['learner/chinese@main:hsk1/chapter-1.txt', 'Chapter 1']]);
      expect(report.skipped).toEqual([{ path: 'hsk1/README.md', reason: 'No front matter: a block deck starts with a line of ---, its settings, then another ---.', kept: false }]);
      expect(fake.requests).toEqual([
        '/repos/learner/chinese',
        '/repos/learner/chinese/git/trees/main?recursive=1',
        '/repos/learner/chinese/contents/hsk1/README.md?ref=main',
        '/repos/learner/chinese/contents/hsk1/chapter-1.txt?ref=main',
      ]);
      // The deck records the SHA of the media file it names, for a card to fetch on first show.
      const stored = await getDeck('learner/chinese@main:hsk1/chapter-1.txt');
      expect(stored?.url).toBe('https://raw.githubusercontent.com/learner/chinese/main/hsk1/chapter-1.txt');
      expect(stored?.media).toEqual({ 'hsk1/media/cat.svg': fake.sha('learner', 'chinese', 'hsk1/media/cat.svg') });
      expect(await hasMedia(`learner/chinese@main:hsk1/media/cat.svg#${stored?.media?.['hsk1/media/cat.svg']}`)).toBe(false);
    });

    it('G12: lists a deck whose cards repeat a key, and the repeat is flagged', async () => {
      github('dupes', [{ path: 'hsk.txt', text: '#columns:English|Hanzi\n#key:Hanzi\nOK|行\nrow|行\n' }]);
      const report = await refreshRepo({ owner: 'learner', repo: 'dupes' });
      expect(report.decks).toHaveLength(1);
      expect(validateDeck(report.decks[0].deck).map((issue) => issue.message)).toEqual(['Card 2 repeats the key "行" of card 1.']);
    });

    it('fetches only what changed, and drops a deck deleted from the repo', async () => {
      const fake = github('small', [
        { path: 'a.txt', text: '#columns:A|B\nx|y\n' },
        { path: 'b.txt', text: '#columns:A|B\nz|w\n' },
      ]);
      expect((await refreshRepo({ owner: 'learner', repo: 'small' })).fetched).toBe(2);
      const before = fake.requests.length;
      expect((await refreshRepo({ owner: 'learner', repo: 'small' })).fetched).toBe(0);
      expect(fake.requests.length - before).toBe(1); // the tree only: the default branch is remembered
      fake.setFile('learner', 'small', 'b.txt', null);
      await refreshRepo({ owner: 'learner', repo: 'small' });
      expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
      await forgetRepo({ owner: 'learner', repo: 'small' });
      expect(await listDecks()).toEqual([]);
    });

    it('R8: a deck that no longer reads keeps its last good copy, flagged as kept', async () => {
      const fake = github('broken', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
      await refreshRepo({ owner: 'learner', repo: 'broken' });
      fake.setFile('learner', 'broken', 'a.txt', '#columns:A|B\nx|y|z\n');
      const report = await refreshRepo({ owner: 'learner', repo: 'broken' });
      expect(report.skipped).toEqual([{ path: 'a.txt', reason: 'Line 2 has 3 cells, but there are 2 sides.', kept: true }]);
      expect(report.decks.map((loaded) => loaded.path)).toEqual(['a.txt']);
      expect((await listDecks()).map((loaded) => loaded.deck.cards[0].values.B)).toEqual(['y']);
    });

    it("G8: GitHub's hourly limit stops a refresh partway, keeping what it read and saying when it can go on", async () => {
      const fake = github('busy', [
        { path: 'a.txt', text: '#columns:A|B\nx|y\n' },
        { path: 'b.txt', text: '#columns:A|B\nz|w\n' },
        { path: 'c.txt', text: '#columns:A|B\nu|v\n' },
      ]);
      fake.answer('/repos/learner/busy/contents/b.txt', { status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' } });
      const report = await refreshRepo({ owner: 'learner', repo: 'busy' });
      expect(report.limited).toEqual({ resetAt: new Date(1764547200 * 1000), unread: 2 });
      expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
      // The next refresh reads the rest.
      expect((await refreshRepo({ owner: 'learner', repo: 'busy' })).fetched).toBe(2);
    });

    it('R19: a tree GitHub truncated removes nothing; an empty repo has no decks', async () => {
      const fake = github('huge', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
      await refreshRepo({ owner: 'learner', repo: 'huge' });
      fake.answer('/repos/learner/huge/git/trees/main', { status: 200, body: { truncated: true, tree: [] } });
      expect((await refreshRepo({ owner: 'learner', repo: 'huge' })).truncated).toBe(true);
      expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
      fake.answer('/repos/learner/huge/git/trees/main', { status: 409, body: { message: 'Git Repository is empty.' } });
      expect((await refreshRepo({ owner: 'learner', repo: 'huge', folder: 'none' })).decks).toEqual([]);
    });

    it('S16: skips a deck file too large to read, with the reason', async () => {
      const fake = github('big', []);
      fake.answer('/repos/learner/big/git/trees/main', { status: 200, body: { truncated: false, tree: [{ path: 'huge.txt', type: 'blob', sha: 'h1', size: MAX_DECK_BYTES + 1 }] } });
      const report = await refreshRepo({ owner: 'learner', repo: 'big' });
      expect(report.skipped).toEqual([{ path: 'huge.txt', reason: 'It is 2.0 MB; decks can be up to 2 MB.', kept: false }]);
    });
  });

  describe('refreshRepo without a network', () => {
    it('fails with the fetch error and leaves the decks already on the device alone', async () => {
      github('kept', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
      await refreshRepo({ owner: 'learner', repo: 'kept' });
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
      );
      const error = await refreshRepo({ owner: 'learner', repo: 'kept', branch: 'main' }).catch((e: unknown) => e);
      expect(errorMessage(error)).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
      expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    });
  });

  describe('helpers', () => {
    it('finds deck candidates', () => {
      expect(['a.txt', 'b.md', 'c.csv', 'd.tsv', 'd.reviews.tsv', 'e.png', 'README'].filter(isDeckCandidate)).toEqual(['a.txt', 'b.md', 'c.csv', 'd.tsv']);
    });

    it("gives one id and URL for a repo deck however it's opened", async () => {
      expect(await deckLocation({ owner: 'learner', repo: 'decks', branch: 'feature/new' }, 'hsk 1/a.txt')).toEqual({
        id: 'learner/decks@feature/new:hsk 1/a.txt',
        url: 'https://raw.githubusercontent.com/learner/decks/feature/new/hsk%201/a.txt',
        branch: 'feature/new',
      });
    });

    it('says what went wrong in a sentence', () => {
      const message = errorMessage(new RateLimitError(new Date('2026-11-30T18:30:00Z')));
      expect(message).toMatch(/^GitHub's hourly limit for this device \(60 requests without sign-in\) is used up\. It resets at /);
      expect(errorMessage(new TypeError('Failed to fetch'))).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
      expect(errorMessage(new RequestTimeoutError())).toBe("GitHub didn't answer within 30 seconds. Check the connection, then try again.");
      expect(errorMessage(new Error('GitHub answered 500 for /x.'))).toBe('GitHub answered 500 for /x.');
    });
  });

  describe('the built-in decks', () => {
    it("are this repo's decks/ folder, keyed to the app's repo and served beside the app", () => {
      const { decks, skipped } = builtinDecks();
      expect(decks.map((loaded) => loaded.deck.settings.deck).sort()).toEqual(['Data wrangling Rosetta', 'HSK 1 · first words', 'Machine learning concepts', 'Named reactions']);
      expect(skipped.map((file) => file.path)).toEqual(['decks/LICENSE.md', 'decks/README.md']);
      for (const loaded of decks) {
        expect(loaded.id).toBe(`chendaniely/flashcards@main:${loaded.path}`);
        expect(loaded.url).toBe(new URL(`${import.meta.env.BASE_URL}${loaded.path}`, window.location.origin).href);
      }
    });

    it('go into the store once, and are left alone when unchanged', async () => {
      await syncBuiltinDecks();
      const first = await listDecks();
      await syncBuiltinDecks();
      expect(await listDecks()).toEqual(first);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/library/refresh.test.ts`. Expected: FAIL, `Failed to resolve import "./builtin"`. The kickoff run printed: `Error: Failed to resolve import "./location" from "src/ui/library/refresh.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** The bundled decks come from `import.meta.glob('/decks/**/*.{txt,tsv,csv,md}', { query: '?raw', import: 'default', eager: true })`: part of the app's JavaScript, so they study offline from the first visit and cost no GitHub requests. A repo deck's relative media are no longer read here: the refresh records their blob SHAs (from the one tree request it makes anyway), and Task 15's SideValue fetches each file the first time its card shows it. A media path comes from the resolved URL and must lie inside the deck's own branch (council S3).

  Create `src/ui/library/location.ts`:

  ```ts
  // Where a repo deck lives: its id in the store and the URL its relative media resolve against.
  // The Library and the editor both use this, so a deck has one id however it was opened.
  import { defaultBranch, rawUrl, type RepoRef } from '../../github';

  export async function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }> {
    const branch = ref.branch ?? (await defaultBranch(ref));
    return { id: `${ref.owner}/${ref.repo}@${branch}:${path}`, url: rawUrl({ ...ref, branch }, path), branch };
  }

  /** The store-id prefix of a repo's decks on a branch: "owner/repo@branch:". */
  export function repoPrefix(ref: RepoRef, branch: string): string {
    return `${ref.owner}/${ref.repo}@${branch}:`;
  }

  /** True when a repo path is inside the ref's folder (or the ref names no folder). */
  export function inFolder(ref: RepoRef, path: string): boolean {
    const folder = ref.folder?.replace(/^\/+|\/+$/g, '');
    return !folder || path.startsWith(`${folder}/`);
  }
  ```

  Create `src/ui/library/refresh.ts`:

  ```ts
  // Refresh: reads a repo's deck files into the store, fetching only files whose git SHA changed
  // since last time ("Refresh fetches what changed"). Media is not fetched here: each deck records
  // the SHAs of the media files it names, and a card fetches one the first time it shows it
  // (council G8). The hourly limit stops a refresh partway, keeping what it read.
  import { formatOf, parseDeck, type Deck } from '../../format';
  import { listTree, RateLimitError, readText, repoPathFromRawUrl, type RepoRef } from '../../github';
  import { mediaRefs, resolveUrl } from '../../render/classify';
  import { listDecks, putDeck, removeDeck, type LoadedDeck } from '../../store';
  import { deckLocation, inFolder, repoPrefix } from './location';

  export interface SkippedFile {
    path: string;
    reason: string;
    /** True when an earlier, readable copy of this deck stays on the device (council R8). */
    kept?: boolean;
  }

  export interface RefreshReport {
    decks: LoadedDeck[];
    skipped: SkippedFile[];
    /** Deck files read again because their SHA changed (or were new). */
    fetched: number;
    /** Set when GitHub's hourly limit stopped the refresh: when it resets, and how many deck files are left to read. */
    limited?: { resetAt: Date; unread: number };
    /** GitHub listed only part of a very large repo: no deck was removed (council R19). */
    truncated: boolean;
  }

  /** Deck files larger than this are skipped, with the reason (council S16). */
  export const MAX_DECK_BYTES = 2_000_000;

  /** A file the Library tries to read as a deck: a deck extension, and not a review log. */
  export function isDeckCandidate(path: string): boolean {
    return formatOf(path) !== null && !path.endsWith('.reviews.tsv');
  }

  const isAbsolute = (url: string) => /^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('//');

  /** The blob SHA of each relative media file the deck names that the repo holds, by repo path. */
  export function mediaShas(deck: Deck, deckUrl: string, ref: RepoRef & { branch: string }, shas: Map<string, string>): Record<string, string> {
    const found: Record<string, string> = {};
    for (const raw of new Set(deck.cards.flatMap((card) => Object.values(card.values).flatMap(mediaRefs)))) {
      if (isAbsolute(raw)) continue; // a full address: the browser loads it (and caches images)
      const path = repoPathFromRawUrl(resolveUrl(raw, deckUrl), ref);
      const sha = path ? shas.get(path) : undefined;
      if (path && sha) found[path] = sha;
    }
    return found;
  }

  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  /** Reads the repo's decks into the store; drops decks deleted from the repo (unless the list was partial). */
  export async function refreshRepo(ref: RepoRef): Promise<RefreshReport> {
    const { branch } = await deckLocation(ref, '');
    const pinned = { ...ref, branch };
    const { files, truncated } = await listTree(pinned);
    const shas = new Map(files.map((file) => [file.path, file.sha]));
    const prefix = repoPrefix(ref, branch);
    const stored = new Map(
      (await listDecks()).filter((loaded) => loaded.id.startsWith(prefix) && inFolder(ref, loaded.path)).map((loaded) => [loaded.path, loaded]),
    );
    const report: RefreshReport = { decks: [], skipped: [], fetched: 0, truncated };
    const candidates = files.filter((candidate) => isDeckCandidate(candidate.path));

    for (const [index, file] of candidates.entries()) {
      let loaded = stored.get(file.path);
      let readNow = false;
      stored.delete(file.path);
      if (file.size > MAX_DECK_BYTES) {
        report.skipped.push({ path: file.path, reason: `It is ${(file.size / 1_000_000).toFixed(1)} MB; decks can be up to 2 MB.`, kept: !!loaded });
        if (loaded) report.decks.push(loaded);
        continue;
      }
      if (!loaded || loaded.sha !== file.sha) {
        let read: { text: string; sha: string };
        try {
          read = await readText(pinned, file.path);
        } catch (error) {
          if (!(error instanceof RateLimitError)) throw error;
          // Keep everything not yet read as it is, and say when the rest can be read.
          report.limited = { resetAt: error.resetAt, unread: candidates.length - index };
          for (const rest of [loaded, ...stored.values()]) if (rest) report.decks.push(rest);
          return report;
        }
        report.fetched += 1;
        readNow = true;
        const result = parseDeck(read.text, file.path);
        if (!result.ok) {
          // A deck that no longer reads keeps its last good copy, flagged (council R8).
          report.skipped.push({ path: file.path, reason: result.errors[0].message, kept: !!loaded });
          if (loaded) report.decks.push(loaded);
          continue;
        }
        const { id, url } = await deckLocation(pinned, file.path);
        loaded = { id, repo: pinned, path: file.path, url, sha: read.sha, deck: result.deck, fetchedAt: new Date().toISOString() };
      }
      const media = mediaShas(loaded.deck, loaded.url, pinned, shas);
      if (readNow || !same(media, loaded.media ?? {})) {
        loaded = { ...loaded, media };
        await putDeck(loaded);
      }
      report.decks.push(loaded);
    }
    // Decks deleted from the repo since the last refresh; with a partial list, none is removed.
    if (!truncated) for (const gone of stored.values()) await removeDeck(gone.id);
    return report;
  }

  /** Removes a repo's decks from the device, when the Library forgets the repo. */
  export async function forgetRepo(ref: RepoRef): Promise<void> {
    for (const loaded of await listDecks()) {
      const sameRepo = loaded.repo?.owner === ref.owner && loaded.repo.repo === ref.repo && (!ref.branch || loaded.repo.branch === ref.branch);
      if (sameRepo && inFolder(ref, loaded.path)) await removeDeck(loaded.id);
    }
  }
  ```

  Create `src/ui/library/builtin.ts`:

  ```ts
  // This repo's decks/ folder, bundled into the app when it is built: always in the Library, studied
  // offline from the first visit, and never a reason to spend GitHub's hourly requests.
  import { parseDeck } from '../../format';
  import { APP_REPO } from '../../github';
  import { getDeck, listDecks, putDeck, removeDeck, type LoadedDeck } from '../../store';
  import type { SkippedFile } from './refresh';

  const FILES = import.meta.glob('/decks/**/*.{txt,tsv,csv,md}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

  const PREFIX = `${APP_REPO.owner}/${APP_REPO.repo}@${APP_REPO.branch}:`;

  /** A bundled file's text, by its path from the repo's root ("decks/chinese/…"). */
  export function builtinFile(path: string): string | undefined {
    return FILES[`/${path}`];
  }

  /** The store id of a bundled deck. */
  export function builtinId(path: string): string {
    return `${PREFIX}${path}`;
  }

  /** The bundled decks as the store keeps them, and the bundled files that aren't decks. */
  export function builtinDecks(): { decks: LoadedDeck[]; skipped: SkippedFile[] } {
    const decks: LoadedDeck[] = [];
    const skipped: SkippedFile[] = [];
    for (const [file, text] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) {
      const path = file.replace(/^\//, '');
      const result = parseDeck(text, path);
      if (!result.ok) {
        skipped.push({ path, reason: result.errors[0].message });
        continue;
      }
      decks.push({
        id: builtinId(path),
        repo: APP_REPO,
        path,
        url: new URL(`${import.meta.env.BASE_URL}${path}`, window.location.origin).href,
        sha: null,
        deck: result.deck,
        fetchedAt: new Date().toISOString(),
      });
    }
    return { decks, skipped };
  }

  /** True for a deck that came bundled with the app. */
  export function isBuiltin(loaded: LoadedDeck): boolean {
    return loaded.id.startsWith(PREFIX);
  }

  /** Puts the bundled decks into the store (only those that changed), and drops ones no longer bundled. */
  export async function syncBuiltinDecks(): Promise<void> {
    const { decks } = builtinDecks();
    for (const loaded of decks) {
      const old = await getDeck(loaded.id);
      if (!old || old.url !== loaded.url || JSON.stringify(old.deck) !== JSON.stringify(loaded.deck)) await putDeck(loaded);
    }
    const ids = new Set(decks.map((loaded) => loaded.id));
    for (const old of await listDecks()) if (isBuiltin(old) && !ids.has(old.id)) await removeDeck(old.id);
  }
  ```

  Create `src/ui/library/messages.ts`:

  ```ts
  // What the Library says when GitHub can't be read: a sentence for a person, never a stack.
  import { NotFoundError, RateLimitError } from '../../github';

  export function errorMessage(error: unknown): string {
    if (error instanceof RateLimitError) {
      const time = error.resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}.`;
    }
    if (error instanceof NotFoundError) {
      return "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.";
    }
    if (error instanceof TypeError) return "Couldn't reach GitHub. Decks already on this device still work offline.";
    // RequestTimeoutError, FileTooLargeError and the rest already say what happened in a sentence.
    if (error instanceof Error) return error.message;
    return 'Something went wrong reading GitHub.';
  }
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(library): 🤖 refresh deck repos into the device, and bundle decks/

  refreshRepo lists a repo folder's files in one request and reads only the
  deck files whose SHA changed: decks that parse are kept, others skipped
  with the reason (S11), and a deck that stops reading keeps its last copy
  (council R8). It fetches no media, recording each relative file's SHA for
  the card to fetch on first show (G8). GitHub's hourly limit stops it
  partway, keeping what it read and saying when it can go on; a partial
  list deletes nothing (R19). This repo's decks/ is bundled into the app.
  errorMessage turns GitHub's failures into sentences.

  The new test failed first: Error: Failed to resolve import "./location" from "src/ui/library/refresh.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 22
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/library/location.ts src/ui/library/refresh.ts src/ui/library/builtin.ts src/ui/library/messages.ts src/ui/library/refresh.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. The security checklist too (council S9), on which repo files are read and under which keys: a media path comes from `repoPathFromRawUrl` on the resolved URL, so a climbing link can't name another repo's file; nothing over the size caps is read; the refresh never deletes on a partial list or a failure. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 23: The Library page, with Paste a deck, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S11, S12, S61 set to "Phase 1, Task 22" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 22: Refresh a repo's decks into the device, and bundle this repo's decks

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 22
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 22: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 22: CI red`).

**Built differently:** after a security review, refresh remembers the shas of skipped and flagged files in the meta store (key `skipped:<owner>/<repo>@<branch>:`, new `src/store/skipped.ts`: `getSkipped`, `saveSkipped`, `forgetSkipped`), so an unchanged README or flagged deck is not fetched again, and the memo stores the sha of the bytes read (8d995aa); `mediaShas` keys a full raw link into the deck's own repo and branch as well as a relative one (S3 still refuses anything else); the sha map comes from the whole branch's tree, and only decks are filtered by folder, so `../shared/x.mp3` is keyed; a tree entry with no size is refused as a deck, and `listTree` gives it `Infinity` (e792436, 8d995aa). `src/github/repo.ts` and `src/store/{db,index}.ts` changed beyond the listing's files; the `meta` line in `db.ts` is now `'settings' | 'repos' | `skipped:${string}``, which Phase 2 Task 8 and Phase 5 Task 8 quote and were rewritten to match.

**Ruling:** Co-Authored-By names the committing model.

**Ruling:** the fix touched `src/github/`, so it had a Tier 1 security re-review.

***

### Task 23: The Library page, with Paste a deck

**Tier:** 2 · **Scenarios:** S11, S05 (flags shown), S63

> **Built differently (phase end):** the listing's `unwrapFence` and single `pasted.txt` are gone. Paste reads the deck from an AI answer's one fenced block when the text doesn't start as a deck (only its first non-blank line counts, a leading BOM ignored), and refuses a headerless table with fewer than two sides; each pasted deck is kept under its own name; flags show with their lines, a pasted deck's too; Remove saves first and stops, or waits for, a refresh kept outside the page. Why: the final review (Spec I1, I2) and the end council (goal F1, F8; reliability 5). Commits: 8e6922d, b639f8c, 7ca51b3, 386286d, 9255064, 50de4b3, 1041a60, 545cd00, 695845c, 8bddc4f, d8973df, 8cdeadf.

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./LibraryPage" from "src/ui/library/LibraryPage.test.tsx". Does the file exist?`), then `make test` (246 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (6 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/library/LibraryPage.tsx`, `e2e/fake-github.ts`
- Modify: `src/ui/pages.tsx` (Library), `src/main.tsx` (sync the bundled decks first; ask to keep storage)
- Test: `src/ui/library/LibraryPage.test.tsx`, `e2e/library.spec.ts`

**Interfaces:**
- Consumes: Task 22: `refreshRepo`, `forgetRepo`, `builtinDecks`, `isBuiltin`, `syncBuiltinDecks`, `inFolder`, `errorMessage`; Task 15: `localDeckUrl`; Task 14: `listRepos`, `saveRepos`, `putDeck`, `removeDeck`, `askPersistentStorage`; Task 18: `useAppData`, `href`, `navigate`; Task 13: `FakeGitHub`.
- Produces: `parseRepoInput(text: string)` (owner/repo, or a github.com address with `/tree/<branch>/<folder>`; `.` and `..` refused anywhere, council S17); `LibraryPage` at `#/library`: an add form ("Repo" with placeholder owner/repo, "Branch", "Folder", "Add"); this repo's decks first; a `form` named "Paste a deck" ("File name", default `pasted.txt`; "Deck text"; "Study this deck"), which stores a deck as `local:<file name>` with `url = localDeckUrl(id, name)` and opens it in Practice (council G6); an "On this device" list with Remove; then each repo as an `article` named `<owner>/<repo>[ @ branch][ · folder/] decks` with "Refresh" and "Remove", its decks as links to `#/study?deck=<id>`, each flagged card as `Flagged: <message> Practice still studies the deck; Review leaves the card out.` (G12), its skipped files with reasons (and "The last copy that read is kept on this device."), a refresh report (the hourly limit's reset time, a partial list), and a refresh error as a `role="alert"` sentence. `e2e/fake-github.ts`: `fakeGitHub(page: Page, repos: FakeRepo[]): Promise<FakeGitHub>`, routing through the shared fake with the CORS headers api.github.com sends, re-exporting `blobSha`, `FakeGitHub`, `fakeToken`, `FakeFile`, `FakeRepo` (Phase 2 adds `auth` and `signInAs`).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The repo field's parser, and the paste box through `App` (a mistake named by its line, then a deck studied on this device). Then S11 in the browser against the fake GitHub, with the service worker off so routing sees every request: decks listed, a README skipped with the reason, a deck with a repeated key flagged (G12), nothing outside the folder, still listed after a reload with no new request, and no host contacted but the site and api.github.com.

  Create `src/ui/library/LibraryPage.test.tsx`:

  ```tsx
  import { render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { getDeck, resetDb } from '../../store';
  import { App } from '../App';
  import { parseRepoInput } from './LibraryPage';

  beforeEach(async () => {
    await resetDb();
    window.location.hash = '#/library';
  });

  describe('parseRepoInput', () => {
    it('reads owner/repo, or a github.com address with a branch and folder', () => {
      expect(parseRepoInput('learner/chinese-decks')).toEqual({ owner: 'learner', repo: 'chinese-decks' });
      expect(parseRepoInput(' https://github.com/learner/chinese-decks.git ')).toEqual({ owner: 'learner', repo: 'chinese-decks' });
      expect(parseRepoInput('https://github.com/learner/chinese-decks/tree/main/hsk1/chapter-1')).toEqual({
        owner: 'learner',
        repo: 'chinese-decks',
        branch: 'main',
        folder: 'hsk1/chapter-1',
      });
    });

    it('S17: refuses anything that is not a repo, . and .. included', () => {
      for (const text of ['', 'chinese-decks', 'learner/', '../etc/passwd', 'https://example.org/a/b', 'a/b/c', 'learner/.', 'learner/..', 'learner/decks/tree/main/../../x']) {
        expect(parseRepoInput(text)).toBeNull();
      }
    });
  });

  describe('Paste a deck', () => {
    it('G6: studies a pasted table on this device, and names the line of a mistake', async () => {
      render(<App />);
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}tea|茶|extra{enter}');
      await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
      expect(screen.getByRole('alert').textContent).toBe('Line 2 has 3 cells, but there are 2 sides.');
      await userEvent.clear(box.querySelector('textarea') as HTMLTextAreaElement);
      await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}tea|茶{enter}');
      await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
      await waitFor(() => expect(window.location.hash).toBe(`#/study?deck=${encodeURIComponent('local:pasted.txt')}`));
      expect((await getDeck('local:pasted.txt'))?.deck.cards[0].values).toEqual({ English: 'tea', Hanzi: '茶' });
    });
  });
  ```

  Create `e2e/fake-github.ts`:

  ```ts
  // A fake api.github.com for the browser tests, through Playwright's routing, with the CORS headers
  // the real API sends. The answers come from the shared fake in src/test/fake-github.ts, so the
  // browser tests and the unit tests see the same GitHub. Specs that route the API set
  // `test.use({ serviceWorkers: 'block' })`, except the offline spec, which needs the worker.
  import type { Page } from '@playwright/test';
  import { FakeGitHub, type FakeRepo } from '../src/test/fake-github';

  export { blobSha, FakeGitHub, fakeToken, type FakeFile, type FakeRepo } from '../src/test/fake-github';

  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'ETag, Link, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Used, X-RateLimit-Resource',
  };

  /** Answers GitHub API requests for these repos; everything else is a 404. The fake logs each request. */
  export async function fakeGitHub(page: Page, repos: FakeRepo[]): Promise<FakeGitHub> {
    const fake = new FakeGitHub({ repos });
    await page.route('https://api.github.com/**', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            ...CORS,
            'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
            'access-control-allow-headers': 'Authorization, Accept, Content-Type, If-None-Match, X-GitHub-Api-Version',
          },
        });
        return;
      }
      const res = fake.handle(request.method(), request.url(), request.headers(), request.postData());
      await route.fulfill({
        status: res.status,
        contentType: 'application/json',
        headers: { ...CORS, 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '59', ...res.headers },
        body: JSON.stringify(res.body),
      });
    });
    return fake;
  }
  ```

  Create `e2e/library.spec.ts`:

  ```ts
  // S11: adding a public repo with a folder lists its decks, shows non-deck files as skipped, and
  // keeps this repo's decks/ listed. GitHub is faked; the service worker is off so routing sees
  // every request.
  import { expect, test } from '@playwright/test';
  import { fakeGitHub } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const CHAPTER = '#deck:HSK 1 · chapter 1\n#columns:English|Hanzi|Pinyin\n#key:Hanzi\nhello|你好|nǐ hǎo\ntea|茶|chá\n';
  const HOMOGRAPHS = '#deck:Homographs\n#columns:English|Hanzi\n#key:Hanzi\nOK|行\nrow|行\n';

  test('S11: a public repo with a folder: its decks listed, other files skipped, decks/ always there', async ({ page }) => {
    const github = await fakeGitHub(page, [
      {
        owner: 'learner',
        repo: 'chinese-decks',
        branch: 'main',
        files: [
          { path: 'hsk1/chapter-1.txt', text: CHAPTER },
          { path: 'hsk1/homographs.txt', text: HOMOGRAPHS },
          { path: 'hsk1/README.md', text: '# HSK 1\n\nNotes about these decks.\n' },
          { path: 'other/deck.txt', text: '#columns:A|B\nx|y\n' },
        ],
      },
    ]);
    const hosts = new Set<string>();
    page.on('request', (request) => hosts.add(new URL(request.url()).host));

    await page.goto('#/library');
    await expect(page.getByRole('heading', { name: 'chendaniely/flashcards · decks/' })).toBeVisible();

    await page.getByLabel('Repo').fill('learner/chinese-decks');
    await page.getByLabel('Folder').fill('hsk1');
    await page.getByRole('button', { name: 'Add' }).click();

    const repo = page.getByRole('article', { name: 'learner/chinese-decks · hsk1/ decks' });
    await expect(repo.getByRole('link', { name: 'HSK 1 · chapter 1' })).toBeVisible();
    await repo.getByText('1 file skipped').click();
    await expect(repo.getByText('hsk1/README.md')).toBeVisible();
    await expect(repo.getByText('No front matter: a block deck starts with a line of ---, its settings, then another ---.')).toBeVisible();
    await expect(repo.getByText('other/deck.txt')).toHaveCount(0);
    // G12: a deck whose cards repeat a key is listed, flagged, and still studied in Practice.
    await expect(repo.getByRole('link', { name: 'Homographs' })).toBeVisible();
    await expect(repo.getByText('Flagged: Card 2 repeats the key "行" of card 1. Practice still studies the deck; Review leaves the card out.')).toBeVisible();

    // Kept on the device: after a reload the deck is listed with no new request.
    const before = github.requests.length;
    await page.reload();
    await expect(page.getByRole('article', { name: 'learner/chinese-decks · hsk1/ decks' }).getByRole('link', { name: 'HSK 1 · chapter 1' })).toBeVisible();
    expect(github.requests.length).toBe(before);

    // The app talked to nothing but itself and api.github.com.
    expect([...hosts].filter((host) => host !== 'localhost:4173')).toEqual(['api.github.com']);
  });

  test('a repo GitHub does not have says so, in a sentence', async ({ page }) => {
    await fakeGitHub(page, []);
    await page.goto('#/library');
    await page.getByLabel('Repo').fill('learner/no-such-repo');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.",
    );
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/library/LibraryPage.test.tsx`. Expected: FAIL, `Failed to resolve import "./LibraryPage"`; `make e2e ARGS=e2e/library.spec.ts` fails too, finding no "chendaniely/flashcards · decks/" heading. The kickoff run printed: `Error: Failed to resolve import "./LibraryPage" from "src/ui/library/LibraryPage.test.tsx". Does the file exist?`

- [x] **Step 3: Write the code.** `main.tsx` puts the bundled decks into the store before the first render, so every page sees them, then asks the browser to keep the storage (council R22); the app still starts if the browser refuses storage.

  Create `src/ui/library/LibraryPage.tsx`:

  ```tsx
  // The Library: this app's own decks, decks pasted on this device, then each deck repo added here,
  // with its decks, their flagged cards, and the files that were skipped (and why).
  import { useEffect, useState, type FormEvent } from 'react';
  import { parseDeck, validateDeck } from '../../format';
  import { APP_REPO, type RepoRef } from '../../github';
  import { localDeckUrl } from '../../render';
  import { listRepos, putDeck, removeDeck, saveRepos, type LoadedDeck } from '../../store';
  import { useAppData } from '../AppData';
  import { href, navigate } from '../router';
  import { builtinDecks, isBuiltin } from './builtin';
  import { inFolder } from './location';
  import { errorMessage } from './messages';
  import { forgetRepo, refreshRepo, type RefreshReport } from './refresh';

  const repoKey = (ref: RepoRef) => `${ref.owner}/${ref.repo}@${ref.branch ?? ''}:${ref.folder ?? ''}`;
  const repoLabel = (ref: RepoRef) => `${ref.owner}/${ref.repo}${ref.branch ? ` @ ${ref.branch}` : ''}${ref.folder ? ` · ${ref.folder}/` : ''}`;
  const time = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  /** "owner/repo", or a github.com address, possibly with /tree/<branch>/<folder>. Refuses . and .. anywhere. */
  export function parseRepoInput(text: string): (Pick<RepoRef, 'owner' | 'repo'> & { branch?: string; folder?: string }) | null {
    const trimmed = text.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
    const match = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)(?:\/tree\/([^/]+)(?:\/(.+))?)?$/.exec(trimmed);
    if (!match) return null;
    const [, owner, repo, branch, folder] = match;
    const dotted = (part: string | undefined) => part !== undefined && part.split('/').some((segment) => segment === '.' || segment === '..' || segment === '');
    if (repo === '.' || repo === '..' || dotted(branch) || dotted(folder)) return null;
    return { owner, repo, ...(branch ? { branch } : {}), ...(folder ? { folder } : {}) };
  }

  function DeckList({ decks }: { decks: LoadedDeck[] }) {
    if (decks.length === 0) return <p className="note">No decks yet.</p>;
    return (
      <ul>
        {decks.map((loaded) => {
          const flagged = validateDeck(loaded.deck).filter((issue) => issue.flag);
          return (
            <li key={loaded.id}>
              <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
              <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
              {flagged.length > 0 && (
                <ul className="flagged">
                  {flagged.map((issue) => (
                    <li key={issue.message}>{`Flagged: ${issue.message} Practice still studies the deck; Review leaves the card out.`}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  function Skipped({ files }: { files: RefreshReport['skipped'] }) {
    if (files.length === 0) return null;
    return (
      <details>
        <summary>{`${files.length} ${files.length === 1 ? 'file' : 'files'} skipped`}</summary>
        <ul className="skipped">
          {files.map((file) => (
            <li key={file.path}>
              <code>{file.path}</code>: {file.reason}
              {file.kept ? ' The last copy that read is kept on this device.' : ''}
            </li>
          ))}
        </ul>
      </details>
    );
  }

  /** What a refresh did, in a sentence or two. */
  function reportText(report: RefreshReport): string {
    const parts = [`Read ${report.fetched} changed deck ${report.fetched === 1 ? 'file' : 'files'}.`];
    if (report.limited) {
      parts.push(`GitHub's hourly limit for this device is used up with ${report.limited.unread} deck ${report.limited.unread === 1 ? 'file' : 'files'} still to read: Refresh again after ${time(report.limited.resetAt)}.`);
    }
    if (report.truncated) parts.push('GitHub listed only part of this very large repo, so no deck was removed.');
    return parts.join(' ');
  }

  /** "Paste a deck": a deck's text (from the Guide's photo prompt, say) studied on this device only. */
  function PasteDeck({ onSaved }: { onSaved(deck: LoadedDeck): Promise<void> }) {
    const [name, setName] = useState('pasted.txt');
    const [text, setText] = useState('');
    const [errors, setErrors] = useState<string[]>([]);
    const submit = async (event: FormEvent) => {
      event.preventDefault();
      const fileName = name.trim() || 'pasted.txt';
      const result = parseDeck(text, fileName);
      if (!result.ok) {
        setErrors(result.errors.map((error) => error.message));
        return;
      }
      setErrors([]);
      const id = `local:${fileName}`;
      await onSaved({ id, repo: null, path: fileName, url: localDeckUrl(id, fileName), sha: null, deck: result.deck, fetchedAt: new Date().toISOString() });
    };
    return (
      <form className="panel paste" aria-label="Paste a deck" onSubmit={(event) => void submit(event)}>
        <h3>Paste a deck</h3>
        <p className="note">Study a deck's text on this device only: the table an AI chat made from a photo, say. Name it .txt, .tsv, .csv or .md for its format.</p>
        <label>
          File name
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Deck text
          <textarea rows={8} spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <button type="submit" className="btn primary">Study this deck</button>
        {errors.length > 0 && (
          <ul className="note error" role="alert">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
      </form>
    );
  }

  type Status = { busy: true } | { busy: false; report?: RefreshReport; error?: string };

  export function LibraryPage() {
    const { decks, reloadDecks } = useAppData();
    const [repos, setRepos] = useState<RepoRef[] | null>(null);
    const [status, setStatus] = useState<Record<string, Status>>({});
    const [input, setInput] = useState({ repo: '', branch: '', folder: '' });
    const [formError, setFormError] = useState('');
    const builtin = builtinDecks();
    const local = decks.filter((loaded) => loaded.repo === null);

    useEffect(() => {
      let cancelled = false;
      void listRepos().then((saved) => !cancelled && setRepos(saved));
      return () => {
        cancelled = true;
      };
    }, []);

    const refresh = async (ref: RepoRef) => {
      const key = repoKey(ref);
      setStatus((current) => ({ ...current, [key]: { busy: true } }));
      try {
        const report = await refreshRepo(ref);
        setStatus((current) => ({ ...current, [key]: { busy: false, report } }));
      } catch (error) {
        setStatus((current) => ({ ...current, [key]: { busy: false, error: errorMessage(error) } }));
      }
      await reloadDecks();
    };

    const add = async (event: FormEvent) => {
      event.preventDefault();
      const parsed = parseRepoInput(input.repo);
      const folder = input.folder.trim().replace(/^\/+|\/+$/g, '');
      if (!parsed || folder.split('/').some((segment) => segment === '.' || segment === '..')) {
        setFormError('Write the repo as owner/repo, or paste its github.com address.');
        return;
      }
      const ref: RepoRef = { ...parsed, ...(input.branch.trim() ? { branch: input.branch.trim() } : {}), ...(folder ? { folder } : {}) };
      if ((repos ?? []).some((known) => repoKey(known) === repoKey(ref))) {
        setFormError(`${repoLabel(ref)} is in the Library already.`);
        return;
      }
      setFormError('');
      const next = [...(repos ?? []), ref];
      setRepos(next);
      await saveRepos(next);
      setInput({ repo: '', branch: '', folder: '' });
      await refresh(ref);
    };

    const remove = async (ref: RepoRef) => {
      const next = (repos ?? []).filter((known) => repoKey(known) !== repoKey(ref));
      setRepos(next);
      await saveRepos(next);
      await forgetRepo(ref);
      await reloadDecks();
    };

    const decksOf = (ref: RepoRef) =>
      decks.filter((loaded) => !isBuiltin(loaded) && loaded.repo?.owner === ref.owner && loaded.repo.repo === ref.repo && (!ref.branch || loaded.repo.branch === ref.branch) && inFolder(ref, loaded.path));

    return (
      <section className="page">
        <h2>Library</h2>
        <p className="note">
          Decks come from GitHub repos. Every file that reads as a deck is listed; other files are skipped, with the reason. Decks
          stay on this device for offline study; Refresh reads what changed. A picture or sound beside a deck is kept the first
          time its card shows.
        </p>

        <form className="panel addrepo" onSubmit={(event) => void add(event)}>
          <label>
            Repo
            <input type="text" placeholder="owner/repo" value={input.repo} onChange={(event) => setInput({ ...input, repo: event.target.value })} />
          </label>
          <label>
            Branch
            <input type="text" placeholder="default" value={input.branch} onChange={(event) => setInput({ ...input, branch: event.target.value })} />
          </label>
          <label>
            Folder
            <input type="text" placeholder="whole repo" value={input.folder} onChange={(event) => setInput({ ...input, folder: event.target.value })} />
          </label>
          <button type="submit" className="btn primary">Add</button>
          {formError && (
            <p className="note error" role="alert">
              {formError}
            </p>
          )}
        </form>

        <article className="panel repo" aria-label={`${APP_REPO.owner}/${APP_REPO.repo} decks`}>
          <header>
            <h3>{`${APP_REPO.owner}/${APP_REPO.repo} · decks/`}</h3>
            <span className="note">Built in: the Guide's recipes, always here</span>
          </header>
          <DeckList decks={decks.filter(isBuiltin)} />
          <Skipped files={builtin.skipped} />
        </article>

        <PasteDeck
          onSaved={async (loaded) => {
            await putDeck(loaded);
            await reloadDecks();
            navigate(`/study?deck=${encodeURIComponent(loaded.id)}`);
          }}
        />

        {local.length > 0 && (
          <article className="panel repo" aria-label="On this device">
            <header>
              <h3>On this device</h3>
            </header>
            <ul>
              {local.map((loaded) => (
                <li key={loaded.id}>
                  <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
                  <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path} `}</span>
                  <button type="button" className="btn small" onClick={() => void removeDeck(loaded.id).then(reloadDecks)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </article>
        )}

        {(repos ?? []).map((ref) => {
          const key = repoKey(ref);
          const state = status[key];
          return (
            <article className="panel repo" key={key} aria-label={`${repoLabel(ref)} decks`}>
              <header>
                <h3>{repoLabel(ref)}</h3>
                <span className="row">
                  <button type="button" className="btn small" disabled={state?.busy} onClick={() => void refresh(ref)}>
                    {state?.busy ? 'Refreshing…' : 'Refresh'}
                  </button>
                  <button type="button" className="btn small" onClick={() => void remove(ref)}>
                    Remove
                  </button>
                </span>
              </header>
              {state && !state.busy && state.error && (
                <p className="note error" role="alert">
                  {state.error}
                </p>
              )}
              {state && !state.busy && state.report && (
                <p className="note" role="status">
                  {reportText(state.report)}
                </p>
              )}
              <DeckList decks={decksOf(ref)} />
              {state && !state.busy && state.report && <Skipped files={state.report.skipped} />}
            </article>
          );
        })}
      </section>
    );
  }
  ```

  In `src/ui/pages.tsx`, replace:

  ```tsx
  import { AboutPage } from './about/AboutPage';
  ```

  with:

  ```tsx
  import { AboutPage } from './about/AboutPage';
  import { LibraryPage } from './library/LibraryPage';
  ```

  In `src/ui/pages.tsx`, replace:

  ```tsx
    { path: '/study', label: 'Study', nav: true, Component: StudyPage },
  ```

  with:

  ```tsx
    { path: '/study', label: 'Study', nav: true, Component: StudyPage },
    { path: '/library', label: 'Library', nav: true, Component: LibraryPage },
  ```

  Replace `src/main.tsx` with:

  ```tsx
  import { StrictMode } from 'react';
  import { createRoot } from 'react-dom/client';
  import { askPersistentStorage } from './store';
  import { App } from './ui/App';
  import { syncBuiltinDecks } from './ui/library/builtin';

  const root = document.getElementById('root');
  if (!root) throw new Error('index.html has no #root element');

  // The bundled recipe decks go into the store first, so every page sees them; the app starts
  // anyway if the browser refuses storage. Then it asks the browser to keep that storage (R22).
  void syncBuiltinDecks()
    .catch(() => undefined)
    .finally(() => {
      createRoot(root).render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
      void askPersistentStorage();
    });
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(library): 🤖 add the Library page, with Paste a deck

  The Library lists this app's own decks first, then each repo added by
  owner/repo (or its github.com address) with an optional branch and folder:
  its decks, linked to Practice, each flagged card with its reason (council
  G12), and the files skipped with their reasons (S11). Refresh reads what
  changed and says when GitHub's hourly limit stopped it; Remove forgets the
  repo and its decks. "Paste a deck" studies a deck's text on this device
  only, such as the photo prompt's table (G6). The bundled decks are synced
  into the store before the app starts, and the app asks to keep its
  storage (R22). A fake api.github.com serves the browser tests.

  The new test failed first: Error: Failed to resolve import "./LibraryPage" from "src/ui/library/LibraryPage.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 23
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/library/LibraryPage.tsx src/ui/library/LibraryPage.test.tsx src/ui/pages.tsx src/main.tsx e2e/fake-github.ts e2e/library.spec.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 24: The Guide: four recipes and the photo prompt, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S11, S05, S63 set to "Phase 1, Task 23" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 23: The Library page, with Paste a deck

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 23
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 23: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 23: CI red`).

**Built differently:** the Library route sits after Study in `pages.tsx`; the branch field, the flag wording, the F1 test, the paste confirmation and the built-in e2e check follow the reviews (fix 1de7498): a typed Branch is refused for `.`, `..`, backslashes and control characters (S17); a card flag says Review leaves the card out and a flag with no card says Review leaves out the clashing directions (S57); pasting under a name already on the device asks before replacing; a Library test shows clashing directions listed with that flag (F1); the e2e test asserts a built-in deck link. Pre-flight rulings F4 (Add refuses this app's own repo) and S17 (backslashes, `.` and `..` in the repo and folder fields) are built.

**Ruling:** Co-Authored-By names the committing model.

***

### Task 24: The Guide: four recipes and the photo prompt

**Tier:** 3 · **Scenarios:** S14, S64 (the photo prompt)

> **Built differently (phase end):** the photo prompt's polyphone sentence is new wording (a polyphone's audio is spoken from a phrase that fixes its reading, such as 一行字 for háng), and its test reads an answer the prompt asks for; the Guide's HSK text no longer promises directions Practice doesn't use. Why: the end council (goal F5, F7). Commit: b8a923c.

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./photoPrompt" from "src/ui/guide/photoPrompt.test.ts". Does the file exist?`), then `make test` (247 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (9 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/guide/GuidePage.tsx`, `src/ui/guide/photoPrompt.ts`
- Modify: `src/ui/pages.tsx` (Guide)
- Test: `src/ui/guide/photoPrompt.test.ts`, `e2e/guide.spec.ts`

**Interfaces:**
- Consumes: Task 22: `builtinFile`, `builtinId`; Task 18: `href`, `navigate`; Tasks 20–21: the decks; Task 7: `parseDeck`.
- Produces: `RECIPES: { path: string; title: string; what: string }[]`, `GuidePage` at `#/guide` (each recipe an `article` named by its title, with "Study this" opening `#/study?deck=<id>` and "See the deck file"; the recipes' CC BY 4.0 licence linked; where to put media for offline use, council G5); `PHOTO_PROMPT: string` with a "Copy the prompt" button: the HSK recipe's `#key:Hanzi,Pinyin` and three `#directions`, homographs as two lines (G1, G13), and the answer pasted into the Library's "Paste a deck" box or saved in a repo (G6); the link "the deck format spec" to `https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md`. The four titles: "Chinese vocabulary: HSK 1", "Organic chemistry: named reactions", "Data wrangling Rosetta: pandas, dplyr and SQL", "Machine learning concepts". The paragraph before the prompt, which Phase 3 may reword word for word: `Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat. Paste its answer into the Library's "Paste a deck" box to study it on this device, or save it as a .txt file in your deck repo and refresh the Library. The app itself never sends anything to an AI.`

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The photo prompt's header, with two homograph rows, parses as a deck keyed on Hanzi and Pinyin with three directions (council G13). Then S14 in the browser, with clipboard permission so the copy can be read back; "Study this" for two recipes, checking the drawn reaction and a KaTeX formula show under the Content Security Policy with no violation.

  Create `src/ui/guide/photoPrompt.test.ts`:

  ```ts
  // G13: the photo prompt's header, with a row as the AI would write it, is a deck the app reads,
  // keyed on Hanzi and Pinyin, with the HSK recipe's three directions.
  import { describe, expect, it } from 'vitest';
  import { parseDeck } from '../../format';
  import { PHOTO_PROMPT } from './photoPrompt';

  describe('the photo prompt', () => {
    it("asks for a deck the app reads, homographs and all", () => {
      const header = PHOTO_PROMPT.split('\n').filter((line) => line.startsWith('#'));
      const deck = [...header.map((line) => line.replace('<a short name for the sheet>', 'Sheet 1')), 'OK|行|xíng|tts:行', 'row|行|háng|tts:一行字', ''].join('\n');
      const result = parseDeck(deck, 'sheet-1.txt');
      expect(result).toMatchObject({ ok: true, flagged: [] });
      if (result.ok) {
        expect(result.deck.settings.key).toEqual(['Hanzi', 'Pinyin']);
        expect(result.deck.settings.directions.map((direction) => direction.prompt)).toEqual(['Hanzi', 'English', 'Audio']);
        expect(result.deck.cards).toHaveLength(2);
      }
    });
  });
  ```

  Create `e2e/guide.spec.ts`:

  ```ts
  // S14: the Guide has four recipes, each with Study this; the photo prompt with a copy button; and
  // a link to the spec.
  import { expect, test } from '@playwright/test';

  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('S14: four recipes with Study this, the photo prompt with a copy button, and the spec link', async ({ page }) => {
    await page.goto('#/guide');
    await expect(page.getByRole('heading', { level: 2, name: 'Guide' })).toBeVisible();

    for (const title of ['Chinese vocabulary: HSK 1', 'Organic chemistry: named reactions', 'Data wrangling Rosetta: pandas, dplyr and SQL', 'Machine learning concepts']) {
      await expect(page.getByRole('article', { name: title }).getByRole('button', { name: 'Study this' })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Study this' })).toHaveCount(4);

    const spec = page.getByRole('link', { name: 'the deck format spec' });
    await expect(spec).toHaveAttribute('href', 'https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md');

    await page.getByRole('button', { name: 'Copy the prompt' }).click();
    await expect(page.getByText('Copied.')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('Turn the vocabulary sheet in this photo into a flashcard deck');
    expect(copied).toContain('#columns:English|Hanzi|Pinyin|Audio');
  });

  test("S14: Study this opens Practice with only that recipe's deck ticked", async ({ page }) => {
    await page.goto('#/guide');
    await page.getByRole('article', { name: 'Organic chemistry: named reactions' }).getByRole('button', { name: 'Study this' }).click();
    await expect(page).toHaveURL(/#\/study\?deck=/);
    await expect(page.getByRole('checkbox', { name: /^Named reactions/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /^HSK 1 · first words/ })).not.toBeChecked();
    await expect(page.getByRole('article', { name: 'Card from Named reactions' })).toBeVisible();
  });

  test('a drawn reaction and a rendered formula show under the Content Security Policy', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) violations.push(message.text());
    });
    await page.goto('#/guide');
    await page.getByRole('article', { name: 'Organic chemistry: named reactions' }).getByRole('button', { name: 'Study this' }).click();
    await page.getByRole('button', { name: 'Show all' }).click();
    await expect(page.getByRole('img', { name: /^Structure drawn from the SMILES / })).toBeVisible();

    await page.goto('#/guide');
    await page.getByRole('article', { name: 'Machine learning concepts' }).getByRole('button', { name: 'Study this' }).click();
    await page.getByRole('button', { name: 'Show all' }).click();
    await expect(page.locator('.card .katex').first()).toBeVisible();
    expect(violations).toEqual([]);
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/guide/photoPrompt.test.ts`. Expected: FAIL, `Failed to resolve import "./photoPrompt"`; `make e2e ARGS=e2e/guide.spec.ts` fails too, with no heading "Guide" (an unknown route shows the first page). The kickoff run printed: `Error: Failed to resolve import "./photoPrompt" from "src/ui/guide/photoPrompt.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** The photo prompt asks an AI chat for a table deck in this app's format; the app never calls an AI itself (Q&A 2).

  Create `src/ui/guide/photoPrompt.ts`:

  ```ts
  // The prompt the Guide offers for turning a photo of a vocabulary sheet into a deck. The app never
  // calls an AI itself (Q&A 2): you paste this, with the photo, into an AI chat of your choice.
  export const PHOTO_PROMPT = `Turn the vocabulary sheet in this photo into a flashcard deck for the flashcards app.

  Write a table deck: plain text, one card per line, cells separated by |, starting with these header lines exactly:

  #separator:Pipe
  #html:false
  #deck:<a short name for the sheet>
  #columns:English|Hanzi|Pinyin|Audio
  #key:Hanzi,Pinyin
  #tts:zh-CN
  #directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio; Audio>Hanzi,English,Pinyin

  Then one line per word on the sheet, in the sheet's order:
  - English: a short English meaning.
  - Hanzi: the word in simplified Chinese characters, as printed.
  - Pinyin: the pinyin with tone marks (nǐ hǎo), not tone numbers, with the syllables of one word written together.
  - Audio: tts: followed by the Hanzi, for example tts:你好

  Rules: no | inside a cell. A word the sheet gives twice with different readings (行 xíng, 行 háng) is two lines; the same word with the same reading is one. Leave out anything that isn't a word to learn (page numbers, headings). If a character is hard to read, give your best guess and add (?) to its English.

  Reply with the deck file only, in one code block, so it can be pasted into the app's "Paste a deck" box or saved as a .txt file.`;
  ```

  Create `src/ui/guide/GuidePage.tsx`:

  ```tsx
  // The Guide: how decks work, four recipes to study and copy, and the photo-to-deck prompt.
  import { useState } from 'react';
  import { href, navigate } from '../router';
  import { builtinFile, builtinId } from '../library/builtin';
  import { PHOTO_PROMPT } from './photoPrompt';

  const SPEC_URL = 'https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md';

  interface Recipe {
    path: string;
    title: string;
    what: string;
  }

  export const RECIPES: Recipe[] = [
    {
      path: 'decks/chinese/hsk1-first-words.txt',
      title: 'Chinese vocabulary: HSK 1',
      what: 'A table deck: English, Hanzi, Pinyin, a spoken tts: side and an example sentence. Its key is Hanzi and Pinyin together, so 行 xíng and 行 háng are two cards, and three directions study it from the characters, the English or the sound. Try typing the Pinyin with tone numbers: cha2 becomes chá.',
    },
    {
      path: 'decks/chemistry/named-reactions.md',
      title: 'Organic chemistry: named reactions',
      what: 'A block deck: each reaction has its conditions, numbered steps and a smiles: diagram drawn from SMILES, plus tags. Study from the name, or from the drawn reaction.',
    },
    {
      path: 'decks/data-science/wrangling-rosetta.md',
      title: 'Data wrangling Rosetta: pandas, dplyr and SQL',
      what: 'A block deck: one task, three languages, as highlighted code. Each of the four sides can be the prompt, so you can translate from any language to the others.',
    },
    {
      path: 'decks/data-science/ml-concepts.md',
      title: 'Machine learning concepts',
      what: 'A block deck of formulas written as $$…$$ and drawn by KaTeX, with what each one means. Study from the name or from the formula.',
    },
  ];

  function CopyButton({ text }: { text: string }) {
    const [said, setSaid] = useState('');
    return (
      <span className="row">
        <button
          type="button"
          className="btn primary"
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setSaid('Copied.'),
              () => setSaid('Copying was refused; select the text and copy it instead.'),
            )
          }
        >
          Copy the prompt
        </button>
        <span className="note" role="status">{said}</span>
      </span>
    );
  }

  export function GuidePage() {
    return (
      <section className="page prose">
        <h2>Guide</h2>

        <h3>How decks work</h3>
        <p>
          A deck is one plain-text file, and every card in it has the same sides, as many as you like: English, Hanzi, Pinyin and
          audio for a word; name, conditions, steps and a diagram for a reaction. Any side can be the question.
        </p>
        <ul>
          <li>
            <strong>The table format</strong> (<code>.txt</code>, <code>.tsv</code>, <code>.csv</code>): one card per line, with
            Anki's own header lines. A spreadsheet saved as CSV is already a deck.
          </li>
          <li>
            <strong>The block format</strong> (<code>.md</code>): settings at the top, then <code>Side: value</code> lines, a
            line of <code>---</code> after each card. Good for long sides, steps and code.
          </li>
          <li>
            Values are Markdown, plus <code>tts:</code> for speech, <code>[sound:…]</code> for audio, <code>smiles:</code> for
            chemistry, and one to six Hanzi drawn on a practice grid.
          </li>
          <li>
            Put pictures and sounds beside the deck (<code>media/cat.png</code>): each is kept on the device the first time its
            card shows, then works offline. An image at a full web address works offline once it has been shown; a sound at a
            full address needs the network.
          </li>
        </ul>
        <p>
          Put decks in a GitHub repo and add it in the <a href={href('/library')}>Library</a>. Every rule, with examples, is in{' '}
          <a href={SPEC_URL} target="_blank" rel="noopener noreferrer">the deck format spec</a>.
        </p>

        <h3>Recipes</h3>
        <p>
          The recipe decks are licensed{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>: share and
          adapt them, crediting this project.
        </p>
        {RECIPES.map((recipe) => (
          <article className="panel recipe" key={recipe.path} aria-label={recipe.title}>
            <h4>{recipe.title}</h4>
            <p>{recipe.what}</p>
            <div className="row">
              <button type="button" className="btn primary" onClick={() => navigate(`/study?deck=${encodeURIComponent(builtinId(recipe.path))}`)}>
                Study this
              </button>
              <code className="note">{recipe.path}</code>
            </div>
            <details>
              <summary>See the deck file</summary>
              <pre>{builtinFile(recipe.path)}</pre>
            </details>
          </article>
        ))}

        <h3>From a photo to a deck</h3>
        <p>
          Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat. Paste its answer into the
          Library's "Paste a deck" box to study it on this device, or save it as a .txt file in your deck repo and refresh the
          Library. The app itself never sends anything to an AI.
        </p>
        <pre className="prompt-text">{PHOTO_PROMPT}</pre>
        <CopyButton text={PHOTO_PROMPT} />
      </section>
    );
  }
  ```

  In `src/ui/pages.tsx`, replace:

  ```tsx
  import { AboutPage } from './about/AboutPage';
  ```

  with:

  ```tsx
  import { AboutPage } from './about/AboutPage';
  import { GuidePage } from './guide/GuidePage';
  ```

  In `src/ui/pages.tsx`, replace:

  ```tsx
    { path: '/library', label: 'Library', nav: true, Component: LibraryPage },
  ```

  with:

  ```tsx
    { path: '/library', label: 'Library', nav: true, Component: LibraryPage },
    { path: '/guide', label: 'Guide', nav: true, Component: GuidePage },
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(guide): 🤖 add the Guide with four recipes and the photo prompt

  The Guide explains how decks work and where to put media for offline
  study, offers the four recipe decks (CC BY 4.0), each with Study this and
  its file, and gives a prompt for turning a photo of a vocabulary sheet
  into a table deck keyed on Hanzi and Pinyin with the recipe's three
  directions, to paste into the Library or save in a repo (S14; council G6,
  G13). It links to the deck format spec. The app sends nothing to an AI
  itself.

  The new test failed first: Error: Failed to resolve import "./photoPrompt" from "src/ui/guide/photoPrompt.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 24
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/guide/GuidePage.tsx src/ui/guide/photoPrompt.ts src/ui/guide/photoPrompt.test.ts src/ui/pages.tsx e2e/guide.spec.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 3: a self-review under the two headings (Standards: the repo's rules; Spec: the task, its scenario rows and the spec) plus the mechanical checks; Minor findings recorded, never looped; an Important one fixed and counted. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 25: Offline install: the service worker, manifest and icons, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S14, S64 set to "Phase 1, Task 24" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 24: The Guide: four recipes and the photo prompt

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 3
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 24
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 24: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 24: CI red`).

**Built differently:** none. The first commit (ad427fc) added two phrases the listing lacks; b3f3bd2 puts the prompt back to the listing's words.

***

### Task 25: Offline install: the service worker, manifest and icons

**Tier:** 1 · **Scenarios:** S12, S13, S61 (in the browser)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./icons" from "build/icons.test.ts". Does the file exist?`), then `make test` (249 tests), `make test-utc`, `make test-dst`, `make lint` and `make e2e` (11 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `build/icons.ts`
- Modify: `vite.config.ts` (vite-plugin-pwa, the icons, `build/` tests), `index.html` (theme colour, Apple touch icon), `tsconfig.json` (`build`), `package.json`, `package-lock.json` (vite-plugin-pwa 2.0.0, workbox-window 7.4.1; dev), `docs/architecture.md` (service worker built)
- Test: `build/icons.test.ts`, `e2e/offline.spec.ts`

**Interfaces:**
- Consumes: Tasks 22–23: the Library and the bundled decks; Task 15: media from the device; Task 3: the policy plugin in `vite.config.ts`.
- Produces: `encodePng(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer`, `iconPixel(size: number)`, `ICONS`, `appIcons(): Plugin` in `build/icons.ts` (PNG icons drawn at build time, so no binary file is committed); the web app manifest (`name` and `short_name` Flashcards, `start_url` and `scope` `/flashcards/`, `display: standalone`, 192 and 512 icons, a maskable 512); a Workbox service worker that precaches the shell (`**/*.{js,css,html,svg,png,woff2}`, KaTeX's fonts and the lazily loaded smiles-drawer chunk included) and keeps cross-site images once shown in a `media` cache (CacheFirst, 300 entries, opaque responses allowed).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [x] **Step 1: Write the failing test.** The icon encoder checked byte by byte, then S12 in a real browser with the service worker on (council G5, G8): add a repo whose deck shows two pictures; the refresh fetches neither; studying online fetches and keeps the first; offline, after a reload, the first shows from the device and the second, never shown, is marked missing; a recipe deck studies offline too. The manifest and its icons are served.

  Vitest's include gains `build/`, so the icon test runs:

  In `vite.config.ts`, replace:

  ```ts
      include: ['src/**/*.test.{ts,tsx}'],
  ```

  with:

  ```ts
      include: ['src/**/*.test.{ts,tsx}', 'build/**/*.test.ts'],
  ```

  Create `build/icons.test.ts`:

  ```ts
  import { inflateSync } from 'node:zlib';
  import { describe, expect, it } from 'vitest';
  import { encodePng, iconPixel } from './icons';

  describe('the install icons', () => {
    it('are valid RGBA PNGs of the asked size', () => {
      const png = encodePng(192, 192, iconPixel(192));
      expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
      expect(png.readUInt32BE(16)).toBe(192);
      expect(png.readUInt32BE(20)).toBe(192);
      const idatLength = png.readUInt32BE(33);
      expect(png.subarray(37, 41).toString('ascii')).toBe('IDAT');
      expect(inflateSync(png.subarray(41, 41 + idatLength)).length).toBe(192 * (1 + 192 * 4));
    });

    it('draw blue round a white grid square with a red border, inside the maskable safe zone', () => {
      const pixel = iconPixel(512);
      expect(pixel(10, 10)).toEqual([0x1e, 0x4f, 0x8f, 255]);
      expect(pixel(110, 256)).toEqual([0xcf, 0x4a, 0x42, 255]);
      expect(pixel(180, 180)).toEqual([255, 255, 255, 255]);
      expect(pixel(256, 140)).toEqual([0xcf, 0x4a, 0x42, 255]);
      expect(pixel(256, 125)).toEqual([255, 255, 255, 255]);
    });
  });
  ```

  Create `e2e/offline.spec.ts`:

  ```ts
  // S12, G5, G8: the app loaded once, then the network cut. It opens and studies the cached decks;
  // a picture beside a deck that was shown while online is there offline, and one never shown isn't.
  // The service worker stays on here (it is what makes offline work).
  import { expect, test, type Page } from '@playwright/test';
  import { fakeGitHub } from './fake-github';

  const svg = (fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="${fill}"/></svg>`;
  const DECK = '#deck:Shapes\n#columns:Picture|English\n#key:English\n![a red block](media/red.svg)|red block\n![a blue block](media/blue.svg)|blue block\n';
  const DECK_ID = 'learner/pictures@main:shapes.txt';

  /** Practice in deck order, starting each card from its picture. */
  async function studyPictures(page: Page) {
    await page.goto(`#/study?deck=${encodeURIComponent(DECK_ID)}`);
    await page.getByRole('radio', { name: 'Deck order' }).check();
    await page.getByLabel('Start each card from').selectOption('side:Picture');
  }

  test('S12: loaded once, then offline: the app opens and studies cached decks, with the media it has shown', async ({ page, context }) => {
    const github = await fakeGitHub(page, [
      {
        owner: 'learner',
        repo: 'pictures',
        branch: 'main',
        files: [
          { path: 'shapes.txt', text: DECK },
          { path: 'media/red.svg', text: svg('#cf4a42') },
          { path: 'media/blue.svg', text: svg('#1e4f8f') },
        ],
      },
    ]);
    await page.goto('#/library');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.getByLabel('Repo').fill('learner/pictures');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('link', { name: 'Shapes' })).toBeVisible();
    // G8: the refresh read the deck, not its pictures.
    expect(github.requests.filter((path) => path.includes('/media/'))).toEqual([]);

    // Online, the first card shows the red block: fetched once, kept on the device.
    await studyPictures(page);
    await expect(page.getByRole('img', { name: 'a red block' })).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
    expect(github.requests.filter((path) => path.includes('/media/'))).toEqual(['/repos/learner/pictures/contents/media/red.svg?ref=main']);

    await context.setOffline(true);
    await page.reload();
    await studyPictures(page);
    const red = page.getByRole('img', { name: 'a red block' });
    await expect(red).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
    expect(await red.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40);

    // G5: the blue block was never shown online, so offline it isn't there, and the card says so.
    await page.getByRole('button', { name: /Got it/ }).click();
    const blue = page.getByRole('img', { name: 'a blue block' });
    await expect(blue).toHaveClass(/media-missing/);
    await expect(blue).not.toHaveAttribute('src', /./);

    // A recipe deck studies offline too, with its Hanzi grid.
    await page.goto(`#/study?deck=${encodeURIComponent('chendaniely/flashcards@main:decks/chinese/hsk1-first-words.txt')}`);
    await expect(page.getByRole('article', { name: 'Card from HSK 1 · first words' })).toBeVisible();
  });

  test('the manifest offers an installable app with icons', async ({ page, request }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifest = await (await request.get(new URL(href ?? '', page.url()).href)).json();
    expect(manifest).toMatchObject({ name: 'Flashcards', display: 'standalone', start_url: '/flashcards/', scope: '/flashcards/' });
    for (const icon of manifest.icons as { src: string; type: string }[]) {
      const response = await request.get(new URL(icon.src, new URL(href ?? '', page.url())).href);
      expect(response.ok()).toBe(true);
      expect(response.headers()['content-type']).toBe('image/png');
    }
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=build/icons.test.ts`. Expected: FAIL, `Failed to resolve import "./icons"`. The kickoff run printed: `Error: Failed to resolve import "./icons" from "build/icons.test.ts". Does the file exist?`

- [x] **Step 3: Write the code.** Cross-site audio isn't cached for offline: a cached opaque response can't answer the range requests audio players make. Audio beside the deck is kept in IndexedDB on first show, like images. Tier 1 because the task replaces `vite.config.ts`, which holds the policy plugin, and adds the service worker (council S9).

  Run:

  ```bash
  npm install --ignore-scripts --save-exact --save-dev vite-plugin-pwa@2.0.0 workbox-window@7.4.1
  ```

  `npm audit` then reports four moderate advisories in `glob` and `minimatch` under workbox-build: build-time tools, not shipped to the browser. Recorded on the phase-end list for Dependabot.

  Create `build/icons.ts`:

  ```ts
  // The app's install icons, drawn as PNGs when the site is built, so the repo holds no binary
  // file: a white 田字格 square (red border, dashed red cross) on the app's blue.
  import { crc32, deflateSync } from 'node:zlib';
  import type { Plugin } from 'vite';

  type Rgba = [number, number, number, number];

  const BLUE: Rgba = [0x1e, 0x4f, 0x8f, 255];
  const WHITE: Rgba = [255, 255, 255, 255];
  const RED: Rgba = [0xcf, 0x4a, 0x42, 255];

  function chunk(type: string, data: Buffer): Buffer {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  }

  /** An RGBA PNG of width × height, one pixel colour at a time. */
  export function encodePng(width: number, height: number, pixel: (x: number, y: number) => Rgba): Buffer {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, no interlace
    const rows = Buffer.alloc(height * (1 + width * 4));
    for (let y = 0; y < height; y += 1) {
      const start = y * (1 + width * 4);
      rows[start] = 0; // filter: none
      for (let x = 0; x < width; x += 1) rows.set(pixel(x, y), start + 1 + x * 4);
    }
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
  }

  /** The icon's colour at (x, y): the grid square spans the middle 60%, inside a maskable safe zone. */
  export function iconPixel(size: number): (x: number, y: number) => Rgba {
    const lo = Math.round(size * 0.2);
    const hi = size - lo;
    const border = Math.max(2, Math.round(size * 0.035));
    const line = Math.max(1, Math.round(size * 0.012));
    const dash = Math.max(2, Math.round(size * 0.03));
    const mid = size / 2;
    return (x, y) => {
      if (x < lo || x >= hi || y < lo || y >= hi) return BLUE;
      if (x < lo + border || x >= hi - border || y < lo + border || y >= hi - border) return RED;
      const onVertical = Math.abs(x + 0.5 - mid) <= line && Math.floor((y - lo) / dash) % 2 === 0;
      const onHorizontal = Math.abs(y + 0.5 - mid) <= line && Math.floor((x - lo) / dash) % 2 === 0;
      return onVertical || onHorizontal ? RED : WHITE;
    };
  }

  export const ICONS: { fileName: string; size: number }[] = [
    { fileName: 'icons/icon-192.png', size: 192 },
    { fileName: 'icons/icon-512.png', size: 512 },
    { fileName: 'icons/apple-touch-icon.png', size: 180 },
  ];

  /** Emits the icons into the build, where the manifest and the service worker find them. */
  export function appIcons(): Plugin {
    return {
      name: 'app-icons',
      apply: 'build',
      generateBundle() {
        for (const icon of ICONS) this.emitFile({ type: 'asset', fileName: icon.fileName, source: encodePng(icon.size, icon.size, iconPixel(icon.size)) });
      },
    };
  }
  ```

  Replace `vite.config.ts` with:

  ```ts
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
      // keeps cross-site images once shown. Decks and their relative media are in IndexedDB.
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'script',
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
  });
  ```

  In `tsconfig.json`, replace:

  ```json
  "include": ["src", "e2e", "vite.config.ts", "playwright.config.ts"]
  ```

  with:

  ```json
  "include": ["src", "e2e", "build", "vite.config.ts", "playwright.config.ts"]
  ```

  In `index.html`, replace:

  ```html
  <title>Flashcards</title>
  ```

  with:

  ```html
  <meta name="theme-color" content="#1e4f8f">
  <link rel="apple-touch-icon" href="/flashcards/icons/apple-touch-icon.png">
  <title>Flashcards</title>
  ```

  In `docs/architecture.md`, replace:

  ```markdown
      SW["service worker: offline shell<br/>(Phase 1)"]:::planned
  ```

  with:

  ```markdown
      SW["service worker: offline shell<br/>(Phase 1, built)"]
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC` and `TZ=America/New_York`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [x] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(app): 🤖 install the app and study offline

  A service worker (vite-plugin-pwa, Workbox) precaches the app shell, its
  fonts and the SMILES drawer, so the app opens with no network; decks live
  in IndexedDB, and a deck's own pictures and sounds join them the first
  time a card shows them, so studying works offline with the media already
  seen (S12; council G5, G8). Cross-site images are cached once shown. The
  web app manifest and PNG icons, drawn at build time so the repo holds no
  binary, let Android and iOS install it (S13's manual check comes at phase
  end).

  The new test failed first: Error: Failed to resolve import "./icons" from "build/icons.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 25
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- build/icons.ts build/icons.test.ts e2e/offline.spec.ts vite.config.ts index.html tsconfig.json package.json package-lock.json docs/architecture.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [x] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on the service worker and the config: the worker caches only cross-site images (never an API answer, never a document), the policy plugin is unchanged and still writes the first element of `<head>`, nothing in the manifest widens the scope beyond `/flashcards/`. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Phase end, step 1: The final whole-branch review.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S12, S13, S61 set to "Phase 1, Task 25" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 25: Offline install: the service worker, manifest and icons

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 25
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Committed from a file, staged by path:

  ```bash
  git add -- docs/superpowers/plans/2026-11-30-flashcards-phase-1.md docs/superpowers/specs/2026-11-30-flashcards-design.md
  git commit -F "$(git rev-parse --git-dir)/CLOSE_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  ```

  Then the ledger line, `Task 25: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`), and the push. The task is closed once CI is green on the closing commit or a later one; a red run reopens it (`docs(plan): 🤖 reopen Task 25: CI red`).

**Built differently:** `registerType: 'prompt'` with an app-owned update notice (pre-flight F2: nothing reloads by itself, so a Practice session is never dropped), `injectRegister: false` (`src/main.tsx` registers through `watchAppUpdates`) and `clientsClaim: true`; the media cache is named `flashcards-media` (shared Pages origin). bc19e96's body claims I1 fully fixed: the re-review found a tab loaded with no worker still gets no stale-app notice and a dead Reload (B3). `maxAgeSeconds` was dropped (fix 38fed05): images are kept once shown.

**Ruling:** at the Tier 1 re-review cap, I1-half (a tab loaded with no worker) and B1 (a dead Reload press leaves an armed `controllerchange` listener) go to the phase-end list as Important, to be fixed before the PR: nothing deploys before the merge.

> **Ledger note** (phase end step 2, from the run ledger): the ledger rates the S12 offline e2e flake (about 2 in 5 runs; `red.svg` fetched twice, maybe a real double fetch) Important, where the closing commit lists it as Minor. Step 1's fix wave later found Task 15's in-flight media dedupe to be the root cause and made S12 pass 10/10 then 20/20. Also Minor, from the cap ruling: M2 (opaque copies have no Date, so a broken image shown monthly stays) and M3.

***

### Run rulings (phase end step 2, from the run ledger)

The pre-flight scan of 2026-11-30 found five disagreements; Dan's standing mode (fully vibed) let the run rule on them before Task 1:

- F1 (High): the spec wins. Two directions that share a prompt and first revealed side are a *flagged* issue with no card, not a refused deck; Practice still studies the deck and Review leaves out the clashing directions (spec S57, council ruling 2). Tasks 2 (its example becomes `flagged-line=2`), 4, 7 (the test expects `ok:true` with the flag) and 23 (a flag with no card shows) build it that way, as drift with a Built differently note. Why: the spec is binding. Cost if wrong: one test and one doc example to flip back.
- F2 (Medium): Task 25 uses `registerType: 'prompt'` with an "update ready" banner instead of `'autoUpdate'`, so nothing reloads on its own (Task 18) and no Practice session is dropped; verify the plugin's behaviour at Task 25. Cost if wrong: one config line.
- F3 (Low): apply as written; the duplicated listings replay clean.
- F4 (Medium): Task 23's Add refuses the app's own repo (`chendaniely/flashcards`, its bundled decks) with a sentence and one test line. Why: adding it hides and then deletes the bundled decks. Cost if wrong: one guard.
- F5 (Low): accepted; About's offline-image sentence becomes true at Task 25, inside this phase.

Run settings: fully vibed; standing push OK for phase-1; execution is one subagent per task (Dan, approval Q4); the tier's reviews (Matt's two axes; Tier 1 adds the security checklist) replace the skill's single reviewer; each task closes in its own commit before the ledger's "complete" line; CI green on the closing commit (or later) closes a task.

***

### Task 26: Phase end

Read `plan-driven-development/references/phase-end.md` before the first box. Each box ends with its commit, `docs(plan): 🤖 phase end step K: <what it did>`, which ticks it and sets **Now** to the next box; its trailer is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Phase end`.

- [x] **1. The final whole-branch review:** Matt Pocock's two-axis review (`mattpocock-skills:code-review`) from `git merge-base main HEAD`; then superpowers' one fix dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own commit.
- [x] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-1/progress.md` holds that no closing commit carries, under its task.
- [x] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch; their reports committed first in `docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md`; each claim checked against the code, then each finding given a severity and a decision. The security reviewer re-checks every task's tier (Tasks 1, 3, 9, 10, 12, 13, 15 and 25 are Tier 1).
- [x] **4. The phase-end list worked through:** each row fixed in its own commit at its tier, or moved to the spec's Later with a reason. Missing docs written now. In `docs/architecture.md`, parts Phase 1 finished drawn solid (`src/format`, `src/render` and the service worker are already; `PAGES` and its edge once the deploy has run) and the partly built ones (`src/ui`, `src/study`, `src/github`, `src/store`) relabelled with what Phase 1 built.
- [x] **5. The forward look:** Phases 2–6's plans rewritten to fit what was built: every name they consume from Phase 1 checked against the code (the run notes in this plan list the files they read).
- [x] **6. The retro:** `docs/superpowers/plans/2026-11-30-flashcards-phase-1-retro.md`, in four parts (departures, items carried forward, metrics per tier from the closing commits, starting over), with the retuning rules applied to Phase 2's tiers.
- [x] **7. A dated `CHANGELOG.md` entry** for Phase 1 (the study app live, both formats, the Library, offline install, the Guide's four recipes), and the spec's status line set to `PR open (#N)`, its number filled in once step 8 opens the PR. README's status line says the app is live.
- [x] **8. The PR:** superpowers:finishing-a-development-branch, its PR option; title `chore(repo): 🤖 merge Phase 1: Study app live`; the body summarises each task, the council's findings and what became of them, and links the retro; it lists every file the leak check couldn't scan (`git log --format= --numstat origin/main..HEAD | awk '$1 == "-" { print "not scanned, check by eye: " $3 }'`; Phase 1 commits no binary: the icons are drawn at build time, so the list should be empty; any file on it is a stop for Dan); its last line is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Phase end`. The title and body are scanned (`leakcheck.py --message`, `gitleaks stdin`) before `gh pr create`, as phase-end.md gives it. Fully vibed: once CI is green and steps 1–7 are done, the agent merges it with `gh pr merge <N> --merge --match-head-commit <the scanned SHA>`, the subject scanned first; never `--admin`, `--delete-branch`, squash or rebase.
- [ ] **9. After the merge:** the `pages` job deploys `main`; the live URL serves the new build (S16): `curl -fsS https://chendaniely.github.io/flashcards/` shows the Content Security Policy `<meta>` first in `<head>` and the same `assets/index-*.js` name as the merge commit's CI build, and the page loads in a browser. If the `pages` job fails because Pages isn't set to "GitHub Actions" as its source, that is a repo setting, Dan's (AGENTS.md, Stops), from kickoff's settings checklist. **[Dan] S13, on his phones:** open the live URL on an Android phone and an iPhone, install it (Chrome's install prompt; Safari's Share → Add to Home Screen), and open it from the home screen. Then, inside the installed app (iOS may keep a home-screen app's storage apart from Safari's, so the deck is added there, not in Safari; phase-end council, goal F3): (1) add a small public repo with a relative image or sound, or paste the photo prompt's answer; (2) show a card; (3) turn on airplane mode, force-close the app and reopen it; (4) study the card, and a recipe deck; (5) press Play on a `tts:` side, which now asks first whether to allow online voices when the phone has no voice for the language on the device (phase Q&A item 1); (6) type Pinyin. Each result recorded on the phase's Q&A page (`docs/superpowers/plans/2026-11-30-flashcards-phase-1-qa.md`) and S13's status set from them.

> **Step 1 done** (2026-12-01): Standards and Spec axes on the most capable model (0 Critical; 5 Important new, plus Task 15's in-flight dedupe rated up); one fix dispatch d41ed84..152b2c9 (11 commits, each item test-first; the S12 offline test 10/10 then 20/20); one scoped re-review: all fixed, none regressed. Ruling on the rest: the re-review's F1–F3 (Minor) and the fix report's notes (some render tests call the real api.github.com, Important; a store that opens but missed the start-up sync; the hard-coded "30 seconds") join the phase-end list; the forward rewrites (Phase 2 Task 2's client.ts, LoadedDeck.flagged, Phase 4's globIgnores, Phase 6's base paths) go to step 5.

> **Step 4 done** (2026-12-01): two fix waves, each reviewed on both axes with one fix round and one scoped re-review. Wave 4a (Tier 1 and data), f4b2b2c..e2155d4, fixes f449cc4..79d1676: hostile sides contained and budgeted, links only on links, an old tab survives the upgrade, bundled decks in memory and drawing at once, Remove during a refresh, bounded caches, per-file refresh failures and stops, the rate limit, SMILES per molecule, `<audio>`, no network in unit tests. Wave 4b (Tier 2 and 3), e2155d4..f449cc4, fixes 79d1676..f7933d9: Dan's ask-on-first-Play, paste reading an AI answer, named pastes, Practice's kept choices, `failOnFlakyTests`, prompt and Guide text, content and docs truth, S13's steps, the e2e smoke fold, a single first-tap play, a 500-formula cap, the test timeout and work-counting tests. Ruling at wave 4a's cap: its re-review's regression (Remove then re-add during a read) was fixed inside wave 4b's fix round, so wave 4b's re-review covered it (clean). Spec changes are logged as decided without Dan on the phase Q&A page (R1–R7), with scenarios S65 and S66. Listings these fixes supersede (Tasks 10, 12–15, 18, 19, 22–25) stay as planned; Tasks 23 and 24 carry Built differently notes. Carried forward, to the retro: the per-deck (not per-side) budget; "Loading decks…" while the store is late; closing the app during Remove's wait; the per-entry refresh report's copies; a stray network call between tests is unreported (it still fails); `classify.test.ts`'s clock-timed test; the CSV whose quoted cell starts with a code block; and the per-task code-quality Minors in each close's `Phase-end:` line.

> **Steps 8 and 9** (2026-12-01): PR #1 green on acfaaa5 and merged as c49a840; `main`'s run, the `pages` job included, green. The live URL serves the Content Security Policy `<meta>` first in `<head>` and `assets/index-CeAcke3y.js`, the merge build's; in Chromium the app loads, with the Library's four recipe decks and Practice on 61 cards, and a clean console after a full reload (a 503 on `icon-192.png` right after the deploy was transient). Box 9 stays open for Dan's S13 check on his phones. Found: the page has no `<link rel="icon">`, so browsers ask `/favicon.ico` at the origin root (404); on Phase 2's phase-end list.

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
| Task 10 N1 | Important, must fix before the phase PR | src/render/markdown.ts | open: replace a placeholder only under an ordinary HTML element or MathML mi/mo/mn/ms/mtext, else TeX as text |
| Task 10 N5 | Important, must fix before the phase PR | src/render/markdown.ts | open: do the alt replacement in uponSanitizeAttribute |
| Task 10 N2 | Important | src/render/markdown.ts | open: render into a `<template>` box so nothing is fetched before the page shows it |
| Task 10 spec Minor | Minor | src/render/markdown.ts | open: `[x](#anchor)` becomes an external link to the deck file |
| Task 10 spec Minor | Minor | src/render/markdown.test.ts | open: holdMedia has no test of its own |
| Task 13 | Important | src/github/client.ts | open: an idle (per-chunk) deadline so 10 MB media isn't refused on slow phone links |
| Task 13 | Minor | src/ui (Task 22) | open: format the rate-limit reset time in local time in the Library's message |
| Task 13 | Minor | src/github/client.ts | open: a 403 with remaining 0 and no reset header isn't treated as the rate limit |
| Task 13 | Minor | src/github/read.test.ts | open: test that a %2F slashed branch passes, and check the real API accepts it |
| Task 13 | Minor | src/github/client.ts | open: the outer abort listener is never removed; a dropped body reads "wasn't valid JSON" |
| Task 13 | Minor | Phase 2 client.ts | open: pin redirects (`redirect: 'manual'`) before a token is attached (already in Phase 2's listing; check at its start) |
| Task 13 standards M6–M14 | Minor | src/github, src/test/fake-github.ts, eslint.config.js | open: as in task-13-review-standards.md |
| Task 18 | Minor | src/ui/pages.tsx | open: #/study, #/library and the brand link show Settings until Tasks 19–23 |
| Task 18 | Minor | src/ui/about/AboutPage.tsx | open: About names #/library and the four recipe decks before they exist (true by Task 24) |
| Task 18 | Minor | src/ui/settings/SettingsPage.tsx | open: check a consumer reads allowOnlineVoices (Task 19) |
| Task 20 | Minor | decks/chemistry/named-reactions.md | open: Grignard steps 2–3 split one step in two |
| Task 20 | Minor | decks/chinese/hsk1-first-words.txt | open: both 行 cards show the same Hanzi prompt (by design; reconsider with Review in Phase 2) |
| Task 20 | Minor | decks/chinese/hsk1-first-words.txt | open: check by ear that a voice reads 一行字 as háng |
| Task 20 | Minor | task-20-review-spec.md, task-20-review-standards.md | open: the remaining Minors in those reviews |
| Task 22 | Minor | src/store/skipped.ts | open: skipped-file memos carry no parser version, so a file a later parser accepts stays hidden until it changes |
| Task 22 | Minor | src/ui/library/builtin.ts | open: a bundled deck's relative media points at nothing served (no bundled deck has media yet) |
| Task 22 | Minor | src/ui/library/refresh.ts | open: non-deck-extension files aren't listed as skipped; a truncated refresh's report omits stored decks not in the partial list |
| Task 22 standards M2–M11 | Minor | src/ui/library, src/github | open: as in task-22-review-standards.md |
