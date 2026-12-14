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
# npx never offers to download a package that is not installed; it fails instead.
export npm_config_yes := false
.DEFAULT_GOAL := help
.PHONY: help hooks check test test-utc test-dst lint leaks dev build e2e anki-check add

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
	npm ci || { rm -rf node_modules; exit 1; }
	@touch node_modules

# Every new package goes in through here, pinned exactly and with no install script (council S8; the
# phase 1 end council's F3), and only past the supply-chain check (the phase 2 end council's F5). npm
# first changes package.json and package-lock.json alone, taking no version published after the
# check's cutoff, 14 days ago; then build/supply-check.ts lists each package the lockfile gains and
# refuses the change if one was published less than 14 days before, has no publish date, comes from
# anywhere but the npm registry's own tarball for that version, or has no integrity hash. A
# refused change, or one stopped before the check passed, leaves both files as they were, and nothing
# is installed; a stop while npm ci installs removes node_modules, so the next make installs again
# (the phase 3 start council's F8). A bare npm install outside make would skip all of this, and run
# install scripts.
add: ## Add npm packages, pinned exactly, with no install scripts, past the supply-chain check: make add PKGS="name@1.2.3" [DEV=1]
	@[ -n "$(PKGS)" ] || { echo 'name the packages: make add PKGS="name@1.2.3"'; exit 1; }
	@cutoff=$$(node build/supply-check.ts --cutoff) && [ -n "$$cutoff" ] && kept=$$(mktemp -d) && cp package.json package-lock.json "$$kept/" && \
	restore() { if cp "$$kept/package.json" "$$kept/package-lock.json" .; then rm -rf "$$kept"; echo 'make add: refused or stopped, so package.json and package-lock.json are as they were'; else echo 'make add: could not put package.json and package-lock.json back; restore them with git'; fi; } && \
	trap 'restore; exit 1' HUP INT TERM && \
	if npm install --package-lock-only --save-exact --ignore-scripts --before="$$cutoff" $(if $(DEV),--save-dev,) $(PKGS) && \
	  node build/supply-check.ts "$$kept/package-lock.json" package-lock.json; then \
	  trap 'rm -rf node_modules; echo "make add: stopped while installing, so the next make installs again"; exit 1' HUP INT TERM; \
	  rm -rf "$$kept"; \
	  echo 'npm ci'; if ! npm ci; then rm -rf node_modules; echo 'make add: npm ci failed, so the next make installs again'; exit 1; fi; touch node_modules; \
	else \
	  trap - HUP INT TERM; restore; exit 1; \
	fi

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

# Anki's Python packages come only as scripts/anki_check.py.lock pins them, by hash, as built wheels
# (--no-build: no source build runs, a missing wheel fails). `env -i` passes only PATH and HOME, so
# the child's own environment holds no other exported variable; but a package can still read an
# ancestor's, make's included, as any process of the same user can (`ps -E`, /proc/<pid>/environ).
# It doesn't sandbox them: they run with the user's file access, and the hashes and the 14-day age of
# the pins carry that (the Phase 3 start council's security F5; its end council's security 1).
# Whether to sandbox them is Dan's call.
anki-check: node_modules ## Check this app's Anki files with Anki's own code (the anki Python package, locked, run by uv with only PATH and HOME passed, not sandboxed); DIR=<folder> keeps them
	@dir="$(DIR)"; [ -n "$$dir" ] || dir=$$(mktemp -d); \
	ANKI_TEXT_OUT="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/anki-sample.test.ts && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --no-build --script scripts/anki_check.py import-text "$$dir/flashcards-check.txt" "$$dir/flashcards-hsk.txt" "$$dir/flashcards-hostile.txt" "$$dir/flashcards-plain.txt"

leaks: ## Scan every tracked file with the leak check and this machine's denylist
	$(LEAKCHECK) --tracked
