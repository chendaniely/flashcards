# flashcards Phase 1: Study app live Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static web app at `https://chendaniely.github.io/flashcards/` that reads and writes both deck formats, draws every kind of side, runs Practice with typed answers, keeps a Library of public deck repos for offline study, installs on phones, and teaches deck-writing through a Guide with four recipe decks and a photo-to-deck prompt; with the deck-format spec, CI and the Pages deploy.

**Architecture:** TypeScript + React + Vite, no server. Pure modules first (`src/format`, `src/render/classify`, `src/study`), then the browser ones (`src/render` with marked, KaTeX, highlight.js, DOMPurify and smiles-drawer; `src/github`, the only network code; `src/store` on IndexedDB), then the screens in `src/ui` behind hash routes. This repo's `decks/` are bundled into the build; repo decks and their relative media are read through GitHub's API into IndexedDB; a Workbox service worker keeps the shell offline. The module names and types are `docs/architecture.md`'s.

**Tech Stack:** Node 24, npm; Vite 8.3.8, React 19.1.10, TypeScript 6.0.3; Vitest 5.1.0 with jsdom 31.0.1, Testing Library and fake-indexeddb 6.2.8; Playwright 1.65.1 (Chromium); ESLint 10.15.0 with typescript-eslint 8.73.0 and eslint-plugin-react-hooks 7.1.1; yaml 2.9.1, marked 18.2.1 with marked-highlight 2.2.4, DOMPurify 3.4.18, KaTeX 0.19.1, highlight.js 11.12.0, smiles-drawer 2.4.1, idb 8.0.4; vite-plugin-pwa 2.0.0 with workbox-window 7.4.1; GitHub Actions and Pages.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: CI: the app scaffold, its checks and the Pages deploy, open.

***

## Global Constraints

Every task's requirements include these. Quoted lines are the spec's own words.

- **Hosting:** "Static hosting on GitHub Pages, from this public repo (setup answers 2, 3). Addresses are `#/…`, because Pages can't redirect paths. Pages can't set response headers, so the Content Security Policy goes in a `<meta>` tag (D3, D6)."
- **Browser only:** "All computing in the browser (D6). Anything plain JavaScript can't do uses a WebAssembly build (`sql.js` for SQLite), never a server, in every phase including Android."
- **One network module:** "`src/github/` is the only module that makes requests, and with a token present it refuses any host but `api.github.com`."
- **Hostile decks:** "deck text renders as cleaned Markdown (`marked`, then `DOMPurify`), never raw HTML; KaTeX runs with `trust: false`; every library is bundled at a pinned version, with no runtime CDN; the `<meta>` policy allows scripts only from the site and requests only to GitHub, while images and audio may load from any `https` address (Q&A 5)."
- **URLs:** "A URL is a full `https` address or a path relative to the deck file (Q&A 5)."
- **The token** (Phase 2, but no Phase 1 code may contradict it): "held in memory only: never in `localStorage`, `sessionStorage`, IndexedDB, a URL, a log or an error message".
- **Rate limits:** "GitHub's API limits: 60 requests an hour per device without a token, 5,000 with one."
- **Checks:** "Keys must be non-empty and unique within a deck, and no two directions may share a prompt side; a deck that breaks either is flagged, not studied."
- **The Library:** "This repo's `decks/` folder is always listed. Every file that parses as a deck is a deck; other files (a `README.md`) are skipped, and the skip is shown with its reason."
- **Offline:** "the app shell installs with the page (service worker). Decks, relative media and progress are kept in IndexedDB. Studying never needs the network; Refresh fetches what changed."
- **Practice:** "tick any decks; start each card from a named side, the first side or a random side (a deck without the named side starts from its first side, and the settings say so); sides in play; shuffle or deck order; one side or all per tap; Again brings a card back three cards later. Practice leaves the schedule alone and writes nothing (agent's call)."
- **Answering:** "For short text sides (one line, no media) typing can be switched on in the study settings. Tone numbers convert (`cha2` → chá); an exact answer suggests Good, a close one (a wrong tone, a one-letter slip) Hard, anything else Again; Dan can override. Audio, diagrams, steps and code stay flip-only." "Grades: Again, Hard, Good, Easy, on keys 1 to 4."
- **Speech:** "`tts:` uses only voices that run on the device; some browsers' voices send the text to an online service, and those are used only if Settings' "Allow online voices" is on (off by default)".
- **Settings' defaults:** new cards a day "20 by default"; "target retention 90% by default".
- **Dependencies:** exact versions published on or before 2026-11-16 (checked with `npm view <pkg> time --json`), pinned with `--save-exact`; Node 24 (`.node-version`).
- **Commands:** always `make` targets (`make test`, `make test ARGS=<file>`, `make lint`, `make e2e`, `make build`, `make dev`, `make check`), never raw commands.
- **Tier 1:** "any change to `src/github/`, the sanitising in `src/render/`, and the Content Security Policy" (AGENTS.md), and here CI's publish job too.
- **No personal data in listings:** test fixtures use made-up owners (`learner`); the only real account named is the app's own repo, `chendaniely/flashcards`.

## Review Focus

Inputs the spec implies but no scenario row tests, most likely to bite first; each line's test lives in the task named.

1. **Files from Windows editors and Excel:** CRLF line endings and a byte-order mark must give the same deck. Task 5 (a CSV with both), Task 6 (a block deck with both).
2. **Code in a block value:** a fenced block holding `Name:` or `---` lines (a YAML or SQL snippet) must stay in its side. Task 6.
3. **GitHub unreachable or out of requests during Refresh:** the decks on the device stay, and the Library says what happened in a sentence, with the reset time for the hourly limit. Task 13 (the 403 and 429 mapping), Task 22 (a refresh with no network).
4. **A Cantonese voice as the only Chinese voice:** it must not read Mandarin; the app says there is no voice instead. Task 11.
5. **Dollar signs in ordinary text:** "costs $5 and $6" stays text, not a formula. Task 10.

## How the listings are written

Each step gives every file in full, or an exact edit: "replace" blocks are unique in the file as it stands after the earlier tasks, and "append" blocks go at the end of the file. Every listing was run at kickoff, in task order, in a scratch clone (each task's **Listing run at kickoff** line says what happened), and the commit messages carry the failure lines that run printed. Two bugs the run found are fixed in the listings: React re-sets `innerHTML` when the `dangerouslySetInnerHTML` object is new (Task 15), and DOMPurify's SVG profile drops `role` (the SMILES drawing's name is on its wrapper, Task 15).


***

### Task 1: CI: the app scaffold, its checks and the Pages deploy

**Tier:** 1 · **Scenarios:** S16

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./App" from "src/ui/App.test.tsx". Does the file exist?`), then `make test` (1 test), `make test-utc`, `make lint` and `make e2e` (1 browser test) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `.node-version`, `package.json`, `package-lock.json` (npm writes it), `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`, `index.html`
- Create: `src/main.tsx`, `src/ui/App.tsx`, `src/test/setup.ts`
- Create: `.github/workflows/ci.yml`, `.github/dependabot.yml` (from the plan-driven-development templates)
- Modify: `Makefile` (header comment, `check`, `test`, `test-utc`, `lint`; add `node_modules`, `dev`, `build`, `e2e`), `.gitignore` (append)
- Test: `src/ui/App.test.tsx`, `e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: nothing: the first task.
- Produces: `App(): JSX.Element` in `src/ui/App.tsx` (a heading "Flashcards" for now); the Make targets `test` and `test-utc` (`ARGS=<file>` passes through to Vitest), `lint`, `dev`, `build`, `e2e` (`ARGS` to Playwright; depends on `build`) and `check` (`test test-utc lint leaks e2e`); Vitest with jsdom and `src/test/setup.ts`; Playwright against `vite preview` at `http://localhost:4173/flashcards/`; CI jobs `tests`, `leaks`, `shellcheck`, `build`, `pages`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** The toolchain first (no app code yet), then the first test. `package.json` holds no scripts: the Makefile is the front door.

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
    "engines": {
      "node": ">=24"
    }
  }
  ```

  Run:

  ```bash
  npm install --save-exact react@19.1.10 react-dom@19.1.10
  npm install --save-exact --save-dev vite@8.3.8 @vitejs/plugin-react@6.3.0 typescript@6.0.3 \
    @types/react@19.3.0 @types/react-dom@19.3.0 @types/node@26.6.6 vitest@5.1.0 jsdom@31.0.1 \
    @testing-library/react@16.3.3 @testing-library/dom@10.4.2 @testing-library/user-event@14.6.12 \
    eslint@10.15.0 @eslint/js@10.0.1 typescript-eslint@8.73.0 eslint-plugin-react-hooks@7.1.1 \
    globals@17.14.0 @playwright/test@1.65.1
  ```

  Every version was published on or before 2026-11-16 (`npm view <pkg> time --json`). TypeScript stays on 6.0: typescript-eslint 8.73.0 accepts `>=4.8.4 <6.1.0`.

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
  // ESLint's flat config: the recommended JavaScript and TypeScript rules, plus React's hook rules.
  import js from '@eslint/js';
  import { defineConfig, globalIgnores } from 'eslint/config';
  import reactHooks from 'eslint-plugin-react-hooks';
  import globals from 'globals';
  import tseslint from 'typescript-eslint';

  export default defineConfig([
    globalIgnores(['dist', 'node_modules', 'playwright-report', 'test-results', 'dev-dist']),
    js.configs.recommended,
    tseslint.configs.recommended,
    reactHooks.configs.flat.recommended,
    {
      files: ['**/*.{ts,tsx,js}'],
      languageOptions: { globals: { ...globals.browser, ...globals.node } },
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

  In `Makefile`, replace:

  ```makefile
  # the targets. Made from plan-driven-development's template, kept to GNU make 3.81 features so it
  # runs on macOS as well as Linux. The test and lint commands fail on purpose until Phase 1's CI task
  # sets the real ones. There is no docs target: the docs are read on GitHub (AGENTS.md, Docs and security).
  # A command anyone will run more than once becomes a target here.
  ```

  with:

  ```makefile
  # the targets. Made from plan-driven-development's template, kept to GNU make 3.81 features so it
  # runs on macOS as well as Linux. There is no docs target: the docs are read on GitHub (AGENTS.md,
  # Docs and security). A command anyone will run more than once becomes a target here.
  # ARGS passes through to Vitest or Playwright: `make test ARGS=src/format/table.test.ts`.
  ```

  In `Makefile`, replace:

  ```makefile
  .PHONY: help hooks check test test-utc lint leaks
  ```

  with:

  ```makefile
  .PHONY: help hooks check test test-utc lint leaks dev build e2e
  ```

  In `Makefile`, replace:

  ```makefile
  check: test test-utc lint leaks ## Everything a task runs before review: the suite, again under TZ=UTC, lint, the leak scan

  test: ## Run the test suite
  	echo "no test command yet: the plan's CI task sets it"; exit 1

  test-utc: ## Run the test suite again under TZ=UTC, as CI does
  	export TZ=UTC; echo "no test command yet: the plan's CI task sets it"; exit 1

  lint: ## Run the linters
  	echo "no lint command yet: the plan's CI task sets it"; exit 1
  ```

  with:

  ```makefile
  check: test test-utc lint leaks e2e ## Everything a task runs before review: the suite, again under TZ=UTC, lint, the leak scan, the build and the browser tests

  # npm ci again whenever the lockfile is newer than the installed packages.
  node_modules: package-lock.json
  	npm ci
  	@touch node_modules

  test: node_modules ## Run the unit tests (Vitest); ARGS=<file> runs one file
  	npx vitest run $(ARGS)

  test-utc: node_modules ## Run the unit tests again under TZ=UTC, as CI does
  	TZ=UTC npx vitest run $(ARGS)

  lint: node_modules ## Type-check (tsc --noEmit), then ESLint
  	npx tsc --noEmit
  	npx eslint .

  dev: node_modules ## Serve the app with live reload at http://localhost:5173/flashcards/
  	npx vite

  build: node_modules ## Build the static site into dist/
  	npx vite build

  e2e: build ## Run the browser tests (Playwright, Chromium) against the built site; ARGS=<file> runs one
  	npx playwright install chromium
  	npx playwright test $(ARGS)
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

- [ ] **Step 2: Run it; watch it fail.** `make test`. Expected: FAIL, `Failed to resolve import "./App"`. The kickoff run printed: `Error: Failed to resolve import "./App" from "src/ui/App.test.tsx". Does the file exist?`

- [ ] **Step 3: Write the code.** The page, the app, the browser smoke test, and CI. `ci.yml` is the template with the real commands: the `tests`, `leaks` and `shellcheck` jobs keep their pinned actions, and the Quarto `site` and `pages` jobs become `build` (the browser tests against the build, then on `main` the `dist/` upload) and `pages` (deploy, `main` only, after every other job; the only job with Pages permissions). The tests job drops `setup-uv` (nothing in it uses uv) and adds `actions/setup-node` v7.1.0, pinned by SHA, with no package cache. Dependabot gains an npm entry with the same week-long cooldown.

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
        - run: npm ci
        - run: |
            make lint
            make test
            make test-utc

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
        - run: npm ci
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests. The first `make e2e` downloads Chromium for Playwright (about 100 MB), once per machine.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  ci(repo): 🤖 scaffold the Vite + React app, its checks and the Pages deploy

  The app's toolchain: Vite 8 with React 19 and TypeScript 6, Vitest with
  jsdom and Testing Library, ESLint with typescript-eslint and React's hook
  rules, Playwright against the built site. The Makefile's test and lint run
  the real commands (ARGS=<file> runs one file) and it gains dev, build and
  e2e; check now runs the build and the browser tests too. CI copies the
  template: tests, leaks and shellcheck with the real commands, the Quarto
  site job replaced by a build job that runs the browser tests and, on main,
  uploads dist/, and a pages job that deploys it only after every other job
  passes. Dependabot also watches npm.

  The new test failed first: Error: Failed to resolve import "./App" from "src/ui/App.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- .node-version package.json package-lock.json tsconfig.json vite.config.ts eslint.config.js playwright.config.ts index.html src/main.tsx src/ui/App.tsx src/ui/App.test.tsx src/test/setup.ts e2e/smoke.spec.ts .github/workflows/ci.yml .github/dependabot.yml Makefile .gitignore
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist reads `ci.yml` line by line: every `actions/checkout` keeps `persist-credentials: false`; workflow permissions stay `contents: read`; only `pages` has `pages: write` and `id-token: write`; `pages` needs `tests`, `leaks`, `shellcheck` and `build` and runs on `main` only; the leak jobs are the template's, byte for byte (a weakened leak or publish job is a never-relaxed stop); no cache is restored from another run. `actionlint` (`uv run --with actionlint-py actionlint .github/workflows/ci.yml`) passes. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; the spec status line set to `Phase 1 in progress on phase-1`; **Now** set to `**Now:** Task 2: Docs: the deck format spec and the README, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S16 set to "Phase 1, Task 1" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

***

### Task 2: Docs: the deck format spec and the README

**Tier:** 3 · **Scenarios:** S15

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: ENOENT: no such file or directory, open 'docs/deck-format.md'`), then `make test` (12 tests), `make test-utc`, `make lint` and `make e2e` (1 browser test) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `docs/deck-format.md` (version 1 of the format: every rule, with examples)
- Modify: `README.md` (status, what Phase 1 builds, the commands)
- Test: `src/format/spec-examples.test.ts`

**Interfaces:**
- Consumes: Task 1's `make test`.
- Produces: `docs/deck-format.md`, the contract every later task and phase builds the formats to. Its examples are fenced blocks whose info string names a file (```` ```text file=hsk1.txt cards=2 ````), with `cards=N` for a deck or `error-line=N` for one the checks refuse; a fence without `file=` is not an example (Phase 2's review-log section relies on that). Task 7 adds the test that parses each one.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** The test reads the doc's examples and checks the doc says what each should give. Task 7 adds the parsing.

  Create `src/format/spec-examples.test.ts`:

  ````ts
  // S15: every example in docs/deck-format.md that names a file is a deck example, and the doc says
  // what each should give: `cards=N` for a deck, `error-line=N` for a deck the checks refuse.
  import { readFileSync } from 'node:fs';
  import { describe, expect, it } from 'vitest';

  interface Example {
    file: string;
    text: string;
    cards?: number;
    errorLine?: number;
  }

  /** The fenced blocks whose info string names a file, e.g. ```text file=hsk1.txt cards=2 */
  function examples(markdown: string): Example[] {
    const found: Example[] = [];
    const lines = markdown.split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const open = /^(`{3,}|~{3,})\S*\s+(.*\bfile=.*)$/.exec(lines[index]);
      if (!open) continue;
      const info = Object.fromEntries(open[2].split(/\s+/).map((pair) => pair.split('=')));
      const end = lines.findIndex((line, at) => at > index && line.trimEnd() === open[1]);
      found.push({
        file: info.file,
        text: lines.slice(index + 1, end).join('\n') + '\n',
        ...(info.cards !== undefined ? { cards: Number(info.cards) } : {}),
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

    it('has examples of both formats, plain spreadsheets and refused decks', () => {
      expect(all.map((example) => example.file)).toEqual([
        'hsk1.txt',
        'quoted.txt',
        'statistics.csv',
        'animals.tsv',
        'named-reactions.md',
        'rosetta.md',
        'duplicate-key.txt',
        'shared-prompt.txt',
        'README.md',
      ]);
    });

    it.each(all.map((example) => [example.file, example] as const))('%s says what it should give', (_file, example) => {
      expect(example.cards !== undefined || example.errorLine !== undefined).toBe(true);
      expect(example.text.trim().length).toBeGreaterThan(0);
    });
  });
  ````

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/spec-examples.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open 'docs/deck-format.md'`. The kickoff run printed: `Error: ENOENT: no such file or directory, open 'docs/deck-format.md'`

- [ ] **Step 3: Write the code.** The spec and the README. In `animals.tsv` the cells are separated by real tab characters, not spaces: keep them when copying.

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
  | `key` | the side that identifies a card: its progress follows the key | the first studied side |
  | `tts` | the language `tts:` values are spoken in, as a BCP 47 tag, e.g. `zh-CN` | none |
  | `directions` | the study directions: each names a prompt side and the sides it reveals | the first studied side reveals the rest |
  | `tags` | the side that holds each card's tags, space-separated; it is never studied or shown | none |

  A **direction** is written `Prompt>Side,Side`: `Hanzi>English,Pinyin` shows the Hanzi and reveals
  the English and the Pinyin. Review (spaced repetition) schedules each direction of a card on its
  own, and an Anki export makes one card type per direction.

  A **side name** can't hold `:` `>` `,` `;` `|` or a tab, and can't start with `#` or `"`: those
  characters separate sides, directions and columns.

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
  beside `animals.txt`, or `../shared/bell.mp3`. Anything else (`http:`, `javascript:`, `data:`, an
  address starting `//`) is dropped.

  **Values are never raw HTML.** HTML inside a value is cleaned: tags that can run code, and every
  event attribute, are removed before anything is shown.

  Leading and trailing spaces and blank lines around a value are dropped, in both formats.

  ## The table format

  One card per line, with Anki's text-import header lines (Anki 2.1.54 and later) and the app's own.

  ```text file=hsk1.txt cards=2
  #separator:Pipe
  #html:false
  #deck:HSK 1 · first words
  #columns:English|Hanzi|Pinyin|Audio|Example
  #key:Hanzi
  #tts:zh-CN
  #directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio
  hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。
  tea|茶|chá|tts:茶|我喝茶。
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

  ```text file=quoted.txt cards=2
  #separator:Pipe
  #columns:Front|Back
  "either | or"|"two lines:
  first, then second"
  "say ""hi"""|greet
  ```

  **A plain spreadsheet** with no `#` lines at all is a deck too: its first row names the sides, and
  the deck is named after the file. This is what a spreadsheet saved as CSV looks like:

  ```text file=statistics.csv cards=3
  Term,Meaning
  mean,"the sum, divided by the count"
  median,the middle value when sorted
  mode,the most common value
  ```

  **Tags** live in a side named by `#tags column:`, space-separated, as Anki writes them:

  ```text file=animals.tsv cards=2
  #separator:Tab
  #columns:English	Hanzi	Tags
  #tags column:3
  cat	猫	animals hsk2
  dog	狗	animals hsk2
  ```

  ## The block format

  YAML front matter holds the settings; then each card is `Side: value` lines, with a blank line
  between sides (so GitHub shows each side as its own paragraph), and a line of `---` after the card.

  ````markdown file=named-reactions.md cards=2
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
  code can hold `Name:` or `---`. Outside one, a value can't hold a line that starts with a side
  name and a colon, or a line of `---`; use the table format for such values.

  ````markdown file=rosetta.md cards=1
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

  A deck that fails a check is listed with the reason and its line, and is not studied:

  - the side names are missing, empty, repeated, or hold a forbidden character;
  - the `key` or `tags` setting names a side the deck doesn't have;
  - a direction names a side the deck doesn't have;
  - two directions share a prompt side (each direction's history is tied to its prompt side);
  - a card's key is empty, or two cards share a key.

  ```text file=duplicate-key.txt error-line=4
  #columns:English|Hanzi
  #key:Hanzi
  tea|茶
  tea (drink)|茶
  ```

  ```text file=shared-prompt.txt error-line=2
  #columns:Hanzi|English|Pinyin
  #directions:Hanzi>English; Hanzi>Pinyin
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
  quoted only where needed; front matter as `deck`, `sides`, `key`, then `tts`, `tags` and
  `directions` when set, with the sides a card leaves empty left out. A plain spreadsheet stays
  plain unless a setting needs a header line.

  ## Versions

  - **1** (2026-11-30): the table and block formats, the six settings, and the four drawn kinds of
    value.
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
  - a Library of public GitHub deck repos, kept on the device for offline study;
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
  | `make lint` | type-check, then ESLint |
  | `make e2e` | build, then the browser tests (Playwright, Chromium) |
  | `make check` | everything a change needs before review |

  Node 24 (see `.node-version`); `make` installs the npm packages on first use.

  ## Docs

  - [The deck format](docs/deck-format.md): how to write decks, for people and scripts.
  - [The design spec](docs/superpowers/specs/2026-11-30-flashcards-design.md): what the app does,
    and the phases that build it.
  - [Architecture](docs/architecture.md): the diagrams and module interfaces.
  - [Kickoff Q&A](docs/superpowers/specs/2026-11-30-flashcards-qa.md): every decision, in the owner's
    words.
  - [How we work](AGENTS.md): the rules every session follows.
  - [Changelog](CHANGELOG.md).
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  docs(format): 🤖 write the deck format spec, version 1, and update the README

  docs/deck-format.md states every rule of both deck formats with an
  example: the settings, the value kinds, Anki's header lines and the app's,
  quoting, plain spreadsheets, tags, the block format's side and fence rules,
  the checks, and the layout the app writes. Each example names its file and
  what it should give, and a test reads them; Task 7 makes it parse each one.
  The README says what Phase 1 builds and lists the Make commands.

  The new test failed first: Error: ENOENT: no such file or directory, open 'docs/deck-format.md'

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- docs/deck-format.md README.md src/format/spec-examples.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 3: a self-review under the two headings (Standards: the repo's rules; Spec: the task, its scenario rows and the spec) plus the mechanical checks; Minor findings recorded, never looped; an Important one fixed and counted. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 3: The Content Security Policy, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S15 set to "Phase 1, Task 2" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

### Task 3: The Content Security Policy

**Tier:** 1 · **Scenarios:** S07 (the policy half), S16

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./csp" from "src/csp.test.ts". Does the file exist?`), then `make test` (16 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/csp.ts`
- Modify: `vite.config.ts` (a build-only plugin puts the policy first in `<head>`), `tsconfig.json` (`allowImportingTsExtensions`, so the config imports `./src/csp.ts` as Vite's native config loader wants)
- Test: `src/csp.test.ts`, `e2e/csp.spec.ts`

**Interfaces:**
- Consumes: Task 1's `vite.config.ts`, `make e2e`.
- Produces: `CONTENT_SECURITY_POLICY: string` and `cspDirectives(policy?: string): Map<string, string[]>` in `src/csp.ts`. The built `index.html` has the policy as the first element of a bare `<head>`. Later phases change it only in a Tier 1 task that also changes `src/csp.test.ts` (Phase 3 adds `blob:` to `worker-src`; Phase 4 adds `'wasm-unsafe-eval'` to `script-src`).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** The policy's directives, pinned; then the built page: the meta tag first in `<head>`, no violation on any page, and a request to another host refused.

  Create `src/csp.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { CONTENT_SECURITY_POLICY, cspDirectives } from './csp';

  const csp = cspDirectives();

  describe('the Content Security Policy', () => {
    it('runs scripts from the site only: no inline script, no eval', () => {
      expect(csp.get('script-src')).toEqual(["'self'"]);
      expect(csp.get('default-src')).toEqual(["'self'"]);
      expect(CONTENT_SECURITY_POLICY).not.toContain("'unsafe-eval'");
    });

    it('sends requests to the site and api.github.com only', () => {
      expect(csp.get('connect-src')).toEqual(["'self'", 'https://api.github.com']);
    });

    it('lets images and audio load from any https address, and from the device', () => {
      expect(csp.get('img-src')).toEqual(["'self'", 'https:', 'data:', 'blob:']);
      expect(csp.get('media-src')).toEqual(["'self'", 'https:', 'blob:']);
    });

    it('allows no plugins, no base change, no form posts and no wildcard host', () => {
      expect(csp.get('object-src')).toEqual(["'none'"]);
      expect(csp.get('base-uri')).toEqual(["'self'"]);
      expect(csp.get('form-action')).toEqual(["'none'"]);
      for (const sources of csp.values()) expect(sources).not.toContain('*');
    });
  });
  ```

  Create `e2e/csp.spec.ts`:

  ```ts
  // The built site carries the Content Security Policy as the first thing in <head>, the pages load
  // without breaking it, and the page can't send a request to another host.
  import { expect, test } from '@playwright/test';

  test('the policy is the first element of <head>', async ({ page }) => {
    await page.goto('./');
    const first = await page.evaluate(() => {
      const meta = document.head.firstElementChild;
      return meta ? [meta.tagName, meta.getAttribute('http-equiv'), meta.getAttribute('content')] : null;
    });
    expect(first?.[0]).toBe('META');
    expect(first?.[1]).toBe('Content-Security-Policy');
    expect(first?.[2]).toContain("connect-src 'self' https://api.github.com");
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/csp.test.ts`. Expected: FAIL, `Failed to resolve import "./csp"`. The kickoff run printed: `Error: Failed to resolve import "./csp" from "src/csp.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The policy, and the plugin that writes it into the built page only: in `make dev`, Vite's React refresh needs an inline script the policy forbids, and the browser tests run against the build. `style-src 'unsafe-inline'` is for style attributes: KaTeX and smiles-drawer write them; scripts stay `'self'` only.

  Create `src/csp.ts`:

  ```ts
  // The Content Security Policy, set in a <meta> tag because GitHub Pages can't send headers (D3).
  // Scripts only from the site; requests only to the site and api.github.com; images and audio from
  // any https address (Q&A 5). Styles allow inline attributes: KaTeX and smiles-drawer write them.
  // Changing this is Tier 1.
  export const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' https: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://api.github.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');

  /** The policy as directive → sources, for tests and for anyone reading it. */
  export function cspDirectives(policy: string = CONTENT_SECURITY_POLICY): Map<string, string[]> {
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

  export default defineConfig({
    base: '/flashcards/',
    plugins: [react(), contentSecurityPolicy()],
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(security): 🤖 set the Content Security Policy in the built page

  GitHub Pages can't send headers, so the policy is a <meta> tag, put first
  in <head> by a build-only Vite plugin (the dev server's live reload needs
  an inline script). Scripts come from the site only; requests go to the
  site and api.github.com only; images and audio may load from any https
  address; no plugins, no base change, no form posts. A unit test pins each
  directive and a browser test checks the built page: the tag first, no
  violation on any page, and a fetch to another host refused.

  The new test failed first: Error: Failed to resolve import "./csp" from "src/csp.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/csp.ts src/csp.test.ts e2e/csp.spec.ts vite.config.ts tsconfig.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist covers the policy directive by directive: `script-src` has no `'unsafe-inline'` or `'unsafe-eval'`; `connect-src` names only the site and `https://api.github.com` (Global Constraints); `img-src` and `media-src` allow `https:` as Q&A 5 asks, and `data:`/`blob:` only for images and media; `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`. Known limit, in the spec's risks: a `<meta>` policy can't forbid framing. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 4: The deck model, its settings and its checks, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S07, S16 set to "Phase 1, Task 3" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 3: The Content Security Policy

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

**Tier:** 2 · **Scenarios:** S05 (the checks), S57

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./validate" from "src/format/errors.test.ts". Does the file exist?`), then `make test` (25 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/format/types.ts`, `src/format/settings.ts`, `src/format/validate.ts`
- Test: `src/format/errors.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: the types in `src/format/types.ts`, as `docs/architecture.md` gives them, plus: `Issue { line: number; message: string; card?: number; setting?: SettingName }` (`card` is the 0-based card index, `setting` names the setting a deck-level issue is about, `line` is 0 for a deck in memory); `type SettingName = 'sides' | 'key' | 'directions' | 'tags'`; `interface SourceLines { cards: number[]; settings: Partial<Record<SettingName, number>> }`; `type ReadResult = { ok: true; deck: Deck; warnings: Issue[]; lines: SourceLines } | { ok: false; errors: Issue[] }`.
  In `validate.ts`: `validateDeck(deck: Deck): Issue[]`, `studySides(deck: Deck): string[]`, `cardKey(deck: Deck, card: Card): string`. In `settings.ts`: `nameFromFile(fileName: string): string`, `extensionOf(fileName: string): string`, `studiedSides(settings: Pick<DeckSettings, 'sides' | 'tags'>): string[]`, `defaultDirections(settings: Pick<DeckSettings, 'sides' | 'tags'>): Direction[]`, `formatDirection(d: Direction): string`, `parseDirection(text: string): Direction | null`, `parseDirections(input: string | string[]): { directions: Direction[] } | { bad: string }`, `sameDirections(a: Direction[], b: Direction[]): boolean`, `hasDefaultDirections(deck: Deck): boolean`, `separatorFromHeader(value: string): string | null`, `separatorName(separator: string): string`, `SIDE_NAME_FORBIDDEN: RegExp`.
  The messages are exact, and later phases assert them: `Card ${n} has an empty key (${key}).`, `Card ${n} repeats the key "${k}" of card ${m}.`, `The direction ${label} names ${side}, which is not a side.`, `Two directions start from ${prompt}; each prompt side may lead only one direction.`, `The key ${key} is not a side.`, `The tags side ${tags} is not a side.`

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** Decks built in memory, so the checks are tested without a parser.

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
        key: 'Hanzi',
        directions: [{ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] }],
        ...overrides,
      },
      cards,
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

    it('S57: flags two directions that share a prompt side', () => {
      const issues = validateDeck(
        deck({
          directions: [
            { prompt: 'Hanzi', reveal: ['English'] },
            { prompt: 'Hanzi', reveal: ['Pinyin'] },
          ],
        }),
      );
      expect(issues).toEqual([
        {
          line: 0,
          setting: 'directions',
          message: 'Two directions start from Hanzi; each prompt side may lead only one direction.',
        },
      ]);
    });

    it('flags a direction naming a missing side', () => {
      expect(validateDeck(deck({ directions: [{ prompt: 'English', reveal: ['Audio'] }] }))).toEqual([
        { line: 0, setting: 'directions', message: 'The direction English>Audio names Audio, which is not a side.' },
      ]);
    });

    it('flags a key or tags side that is not a side', () => {
      expect(validateDeck(deck({ key: 'Word', tags: 'Labels' })).map((issue) => issue.message)).toEqual([
        'The tags side Labels is not a side.',
        'The key Word is not a side.',
      ]);
    });

    it('flags repeated and badly named sides', () => {
      expect(validateDeck(deck({ sides: ['English', 'Hanzi', 'Pinyin', 'English', 'Q:A'] })).map((issue) => issue.message)).toEqual([
        'The side English appears twice.',
        'The side name "Q:A" can\'t hold : > , ; | or a tab, or start with # or ".',
      ]);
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/errors.test.ts`. Expected: FAIL, `Failed to resolve import "./validate"`. The kickoff run printed: `Error: Failed to resolve import "./validate" from "src/format/errors.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The model, the settings helpers both formats share, and the checks.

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
    /** The side that identifies a card; defaults to the first studied side. */
    key: string;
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
  export type SettingName = 'sides' | 'key' | 'directions' | 'tags';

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

  export type ParseResult =
    | { ok: true; deck: Deck; warnings: Issue[] }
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

  /** The default direction: the first studied side reveals the rest. */
  export function defaultDirections(settings: Pick<DeckSettings, 'sides' | 'tags'>): Direction[] {
    const [first, ...rest] = studiedSides(settings);
    return first === undefined ? [] : [{ prompt: first, reveal: rest }];
  }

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

  /** Characters a side name may not hold: they separate sides, directions or columns. */
  export const SIDE_NAME_FORBIDDEN = /[:>,;|\t\n]/;
  ```

  Create `src/format/validate.ts`:

  ```ts
  // The checks every deck must pass before it is studied (docs/deck-format.md, "Checks").
  import { formatDirection, SIDE_NAME_FORBIDDEN, studiedSides } from './settings';
  import type { Card, Deck, Issue } from './types';

  /** The sides that are studied: settings.sides without the tags side. */
  export function studySides(deck: Deck): string[] {
    return studiedSides(deck.settings);
  }

  /** The card's key: its value on the key side ("" when it has none). */
  export function cardKey(deck: Deck, card: Card): string {
    return card.values[deck.settings.key] ?? '';
  }

  /**
   * Every problem that stops a deck being studied: bad or repeated side names, a key or tags side
   * that isn't a side, a direction naming a missing side, two directions sharing a prompt, and empty
   * or repeated keys. Lines are 0: this sees the deck, not its file (parseDeck adds the lines).
   */
  export function validateDeck(deck: Deck): Issue[] {
    const issues: Issue[] = [];
    const { settings } = deck;
    const sides = settings.sides;

    if (sides.length === 0) {
      issues.push({ line: 0, setting: 'sides', message: 'The deck names no sides.' });
    }
    const seenSides = new Set<string>();
    sides.forEach((side, index) => {
      if (!side.trim()) {
        issues.push({ line: 0, setting: 'sides', message: `Side ${index + 1} has no name.` });
      } else if (seenSides.has(side)) {
        issues.push({ line: 0, setting: 'sides', message: `The side ${side} appears twice.` });
      } else if (SIDE_NAME_FORBIDDEN.test(side) || side.startsWith('#') || side.startsWith('"')) {
        issues.push({
          line: 0,
          setting: 'sides',
          message: `The side name "${side}" can't hold : > , ; | or a tab, or start with # or ".`,
        });
      }
      seenSides.add(side);
    });

    const studied = studiedSides(settings);
    if (settings.tags !== undefined && !sides.includes(settings.tags)) {
      issues.push({ line: 0, setting: 'tags', message: `The tags side ${settings.tags} is not a side.` });
    }
    const keyIsSide = studied.includes(settings.key);
    if (!keyIsSide) {
      issues.push({ line: 0, setting: 'key', message: `The key ${settings.key} is not a side.` });
    }

    const prompts = new Set<string>();
    for (const direction of settings.directions) {
      const label = formatDirection(direction);
      for (const side of [direction.prompt, ...direction.reveal]) {
        if (!studied.includes(side)) {
          issues.push({
            line: 0,
            setting: 'directions',
            message: `The direction ${label} names ${side}, which is not a side.`,
          });
        }
      }
      if (prompts.has(direction.prompt)) {
        issues.push({
          line: 0,
          setting: 'directions',
          message: `Two directions start from ${direction.prompt}; each prompt side may lead only one direction.`,
        });
      }
      prompts.add(direction.prompt);
    }

    if (keyIsSide) {
      const firstCardWithKey = new Map<string, number>();
      deck.cards.forEach((card, index) => {
        const key = cardKey(deck, card);
        if (!key) {
          issues.push({ line: 0, card: index, message: `Card ${index + 1} has an empty key (${settings.key}).` });
          return;
        }
        const first = firstCardWithKey.get(key);
        if (first !== undefined) {
          issues.push({
            line: 0,
            card: index,
            message: `Card ${index + 1} repeats the key "${key}" of card ${first + 1}.`,
          });
        } else {
          firstCardWithKey.set(key, index);
        }
      });
    }
    return issues;
  }
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 add the deck model, its settings and its checks

  The Deck model from docs/architecture.md, with Issue gaining an optional
  card index and setting name so a parser can point at the right line. The
  settings helpers both formats share (directions written as Prompt>A,B, the
  default direction, Anki's separator names), and validateDeck: missing,
  repeated or badly named sides, a key or tags side that isn't a side, a
  direction naming a missing side, two directions sharing a prompt (S57),
  and empty or repeated keys (S05).

  The new test failed first: Error: Failed to resolve import "./validate" from "src/format/errors.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/types.ts src/format/settings.ts src/format/validate.ts src/format/errors.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 5: Read the table format, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S05, S57 set to "Phase 1, Task 4" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

***

### Task 5: Read the table format

**Tier:** 2 · **Scenarios:** S01, S04, S58 (table)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./table" from "src/format/table.test.ts". Does the file exist?`), then `make test` (32 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/format/table.ts` (`readTable`; Task 8 adds the writer)
- Test: `src/format/table.test.ts`

**Interfaces:**
- Consumes: Task 4: the types, `defaultDirections`, `extensionOf`, `nameFromFile`, `parseDirections`, `separatorFromHeader`.
- Produces: `readTable(input: string, fileName: string): ReadResult`: the deck before `validateDeck`, with each card's first line and the line of each setting. A leading U+FEFF and CRLF are accepted; `table.separator` is the separator character itself; values are trimmed; the tags column fills `card.tags` and never `card.values`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S01's quoted cell (a pipe, a doubled quote and a line break), S04's plain CSV (with the byte-order mark and CRLF a spreadsheet writes: Review Focus 1), S58's tags column.

  Create `src/format/table.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { readTable } from './table';

  const HSK = [
    '#separator:Pipe',
    '#html:false',
    '#deck:HSK 1 · first words',
    '#key:Hanzi',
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
        key: 'Hanzi',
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
        key: 'Term',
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
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/table.test.ts`. Expected: FAIL, `Failed to resolve import "./table"`. The kickoff run printed: `Error: Failed to resolve import "./table" from "src/format/table.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** A character scanner for the rows (a quoted cell may span lines), after the header lines.

  Create `src/format/table.ts`:

  ```ts
  // The table format: one card per line, Anki's text-import headers plus the app's own
  // (docs/deck-format.md, "The table format").
  import { defaultDirections, extensionOf, nameFromFile, parseDirections, separatorFromHeader } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName } from './types';

  /** The headers this app reads; any other #name: line is reported and left out on save. */
  const KNOWN_HEADERS = new Set(['separator', 'html', 'deck', 'columns', 'tags column', 'key', 'tts', 'directions']);
  const HEADER = /^#([^:]+):(.*)$/;

  interface Row {
    line: number;
    cells: string[];
  }

  /** Splits the body into rows of cells, honouring double-quoted cells (with "" for a quote). */
  function readRows(text: string, startLine: number, separator: string): { rows: Row[] } | { error: Issue } {
    const rows: Row[] = [];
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
      const cells: string[] = [];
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
          cells.push(value.trim());
          i = j;
        } else {
          let end = i;
          while (end < text.length && text[end] !== separator && text[end] !== '\n') end += 1;
          cells.push(text.slice(i, end).trim());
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
      rows.push({ line: rowLine, cells });
    }
    return { rows };
  }

  /** Guesses a separator from a line: the first of tab, pipe, comma and semicolon it holds. */
  function guessSeparator(line: string, fileName: string): string {
    const ext = extensionOf(fileName);
    if (ext === '.csv') return ',';
    if (ext === '.tsv') return '\t';
    return ['\t', '|', ',', ';'].find((char) => line.includes(char)) ?? '\t';
  }

  /** Reads a table deck (.txt, .tsv, .csv) into a Deck, before validateDeck. */
  export function readTable(input: string, fileName: string): ReadResult {
    const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const headers = new Map<string, { value: string; line: number }>();
    const warnings: Issue[] = [];

    // Header lines: #name:value lines at the top, blank lines allowed among them.
    let bodyStart = 0;
    for (; bodyStart < lines.length; bodyStart += 1) {
      const raw = lines[bodyStart];
      if (!raw.trim()) continue;
      const match = HEADER.exec(raw);
      if (!match) break;
      const name = match[1].trim().toLowerCase();
      const lineNumber = bodyStart + 1;
      if (!KNOWN_HEADERS.has(name)) {
        warnings.push({ line: lineNumber, message: `Line ${lineNumber}: #${match[1].trim()} isn't a header this app reads; it is left out when the deck is saved.` });
        continue;
      }
      headers.set(name, { value: match[2], line: lineNumber });
    }
    const hasHeaders = headers.size > 0 || warnings.length > 0;
    const columnsHeader = headers.get('columns');
    const separatorHeader = headers.get('separator');

    let separator: string;
    if (separatorHeader) {
      const parsed = separatorFromHeader(separatorHeader.value);
      if (!parsed) {
        return { ok: false, errors: [{ line: separatorHeader.line, message: `Line ${separatorHeader.line}: "${separatorHeader.value.trim()}" isn't a separator; use Pipe, Tab, Comma, Semicolon, Colon, Space or one character.` }] };
      }
      separator = parsed;
    } else {
      const firstLine = columnsHeader?.value ?? lines.slice(bodyStart).find((line) => line.trim()) ?? '';
      separator = guessSeparator(firstLine, fileName);
    }

    const body = lines.slice(bodyStart).join('\n');
    const read = readRows(body, bodyStart + 1, separator);
    if ('error' in read) return { ok: false, errors: [read.error] };
    let rows = read.rows;

    let sides: string[];
    let sidesLine: number;
    if (columnsHeader) {
      sides = columnsHeader.value.split(separator).map((side) => side.trim());
      sidesLine = columnsHeader.line;
    } else if (!hasHeaders && rows.length > 0) {
      sides = rows[0].cells;
      sidesLine = rows[0].line;
      rows = rows.slice(1);
    } else {
      return {
        ok: false,
        errors: [{ line: 1, message: 'No side names: add a #columns: line naming the sides, or make the first row name them.' }],
      };
    }
    if (sides.every((side) => !side)) {
      return { ok: false, errors: [{ line: sidesLine, message: `Line ${sidesLine} names no sides.` }] };
    }

    const settingLines: Partial<Record<SettingName, number>> = { sides: sidesLine };
    let tags: string | undefined;
    const tagsHeader = headers.get('tags column');
    if (tagsHeader) {
      const column = Number(tagsHeader.value.trim());
      if (!Number.isInteger(column) || column < 1 || column > sides.length) {
        return { ok: false, errors: [{ line: tagsHeader.line, message: `Line ${tagsHeader.line}: #tags column:${tagsHeader.value.trim()} isn't one of the ${sides.length} columns.` }] };
      }
      tags = sides[column - 1];
      settingLines.tags = tagsHeader.line;
    }

    const studied = sides.filter((side) => side !== tags);
    const keyHeader = headers.get('key');
    if (keyHeader) settingLines.key = keyHeader.line;
    const key = keyHeader?.value.trim() || studied[0] || '';

    const directionsHeader = headers.get('directions');
    let directions = defaultDirections({ sides, tags });
    if (directionsHeader) {
      const parsed = parseDirections(directionsHeader.value);
      if ('bad' in parsed) {
        return { ok: false, errors: [{ line: directionsHeader.line, message: `Line ${directionsHeader.line}: "${parsed.bad}" isn't a direction; write Prompt>Side,Side.` }] };
      }
      directions = parsed.directions;
      settingLines.directions = directionsHeader.line;
    }

    const cards: Card[] = [];
    const cardLines: number[] = [];
    for (const row of rows) {
      if (row.cells.length > sides.length) {
        return { ok: false, errors: [{ line: row.line, message: `Line ${row.line} has ${row.cells.length} cells, but there are ${sides.length} sides.` }] };
      }
      const values: Record<string, string> = {};
      let cardTags: string[] = [];
      sides.forEach((side, index) => {
        const cell = row.cells[index] ?? '';
        if (side === tags) cardTags = cell.split(/\s+/).filter(Boolean);
        else values[side] = cell;
      });
      cards.push({ values, tags: cardTags });
      cardLines.push(row.line);
    }
    if (cards.length === 0) {
      warnings.push({ line: sidesLine, message: 'The deck has no cards yet.' });
    }

    const tts = headers.get('tts')?.value.trim();
    const deck: Deck = {
      format: 'table',
      settings: {
        deck: headers.get('deck')?.value.trim() || nameFromFile(fileName),
        sides,
        key,
        ...(tts ? { tts } : {}),
        directions,
        ...(tags !== undefined ? { tags } : {}),
      },
      cards,
      table: {
        separator,
        html: headers.get('html')?.value.trim().toLowerCase() === 'true',
        headerLines: hasHeaders,
      },
    };
    return { ok: true, deck, warnings, lines: { cards: cardLines, settings: settingLines } };
  }
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 read the table deck format

  readTable reads Anki's header lines (#separator, #html, #deck, #columns,
  #tags column) and the app's (#key, #tts, #directions), quoted cells that
  hold the separator, "" or a line break (S01), a plain CSV or TSV whose
  first row names the sides, named after the file (S04), and the tags
  column into each card's tags (S58). Unknown headers are warnings; a row
  with more cells than sides, or an unclosed quote, is an error with its
  line.

  The new test failed first: Error: Failed to resolve import "./table" from "src/format/table.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/table.ts src/format/table.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 6: Read the block format, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S01, S04, S58 set to "Phase 1, Task 5" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 5: Read the table format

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

### Task 6: Read the block format

**Tier:** 2 · **Scenarios:** S02, S58 (blocks)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./blocks" from "src/format/blocks.test.ts". Does the file exist?`), then `make test` (40 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/format/blocks.ts` (`readBlocks`; Task 8 adds the writer)
- Modify: `package.json`, `package-lock.json` (`yaml` 2.9.1)
- Test: `src/format/blocks.test.ts`

**Interfaces:**
- Consumes: Task 4: the types, `defaultDirections`, `nameFromFile`, `parseDirections`.
- Produces: `readBlocks(input: string, fileName: string): ReadResult`. A side starts only at a declared side name and a colon, outside a fenced code block; a line of `---` outside a fence ends the card.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S02's split at declared side names only, a fenced code block holding `Name:` and `---` (Review Focus 2), CRLF and a byte-order mark (Review Focus 1), and S58's tags side.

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
        key: 'Name',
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
      expect(deck.settings.directions).toEqual([{ prompt: 'Term', reveal: ['Formula'] }]);
      expect(deck.cards).toEqual([{ values: { Term: 'sigmoid', Formula: '$\\sigma(z) = 1/(1+e^{-z})$' }, tags: ['ml', 'activation'] }]);
    });

    it('reads a file saved with Windows line endings and a byte-order mark the same way', () => {
      const windows = read('\uFEFF' + REACTIONS.replace(/\n/g, '\r\n'));
      expect(windows.deck).toEqual(read(REACTIONS).deck);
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/blocks.test.ts`. Expected: FAIL, `Failed to resolve import "./blocks"`. The kickoff run printed: `Error: Failed to resolve import "./blocks" from "src/format/blocks.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The YAML front matter through `yaml`, then a line scanner that tracks fences.

  Run:

  ```bash
  npm install --save-exact yaml@2.9.1
  ```

  Create `src/format/blocks.ts`:

  ```ts
  // The block format: YAML front matter, then cards of "Side: value" lines, each card ended by a
  // line of --- (docs/deck-format.md, "The block format").
  import { parse as parseYaml, YAMLParseError } from 'yaml';
  import { defaultDirections, nameFromFile, parseDirections } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName } from './types';

  const KNOWN_SETTINGS = new Set(['deck', 'sides', 'key', 'tts', 'directions', 'tags']);
  const FENCE = /^ {0,3}(`{3,}|~{3,})/;
  const CARD_END = /^---\s*$/;

  function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
    const key = asText(front.key) || studied[0] || '';
    if (front.key !== undefined) settingLines.key = lineOf('key');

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
    const sideStart = new RegExp(`^(${sides.filter(Boolean).map(escapeRegExp).join('|')}):(?:[ \\t]|$)`);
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
      const fenceMatch = FENCE.exec(line);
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
      if (fenceMatch) {
        if (fence === null) fence = fenceMatch[1];
        else if (fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
      }
      if (side === null || current === null) {
        if (line.trim()) {
          return fail(lineNumber, `Line ${lineNumber} is outside any side; start a side with one of: ${sides.join(', ')}.`);
        }
        continue;
      }
      current.values.get(side)?.push(line);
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 read the block deck format

  readBlocks reads YAML front matter (deck, sides, key, tts, tags,
  directions as a list or one ;-joined string), then cards of "Side: value"
  lines ended by ---. A side starts only at a declared side name and a
  colon, so "Note: …" stays in its value (S02), and nothing inside a fenced
  code block starts a side or ends a card. The tags side becomes each card's
  tags (S58). A file with no front matter, text outside a side, or a side
  given twice in a card is an error with its line.

  The new test failed first: Error: Failed to resolve import "./blocks" from "src/format/blocks.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/blocks.ts src/format/blocks.test.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 7: parseDeck: either format, checked, with lines, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S02, S58 set to "Phase 1, Task 6" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 6: Read the block format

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

***

### Task 7: parseDeck: either format, checked, with lines

**Tier:** 2 · **Scenarios:** S05, S15, S57

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./deck" from "src/format/errors.test.ts". Does the file exist?`), then `make test` (54 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/format/deck.ts` (`parseDeck`, `formatOf`, `DECK_EXTENSIONS`; Task 8 adds `writeDeck`), `src/format/index.ts`
- Modify: `src/format/errors.test.ts`, `src/format/spec-examples.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6: `readTable`, `readBlocks`, `validateDeck`, `extensionOf`.
- Produces: `parseDeck(text: string, fileName: string): ParseResult` (the extension picks the format; a deck that fails a check is `ok: false`, each error's message prefixed `Line N: `, sorted by line); `formatOf(fileName: string): DeckFormat | null`; `DECK_EXTENSIONS: Record<string, DeckFormat>`; the `src/format` barrel (`src/format/index.ts`), which later modules import from.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S05 (no side names in either format; an empty and a duplicate key, each with its card's line), S57 at the directions line, and S15: every example in `docs/deck-format.md` parses as the doc says.

  In `src/format/errors.test.ts`, replace:

  ```ts
  import type { Deck } from './types';
  ```

  with:

  ```ts
  import { parseDeck } from './deck';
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

    it('S05: an empty or duplicate key gives the line of the card', () => {
      const text = '#columns:English|Hanzi\n#key:Hanzi\nhello|你好\ntea|\nthank you|谢谢\nhi|你好\n';
      expect(parseDeck(text, 'hsk.txt')).toEqual({
        ok: false,
        errors: [
          { line: 4, card: 1, message: 'Line 4: Card 2 has an empty key (Hanzi).' },
          { line: 6, card: 3, message: 'Line 6: Card 4 repeats the key "你好" of card 1.' },
        ],
      });
    });

    it('S57: two directions sharing a prompt side are flagged at the directions line, not studied', () => {
      const text = '---\nsides: [Hanzi, English, Pinyin]\ndirections:\n  - Hanzi>English\n  - Hanzi>Pinyin\n---\nHanzi: 茶\n\nEnglish: tea\n\nPinyin: chá\n';
      expect(parseDeck(text, 'hsk.md')).toEqual({
        ok: false,
        errors: [
          {
            line: 3,
            setting: 'directions',
            message: 'Line 3: Two directions start from Hanzi; each prompt side may lead only one direction.',
          },
        ],
      });
    });

    it('S05: a file whose extension holds no deck is refused by name', () => {
      expect(parseDeck('{}', 'decks/notes.json')).toEqual({
        ok: false,
        errors: [{ line: 0, message: "decks/notes.json isn't a deck file: decks end in .txt, .tsv, .csv or .md." }],
      });
    });

    it('passes a good deck through with its warnings', () => {
      const result = parseDeck('#notetype:Basic\n#columns:Front|Back\ncat|māo\n', 'animals.txt');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.deck.cards).toHaveLength(1);
        expect(result.warnings).toHaveLength(1);
      }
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
      if (example.cards !== undefined) {
        expect(result).toMatchObject({ ok: true });
        if (result.ok) expect(result.deck.cards).toHaveLength(example.cards);
      } else {
        expect(result).toMatchObject({ ok: false });
        if (!result.ok) expect(result.errors[0].line).toBe(example.errorLine);
      }
    });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS="src/format/errors.test.ts src/format/spec-examples.test.ts"`. Expected: FAIL, `Failed to resolve import "./deck"`. The kickoff run printed: `Error: Failed to resolve import "./deck" from "src/format/errors.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The dispatch by extension, and the mapping of `validateDeck`'s issues to lines: a card issue to its card's first line, a setting issue to its setting's line (or line 1).

  Create `src/format/deck.ts`:

  ```ts
  // The two entry points every other module uses: parseDeck reads either format and checks the
  // deck; writeDeck writes one in the standard layout.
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

  /**
   * Reads a deck file of either format (chosen by the file's extension), then checks it. A deck
   * that fails a check is not studied: the result is ok: false, with each problem's line.
   */
  export function parseDeck(text: string, fileName: string): ParseResult {
    const format = formatOf(fileName);
    if (!format) {
      return { ok: false, errors: [{ line: 0, message: `${fileName} isn't a deck file: decks end in .txt, .tsv, .csv or .md.` }] };
    }
    const read: ReadResult = format === 'table' ? readTable(text, fileName) : readBlocks(text, fileName);
    if (!read.ok) return read;
    const errors: Issue[] = validateDeck(read.deck).map((issue) => {
      const line =
        issue.card !== undefined
          ? read.lines.cards[issue.card]
          : (issue.setting && read.lines.settings[issue.setting]) || 1;
      return { ...issue, line, message: `Line ${line}: ${issue.message}` };
    });
    if (errors.length > 0) return { ok: false, errors: errors.sort((a, b) => a.line - b.line) };
    return { ok: true, deck: read.deck, warnings: read.warnings };
  }
  ```

  Create `src/format/index.ts`:

  ```ts
  // src/format: both deck formats. Pure: no DOM, no network.
  export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadResult, SettingName, SourceLines, TableLayout } from './types';
  export { DECK_EXTENSIONS, formatOf, parseDeck } from './deck';
  export { readBlocks } from './blocks';
  export { readTable } from './table';
  export { cardKey, studySides, validateDeck } from './validate';
  export { defaultDirections, formatDirection, nameFromFile, parseDirections } from './settings';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 parse either deck format and check it, with lines

  parseDeck picks the format by extension, reads, then runs validateDeck and
  puts each problem on its line: an empty or duplicate key on its card's
  line (S05), two directions sharing a prompt on the directions line (S57).
  A deck that fails a check is ok: false, so the Library skips it with the
  reason. Every example in docs/deck-format.md now parses as the doc says
  (S15). The src/format barrel exports what other modules use.

  The new test failed first: Error: Failed to resolve import "./deck" from "src/format/errors.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/deck.ts src/format/index.ts src/format/errors.test.ts src/format/spec-examples.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 8: Write both formats, in one standard layout, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S05, S15, S57 set to "Phase 1, Task 7" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

### Task 8: Write both formats, in one standard layout

**Tier:** 2 · **Scenarios:** S03, S58 (writing)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`TypeError: writeDeck is not a function`), then `make test` (61 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Modify: `src/format/table.ts` (`writeTable`), `src/format/blocks.ts` (`writeBlocks`), `src/format/deck.ts` (`writeDeck`), `src/format/index.ts`
- Modify: `docs/architecture.md` (src/format built)
- Test: `src/format/roundtrip.test.ts`

**Interfaces:**
- Consumes: Tasks 4–7: `parseDeck`, `formatDirection`, `hasDefaultDirections`, `separatorName`.
- Produces: `writeDeck(deck: Deck, format?: DeckFormat): string` (stable: `writeDeck(parse(writeDeck(d))) === writeDeck(d)`), `writeTable(deck: Deck): string`, `writeBlocks(deck: Deck): string`. A table cell is quoted when it holds the separator, a double quote or a line break, or is a first cell starting with `#`; values are trimmed on read, so outer spaces are not kept. A new table deck's layout is `{ separator: '|', html: false, headerLines: true }`. A deck read without header lines is written without them unless a setting other than the name needs one.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S03's property on decks of both formats, tricky values, a plain CSV, a deck written in the other format, and a hand-written deck tidied once; S58's `#tags column:N`.

  Create `src/format/roundtrip.test.ts`:

  ````ts
  import { describe, expect, it } from 'vitest';
  import { parseDeck, writeDeck } from './deck';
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
        settings: { deck: 'Tricky', sides: ['A', 'B'], key: 'A', directions: [{ prompt: 'A', reveal: ['B'] }] },
        cards: tricky.map((value, index) => ({ values: { A: `${value} ${index}`.trim(), B: value }, tags: [] })),
        table: { separator: '|', html: false, headerLines: true },
      };
      expectRoundTrip(deck, 'tricky.txt');
      expectRoundTrip({ ...deck, table: { separator: '\t', html: false, headerLines: true } }, 'tricky.tsv');
    });

    it("a hand-written deck may be tidied once; the writer's own output never changes", () => {
      const messy = '#columns:A|B\n\n\n  one  |  two  \n#deck:not a header here|x\n';
      const first = writeDeck(parse(messy, 'messy.txt'));
      expect(first).toBe('#separator:Pipe\n#html:false\n#deck:messy\n#columns:A|B\n#key:A\none|two\n"#deck:not a header here"|x\n');
      expect(writeDeck(parse(first, 'messy.txt'))).toBe(first);
    });
  });
  ````

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/format/roundtrip.test.ts`. Expected: FAIL, `TypeError: writeDeck is not a function` (one per test). The kickoff run printed: `TypeError: writeDeck is not a function`

- [ ] **Step 3: Write the code.** The writers, appended to each reader's file, and `writeDeck` choosing between them.

  In `src/format/table.ts`, replace:

  ```ts
  import { defaultDirections, extensionOf, nameFromFile, parseDirections, separatorFromHeader } from './settings';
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
    parseDirections,
    separatorFromHeader,
    separatorName,
  } from './settings';
  import type { Card, Deck, Issue, ReadResult, SettingName, TableLayout } from './types';
  ```

  Append to `src/format/table.ts`:

  ```ts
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
      settings.key !== studied[0] ||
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
      out.push(`#key:${settings.key}`);
      if (settings.tts !== undefined) out.push(`#tts:${settings.tts}`);
      if (!hasDefaultDirections(deck)) out.push(`#directions:${settings.directions.map(formatDirection).join('; ')}`);
    } else {
      out.push(writeRow(settings.sides, separator));
    }
    for (const card of deck.cards) {
      const cells = settings.sides.map((side) => (side === settings.tags ? card.tags.join(' ') : (card.values[side] ?? '')));
      out.push(writeRow(cells, separator));
    }
    return out.join('\n') + '\n';
  }
  ```

  In `src/format/blocks.ts`, replace:

  ```ts
  import { parse as parseYaml, YAMLParseError } from 'yaml';
  import { defaultDirections, nameFromFile, parseDirections } from './settings';
  ```

  with:

  ```ts
  import { Document, parse as parseYaml, YAMLParseError } from 'yaml';
  import { defaultDirections, formatDirection, hasDefaultDirections, nameFromFile, parseDirections } from './settings';
  ```

  Append to `src/format/blocks.ts`:

  ```ts
  /**
   * Writes a deck in the block format, in the one standard layout: front matter (deck, sides, key,
   * then tts, tags and directions when set), then each card's non-empty sides in side order, a
   * blank line between sides, and a blank line and --- after each card.
   */
  export function writeBlocks(deck: Deck): string {
    const { settings } = deck;
    const front: Record<string, unknown> = { deck: settings.deck, sides: settings.sides, key: settings.key };
    if (settings.tts !== undefined) front.tts = settings.tts;
    if (settings.tags !== undefined) front.tags = settings.tags;
    if (!hasDefaultDirections(deck)) front.directions = settings.directions.map(formatDirection);
    const doc = new Document(front);
    const sidesNode = doc.get('sides', true) as { flow?: boolean } | undefined;
    if (sidesNode) sidesNode.flow = true;

    const out: string[] = ['---', doc.toString({ lineWidth: 0, flowCollectionPadding: false }).trimEnd(), '---'];
    for (const card of deck.cards) {
      const parts: string[] = [];
      for (const name of settings.sides) {
        const value = name === settings.tags ? card.tags.join(' ') : (card.values[name] ?? '');
        if (!value) continue;
        parts.push(value.includes('\n') ? `${name}:\n${value}` : `${name}: ${value}`);
      }
      out.push(parts.join('\n\n'), '', '---');
    }
    return out.join('\n') + '\n';
  }
  ```

  In `src/format/deck.ts`, replace:

  ```ts
  import { readBlocks } from './blocks';
  import { extensionOf } from './settings';
  import { readTable } from './table';
  import type { DeckFormat, Issue, ParseResult, ReadResult } from './types';
  ```

  with:

  ```ts
  import { readBlocks, writeBlocks } from './blocks';
  import { extensionOf } from './settings';
  import { readTable, writeTable } from './table';
  import type { Deck, DeckFormat, Issue, ParseResult, ReadResult } from './types';
  ```

  Append to `src/format/deck.ts`:

  ```ts
  /**
   * Writes a deck in its own format, or in `format` when given. Stable: writing a deck read from the
   * writer's own output gives the same text again.
   */
  export function writeDeck(deck: Deck, format: DeckFormat = deck.format): string {
    return format === 'table' ? writeTable(deck) : writeBlocks(deck);
  }
  ```

  Replace `src/format/index.ts` with:

  ```ts
  // src/format: both deck formats. Pure: no DOM, no network.
  export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadResult, SettingName, SourceLines, TableLayout } from './types';
  export { DECK_EXTENSIONS, formatOf, parseDeck, writeDeck } from './deck';
  export { readBlocks, writeBlocks } from './blocks';
  export { readTable, writeTable } from './table';
  export { cardKey, studySides, validateDeck } from './validate';
  export { defaultDirections, formatDirection, nameFromFile, parseDirections } from './settings';
  ```

  In `docs/architecture.md`, replace:

  ```markdown
  Nothing is built yet,
  so everything below is dashed.
  ```

  with:

  ```markdown
  Parts built so far are
  solid.
  ```

  In `docs/architecture.md`, replace:

  ```markdown
      FMT["src/format: read and write decks<br/>(Phase 1)"]:::planned
  ```

  with:

  ```markdown
      FMT["src/format: read and write decks<br/>(Phase 1, built)"]
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(format): 🤖 write both deck formats in one standard layout

  writeTable writes Anki's headers then the app's, in a fixed order, and
  quotes only the cells that need it; writeBlocks writes the front matter
  with sides as a flow list, then each card's non-empty sides with a blank
  line between and --- after. writeDeck picks the deck's own format or the
  one asked for. Writing is stable (S03), a tags side becomes #tags
  column:N (S58), and src/format is now drawn as built.

  The new test failed first: TypeError: writeDeck is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/format/table.ts src/format/blocks.ts src/format/deck.ts src/format/index.ts src/format/roundtrip.test.ts docs/architecture.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 9: Classify values and resolve their URLs, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S03, S58 set to "Phase 1, Task 8" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 8: Write both formats, in one standard layout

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

**Tier:** 2 · **Scenarios:** S06 (kinds and relative URLs)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./classify" from "src/render/classify.test.ts". Does the file exist?`), then `make test` (77 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/classify.ts`
- Test: `src/render/classify.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown'`; `classifyValue(value: string): ValueKind`; `valueBody(value: string): string` (the text after `tts:` or `smiles:`, the URL inside `[sound:…]`); `resolveUrl(url: string, deckUrl: string): string` (a full https address as it is, a relative path against the deck file's URL, anything else `''`); `mediaRefs(value: string): string[]` (image and audio URLs a value names, unresolved, each once). The module imports nothing from the DOM, React or DOMPurify, so `src/convert` may import it directly.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** Each kind, the six-character Hanzi limit, relative URLs against a GitHub deck and a bundled one, and every scheme that must be dropped.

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
      expect(resolveUrl('//evil.example/x.png', deck)).toBe('');
      expect(resolveUrl('', deck)).toBe('');
    });

    it("resolves a built-in deck's relative path against the site", () => {
      expect(resolveUrl('media/sigmoid.svg', 'http://localhost:4173/flashcards/decks/ml/ml-concepts.md')).toBe(
        'http://localhost:4173/flashcards/decks/ml/media/sigmoid.svg',
      );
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/classify.test.ts`. Expected: FAIL, `Failed to resolve import "./classify"`. The kickoff run printed: `Error: Failed to resolve import "./classify" from "src/render/classify.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** Regular expressions only; `\p{Script=Han}` for the Hanzi grid.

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
   * A URL a deck names, made absolute: a full https address as it is, a relative path against the
   * deck file's URL. Anything else (http:, javascript:, data:, a protocol-relative //host) gives "".
   */
  export function resolveUrl(url: string, deckUrl: string): string {
    const text = url.trim();
    if (!text || text.startsWith('//')) return '';
    if (/^[a-z][a-z\d+.-]*:/i.test(text)) return /^https:\/\//i.test(text) ? text : '';
    try {
      return new URL(text, deckUrl).href;
    } catch {
      return '';
    }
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 classify side values and resolve their URLs

  classifyValue names a value's kind: tts:, [sound:], smiles:, one to six
  Hanzi and nothing else, or Markdown. resolveUrl keeps a full https address
  and resolves a relative path against the deck file's URL; http:,
  javascript:, data: and protocol-relative addresses give "". mediaRefs
  lists the images and sounds a value names, for the Library to keep
  offline. Pure, so src/convert can use it too.

  The new test failed first: Error: Failed to resolve import "./classify" from "src/render/classify.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/classify.ts src/render/classify.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 10: Render Markdown, formulas and code, then clean it, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06 set to "Phase 1, Task 9" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 9: Classify values and resolve their URLs

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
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

### Task 10: Render Markdown, formulas and code, then clean it

**Tier:** 1 · **Scenarios:** S06 (formulas, code, images), S07

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./markdown" from "src/render/markdown.test.ts". Does the file exist?`), then `make test` (88 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/markdown.ts`
- Modify: `package.json`, `package-lock.json` (marked 18.2.1, marked-highlight 2.2.4, DOMPurify 3.4.18, KaTeX 0.19.1, highlight.js 11.12.0)
- Test: `src/render/markdown.test.ts`, `src/render/sanitize.test.ts`

**Interfaces:**
- Consumes: Task 9: `resolveUrl`.
- Produces: `renderMarkdown(md: string, deckUrl: string): string`: marked (GFM, line breaks), `$…$` and `$$…$$` through KaTeX with `trust: false`, fenced code through highlight.js (bash, javascript, json, plaintext, python, r, sql, typescript, yaml), then DOMPurify; a DOMPurify hook resolves every `src` and `a` `href` with `resolveUrl`, drops what isn't https or relative, adds `referrerpolicy="no-referrer"` to media and `target="_blank" rel="noopener noreferrer"` to links. Importing the module calls `DOMPurify(window)`, so it needs a DOM (Phase 3 found that importing the `src/render` barrel fails in node-environment tests; import `src/render/classify` there instead).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S07's hostile deck (a script, an `onerror`, `javascript:` links in any case, KaTeX's `\href` and `\url`, iframes, forms, styles, SVG scripts and handlers); then what must still render: formulas, prices that aren't formulas (Review Focus 5), highlighted code, a relative image.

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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS="src/render/sanitize.test.ts src/render/markdown.test.ts"`. Expected: FAIL, `Failed to resolve import "./markdown"`. The kickoff run printed: `Error: Failed to resolve import "./markdown" from "src/render/markdown.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** A small marked extension for `$`/`$$` maths (marked-katex-extension 5.1.13 caps KaTeX below 0.19), marked-highlight for code, and one DOMPurify instance with a hook for URLs. The hook reads the deck URL from a module variable set around the synchronous `sanitize` call.

  Run:

  ```bash
  npm install --save-exact marked@18.2.1 marked-highlight@2.2.4 dompurify@3.4.18 katex@0.19.1 highlight.js@11.12.0
  ```

  Create `src/render/markdown.ts`:

  ```ts
  // Deck text to cleaned HTML: Markdown (marked), formulas (KaTeX, trust off), code (highlight.js),
  // then DOMPurify. Nothing a deck writes reaches the page except through this cleaning (Tier 1).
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

  /** KaTeX with trust off: \href, \url, \includegraphics and \html… commands render as plain text. */
  function renderMath(tex: string, displayMode: boolean): string {
    return katex.renderToString(tex, { displayMode, throwOnError: false, trust: false, strict: 'ignore', output: 'htmlAndMathml' });
  }

  const blockMath: TokenizerAndRendererExtension = {
    name: 'blockMath',
    level: 'block',
    start: (src) => src.match(/^\$\$/m)?.index,
    tokenizer(src) {
      const match = /^\$\$([\s\S]+?)\$\$[^\S\n]*(?:\n|$)/.exec(src);
      return match ? { type: 'blockMath', raw: match[0], text: match[1].trim() } : undefined;
    },
    renderer: (token) => `<div class="math-display">${renderMath(token.text as string, true)}</div>\n`,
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
    renderer: (token) => renderMath(token.text as string, token.display as boolean),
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

  /** Tags removed outright, with their content: forms, frames, embeds, styles and SVG references. */
  const FORBID_TAGS = ['style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link', 'meta', 'base', 'use', 'image', 'foreignObject'];

  const purify = DOMPurify(window);
  let deckUrlForHook = '';

  // After DOMPurify has removed every dangerous attribute: resolve each media src against the deck
  // file (dropping it when it isn't https or relative), and open links in a new tab without a referrer.
  purify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return;
    node.removeAttribute('srcset');
    const src = node.getAttribute('src');
    if (src !== null) {
      const resolved = resolveUrl(src, deckUrlForHook);
      if (resolved) node.setAttribute('src', resolved);
      else node.removeAttribute('src');
      node.setAttribute('referrerpolicy', 'no-referrer');
    }
    if (node.tagName === 'A') {
      const href = node.getAttribute('href');
      const resolved = href ? resolveUrl(href, deckUrlForHook) : '';
      if (resolved) {
        node.setAttribute('href', resolved);
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      } else {
        node.removeAttribute('href');
      }
    }
  });

  /** A side's Markdown as HTML that is safe to insert: rendered, then cleaned, URLs resolved. */
  export function renderMarkdown(md: string, deckUrl: string): string {
    const html = marked.parse(md, { async: false });
    deckUrlForHook = deckUrl;
    try {
      return purify.sanitize(html, { FORBID_TAGS, ALLOW_DATA_ATTR: false });
    } finally {
      deckUrlForHook = '';
    }
  }
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 render Markdown, formulas and code, then clean it

  renderMarkdown turns a side's Markdown into HTML with marked, draws $…$
  and $$…$$ with KaTeX (trust off, so \href stays text), highlights fenced
  code with highlight.js, and cleans the result with DOMPurify: no script,
  event attribute, form, frame or style survives, and a hook resolves media
  URLs against the deck file and drops anything but https or a relative
  path (S07). Prices like "$5 and $6" stay text.

  The new test failed first: Error: Failed to resolve import "./markdown" from "src/render/markdown.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/markdown.ts src/render/markdown.test.ts src/render/sanitize.test.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on the sanitising: injection (every path from deck text to HTML goes through `purify.sanitize`; `FORBID_TAGS`; KaTeX `trust: false`; `ALLOW_DATA_ATTR: false`), failing closed (an unresolvable URL is removed, not kept), network exposure (`referrerpolicy="no-referrer"` on media, `noopener noreferrer` on links), secrets and logging (not applicable: no token or log here, and why). Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 11: Speech: on-device voices unless online ones are allowed, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06, S07 set to "Phase 1, Task 10" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 10: Render Markdown, formulas and code, then clean it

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

***

### Task 11: Speech: on-device voices unless online ones are allowed

**Tier:** 2 · **Scenarios:** S59

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./speech" from "src/render/speech.test.ts". Does the file exist?`), then `make test` (94 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/speech.ts`
- Test: `src/render/speech.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `type SpeakResult = 'spoken' | 'no-voice' | 'unsupported'`; `speak(text: string, lang: string, allowOnline: boolean): SpeakResult`; `pickVoice(voices: readonly SpeechSynthesisVoice[], lang: string, allowOnline: boolean): SpeechSynthesisVoice | null` (exact language first, then the same primary language, never a Cantonese voice for Mandarin); `loadVoices(timeoutMs?: number): Promise<SpeechSynthesisVoice[]>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S59 with a fake `speechSynthesis` whose only Chinese voice is online; the Cantonese guard (Review Focus 4: a zh-HK voice must not read Mandarin); late-loading voices.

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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/speech.test.ts`. Expected: FAIL, `Failed to resolve import "./speech"`. The kickoff run printed: `Error: Failed to resolve import "./speech" from "src/render/speech.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** `localService` tells on-device voices from online ones.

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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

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

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 12: Draw SMILES, and clean the drawing, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S59 set to "Phase 1, Task 11" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./smiles" from "src/render/smiles.test.ts". Does the file exist?`), then `make test` (97 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/smiles.ts`
- Modify: `src/render/markdown.ts` (`cleanSvg`), `package.json`, `package-lock.json` (smiles-drawer 2.4.1)
- Test: `src/render/smiles.test.ts`

**Interfaces:**
- Consumes: Task 10: the module's DOMPurify instance and `FORBID_TAGS` in `src/render/markdown.ts`.
- Produces: `drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string>`: cleaned SVG markup that scales with its box (the drawn width becomes `max-width`); it rejects text that isn't SMILES. smiles-drawer loads on first use, as its own chunk. `cleanSvg(svg: Element): string` in `src/render/markdown.ts`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** A reaction drawn as one scalable SVG; settings smuggled after a space never reach smiles-drawer; text that isn't SMILES is refused. jsdom has no canvas: smiles-drawer measures text with one and copes without it, so the test stubs `getContext`.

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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/smiles.test.ts`. Expected: FAIL, `Failed to resolve import "./smiles"`. The kickoff run printed: `Error: Failed to resolve import "./smiles" from "src/render/smiles.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** smiles-drawer's `SmiDrawer.draw(smiles, 'svg', theme, onDrawn, onError)`; only the first word of the value is passed, because smiles-drawer reads JSON settings (text above the arrow, say) from anything after a space. Its SVG keeps the `<style>` elements smiles-drawer writes from its own fixed template.

  Run:

  ```bash
  npm install --save-exact smiles-drawer@2.4.1
  ```

  Append to `src/render/markdown.ts`:

  ```ts
  /**
   * Cleans an SVG the app drew from deck text (a SMILES drawing): SVG only, no scripts or event
   * attributes. Its <style> elements stay: smiles-drawer writes them from its own fixed template.
   */
  export function cleanSvg(svg: Element): string {
    return purify.sanitize(svg.outerHTML, {
      USE_PROFILES: { svg: true },
      ADD_TAGS: ['style'],
      FORBID_TAGS: FORBID_TAGS.filter((tag) => tag !== 'style'),
    });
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 draw SMILES structures and reactions, cleaned

  drawSmiles draws a smiles: value with smiles-drawer, loaded on first use,
  and passes the SVG through DOMPurify's SVG profile before it reaches the
  page. Only the first word is drawn, so settings after a space can't reach
  the library. The drawing scales with the card.

  The new test failed first: Error: Failed to resolve import "./smiles" from "src/render/smiles.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/smiles.ts src/render/smiles.test.ts src/render/markdown.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on `drawSmiles` and `cleanSvg`: injection (the SVG is built by the library from parsed SMILES, then cleaned; the JSON-settings path is closed by taking the first word), failing closed (a parse error rejects; the caller shows text), the rest not applicable, each with its reason. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 13: Read public repos from GitHub, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06 set to "Phase 1, Task 12" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

***

### Task 13: Read public repos from GitHub

**Tier:** 1 · **Scenarios:** S11 (reading)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./client" from "src/github/read.test.ts". Does the file exist?`), then `make test` (108 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/github/types.ts`, `src/github/errors.ts`, `src/github/client.ts`, `src/github/repo.ts`, `src/github/index.ts`
- Test: `src/github/read.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `interface RepoRef { owner: string; repo: string; branch?: string; folder?: string }`; `interface RepoFile { path: string; sha: string; size: number }`; `class RateLimitError extends Error { readonly resetAt: Date; constructor(resetAt: Date) }` (message `GitHub's hourly request limit is used up; it resets at ${resetAt.toISOString()}.`); `class NotFoundError extends Error { constructor(message: string) }`.
  `API_ORIGIN = 'https://api.github.com'`; `request(path: string, init?: RequestInit): Promise<Response>`, which every request goes through: it builds the URL from `API_ORIGIN`, refuses before sending anything that lands elsewhere, sends `Accept: application/vnd.github+json` (unless given), `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`, and maps 404 to `NotFoundError`, a rate-limit 403 or 429 to `RateLimitError`, anything else to `Error('GitHub answered <status> for <path>.')`; `requestJson<T>(path: string, init?: RequestInit): Promise<T>`.
  `APP_REPO: RepoRef` (`{ owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' }`); `defaultBranch(ref: RepoRef): Promise<string>` (asked once per repo per session); `listFiles(ref: RepoRef): Promise<RepoFile[]>` (the git trees API, `?recursive=1`, blobs inside the folder); `readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }>` (the contents API, base64; over 1 MB, the blobs API); `readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** A fake `fetch` answering from a table of paths. The rate-limit cases are Review Focus 3's other half: GitHub's 60 an hour runs out, and the message says when it resets.

  Create `src/github/read.test.ts`:

  ```ts
  import { describe, expect, it, vi } from 'vitest';
  import { request } from './client';
  import { NotFoundError, RateLimitError } from './errors';
  import { defaultBranch, listFiles, readBytes, readText } from './repo';

  const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

  /** A fake fetch answering from a table of "path?query" → [status, body, headers]. */
  function fakeFetch(routes: Record<string, [number, unknown, Record<string, string>?]>) {
    const fetch = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
      const url = new URL(String(input));
      const route = routes[url.pathname + url.search];
      if (!route) return new Response('{"message":"Not Found"}', { status: 404 });
      const [status, body, headers] = route;
      void init;
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  describe('listFiles', () => {
    it('S11: lists the files in a folder of the default branch, from one tree request', async () => {
      const fetch = fakeFetch({
        '/repos/learner/chinese-decks': [200, { default_branch: 'main' }],
        '/repos/learner/chinese-decks/git/trees/main?recursive=1': [
          200,
          {
            tree: [
              { path: 'README.md', type: 'blob', sha: 'a1', size: 10 },
              { path: 'hsk1', type: 'tree', sha: 't1' },
              { path: 'hsk1/chapter-1.txt', type: 'blob', sha: 'b1', size: 300 },
              { path: 'hsk1/audio/nihao.mp3', type: 'blob', sha: 'c1', size: 9000 },
              { path: 'hsk10/x.txt', type: 'blob', sha: 'd1', size: 1 },
            ],
          },
        ],
      });
      expect(await listFiles({ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1/' })).toEqual([
        { path: 'hsk1/chapter-1.txt', sha: 'b1', size: 300 },
        { path: 'hsk1/audio/nihao.mp3', sha: 'c1', size: 9000 },
      ]);
      expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([
        'https://api.github.com/repos/learner/chinese-decks',
        'https://api.github.com/repos/learner/chinese-decks/git/trees/main?recursive=1',
      ]);
    });

    it('asks for the default branch once per repo', async () => {
      const fetch = fakeFetch({ '/repos/learner/once': [200, { default_branch: 'trunk' }] });
      expect(await defaultBranch({ owner: 'learner', repo: 'once' })).toBe('trunk');
      expect(await defaultBranch({ owner: 'Learner', repo: 'Once' })).toBe('trunk');
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('readText and readBytes', () => {
    it('decode a UTF-8 file from the contents API, with its sha', async () => {
      fakeFetch({
        '/repos/learner/decks/contents/hsk1/chapter%201.txt?ref=main': [200, { type: 'file', sha: 'b1', encoding: 'base64', content: base64('#columns:English|Hanzi\nhello|你好\n') }],
      });
      expect(await readText({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/chapter 1.txt')).toEqual({
        text: '#columns:English|Hanzi\nhello|你好\n',
        sha: 'b1',
      });
    });

    it('fall back to the blobs API for a file over 1 MB', async () => {
      fakeFetch({
        '/repos/learner/decks/contents/media/big.png?ref=main': [200, { type: 'file', sha: 'big1', encoding: 'none', content: '' }],
        '/repos/learner/decks/git/blobs/big1': [200, { content: Buffer.from([137, 80, 78, 71]).toString('base64'), encoding: 'base64' }],
      });
      const { bytes, sha } = await readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'media/big.png');
      expect([...bytes]).toEqual([137, 80, 78, 71]);
      expect(sha).toBe('big1');
    });

    it('refuse a folder', async () => {
      fakeFetch({ '/repos/learner/decks/contents/hsk1?ref=main': [200, [{ type: 'file' }]] });
      await expect(readText({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1')).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('request', () => {
    it('sends to api.github.com only, with no cookies and no referrer', async () => {
      const fetch = fakeFetch({ '/rate_limit': [200, {}] });
      await request('/rate_limit');
      const [input, init] = fetch.mock.calls[0];
      expect(String(input)).toBe('https://api.github.com/rate_limit');
      expect(init?.credentials).toBe('omit');
      expect(init?.referrerPolicy).toBe('no-referrer');
      expect(new Headers(init?.headers).get('Accept')).toBe('application/vnd.github+json');
    });

    it('refuses, before sending, a path that would leave api.github.com', async () => {
      const fetch = fakeFetch({});
      await expect(request('//evil.example/x')).rejects.toThrow('Refused a request outside https://api.github.com.');
      await expect(request('https://evil.example/x')).rejects.toThrow('Refused a request outside https://api.github.com.');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('maps a 404 to NotFoundError', async () => {
      fakeFetch({});
      await expect(listFiles({ owner: 'learner', repo: 'missing', branch: 'main' })).rejects.toBeInstanceOf(NotFoundError);
    });

    it('maps the hourly limit to RateLimitError with the reset time', async () => {
      fakeFetch({ '/repos/learner/busy': [403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' }] });
      const error = await defaultBranch({ owner: 'learner', repo: 'busy' }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(RateLimitError);
      expect((error as RateLimitError).resetAt.toISOString()).toBe('2025-12-01T00:00:00.000Z');
    });

    it('maps a 429 with retry-after to RateLimitError', async () => {
      vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z') });
      fakeFetch({ '/repos/learner/slow': [429, {}, { 'retry-after': '60' }] });
      const error = await defaultBranch({ owner: 'learner', repo: 'slow' }).catch((e: unknown) => e);
      vi.useRealTimers();
      expect((error as RateLimitError).resetAt.toISOString()).toBe('2026-11-30T12:01:00.000Z');
    });

    it('names the status and path of any other failure', async () => {
      fakeFetch({ '/repos/learner/broken': [500, { message: 'oops' }] });
      await expect(defaultBranch({ owner: 'learner', repo: 'broken' })).rejects.toThrow('GitHub answered 500 for /repos/learner/broken.');
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/read.test.ts`. Expected: FAIL, `Failed to resolve import "./client"`. The kickoff run printed: `Error: Failed to resolve import "./client" from "src/github/read.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The only module that calls `fetch`. No `X-GitHub-Api-Version` header: it would make every public read a CORS preflight, and the API defaults to the same version.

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
  ```

  Create `src/github/client.ts`:

  ```ts
  // The only code in the app that makes network requests. Every request goes through request(),
  // which can reach api.github.com and nowhere else (Tier 1).
  import { NotFoundError, RateLimitError } from './errors';

  export const API_ORIGIN = 'https://api.github.com';

  /**
   * Sends one request to GitHub's API. `path` starts with "/" and may carry a query. Errors: a 404
   * is NotFoundError; a 403 or 429 for the rate limit is RateLimitError; any other failure is an
   * Error naming the status and the path, never a header or the response body.
   */
  export async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const url = new URL(path, API_ORIGIN);
    if (!path.startsWith('/') || path.startsWith('//') || url.origin !== API_ORIGIN) {
      throw new Error(`Refused a request outside ${API_ORIGIN}.`);
    }
    const headers = new Headers(init.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');
    const response = await fetch(url, { ...init, headers, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (response.ok) return response;

    if (response.status === 404) throw new NotFoundError(`GitHub has nothing at ${url.pathname}.`);
    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      const retryAfter = Number(response.headers.get('retry-after'));
      if (remaining === '0' && reset > 0) throw new RateLimitError(new Date(reset * 1000));
      if (retryAfter > 0) throw new RateLimitError(new Date(Date.now() + retryAfter * 1000));
    }
    throw new Error(`GitHub answered ${response.status} for ${url.pathname}.`);
  }

  /** request(), then the body as JSON. */
  export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    return (await request(path, init)).json() as Promise<T>;
  }
  ```

  Create `src/github/repo.ts`:

  ```ts
  // Reading public deck repos: the default branch, the file list, and file contents.
  import { requestJson } from './client';
  import { NotFoundError } from './errors';
  import type { RepoFile, RepoRef } from './types';

  /** This app's own repo, whose decks/ folder the Library always lists (bundled with the app). */
  export const APP_REPO: RepoRef = { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' };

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

  /** Every file in the repo's branch (the default one when the ref names none), inside its folder. */
  export async function listFiles(ref: RepoRef): Promise<RepoFile[]> {
    const branch = ref.branch ?? (await defaultBranch(ref));
    const tree = await requestJson<{ tree: { path: string; type: string; sha: string; size?: number }[] }>(
      `${repoPath(ref)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    );
    const folder = ref.folder?.replace(/^\/+|\/+$/g, '');
    const prefix = folder ? `${folder}/` : '';
    return tree.tree
      .filter((entry) => entry.type === 'blob' && entry.path.startsWith(prefix))
      .map((entry) => ({ path: entry.path, sha: entry.sha, size: entry.size ?? 0 }));
  }

  function fromBase64(base64: string): Uint8Array {
    const binary = atob(base64.replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /** A file's bytes and blob SHA, through the contents API; files over 1 MB through the blobs API. */
  export async function readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }> {
    const query = ref.branch ? `?ref=${encodeURIComponent(ref.branch)}` : '';
    const file = await requestJson<{ type?: string; sha: string; encoding?: string; content?: string }>(
      `${repoPath(ref)}/contents/${encodePath(path)}${query}`,
    );
    if (Array.isArray(file) || file.type !== 'file') throw new NotFoundError(`${path} isn't a file.`);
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
  export { NotFoundError, RateLimitError } from './errors';
  export { API_ORIGIN, request, requestJson } from './client';
  export { APP_REPO, defaultBranch, listFiles, readBytes, readText } from './repo';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(github): 🤖 read public deck repos through one request function

  src/github is the app's only network code: request() builds every URL
  from https://api.github.com and refuses, before sending, anything that
  would land elsewhere; it sends no cookies and no referrer. listFiles reads
  a folder's files from one git trees request, readText and readBytes read
  a file through the contents API (the blobs API over 1 MB), and the default
  branch is asked once per repo. A 404 is NotFoundError and the hourly limit
  is RateLimitError with its reset time.

  The new test failed first: Error: Failed to resolve import "./client" from "src/github/read.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/github/types.ts src/github/errors.ts src/github/client.ts src/github/repo.ts src/github/index.ts src/github/read.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on `src/github`: network exposure (one origin; `request('//evil.example/x')` and absolute URLs refused before `fetch`, as the test shows), secrets (none in Phase 1; Phase 2 adds the token inside `request`), failing closed (any non-OK answer throws), logging (errors name the status and path only, never a header or body), permissions (not applicable: public reads, no token). Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 14: Keep decks, media and settings on the device, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S11 set to "Phase 1, Task 13" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 13: Read public repos from GitHub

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

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "." from "src/store/store.test.ts". Does the file exist?`), then `make test` (113 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/store/types.ts`, `src/store/db.ts`, `src/store/decks.ts`, `src/store/media.ts`, `src/store/settings.ts`, `src/store/index.ts`
- Modify: `src/test/setup.ts` (fake-indexeddb), `package.json`, `package-lock.json` (idb 8.0.4; fake-indexeddb 6.2.8, dev)
- Test: `src/store/store.test.ts`

**Interfaces:**
- Consumes: Task 4: `Deck`; Task 13: `RepoRef`.
- Produces: `interface LoadedDeck` as `docs/architecture.md` gives it (in `src/store/types.ts`); `interface Settings` and `DEFAULT_SETTINGS = { newPerDay: 20, retention: 0.9, autoplay: true, allowOnlineVoices: false, theme: 'system', autoSave: true }` in `src/store/settings.ts`, with `getSettings(): Promise<Settings>` (saved values over the defaults), `saveSettings(s: Settings): Promise<void>`, `listRepos(): Promise<RepoRef[]>`, `saveRepos(repos: RepoRef[]): Promise<void>`; `putDeck`, `getDeck`, `listDecks`, `removeDeck`; `putMedia(url: string, blob: Blob): Promise<void>`, `getMedia(url: string): Promise<Blob | undefined>`, `hasMedia(url: string): Promise<boolean>`.
  In `src/store/db.ts`: `DB_NAME = 'flashcards'`, `DB_VERSION = 1`, `interface FlashcardsDB extends DBSchema` (stores `decks` keyed by `id`, `media` keyed by `url` holding `{ url, type, bytes: Uint8Array }`, `meta` with the keys `'settings'` and `'repos'`), `openDb(): Promise<IDBPDatabase<FlashcardsDB>>` whose upgrade creates each version's stores under `if (oldVersion < N)` (Phase 2 appends `if (oldVersion < 2)`), and `resetDb(): Promise<void>` for tests.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** fake-indexeddb behind every test (in `src/test/setup.ts`); each store test starts from `resetDb()`.

  Create `src/store/store.test.ts`:

  ```ts
  import { beforeEach, describe, expect, it } from 'vitest';
  import type { Deck } from '../format';
  import { DEFAULT_SETTINGS, getDeck, getMedia, getSettings, hasMedia, listDecks, listRepos, putDeck, putMedia, removeDeck, resetDb, saveRepos, saveSettings } from '.';
  import type { LoadedDeck } from '.';

  const deck: Deck = {
    format: 'table',
    settings: { deck: 'HSK 1', sides: ['English', 'Hanzi'], key: 'Hanzi', directions: [{ prompt: 'English', reveal: ['Hanzi'] }] },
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
    it('keeps a file by its URL and gives back a Blob of the same type and bytes', async () => {
      const url = 'https://raw.githubusercontent.com/learner/decks/main/audio/nihao.mp3';
      expect(await hasMedia(url)).toBe(false);
      await putMedia(url, new Blob([new Uint8Array([73, 68, 51])], { type: 'audio/mpeg' }));
      const blob = await getMedia(url);
      expect(blob?.type).toBe('audio/mpeg');
      expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([73, 68, 51]);
      expect(await hasMedia(url)).toBe(true);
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/store/store.test.ts`. Expected: FAIL, `Failed to resolve import "."` (no `src/store/index.ts` yet). The kickoff run printed: `Error: Failed to resolve import "." from "src/store/store.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** idb over IndexedDB. Media are stored as bytes and a type, not a Blob, which some browsers' IndexedDB handled badly.

  Run:

  ```bash
  npm install --save-exact idb@8.0.4
  npm install --save-exact --save-dev fake-indexeddb@6.2.8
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
    deck: Deck;
    /** When it was read, ISO 8601. */
    fetchedAt: string;
  }
  ```

  Create `src/store/db.ts`:

  ```ts
  // The IndexedDB database every store function opens. Each version's stores are created under
  // `if (oldVersion < N)`, so a later phase adds its version below without touching this one.
  import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
  import type { RepoRef } from '../github';
  import type { Settings } from './settings';
  import type { LoadedDeck } from './types';

  export const DB_NAME = 'flashcards';
  export const DB_VERSION = 1;

  export interface MediaRecord {
    url: string;
    type: string;
    bytes: Uint8Array;
  }

  export interface FlashcardsDB extends DBSchema {
    decks: { key: string; value: LoadedDeck };
    media: { key: string; value: MediaRecord };
    meta: { key: 'settings' | 'repos'; value: Settings | RepoRef[] };
  }

  let opening: Promise<IDBPDatabase<FlashcardsDB>> | null = null;

  export function openDb(): Promise<IDBPDatabase<FlashcardsDB>> {
    opening ??= openDB<FlashcardsDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        }
      },
    });
    return opening;
  }

  /** Closes and deletes the database: for tests, so each starts empty. */
  export async function resetDb(): Promise<void> {
    if (opening) (await opening).close();
    opening = null;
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
  // Media files kept for offline study, keyed by their absolute URL (resolveUrl's result). Stored as
  // bytes and a type rather than a Blob, which some browsers' IndexedDB handled badly.
  import { openDb } from './db';

  export async function putMedia(url: string, blob: Blob): Promise<void> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await (await openDb()).put('media', { url, type: blob.type, bytes });
  }

  export async function getMedia(url: string): Promise<Blob | undefined> {
    const record = await (await openDb()).get('media', url);
    return record ? new Blob([record.bytes as Uint8Array<ArrayBuffer>], { type: record.type }) : undefined;
  }

  /** True when the media file is kept already, without reading its bytes into a Blob. */
  export async function hasMedia(url: string): Promise<boolean> {
    return (await (await openDb()).getKey('media', url)) !== undefined;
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

  Create `src/store/index.ts`:

  ```ts
  // src/store: what the device keeps, in IndexedDB (idb).
  export type { LoadedDeck } from './types';
  export type { Settings } from './settings';
  export { DB_NAME, DB_VERSION, openDb, resetDb } from './db';
  export { getDeck, listDecks, putDeck, removeDeck } from './decks';
  export { getMedia, hasMedia, putMedia } from './media';
  export { DEFAULT_SETTINGS, getSettings, listRepos, saveRepos, saveSettings } from './settings';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(store): 🤖 keep decks, media and settings in IndexedDB

  src/store keeps what the device needs offline: decks as loaded (keyed by
  id), media files by their absolute URL, the settings with their defaults,
  and the Library's repo list. Version 1 of the database creates its stores
  under "if (oldVersion < 1)", so Phase 2 adds its own version below. Tests
  run on fake-indexeddb.

  The new test failed first: Error: Failed to resolve import "." from "src/store/store.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/store/types.ts src/store/db.ts src/store/decks.ts src/store/media.ts src/store/settings.ts src/store/index.ts src/store/store.test.ts src/test/setup.ts package.json package-lock.json
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 15: SideValue: draw any side by its kind, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S12 set to "Phase 1, Task 14" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

***

### Task 15: SideValue: draw any side by its kind

**Tier:** 1 · **Scenarios:** S06

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./SideValue" from "src/render/render.test.tsx". Does the file exist?`), then `make test` (120 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/render/SideValue.tsx`, `src/render/index.ts`
- Modify: `docs/architecture.md` (src/render built)
- Test: `src/render/render.test.tsx`

**Interfaces:**
- Consumes: Tasks 9–12: `classifyValue`, `valueBody`, `resolveUrl`, `renderMarkdown`, `drawSmiles`, `speak`; Task 14: `getMedia`, `LoadedDeck`.
- Produces: `interface SideValueProps { value: string; deck: LoadedDeck; autoplay?: boolean; allowOnlineVoices?: boolean }` and `SideValue(props: SideValueProps): JSX.Element`: a Play button for `tts:` (in the deck's `tts` language, saying why when it can't), an audio player for `[sound:]`, a drawing for `smiles:` (a wrapper with `role="img"` named `Structure drawn from the SMILES <code>`), a 田字格 cell per Hanzi, cleaned Markdown otherwise. Any `img`, `audio` or `source` whose URL `getMedia` keeps is shown from the device through an object URL. The `src/render` barrel.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S06 with every kind, a relative URL against the deck file, and media kept on the device, which must survive a re-render (the card revealing another side).

  Create `src/render/render.test.tsx`:

  ````tsx
  // S06: every kind of side drawn as its kind; a relative URL resolves against the deck file, and
  // media the store keeps is shown from the device.
  import { render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import type { Deck } from '../format';
  import { putMedia, resetDb, type LoadedDeck } from '../store';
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
    settings: { deck: 'HSK', sides: ['English', 'Hanzi'], key: 'Hanzi', tts: 'zh-CN', directions: [{ prompt: 'English', reveal: ['Hanzi'] }] },
    cards: [],
  };
  const loaded: LoadedDeck = { id: 'learner/decks@main:hsk1/chapter-1.txt', repo: { owner: 'learner', repo: 'decks', branch: 'main' }, path: 'hsk1/chapter-1.txt', url: deckFile, sha: 'b1', deck, fetchedAt: '2026-11-30T00:00:00Z' };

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

    it('[sound:]: an audio player whose relative URL resolves against the deck file', () => {
      const { container } = render(<SideValue value="[sound:audio/nihao.mp3]" deck={loaded} />);
      expect(container.querySelector('audio')?.getAttribute('src')).toBe('https://raw.githubusercontent.com/learner/decks/main/hsk1/audio/nihao.mp3');
    });

    it('an image: drawn from a relative URL resolved against the deck file', () => {
      render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
      expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('https://raw.githubusercontent.com/learner/decks/main/hsk1/media/cat.png');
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

    it('relative media the store keeps is shown from the device, offline', async () => {
      const url = 'https://raw.githubusercontent.com/learner/decks/main/hsk1/media/cat.png';
      await putMedia(url, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
      const { rerender } = render(<SideValue value="![a cat](media/cat.png)" deck={loaded} />);
      await waitFor(() => expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('blob:https://app/1'));
      // A re-render (the card revealing another side) keeps the device copy.
      rerender(<SideValue value="![a cat](media/cat.png)" deck={loaded} autoplay />);
      expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('blob:https://app/1');
    });
  });
  ````

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/render.test.tsx`. Expected: FAIL, `Failed to resolve import "./SideValue"`. The kickoff run printed: `Error: Failed to resolve import "./SideValue" from "src/render/render.test.tsx". Does the file exist?`

- [ ] **Step 3: Write the code.** Deck text reaches the DOM only as `renderMarkdown`'s or `cleanSvg`'s output, or as React text. Each `dangerouslySetInnerHTML` object is memoised: React re-sets `innerHTML` whenever that prop is a new object, which would undo the object URLs on every re-render (a bug the listing run caught in the browser).

  Create `src/render/SideValue.tsx`:

  ```tsx
  // Draws one side's value by its kind (docs/deck-format.md, "Side values"). Deck text reaches the
  // DOM only as cleaned HTML from renderMarkdown or cleanSvg, or as React text.
  import 'katex/dist/katex.min.css';
  import { useEffect, useMemo, useRef, useState } from 'react';
  import { getMedia, type LoadedDeck } from '../store';
  import { classifyValue, resolveUrl, valueBody } from './classify';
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

  /** Swaps each img, audio or source src that the store keeps (relative media) for an object URL. */
  function useStoredMedia(box: React.RefObject<HTMLElement | null>, key: string) {
    useEffect(() => {
      const root = box.current;
      if (!root) return;
      const made: string[] = [];
      let cancelled = false;
      for (const element of root.querySelectorAll<HTMLImageElement | HTMLAudioElement | HTMLSourceElement>('img[src], audio[src], source[src]')) {
        const src = element.getAttribute('src') ?? '';
        void getMedia(src).then((blob) => {
          if (!blob || cancelled) return;
          const objectUrl = URL.createObjectURL(blob);
          made.push(objectUrl);
          element.setAttribute('src', objectUrl);
        });
      }
      return () => {
        cancelled = true;
        for (const objectUrl of made) URL.revokeObjectURL(objectUrl);
      };
    }, [box, key]);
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
        <button type="button" className="play" onClick={(event) => {
          event.stopPropagation();
          say();
        }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          <span>Play</span>
        </button>
        {note && <p className="note" role="status">{note}</p>}
      </>
    );
  }

  function Smiles({ code }: { code: string }) {
    const [drawn, setDrawn] = useState<{ code: string; svg: string | null } | null>(null);
    const markup = useMemo(() => ({ __html: drawn?.svg ?? '' }), [drawn]);
    useEffect(() => {
      let cancelled = false;
      drawSmiles(code, currentTheme()).then(
        (svg) => !cancelled && setDrawn({ code, svg }),
        () => !cancelled && setDrawn({ code, svg: null }),
      );
      return () => {
        cancelled = true;
      };
    }, [code]);
    if (!drawn || drawn.code !== code) return <code className="smiles-source">{code}</code>;
    if (drawn.svg === null) return <p className="note">{`Couldn't draw the SMILES ${code}`}</p>;
    return <div className="smiles-drawing" role="img" aria-label={`Structure drawn from the SMILES ${code}`} dangerouslySetInnerHTML={markup} />;
  }

  /** One side's value, drawn as its kind. */
  export function SideValue({ value, deck, autoplay = false, allowOnlineVoices = false }: SideValueProps) {
    const box = useRef<HTMLDivElement>(null);
    const kind = classifyValue(value);
    const body = valueBody(value);
    const html = useMemo(() => (kind === 'markdown' ? renderMarkdown(value, deck.url) : ''), [kind, value, deck.url]);
    // One object per html: React re-sets innerHTML whenever this prop is a new object, which would
    // undo useStoredMedia's object URLs on every re-render.
    const markup = useMemo(() => ({ __html: html }), [html]);
    const soundUrl = kind === 'sound' ? resolveUrl(body, deck.url) : '';
    useStoredMedia(box, `${kind}:${html}:${soundUrl}`);

    useEffect(() => {
      if (!autoplay || kind !== 'sound') return;
      void box.current?.querySelector('audio')?.play().catch(() => undefined);
    }, [autoplay, kind, soundUrl]);

    return (
      <div className={`value v-${kind}`} ref={box}>
        {kind === 'tts' && <Speech text={body} lang={deck.deck.settings.tts ?? 'en'} autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} />}
        {kind === 'sound' && (soundUrl ? <audio controls preload="none" src={soundUrl} /> : <p className="note">{`Can't play ${body}: use an https address or a path beside the deck.`}</p>)}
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
  // src/render: deck values to what the page shows.
  export type { ValueKind } from './classify';
  export { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(render): 🤖 draw any side by its kind, media from the device

  SideValue draws one side: a Play button for tts: (saying why when no
  allowed voice speaks the language), an audio player for [sound:], a
  SMILES drawing, a practice-grid cell per Hanzi, or cleaned Markdown with
  formulas and code (S06). Media the store keeps is shown from the device
  through object URLs, so studying offline shows it; the HTML prop is
  memoised so a re-render keeps them. src/render is now drawn as built.

  The new test failed first: Error: Failed to resolve import "./SideValue" from "src/render/render.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 15
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/render/SideValue.tsx src/render/index.ts src/render/render.test.tsx docs/architecture.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes (Standards, Spec) in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), each item a line under `Rounds:`; at most one re-review. The security checklist on the insertion points: the two `dangerouslySetInnerHTML` take only `renderMarkdown` and `cleanSvg` output; `[sound:]` URLs go through `resolveUrl`; object URLs are revoked on unmount; secrets, permissions and logging not applicable, with why. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 16: Typed answers and pinyin tone numbers, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S06 set to "Phase 1, Task 15" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 15: SideValue: draw any side by its kind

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

***

### Task 16: Typed answers and pinyin tone numbers

**Tier:** 2 · **Scenarios:** S10

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./pinyin" from "src/study/typing.test.ts". Does the file exist?`), then `make test` (156 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/study/types.ts`, `src/study/pinyin.ts`, `src/study/typing.ts`
- Test: `src/study/typing.test.ts`

**Interfaces:**
- Consumes: Task 9: `classifyValue`.
- Produces: In `src/study/types.ts`: `StudyItem`, `StartSide`, `PracticeOptions`, `Suggestion` as `docs/architecture.md` gives them, and `type Grade = 'again' | 'hard' | 'good' | 'easy'` already in Phase 1 (Practice grades with all four; Phase 2 uses it, not a second copy). `pinyinFromNumbers(input: string): string`; `checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string }`; `typeable(value: string): boolean` (one line, Markdown or Hanzi, no media, code or formula, at most 60 characters).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S10 exactly as the spec gives it, then the conversion rules (the tone mark on a or e, the o of ou, else the last vowel; v and u: as ü after l and n; tone 5 neutral) and which sides can be typed.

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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/study/typing.test.ts`. Expected: FAIL, `Failed to resolve import "./pinyin"`. The kickoff run printed: `Error: Failed to resolve import "./pinyin" from "src/study/typing.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** Comparison ignores case, spaces, punctuation and Markdown emphasis; "close" is a tone-only difference or one edit (Levenshtein) in an answer of three or more characters. An answer is read both as typed and with tone numbers converted, and the better reading wins, so `Python3` stays `Python3`.

  Create `src/study/types.ts`:

  ```ts
  // The shapes Practice (Phase 1) and Review (Phase 2) share.

  /** One card to study: which deck, which card (by key), the side shown first, and the rest in order. */
  export interface StudyItem {
    deckId: string;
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

  /** The four grades, on keys 1 to 4. Practice uses them too: only Again changes anything. */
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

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

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 17: Practice sessions, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S10 set to "Phase 1, Task 16" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./practice" from "src/study/practice.test.ts". Does the file exist?`), then `make test` (163 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/study/practice.ts`, `src/study/index.ts`
- Test: `src/study/practice.test.ts`

**Interfaces:**
- Consumes: Task 7: `studySides`, `cardKey` (the `src/format` barrel); Task 14: `LoadedDeck`; Task 16: the study types.
- Produces: `buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[]`; `requeueAgain(queue: StudyItem[], index: number): StudyItem[]` (a copy of `queue[index]` at `index + 4`, or at the end); `decksMissingSide(decks: LoadedDeck[], side: string): LoadedDeck[]`; the `src/study` barrel. Pure: nothing here reads or writes the store.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S08 and S09 with a seeded random source, so starts and shuffles repeat exactly.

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
      settings: { deck: id, sides, key: sides[0], directions: [{ prompt: sides[0], reveal: sides.slice(1) }], ...(tags ? { tags } : {}) },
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
      expect(items[0]).toEqual({ deckId: 'hsk', key: 'hello', prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] });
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
      const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((key) => ({ deckId: 'x', key, prompt: 'A', reveal: [] }));
      expect(requeueAgain(queue, 1).map((item) => item.key)).toEqual(['a', 'b', 'c', 'd', 'e', 'b', 'f']);
    });

    it('puts an Again card at the end when fewer than three cards are left', () => {
      const queue: StudyItem[] = ['a', 'b', 'c'].map((key) => ({ deckId: 'x', key, prompt: 'A', reveal: [] }));
      expect(requeueAgain(queue, 1).map((item) => item.key)).toEqual(['a', 'b', 'c', 'b']);
    });
  });

  describe('buildPractice', () => {
    it('keeps deck order, never studies the tags side, and drops cards with no side in play', () => {
      const tagged = loaded('tagged', ['Front', 'Back', 'Tags'], [['cat', 'māo'], ['', '']], 'Tags');
      expect(buildPractice([tagged], { start: { kind: 'first' }, hidden: [], order: 'deck' }, seeded(1))).toEqual([
        { deckId: 'tagged', key: 'cat', prompt: 'Front', reveal: ['Back'] },
      ]);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/study/practice.test.ts`. Expected: FAIL, `Failed to resolve import "./practice"`. The kickoff run printed: `Error: Failed to resolve import "./practice" from "src/study/practice.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** A card offers only the sides in play that have a value; a card with none is left out.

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
   * One study item per card of the ticked decks. Each card starts from the side the options name
   * (a random one, the first, or a named side; a card without the named side starts from its first),
   * among the sides in play that have a value, and reveals the others in deck order.
   */
  export function buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[] {
    const items: StudyItem[] = [];
    for (const loaded of decks) {
      const inPlay = studySides(loaded.deck).filter((side) => !opts.hidden.includes(side));
      for (const card of loaded.deck.cards) {
        const sides = inPlay.filter((side) => card.values[side]?.trim());
        if (sides.length === 0) continue;
        let prompt = sides[0];
        if (opts.start.kind === 'random') prompt = sides[Math.floor(rand() * sides.length)];
        else if (opts.start.kind === 'side' && sides.includes(opts.start.side)) prompt = opts.start.side;
        items.push({ deckId: loaded.id, key: cardKey(loaded.deck, card), prompt, reveal: sides.filter((side) => side !== prompt) });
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(study): 🤖 build Practice sessions across decks

  buildPractice makes one study item per card of the ticked decks: it
  starts from a random, first or named side among the sides in play that
  have a value (a deck without the named side starts from its first, and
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

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 18: The app shell: routes, header, shared data, Settings and About, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S08, S09 set to "Phase 1, Task 17" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

### Task 18: The app shell: routes, header, shared data, Settings and About

**Tier:** 2 · **Scenarios:** S59 (the setting)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./router" from "src/ui/App.test.tsx". Does the file exist?`), then `make test` (167 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/router.ts`, `src/ui/AppData.tsx`, `src/ui/Header.tsx`, `src/ui/pages.tsx`, `src/ui/styles.css`, `src/ui/settings/SettingsPage.tsx`, `src/ui/about/AboutPage.tsx`
- Modify: `src/ui/App.tsx`
- Test: `src/ui/App.test.tsx` (replaces Task 1's)

**Interfaces:**
- Consumes: Task 14: `getSettings`, `saveSettings`, `listDecks`, `DEFAULT_SETTINGS`, `LoadedDeck`, `Settings`.
- Produces: `interface Route { path: string; params: URLSearchParams }`, `parseRoute(hash: string): Route` (default `/study`), `useRoute(): Route`, `href(path: string): string`, `navigate(path: string): void` in `src/ui/router.ts`; `interface Page { path: string; label: string; nav: boolean; Component: () => JSX.Element }` and `PAGES: Page[]` in `src/ui/pages.tsx` (a later page is one entry; an unknown route shows the first); `Header({ current }: { current: string })` with an empty `<div className="header-end" />` for Phase 2's sign-in; `AppDataProvider` and `useAppData(): { decks: LoadedDeck[]; settings: Settings; ready: boolean; reloadDecks(): Promise<void>; setSettings(s: Settings): Promise<void> }`; `SettingsPage` (autoplay, Allow online voices, theme; Phase 2 adds its own fields) and `AboutPage`. The theme setting sets `data-theme` on `<html>` (none for "system").

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** Routing by hash, the nav, S59's setting (off at first, saved when turned on), and the theme.

  Replace `src/ui/App.test.tsx` with:

  ```tsx
  import { act, render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { getSettings, resetDb } from '../store';
  import { App } from './App';
  import { parseRoute } from './router';

  beforeEach(async () => {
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

  describe('parseRoute', () => {
    it('reads the path and query after the #, defaulting to /study', () => {
      expect(parseRoute('')).toEqual({ path: '/study', params: new URLSearchParams() });
      const route = parseRoute('#/study?deck=learner%2Fdecks%40main%3Ahsk1.txt');
      expect(route.path).toBe('/study');
      expect(route.params.get('deck')).toBe('learner/decks@main:hsk1.txt');
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/App.test.tsx`. Expected: FAIL, `Failed to resolve import "./router"`. The kickoff run printed: `Error: Failed to resolve import "./router" from "src/ui/App.test.tsx". Does the file exist?`

- [ ] **Step 3: Write the code.** The spike's look, with system fonts only (nothing loads from another site). Settings waits for the saved settings before it shows, so a change can't be overwritten by the first read (a race the listing run found).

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
      setDecks(await listDecks());
    }, []);

    const setSettings = useCallback(async (next: Settings) => {
      setSettingsState(next);
      await saveSettings(next);
    }, []);

    useEffect(() => {
      let cancelled = false;
      void Promise.all([getSettings(), listDecks()]).then(([savedSettings, savedDecks]) => {
        if (cancelled) return;
        setSettingsState(savedSettings);
        setDecks(savedDecks);
        setReady(true);
      });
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
          Decks you have loaded, the media beside them, and your settings are kept in this browser, so studying works offline.
          Images by full address are kept once they have been shown.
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
  import type { JSX } from 'react';
  import { AboutPage } from './about/AboutPage';
  import { SettingsPage } from './settings/SettingsPage';

  export interface Page {
    path: string;
    label: string;
    nav: boolean;
    Component: () => JSX.Element;
  }

  export const PAGES: Page[] = [
    { path: '/settings', label: 'Settings', nav: true, Component: SettingsPage },
    { path: '/about', label: 'About', nav: true, Component: AboutPage },
  ];
  ```

  Replace `src/ui/App.tsx` with:

  ```tsx
  // The app's root: the shared data, the header, and the page the hash route names.
  import { AppDataProvider } from './AppData';
  import { Header } from './Header';
  import { PAGES } from './pages';
  import { useRoute } from './router';
  import './styles.css';

  export function App() {
    const route = useRoute();
    const page = PAGES.find((candidate) => candidate.path === route.path) ?? PAGES[0];
    return (
      <AppDataProvider>
        <div className="wrap">
          <Header current={page.path} />
          <main>
            <page.Component />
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
  .typed .result { font-size: 0.95rem; }
  .typed .result.good { color: var(--good); }
  .typed .result.hard { color: var(--hard); }
  .typed .result.again { color: var(--again); }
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
  .value { min-width: 0; }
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
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(ui): 🤖 add the app shell, Settings and About

  Hash routes (#/settings, #/about…), because Pages can't redirect paths;
  a header whose nav lists the pages, with a slot for Phase 2's sign-in; the
  decks and settings shared through AppDataProvider; the theme applied to
  the page. Settings saves each change on the device, "Allow online voices"
  off at first (S59); About says that only requests to GitHub leave the
  device, unless online voices are allowed. The spike's index-card look.

  The new test failed first: Error: Failed to resolve import "./router" from "src/ui/App.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 18
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/router.ts src/ui/AppData.tsx src/ui/Header.tsx src/ui/pages.tsx src/ui/App.tsx src/ui/App.test.tsx src/ui/styles.css src/ui/settings/SettingsPage.tsx src/ui/about/AboutPage.tsx
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 19: Study: Practice with reveal, grades and typing, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S59 set to "Phase 1, Task 18" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 18: The app shell: routes, header, shared data, Settings and About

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

***

### Task 19: Study: Practice with reveal, grades and typing

**Tier:** 2 · **Scenarios:** S08, S09, S10

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./usePractice" from "src/ui/study/usePractice.test.ts". Does the file exist?`), then `make test` (175 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/study/usePractice.ts`, `src/ui/study/CardView.tsx`, `src/ui/study/PracticeSettings.tsx`, `src/ui/study/StudyPage.tsx`
- Modify: `src/ui/pages.tsx` (Study first)
- Test: `src/ui/study/usePractice.test.ts`, `src/ui/study/StudyPage.test.tsx`

**Interfaces:**
- Consumes: Task 15: `SideValue`; Tasks 16–17: `buildPractice`, `requeueAgain`, `decksMissingSide`, `checkTyped`, `typeable`, `Grade`; Task 18: `useAppData`, `useRoute`, `href`.
- Produces: `interface PracticeState { queue; index; revealed; cards; firstTry; agains; againIds }`, `startPractice(decks, opts, rand): PracticeState`, `revealSides(state, all: boolean): PracticeState`, `answerItem(state, grade: Grade): PracticeState`, `usePractice(decks, opts, rand?)` in `src/ui/study/usePractice.ts` (memory only: Phase 2's S26 tests that Practice writes nothing here); `CardView(props: CardViewProps)` with `{ item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, again, onReveal(all: boolean), onGrade(grade: Grade, typed?: Record<string, string>) }`; `interface StudyChoices extends PracticeOptions { deckIds: string[]; reveal: 'one' | 'all'; typed: string[] }`, `unionSides(decks): string[]`, `PracticeSettings`; `StudyPage` at `#/study` (`#/study?deck=<id>` ticks only that deck). Labels other phases' tests use: deck checkboxes named by the deck name first; "Start each card from"; "Show next", "Show all"; "Again", "Hard", "Good", "Easy" on keys 1–4; "Type <Side>" checkboxes, a "Type the <Side>" field and "Check".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** The session logic without React, then the page through `App`: S08 with its note, S09's one-side reveal and an Again on key 1, S10 typed through the page with the suggestion marked and another grade chosen.

  Create `src/ui/study/usePractice.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import type { StudyItem } from '../../study';
  import { answerItem, revealSides, type PracticeState } from './usePractice';

  const item = (key: string): StudyItem => ({ deckId: 'hsk', key, prompt: 'Hanzi', reveal: ['English', 'Pinyin'] });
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
      expect(state).toMatchObject({ index: 1, revealed: 0, agains: 1, againIds: ['hsk␟a'] });
      for (const grade of ['good', 'hard', 'easy'] as const) state = answerItem(state, grade);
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

    it('S10: typing cha2 for the Pinyin shows chá and suggests Good; any grade still counts', async () => {
      await openStudy();
      await userEvent.click(screen.getByRole('checkbox', { name: 'Type Pinyin' }));
      await userEvent.type(screen.getByLabelText('Type the Pinyin'), 'cha2');
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      expect(screen.getByText('Right: you typed chá')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Good/ }).className).toContain('suggested');
      await userEvent.click(screen.getByRole('button', { name: /Again/ }));
      expect(screen.getByText('0 first try · 1 again')).toBeTruthy();
    });

    it("opens with only the deck the address names, as the Guide's Study this does", async () => {
      window.location.hash = '#/study?deck=rx';
      render(<App />);
      await screen.findByText('Study settings');
      await waitFor(() => expect((screen.getByRole('checkbox', { name: /HSK 1/ }) as HTMLInputElement).checked).toBe(false));
      expect((screen.getByRole('checkbox', { name: /Named reactions/ }) as HTMLInputElement).checked).toBe(true);
    });

    it('says there is nothing to study when no deck is ticked', async () => {
      await openStudy();
      await userEvent.click(screen.getByRole('checkbox', { name: /HSK 1/ }));
      await userEvent.click(screen.getByRole('checkbox', { name: /Named reactions/ }));
      expect(screen.getByRole('heading', { name: 'No cards to study' })).toBeTruthy();
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS="src/ui/study/usePractice.test.ts src/ui/study/StudyPage.test.tsx"`. Expected: FAIL, `Failed to resolve import "./usePractice"`, and StudyPage.test.tsx can't find "Study settings". The kickoff run printed: `Error: Failed to resolve import "./usePractice" from "src/ui/study/usePractice.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** A change to any study setting starts a new session: the session is keyed by the settings, so React remounts it (no effect resets state). Autoplay waits for the first tap or key, as browsers require.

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
    /** `${deckId}␟${key}` of every card that got an Again. */
    againIds: string[];
  }

  const itemId = (item: StudyItem) => `${item.deckId}␟${item.key}`;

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
    onReveal(all: boolean): void;
    onGrade(grade: Grade, typed?: Record<string, string>): void;
  }

  const GRADES: { grade: Grade; label: string }[] = [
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

  export function CardView({ item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, again, onReveal, onGrade }: CardViewProps) {
    const [typed, setTyped] = useState<Record<string, string>>({});
    const [checked, setChecked] = useState<Record<string, { suggestion: Suggestion; shown: string }> | null>(null);
    const waitingForTyping = typedSides.length > 0 && checked === null;
    const shownSides = waitingForTyping ? [] : item.reveal.slice(0, revealed);
    const left = item.reveal.length - shownSides.length;
    const suggestion = checked
      ? Object.values(checked).reduce<Suggestion>((lowest, result) => (RANK[result.suggestion] < RANK[lowest] ? result.suggestion : lowest), 'good')
      : null;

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
        <div className="grades" role="group" aria-label="Grade this card">
          {GRADES.map(({ grade, label }, index) => (
            <button
              key={grade}
              type="button"
              className={`btn ${grade}${suggestion === grade ? ' suggested' : ''}`}
              aria-describedby={suggestion === grade ? 'suggested-grade' : undefined}
              onClick={() => onGrade(grade, checked ? Object.fromEntries(Object.entries(checked).map(([side, result]) => [side, result.shown])) : undefined)}
            >
              {label}
              <kbd>{index + 1}</kbd>
            </button>
          ))}
        </div>
        {suggestion && (
          <p className="note" id="suggested-grade">{`Suggested: ${GRADES.find((g) => g.grade === suggestion)?.label}. Any grade is yours to choose.`}</p>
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
  import { CardView } from './CardView';
  import { PracticeSettings, type StudyChoices } from './PracticeSettings';
  import { usePractice } from './usePractice';

  const KEYS: Record<string, Grade> = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };

  function PracticeSession({ decks, choices, autoplay, allowOnlineVoices }: { decks: LoadedDeck[]; choices: StudyChoices; autoplay: boolean; allowOnlineVoices: boolean }) {
    const { state, item, reveal, answer, restart } = usePractice(decks, choices);
    const [interacted, setInteracted] = useState(false);
    const deck = item && decks.find((loaded) => loaded.id === item.deckId);
    const card = deck?.deck.cards.find((candidate) => candidate.values[deck.deck.settings.key] === item?.key);
    const typedSides = item && card ? item.reveal.filter((side) => choices.typed.includes(side) && typeable(card.values[side] ?? '')) : [];

    const doReveal = (all: boolean) => {
      setInteracted(true);
      reveal(all || choices.reveal === 'all');
    };
    const doAnswer = (grade: Grade) => {
      setInteracted(true);
      answer(grade);
    };

    // Keys: Space or Enter shows the next side; 1 to 4 grade. Not while typing in a field.
    useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest('input, select, textarea, summary') || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === ' ' || event.key === 'Enter') {
          if (target?.closest('button, a')) return;
          event.preventDefault();
          if (typedSides.length === 0) doReveal(false);
        } else if (KEYS[event.key]) {
          doAnswer(KEYS[event.key]);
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
            again={state.againIds.includes(`${item.deckId}␟${item.key}`)}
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

  export function StudyPage() {
    const { decks, settings, ready } = useAppData();
    const { params } = useRoute();
    const only = params.get('deck');
    const [choices, setChoices] = useState<Omit<StudyChoices, 'deckIds'> & { deckIds: string[] | null }>({
      deckIds: null,
      start: { kind: 'random' },
      hidden: [],
      order: 'shuffle',
      reveal: 'one',
      typed: [],
    });
    const [round, setRound] = useState(0);
    // Until a deck is ticked or unticked: the deck the address names (Guide's "Study this"), or all.
    const deckIds = choices.deckIds ?? (only ? [only] : decks.map((loaded) => loaded.id));
    const full: StudyChoices = { ...choices, deckIds };
    const ticked = decks.filter((loaded) => deckIds.includes(loaded.id));

    if (!ready) return <p className="note">Loading decks…</p>;
    const sessionKey = JSON.stringify([full, round, ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`)]);
    return (
      <section className="study">
        <h2 className="visually-hidden">Practice</h2>
        <PracticeSettings decks={decks} choices={full} onChange={(next) => setChoices(next)} onRestart={() => setRound(round + 1)} />
        <PracticeSession key={sessionKey} decks={ticked} choices={full} autoplay={settings.autoplay} allowOnlineVoices={settings.allowOnlineVoices} />
      </section>
    );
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(ui): 🤖 study in Practice: reveal, grade and type

  The Study page is the spike's free mode: tick decks, start each card from
  a random, first or named side (with a note naming the decks that lack it;
  S08), leave sides out, shuffle or keep deck order, reveal one side or all
  per tap, and grade Again, Hard, Good or Easy on keys 1 to 4; an Again
  comes back three cards later (S09). Short text sides can be typed, with
  tone numbers converted and a suggested grade the learner can overrule
  (S10). Practice keeps everything in memory.

  The new test failed first: Error: Failed to resolve import "./usePractice" from "src/ui/study/usePractice.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 19
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/study/usePractice.ts src/ui/study/CardView.tsx src/ui/study/PracticeSettings.tsx src/ui/study/StudyPage.tsx src/ui/pages.tsx src/ui/study/usePractice.test.ts src/ui/study/StudyPage.test.tsx
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 20: Recipe decks: HSK 1 words and named reactions, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S08, S09, S10 set to "Phase 1, Task 19" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 19: Study: Practice with reveal, grades and typing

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

### Task 20: Recipe decks: HSK 1 words and named reactions

**Tier:** 2 · **Scenarios:** S14 (decks), S06 (in real decks)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'`), then `make test` (180 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer. The facts were checked apart from the tests: RDKit (`uv run --with rdkit`) parsed every SMILES and balanced the atoms of the six reactions that show all their products.

**Files:**
- Create: `decks/chinese/hsk1-first-words.txt`, `decks/chemistry/named-reactions.md`, `decks/README.md`
- Test: `src/recipes.test.ts`

**Interfaces:**
- Consumes: Task 7: `parseDeck`, `studySides`; Task 9: `classifyValue`, `valueBody`; Task 12: `drawSmiles`.
- Produces: two of the four recipe decks the Guide offers (Task 24) and the Library bundles (Task 22): **HSK 1 · first words**, 28 words keyed on Hanzi, spoken in `zh-CN`, three directions (Hanzi, English, Audio prompts); **Named reactions**, 8 reactions with conditions, numbered steps, a `smiles:` reaction and tags, two directions (Name, Reaction prompts). `decks/README.md` describes the folder and is not a deck (the Library shows it skipped).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** What code can check: each deck parses with no warning; every Hanzi is drawn on the grid and spoken, every pinyin is tone-marked letters only, every example sentence holds its word; every reaction draws.

  Create `src/recipes.test.ts`:

  ```ts
  // The four recipe decks in decks/: each parses as the Guide says, and its content is checked as far
  // as code can check it (pinyin spelling, SMILES that draw, formulas that KaTeX renders).
  import { readFileSync } from 'node:fs';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck, studySides, type Deck } from './format';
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

    it('is a table deck of 28 words keyed on Hanzi, spoken in zh-CN, with three directions', () => {
      expect(hsk.format).toBe('table');
      expect(hsk.settings).toMatchObject({ deck: 'HSK 1 · first words', key: 'Hanzi', tts: 'zh-CN' });
      expect(hsk.settings.directions.map((direction) => direction.prompt)).toEqual(['Hanzi', 'English', 'Audio']);
      expect(hsk.cards).toHaveLength(28);
    });

    it('draws every Hanzi on the grid, speaks it, and spells the pinyin with tone marks only', () => {
      for (const card of hsk.cards) {
        expect(classifyValue(card.values.Hanzi)).toBe('hanzi');
        expect(card.values.Audio).toBe(`tts:${card.values.Hanzi}`);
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

  describe('decks/README.md', () => {
    it('is not a deck, so the Library lists it as skipped', () => {
      expect(parseDeck(readFileSync('decks/README.md', 'utf8'), 'decks/README.md')).toMatchObject({ ok: false });
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/recipes.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'`. The kickoff run printed: `Error: ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'`

- [ ] **Step 3: Write the code.** The facts were checked when the plan was written. **HSK 1:** the HSK 1 list's standard pinyin, tone marks only, neutral tones unmarked (xièxie, xuésheng, péngyou, míngzi, māma), and 不客气 as bú kèqi (不 before a fourth tone); each example sentence uses the word and stays at HSK 1–2. **Reactions:** each SMILES was parsed with RDKit; Fischer, Diels–Alder, SN2, Wittig, aldol and Friedel–Crafts are atom-balanced, Grignard shows the alcohol after workup (Mg salts left out), and hydroboration–oxidation puts its reagents over the arrow (`CC=C>B.OO>CCCO`: BH₃, then H₂O₂). Keep the files exactly as given: the steps are the textbook mechanisms (Fischer's protonate–add–transfer–eliminate–deprotonate; Grignard addition then workup; Diels–Alder concerted [4+2], s-cis, stereochemistry kept; SN2 backside attack with inversion; hydroboration syn, anti-Markovnikov, retention on oxidation; Wittig via the oxaphosphetane; aldol via the enolate; Friedel–Crafts via the acylium ion, one acylation).

  Create `decks/chinese/hsk1-first-words.txt`:

  ```text
  #separator:Pipe
  #html:false
  #deck:HSK 1 · first words
  #columns:English|Hanzi|Pinyin|Audio|Example
  #key:Hanzi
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
  always in the Library and study offline from the first visit. This README isn't a deck: the
  Library lists it as skipped, with the reason.

  | Deck | Format | Shows |
  |---|---|---|
  | [`chinese/hsk1-first-words.txt`](chinese/hsk1-first-words.txt) | table | Hanzi on a 田字格 grid, tone-marked pinyin, `tts:` audio, three directions |
  | [`chemistry/named-reactions.md`](chemistry/named-reactions.md) | blocks | multi-line steps, SMILES reaction diagrams, tags |
  | [`data-science/wrangling-rosetta.md`](data-science/wrangling-rosetta.md) | blocks | the same task in pandas, dplyr and SQL, as highlighted code |
  | [`data-science/ml-concepts.md`](data-science/ml-concepts.md) | blocks | formulas drawn by KaTeX |

  The Rosetta works on the palmerpenguins data: `penguins` (species, island, bill_length_mm,
  body_mass_g, sex, year), and for the join, `islands` (island, area_km2). Each card's three answers
  give the same rows and columns, missing values included.

  How to write decks: [`docs/deck-format.md`](../docs/deck-format.md).
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(decks): 🤖 add the HSK 1 and named reactions recipe decks

  Two of the Guide's four recipes. HSK 1 · first words is a table deck of
  28 words with English, Hanzi, tone-marked pinyin, a tts: side and an
  example sentence, keyed on Hanzi and studied in three directions. Named
  reactions is a block deck of eight reactions with conditions, numbered
  mechanism steps, a SMILES reaction diagram and tags. decks/README.md
  describes the folder; it isn't a deck, so the Library lists it skipped.

  The new test failed first: Error: ENOENT: no such file or directory, open 'decks/chinese/hsk1-first-words.txt'

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 20
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- decks/chinese/hsk1-first-words.txt decks/chemistry/named-reactions.md decks/README.md src/recipes.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. The Spec axis checks the facts, not only the format: each pinyin against the HSK 1 list, each SMILES against its named reaction (RDKit: `uv run --with rdkit` can parse and balance them), each mechanism step against a standard organic chemistry text. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 21: Recipe decks: the data wrangling Rosetta and ML concepts, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S14, S06 set to "Phase 1, Task 20" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 20: Recipe decks: HSK 1 words and named reactions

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

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'`), then `make test` (182 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer. The Rosetta was checked apart from the tests: each of the nine tasks ran in pandas, dplyr 1.2.1 and SQLite 3.54 on a ten-row `penguins` sample with missing values, and all three outputs were identical.

**Files:**
- Create: `decks/data-science/wrangling-rosetta.md`, `decks/data-science/ml-concepts.md`
- Modify: `src/recipes.test.ts`

**Interfaces:**
- Consumes: Task 7: `parseDeck`; KaTeX from Task 10.
- Produces: **Data wrangling Rosetta**: 9 tasks on the palmerpenguins `penguins` table (and `islands` for the join), each in pandas, dplyr and SQL as highlighted code, four directions (any language can be the prompt); **Machine learning concepts**: 14 formulas as `$$…$$` with what each means, two directions.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** Each card has all three languages as fenced code in the right language; every ML formula, display and inline, renders with KaTeX's `throwOnError: true`.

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
  describe('decks/README.md'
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

  describe('decks/README.md'
  ````

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/recipes.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'`. The kickoff run printed: `Error: ENOENT: no such file or directory, open 'decks/data-science/wrangling-rosetta.md'`

- [ ] **Step 3: Write the code.** **The Rosetta was run, not only read:** each task's pandas (2.x), dplyr (1.2.1) and SQLite (3.54) code was run on a ten-row `penguins` sample with missing values, and the three outputs compared after formatting numbers alike: all nine give the same rows and columns. Two details make them agree: `ORDER BY body_mass_g DESC NULLS LAST` (pandas and dplyr put missing values last; PostgreSQL would put NULLs first without it), and `/ 1000.0` (SQL integer division). **The ML formulas** are the standard ones (sigmoid and its derivative, softmax, ReLU, MSE, binary cross-entropy, the gradient step, OLS's normal equation, ridge, Bayes, precision and recall, F1, entropy in bits, the z-score, cosine similarity).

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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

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

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. The Spec axis reruns the Rosetta check if it doubts a card: the three versions of each task must give the same rows and columns on data with missing values. The plan writer's check scripts are described in the task's run line. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 22: Refresh a repo into the device, and bundle this repo's decks, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S14, S06 set to "Phase 1, Task 21" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

***

### Task 22: Refresh a repo into the device, and bundle this repo's decks

**Tier:** 2 · **Scenarios:** S11, S12 (media kept)

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./builtin" from "src/ui/library/refresh.test.ts". Does the file exist?`), then `make test` (190 tests), `make test-utc`, `make lint` and `make e2e` (4 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/library/location.ts`, `src/ui/library/refresh.ts`, `src/ui/library/builtin.ts`, `src/ui/library/messages.ts`
- Test: `src/ui/library/refresh.test.ts`

**Interfaces:**
- Consumes: Task 7: `parseDeck`, `formatOf`; Task 9: `mediaRefs`, `resolveUrl`; Task 13: `defaultBranch`, `listFiles`, `readText`, `readBytes`, `APP_REPO`, `RateLimitError`, `NotFoundError`; Task 14: the store; Tasks 20–21: the decks.
- Produces: `deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }>` (id `${owner}/${repo}@${branch}:${path}`, url `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`, each segment encoded; Phase 5's editor uses it so its ids match), `repoPrefix(ref, branch): string`, `inFolder(ref, path): boolean`; `interface SkippedFile { path: string; reason: string }`, `interface RefreshReport { decks: LoadedDeck[]; skipped: SkippedFile[]; fetched: number; media: number }`, `isDeckCandidate(path: string): boolean` (a deck extension, not `*.reviews.tsv`), `mediaType(path: string): string`, `repoPathOf(url: string, deckPath: string): string`, `refreshRepo(ref: RepoRef): Promise<RefreshReport>`, `forgetRepo(ref: RepoRef): Promise<void>`; `builtinDecks(): { decks: LoadedDeck[]; skipped: SkippedFile[] }`, `builtinFile(path: string): string | undefined`, `builtinId(path: string): string`, `isBuiltin(deck: LoadedDeck): boolean`, `syncBuiltinDecks(): Promise<void>`; `errorMessage(error: unknown): string` (a sentence for RateLimitError, NotFoundError and a network TypeError, else `error.message`).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S11 against a fake GitHub: decks in the folder read, other files skipped with the reason, review logs and files outside the folder ignored, relative media kept on the device (S12). Then: only what changed is fetched; a deleted deck is dropped; GitHub unreachable mid-refresh leaves the decks on the device and says so in a sentence (Review Focus 3).

  Create `src/ui/library/refresh.test.ts`:

  ```ts
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { RateLimitError } from '../../github';
  import { getMedia, listDecks, resetDb } from '../../store';
  import { builtinDecks, syncBuiltinDecks } from './builtin';
  import { deckLocation } from './location';
  import { errorMessage } from './messages';
  import { forgetRepo, isDeckCandidate, refreshRepo, repoPathOf } from './refresh';

  const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

  /** A public repo on a fake api.github.com: path → [sha, content]. */
  function fakeRepo(owner: string, repo: string, files: Record<string, [string, string]>) {
    const fetch = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      const root = `/repos/${owner}/${repo}`;
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (url.pathname === root) return json({ default_branch: 'main' });
      if (url.pathname === `${root}/git/trees/main`) {
        return json({ tree: Object.entries(files).map(([path, [sha, text]]) => ({ path, type: 'blob', sha, size: text.length })) });
      }
      const path = decodeURIComponent(url.pathname.slice(`${root}/contents/`.length));
      if (files[path]) return json({ type: 'file', sha: files[path][0], encoding: 'base64', content: base64(files[path][1]) });
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  const CHAPTER = '#deck:Chapter 1\n#columns:English|Hanzi|Picture\n#key:Hanzi\ncat|猫|![a cat](media/cat.svg)\ndog|狗|![a dog](https://example.org/dog.png)\n';

  beforeEach(async () => {
    await resetDb();
  });

  describe('refreshRepo', () => {
    it('S11: reads the decks in the folder, skips other files with the reason, and keeps relative media', async () => {
      fakeRepo('learner', 'chinese', {
        'hsk1/chapter-1.txt': ['s1', CHAPTER],
        'hsk1/README.md': ['s2', '# HSK 1\n\nNotes.\n'],
        'hsk1/media/cat.svg': ['s3', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
        'hsk1/chapter-1.reviews.tsv': ['s4', 'time\tkey\n'],
        'other/deck.txt': ['s5', '#columns:A|B\nx|y\n'],
      });
      const report = await refreshRepo({ owner: 'learner', repo: 'chinese', folder: 'hsk1' });
      expect(report.decks.map((loaded) => [loaded.id, loaded.deck.settings.deck])).toEqual([['learner/chinese@main:hsk1/chapter-1.txt', 'Chapter 1']]);
      expect(report.skipped).toEqual([{ path: 'hsk1/README.md', reason: 'No front matter: a block deck starts with a line of ---, its settings, then another ---.' }]);
      expect(report.media).toBe(1);
      const media = await getMedia('https://raw.githubusercontent.com/learner/chinese/main/hsk1/media/cat.svg');
      expect(media?.type).toBe('image/svg+xml');
      expect(await media?.text()).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
      expect((await listDecks()).map((loaded) => loaded.url)).toEqual(['https://raw.githubusercontent.com/learner/chinese/main/hsk1/chapter-1.txt']);
    });

    it('fetches only what changed, and drops a deck deleted from the repo', async () => {
      const files: Record<string, [string, string]> = { 'a.txt': ['s1', '#columns:A|B\nx|y\n'], 'b.txt': ['s2', '#columns:A|B\nz|w\n'] };
      const fetch = fakeRepo('learner', 'small', files);
      expect((await refreshRepo({ owner: 'learner', repo: 'small' })).fetched).toBe(2);
      const before = fetch.mock.calls.length;
      expect((await refreshRepo({ owner: 'learner', repo: 'small' })).fetched).toBe(0);
      expect(fetch.mock.calls.length - before).toBe(1); // the tree only: the default branch is remembered
      delete files['b.txt'];
      await refreshRepo({ owner: 'learner', repo: 'small' });
      expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
      await forgetRepo({ owner: 'learner', repo: 'small' });
      expect(await listDecks()).toEqual([]);
    });
  });

  describe('refreshRepo without a network', () => {
    it('fails with the fetch error and leaves the decks already on the device alone', async () => {
      fakeRepo('learner', 'kept', { 'a.txt': ['s1', '#columns:A|B\nx|y\n'] });
      await refreshRepo({ owner: 'learner', repo: 'kept' });
      vi.stubGlobal('fetch', vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }));
      const error = await refreshRepo({ owner: 'learner', repo: 'kept', branch: 'main' }).catch((e: unknown) => e);
      expect(errorMessage(error)).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
      expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    });
  });

  describe('helpers', () => {
    it('finds deck candidates and the repo path of relative media', () => {
      expect(['a.txt', 'b.md', 'c.csv', 'd.tsv', 'd.reviews.tsv', 'e.png', 'README'].filter(isDeckCandidate)).toEqual(['a.txt', 'b.md', 'c.csv', 'd.tsv']);
      expect(repoPathOf('media/cat 1.png', 'hsk1/a b.txt')).toBe('hsk1/media/cat 1.png');
      expect(repoPathOf('../shared/bell.mp3', 'hsk1/a.txt')).toBe('shared/bell.mp3');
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
      expect(errorMessage(new Error('GitHub answered 500 for /x.'))).toBe('GitHub answered 500 for /x.');
    });
  });

  describe('the built-in decks', () => {
    it("are this repo's decks/ folder, keyed to the app's repo and served beside the app", () => {
      const { decks, skipped } = builtinDecks();
      expect(decks.map((loaded) => loaded.deck.settings.deck).sort()).toEqual(['Data wrangling Rosetta', 'HSK 1 · first words', 'Machine learning concepts', 'Named reactions']);
      expect(skipped.map((file) => file.path)).toEqual(['decks/README.md']);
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/library/refresh.test.ts`. Expected: FAIL, `Failed to resolve import "./builtin"`. The kickoff run printed: `Error: Failed to resolve import "./builtin" from "src/ui/library/refresh.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The bundled decks come from `import.meta.glob('/decks/**/*.{txt,tsv,csv,md}', { query: '?raw', import: 'default', eager: true })`: part of the app's JavaScript, so they study offline from the first visit and cost no GitHub requests. A repo deck's relative media are read through the API (`readBytes`) and kept in IndexedDB under their resolved URL; a full https address is left to the browser (and the service worker's image cache, Task 25).

  Create `src/ui/library/location.ts`:

  ```ts
  // Where a repo deck lives: its id in the store and the URL its relative media resolve against.
  // The Library and the editor both use this, so a deck has one id however it was opened.
  import { defaultBranch, type RepoRef } from '../../github';

  const encodeSegments = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

  export async function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }> {
    const branch = ref.branch ?? (await defaultBranch(ref));
    return {
      id: `${ref.owner}/${ref.repo}@${branch}:${path}`,
      url: `https://raw.githubusercontent.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/${encodeSegments(branch)}/${encodeSegments(path)}`,
      branch,
    };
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
  // Refresh: reads a repo's deck files and the media beside them into the store, fetching only
  // files whose git SHA changed since last time ("Refresh fetches what changed").
  import { formatOf, parseDeck } from '../../format';
  import { defaultBranch, listFiles, readBytes, readText, type RepoRef } from '../../github';
  import { mediaRefs, resolveUrl } from '../../render/classify';
  import { hasMedia, listDecks, putDeck, putMedia, removeDeck, type LoadedDeck } from '../../store';
  import { deckLocation, inFolder, repoPrefix } from './location';

  export interface SkippedFile {
    path: string;
    reason: string;
  }

  export interface RefreshReport {
    decks: LoadedDeck[];
    skipped: SkippedFile[];
    /** Deck files read again because their SHA changed (or were new). */
    fetched: number;
    /** Media files read into the store. */
    media: number;
  }

  /** A file the Library tries to read as a deck: a deck extension, and not a review log. */
  export function isDeckCandidate(path: string): boolean {
    return formatOf(path) !== null && !path.endsWith('.reviews.tsv');
  }

  const MEDIA_TYPES: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav',
  };

  export function mediaType(path: string): string {
    return MEDIA_TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
  }

  /** A relative media URL as a path in the repo: "media/cat.png" beside "hsk1/a.txt" → "hsk1/media/cat.png". */
  export function repoPathOf(url: string, deckPath: string): string {
    return decodeURIComponent(new URL(url, `https://repo.invalid/${deckPath}`).pathname.slice(1));
  }

  const isAbsolute = (url: string) => /^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('//');

  /** Reads the repo's decks (and their relative media) into the store; drops decks that are gone. */
  export async function refreshRepo(ref: RepoRef): Promise<RefreshReport> {
    const branch = ref.branch ?? (await defaultBranch(ref));
    const pinned: RepoRef = { ...ref, branch };
    const files = await listFiles(pinned);
    const shas = new Map(files.map((file) => [file.path, file.sha]));
    const prefix = repoPrefix(ref, branch);
    const stored = new Map(
      (await listDecks()).filter((loaded) => loaded.id.startsWith(prefix) && inFolder(ref, loaded.path)).map((loaded) => [loaded.path, loaded]),
    );
    const report: RefreshReport = { decks: [], skipped: [], fetched: 0, media: 0 };

    for (const file of files.filter((candidate) => isDeckCandidate(candidate.path))) {
      let loaded = stored.get(file.path);
      stored.delete(file.path);
      if (!loaded || loaded.sha !== file.sha) {
        const { text, sha } = await readText(pinned, file.path);
        report.fetched += 1;
        const result = parseDeck(text, file.path);
        if (!result.ok) {
          report.skipped.push({ path: file.path, reason: result.errors[0].message });
          if (loaded) await removeDeck(loaded.id);
          continue;
        }
        const { id, url } = await deckLocation(pinned, file.path);
        loaded = { id, repo: pinned, path: file.path, url, sha, deck: result.deck, fetchedAt: new Date().toISOString() };
        await putDeck(loaded);
      }
      report.decks.push(loaded);

      const refs = new Set(loaded.deck.cards.flatMap((card) => Object.values(card.values).flatMap(mediaRefs)));
      for (const raw of refs) {
        if (isAbsolute(raw)) continue; // a full address: the browser loads it (and caches images)
        const url = resolveUrl(raw, loaded.url);
        const path = repoPathOf(raw, file.path);
        if (!url || !shas.has(path) || (await hasMedia(url))) continue;
        const { bytes } = await readBytes(pinned, path);
        await putMedia(url, new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mediaType(path) }));
        report.media += 1;
      }
    }
    // Decks deleted from the repo since the last refresh.
    for (const gone of stored.values()) await removeDeck(gone.id);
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
    if (error instanceof Error) return error.message;
    return 'Something went wrong reading GitHub.';
  }
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(library): 🤖 refresh deck repos into the device, and bundle decks/

  refreshRepo lists a repo folder's files in one request, reads only the
  deck files whose SHA changed, keeps the decks that parse and skips the rest
  with the reason (S11), drops decks deleted from the repo, and keeps each
  deck's relative images and sounds in IndexedDB for offline study (S12).
  deckLocation gives a repo deck one id and URL wherever it's opened. This
  repo's decks/ folder is bundled into the app and synced into the store.
  errorMessage turns GitHub's failures into sentences.

  The new test failed first: Error: Failed to resolve import "./builtin" from "src/ui/library/refresh.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 22
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/library/location.ts src/ui/library/refresh.ts src/ui/library/builtin.ts src/ui/library/messages.ts src/ui/library/refresh.test.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 23: The Library page, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S11, S12 set to "Phase 1, Task 22" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 22: Refresh a repo into the device, and bundle this repo's decks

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

***

### Task 23: The Library page

**Tier:** 2 · **Scenarios:** S11

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./LibraryPage" from "src/ui/library/LibraryPage.test.tsx". Does the file exist?`), then `make test` (192 tests), `make test-utc`, `make lint` and `make e2e` (6 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/library/LibraryPage.tsx`, `e2e/fake-github.ts`
- Modify: `src/ui/pages.tsx` (Library), `src/main.tsx` (sync the bundled decks first)
- Test: `src/ui/library/LibraryPage.test.tsx`, `e2e/library.spec.ts`

**Interfaces:**
- Consumes: Task 22: `refreshRepo`, `forgetRepo`, `builtinDecks`, `isBuiltin`, `syncBuiltinDecks`, `inFolder`, `errorMessage`; Task 14: `listRepos`, `saveRepos`; Task 18: `useAppData`, `href`.
- Produces: `parseRepoInput(text: string)` (owner/repo, or a github.com address with `/tree/<branch>/<folder>`); `LibraryPage` at `#/library`: an add form ("Repo" with placeholder owner/repo, "Branch", "Folder", "Add"), this repo's decks first, then each repo as an `article` named `<owner>/<repo>[ @ branch][ · folder/] decks` with "Refresh" and "Remove", its decks as links to `#/study?deck=<id>`, its skipped files with reasons, and a refresh error as a `role="alert"` sentence. `e2e/fake-github.ts`: `interface FakeFile { path: string; text?: string; bytes?: Buffer }`, `interface FakeRepo { owner: string; repo: string; branch: string; files: FakeFile[] }`, `blobSha(bytes: Buffer): string`, `fakeGitHub(page: Page, repos: FakeRepo[]): Promise<{ requests: string[] }>` (answers the repo, trees, contents and blobs calls with the CORS headers api.github.com sends, and preflights; Phase 2 extends it).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** The repo field's parser, then S11 in the browser against the fake GitHub, with the service worker off so routing sees every request: decks listed, a README skipped with the reason, nothing outside the folder, still listed after a reload with no new request, and no host contacted but the site and api.github.com.

  Create `src/ui/library/LibraryPage.test.tsx`:

  ```tsx
  import { describe, expect, it } from 'vitest';
  import { parseRepoInput } from './LibraryPage';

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

    it('refuses anything that is not a repo', () => {
      for (const text of ['', 'chinese-decks', 'learner/', '../etc/passwd', 'https://example.org/a/b', 'a/b/c']) {
        expect(parseRepoInput(text)).toBeNull();
      }
    });
  });
  ```

  Create `e2e/fake-github.ts`:

  ```ts
  // A fake api.github.com for the browser tests: public repos answered from memory, through
  // Playwright's routing, with the CORS headers the real API sends. Read-only in Phase 1.
  import { createHash } from 'node:crypto';
  import type { Page, Route } from '@playwright/test';

  export interface FakeFile {
    path: string;
    text?: string;
    bytes?: Buffer;
  }

  export interface FakeRepo {
    owner: string;
    repo: string;
    branch: string;
    files: FakeFile[];
  }

  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'ETag, Link, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Used, X-RateLimit-Resource',
  };

  const bytesOf = (file: FakeFile): Buffer => file.bytes ?? Buffer.from(file.text ?? '', 'utf8');

  /** The git blob SHA-1 of a file's bytes, as GitHub reports it. */
  export function blobSha(bytes: Buffer): string {
    return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  }

  /** Answers GitHub API requests for these repos; everything else is a 404. Returns the request log. */
  export async function fakeGitHub(page: Page, repos: FakeRepo[]): Promise<{ requests: string[] }> {
    const requests: string[] = [];
    const reply = (route: Route, status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { ...CORS, 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '59' },
        body: JSON.stringify(body),
      });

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
      const url = new URL(request.url());
      requests.push(url.pathname + url.search);
      for (const repo of repos) {
        const root = `/repos/${repo.owner}/${repo.repo}`;
        if (url.pathname === root) return reply(route, 200, { full_name: `${repo.owner}/${repo.repo}`, default_branch: repo.branch, private: false });
        if (url.pathname === `${root}/git/trees/${repo.branch}`) {
          const tree = repo.files.map((file) => ({ path: file.path, mode: '100644', type: 'blob', sha: blobSha(bytesOf(file)), size: bytesOf(file).length }));
          return reply(route, 200, { sha: 'tree', truncated: false, tree });
        }
        if (url.pathname.startsWith(`${root}/contents/`)) {
          const path = decodeURIComponent(url.pathname.slice(`${root}/contents/`.length));
          const file = repo.files.find((candidate) => candidate.path === path);
          if (file) {
            const bytes = bytesOf(file);
            return reply(route, 200, { type: 'file', path, sha: blobSha(bytes), size: bytes.length, encoding: 'base64', content: bytes.toString('base64') });
          }
        }
        if (url.pathname.startsWith(`${root}/git/blobs/`)) {
          const sha = url.pathname.slice(`${root}/git/blobs/`.length);
          const file = repo.files.find((candidate) => blobSha(bytesOf(candidate)) === sha);
          if (file) return reply(route, 200, { sha, encoding: 'base64', content: bytesOf(file).toString('base64'), size: bytesOf(file).length });
        }
      }
      return reply(route, 404, { message: 'Not Found' });
    });
    return { requests };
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

  test('S11: a public repo with a folder: its decks listed, other files skipped, decks/ always there', async ({ page }) => {
    const github = await fakeGitHub(page, [
      {
        owner: 'learner',
        repo: 'chinese-decks',
        branch: 'main',
        files: [
          { path: 'hsk1/chapter-1.txt', text: CHAPTER },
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/library/LibraryPage.test.tsx`. Expected: FAIL, `Failed to resolve import "./LibraryPage"`; `make e2e ARGS=e2e/library.spec.ts` fails too, finding no "chendaniely/flashcards · decks/" heading. The kickoff run printed: `Error: Failed to resolve import "./LibraryPage" from "src/ui/library/LibraryPage.test.tsx". Does the file exist?`

- [ ] **Step 3: Write the code.** `main.tsx` puts the bundled decks into the store before the first render, so every page sees them; the app still starts if the browser refuses storage.

  Create `src/ui/library/LibraryPage.tsx`:

  ```tsx
  // The Library: this app's own decks, then each deck repo added here, with its decks and the files
  // that were skipped (and why).
  import { useEffect, useState, type FormEvent } from 'react';
  import { APP_REPO, type RepoRef } from '../../github';
  import { listRepos, saveRepos, type LoadedDeck } from '../../store';
  import { useAppData } from '../AppData';
  import { href } from '../router';
  import { builtinDecks, isBuiltin } from './builtin';
  import { inFolder } from './location';
  import { errorMessage } from './messages';
  import { forgetRepo, refreshRepo, type RefreshReport } from './refresh';

  const repoKey = (ref: RepoRef) => `${ref.owner}/${ref.repo}@${ref.branch ?? ''}:${ref.folder ?? ''}`;
  const repoLabel = (ref: RepoRef) => `${ref.owner}/${ref.repo}${ref.branch ? ` @ ${ref.branch}` : ''}${ref.folder ? ` · ${ref.folder}/` : ''}`;

  /** "owner/repo", or a github.com address, possibly with /tree/<branch>/<folder>. */
  export function parseRepoInput(text: string): Pick<RepoRef, 'owner' | 'repo'> & { branch?: string; folder?: string } | null {
    const trimmed = text.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
    const match = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]+)(?:\/tree\/([^/]+)(?:\/(.+))?)?$/.exec(trimmed);
    if (!match) return null;
    return { owner: match[1], repo: match[2], ...(match[3] ? { branch: match[3] } : {}), ...(match[4] ? { folder: match[4] } : {}) };
  }

  function DeckList({ decks }: { decks: LoadedDeck[] }) {
    if (decks.length === 0) return <p className="note">No decks yet.</p>;
    return (
      <ul>
        {decks.map((loaded) => (
          <li key={loaded.id}>
            <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
          </li>
        ))}
      </ul>
    );
  }

  function Skipped({ files }: { files: { path: string; reason: string }[] }) {
    if (files.length === 0) return null;
    return (
      <details>
        <summary>{`${files.length} ${files.length === 1 ? 'file' : 'files'} skipped`}</summary>
        <ul className="skipped">
          {files.map((file) => (
            <li key={file.path}>
              <code>{file.path}</code>: {file.reason}
            </li>
          ))}
        </ul>
      </details>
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
      if (!parsed) {
        setFormError('Write the repo as owner/repo, or paste its github.com address.');
        return;
      }
      const ref: RepoRef = {
        ...parsed,
        ...(input.branch.trim() ? { branch: input.branch.trim() } : {}),
        ...(input.folder.trim() ? { folder: input.folder.trim().replace(/^\/+|\/+$/g, '') } : {}),
      };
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
          stay on this device for offline study; Refresh reads what changed.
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
          {formError && <p className="note error" role="alert">{formError}</p>}
        </form>

        <article className="panel repo" aria-label={`${APP_REPO.owner}/${APP_REPO.repo} decks`}>
          <header>
            <h3>{`${APP_REPO.owner}/${APP_REPO.repo} · decks/`}</h3>
            <span className="note">Built in: the Guide's recipes, always here</span>
          </header>
          <DeckList decks={decks.filter(isBuiltin)} />
          <Skipped files={builtin.skipped} />
        </article>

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
                <p className="note" role="status">{`Read ${state.report.fetched} changed ${state.report.fetched === 1 ? 'file' : 'files'} and ${state.report.media} media ${state.report.media === 1 ? 'file' : 'files'}.`}</p>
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
  import { App } from './ui/App';
  import { syncBuiltinDecks } from './ui/library/builtin';

  const root = document.getElementById('root');
  if (!root) throw new Error('index.html has no #root element');

  // The bundled recipe decks go into the store first, so every page sees them; the app starts
  // anyway if the browser refuses storage.
  void syncBuiltinDecks()
    .catch(() => undefined)
    .finally(() =>
      createRoot(root).render(
        <StrictMode>
          <App />
        </StrictMode>,
      ),
    );
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(library): 🤖 add the Library page

  The Library lists this app's own decks first, then each repo added by
  owner/repo (or its github.com address) with an optional branch and folder:
  its decks, linked to Practice, and the files skipped with their reasons
  (S11). Refresh reads what changed; Remove forgets the repo and its decks.
  GitHub's failures show as sentences. The bundled decks are synced into
  the store before the app starts. A fake api.github.com serves the browser
  tests.

  The new test failed first: Error: Failed to resolve import "./LibraryPage" from "src/ui/library/LibraryPage.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 23
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/library/LibraryPage.tsx src/ui/library/LibraryPage.test.tsx src/ui/pages.tsx src/main.tsx e2e/fake-github.ts e2e/library.spec.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 24: The Guide: four recipes and the photo prompt, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S11 set to "Phase 1, Task 23" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 23: The Library page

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

***

### Task 24: The Guide: four recipes and the photo prompt

**Tier:** 3 · **Scenarios:** S14

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: expect(locator).toBeVisible() failed`), then `make test` (192 tests), `make test-utc`, `make lint` and `make e2e` (9 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `src/ui/guide/GuidePage.tsx`, `src/ui/guide/photoPrompt.ts`
- Modify: `src/ui/pages.tsx` (Guide)
- Test: `e2e/guide.spec.ts`

**Interfaces:**
- Consumes: Task 22: `builtinFile`, `builtinId`; Task 18: `href`, `navigate`; Tasks 20–21: the decks.
- Produces: `RECIPES: { path: string; title: string; what: string }[]`, `GuidePage` at `#/guide` (each recipe an `article` named by its title, with "Study this" opening `#/study?deck=<id>` and "See the deck file"); `PHOTO_PROMPT: string` with a "Copy the prompt" button; the link "the deck format spec" to `https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md`. The four titles: "Chinese vocabulary: HSK 1", "Organic chemistry: named reactions", "Data wrangling Rosetta: pandas, dplyr and SQL", "Machine learning concepts".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** S14 in the browser, with clipboard permission so the copy can be read back; then "Study this" for two recipes, checking the drawn reaction and a KaTeX formula show under the Content Security Policy with no violation.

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

- [ ] **Step 2: Run it; watch it fail.** `make e2e ARGS=e2e/guide.spec.ts`. Expected: FAIL: no heading "Guide" (an unknown route shows the first page). The kickoff run printed: `Error: expect(locator).toBeVisible() failed`

- [ ] **Step 3: Write the code.** The photo prompt asks an AI chat for a table deck in this app's format; the app never calls an AI itself (Q&A 2).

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
  #key:Hanzi
  #tts:zh-CN

  Then one line per word on the sheet, in the sheet's order:
  - English: a short English meaning.
  - Hanzi: the word in simplified Chinese characters, as printed.
  - Pinyin: the pinyin with tone marks (nǐ hǎo), not tone numbers, with the syllables of one word written together.
  - Audio: tts: followed by the Hanzi, for example tts:你好

  Rules: no | inside a cell; each Hanzi only once; leave out anything that isn't a word to learn (page numbers, headings). If a character is hard to read, give your best guess and add (?) to its English.

  Reply with the deck file only, in one code block, so it can be saved as a .txt file and opened in the app.`;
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
      what: 'A table deck: English, Hanzi, Pinyin, a spoken tts: side and an example sentence. Hanzi is the key, and three directions study it from the characters, the English or the sound. Try typing the Pinyin with tone numbers: cha2 becomes chá.',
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
        </ul>
        <p>
          Put decks in a GitHub repo and add it in the <a href={href('/library')}>Library</a>. Every rule, with examples, is in{' '}
          <a href={SPEC_URL} target="_blank" rel="noopener noreferrer">the deck format spec</a>.
        </p>

        <h3>Recipes</h3>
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
          Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat; save its answer as a{' '}
          <code>.txt</code> file in your deck repo, and refresh the Library. The app itself never sends anything to an AI.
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(guide): 🤖 add the Guide with four recipes and the photo prompt

  The Guide explains how decks work, offers the four recipe decks, each
  with Study this and its file, and gives a prompt for turning a photo of a
  vocabulary sheet into a table deck, with a copy button (S14). It links to
  the deck format spec. The app sends nothing to an AI itself.

  The new test failed first: Error: expect(locator).toBeVisible() failed

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 24
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- src/ui/guide/GuidePage.tsx src/ui/guide/photoPrompt.ts src/ui/pages.tsx e2e/guide.spec.ts
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 3: a self-review under the two headings (Standards: the repo's rules; Spec: the task, its scenario rows and the spec) plus the mechanical checks; Minor findings recorded, never looped; an Important one fixed and counted. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Task 25: Offline install: the service worker, manifest and icons, open.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S14 set to "Phase 1, Task 24" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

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

***

### Task 25: Offline install: the service worker, manifest and icons

**Tier:** 2 · **Scenarios:** S12, S13

**Listing run at kickoff:** yes, in a scratch clone of `phase-1`, in task order. The new test failed first (`Error: Failed to resolve import "./icons" from "build/icons.test.ts". Does the file exist?`), then `make test` (194 tests), `make test-utc`, `make lint` and `make e2e` (11 browser tests) passed, and the commit below went through the hooks with its `Plan:` trailer.

**Files:**
- Create: `build/icons.ts`
- Modify: `vite.config.ts` (vite-plugin-pwa, the icons, `build/` tests), `index.html` (theme colour, Apple touch icon), `tsconfig.json` (`build`), `package.json`, `package-lock.json` (vite-plugin-pwa 2.0.0, workbox-window 7.4.1; dev), `docs/architecture.md` (service worker built)
- Test: `build/icons.test.ts`, `e2e/offline.spec.ts`

**Interfaces:**
- Consumes: Tasks 22–23: the Library and the bundled decks; Task 15: media from the device.
- Produces: `encodePng(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer`, `iconPixel(size: number)`, `ICONS`, `appIcons(): Plugin` in `build/icons.ts` (PNG icons drawn at build time, so no binary file is committed); the web app manifest (`name` and `short_name` Flashcards, `start_url` and `scope` `/flashcards/`, `display: standalone`, 192 and 512 icons, a maskable 512); a Workbox service worker that precaches the shell (`**/*.{js,css,html,svg,png,woff2}`, KaTeX's fonts and the lazily loaded smiles-drawer chunk included) and keeps cross-site images once shown in a `media` cache (CacheFirst, 300 entries, opaque responses allowed).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`

- [ ] **Step 1: Write the failing test.** The icon encoder checked byte by byte, then S12 in a real browser with the service worker on: add a repo whose deck shows a relative image, cut the network, reload, and study it, the image coming from the device; a recipe deck studies offline too. The manifest and its icons are served.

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
  // S12: the app loaded once, then the network cut: it opens and studies the cached decks, media
  // included. The service worker stays on here (it is what makes offline work).
  import { expect, test } from '@playwright/test';
  import { fakeGitHub } from './fake-github';

  const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#cf4a42"/></svg>';
  const DECK = '#deck:Animals\n#columns:Picture|English\n#key:English\n![a red block](media/block.svg)|block\n';

  test('S12: loaded once, then offline: the app opens and studies cached decks, media included', async ({ page, context }) => {
    await fakeGitHub(page, [
      {
        owner: 'learner',
        repo: 'pictures',
        branch: 'main',
        files: [
          { path: 'animals.txt', text: DECK },
          { path: 'media/block.svg', text: PICTURE },
        ],
      },
    ]);
    await page.goto('#/library');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.getByLabel('Repo').fill('learner/pictures');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('link', { name: 'Animals' })).toBeVisible();
    // The first visit installs the service worker; the next load is served by it.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();

    await context.setOffline(true);
    await page.goto(`#/study?deck=${encodeURIComponent('learner/pictures@main:animals.txt')}`);
    await page.reload();
    const card = page.getByRole('article', { name: 'Card from Animals' });
    await expect(card).toBeVisible();
    await page.getByRole('button', { name: 'Show all' }).click();
    const picture = card.getByRole('img', { name: 'a red block' });
    await expect(picture).toBeVisible();
    await expect(picture).toHaveAttribute('src', /^blob:/);
    expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40);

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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=build/icons.test.ts`. Expected: FAIL, `Failed to resolve import "./icons"`. The kickoff run printed: `Error: Failed to resolve import "./icons" from "build/icons.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** Cross-site audio isn't cached for offline: a cached opaque response can't answer the range requests audio players make. Audio beside the deck (a relative path) is kept in IndexedDB like images.

  Run:

  ```bash
  npm install --save-exact --save-dev vite-plugin-pwa@2.0.0 workbox-window@7.4.1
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

  export default defineConfig({
    base: '/flashcards/',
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

- [ ] **Step 4: Run the checks; they pass.** `make check`: the unit tests, again under `TZ=UTC`, `tsc` and ESLint, the leak scan, the build and the browser tests.

- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

  ```bash
  cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
  feat(app): 🤖 install the app and study offline

  A service worker (vite-plugin-pwa, Workbox) precaches the app shell, its
  fonts and the SMILES drawer, so the app opens with no network; decks and
  their relative media already live in IndexedDB, so studying works offline,
  media included (S12). Cross-site images are cached once shown. The web app
  manifest and PNG icons, drawn at build time so the repo holds no binary,
  let Android and iOS install it (S13's manual check comes at phase end).

  The new test failed first: Error: Failed to resolve import "./icons" from "build/icons.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Task 25
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  EOF
  git add -- build/icons.ts build/icons.test.ts e2e/offline.spec.ts vite.config.ts index.html tsconfig.json package.json package-lock.json docs/architecture.md
  git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
  git log -1 --format='%(trailers)'   # shows Plan:
  git push   # the standing push OK covers phase-1
  ```

- [ ] **Step 6: Review, look forward, close.** Tier 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, its two axes in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Then the forward review: read every later task's Consumes line and Phases 2–6's plans, and rewrite now any listing that uses what this task changed. Docs: fix what this task made untrue. Close in its own commit: this task's boxes ticked; **Now** set to `**Now:** Phase end, step 1: The final whole-branch review.`; any Built differently note, Ruling lines and phase-end rows; in the spec, the Phase and task column of S12, S13 set to "Phase 1, Task 25" and their status to `built`. The message goes in `$(git rev-parse --git-dir)/CLOSE_MSG`:

  ```text
  docs(plan): 🤖 close Task 25: Offline install: the service worker, manifest and icons

  Drift: <how the build departed from this listing, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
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

***

### Task 26: Phase end

Read `plan-driven-development/references/phase-end.md` before the first box. Each box ends with its commit, `docs(plan): 🤖 phase end step K: <what it did>`, which ticks it and sets **Now** to the next box; its trailer is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Phase end`.

- [ ] **1. The final whole-branch review:** Matt Pocock's two-axis review (`mattpocock-skills:code-review`) from `git merge-base main HEAD`; then superpowers' one fix dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own commit.
- [ ] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-1/progress.md` holds that no closing commit carries, under its task.
- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch; their reports committed first in `docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md`; each claim checked against the code, then each finding given a severity and a decision. The security reviewer re-checks every task's tier (Tasks 1, 3, 10, 12, 13 and 15 are Tier 1).
- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at its tier, or moved to the spec's Later with a reason. Missing docs written now. In `docs/architecture.md`, parts Phase 1 finished drawn solid (`src/format`, `src/render` and the service worker are already; `PAGES` and its edge once the deploy has run) and the partly built ones (`src/ui`, `src/study`, `src/github`, `src/store`) relabelled with what Phase 1 built.
- [ ] **5. The forward look:** Phases 2–6's plans rewritten to fit what was built: every name they consume from Phase 1 checked against the code (the run notes in this plan list the files they read).
- [ ] **6. The retro:** `docs/superpowers/plans/2026-11-30-flashcards-phase-1-retro.md`, in four parts (departures, items carried forward, metrics per tier from the closing commits, starting over), with the retuning rules applied to Phase 2's tiers.
- [ ] **7. A dated `CHANGELOG.md` entry** for Phase 1 (the study app live, both formats, the Library, offline install, the Guide's four recipes), and the spec's status line set to `PR open (#N)`, its number filled in once step 8 opens the PR. README's status line says the app is live.
- [ ] **8. The PR:** superpowers:finishing-a-development-branch, its PR option; title `chore(repo): 🤖 merge Phase 1: Study app live`; the body summarises each task, the council's findings and what became of them, and links the retro; it lists every file the leak check couldn't scan (`git log --format= --numstat origin/main..HEAD | awk '$1 == "-" { print "not scanned, check by eye: " $3 }'`; Phase 1 commits no binary: the icons are drawn at build time, so the list should be empty; any file on it is a stop for Dan); its last line is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-1.md Phase end`. The title and body are scanned (`leakcheck.py --message`, `gitleaks stdin`) before `gh pr create`, as phase-end.md gives it. Fully vibed: once CI is green and steps 1–7 are done, the agent merges it with `gh pr merge <N> --merge --match-head-commit <the scanned SHA>`, the subject scanned first; never `--admin`, `--delete-branch`, squash or rebase.
- [ ] **9. After the merge:** the `pages` job deploys `main`; the live URL serves the new build (S16): `curl -fsS https://chendaniely.github.io/flashcards/` shows the Content Security Policy `<meta>` first in `<head>` and the same `assets/index-*.js` name as the merge commit's CI build, and the page loads in a browser. If the `pages` job fails because Pages isn't set to "GitHub Actions" as its source, that is a repo setting, Dan's (AGENTS.md, Stops), from kickoff's settings checklist. **[Dan] S13, on his phones:** open the live URL on an Android phone and an iPhone, install it (Chrome's install prompt; Safari's Share → Add to Home Screen), open it from the home screen, turn on airplane mode and study a recipe deck; the result recorded on the phase's Q&A page (`docs/superpowers/plans/2026-11-30-flashcards-phase-1-qa.md`) and S13's status set from it.

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
