# flashcards: the front door for every command, for agents and people alike. `make help` lists
# the targets. Made from plan-driven-development's template, kept to GNU make 3.81 features so it
# runs on macOS as well as Linux. The test and lint commands fail on purpose until Phase 1's CI task
# sets the real ones. There is no docs target: the docs are read on GitHub (AGENTS.md, Docs and security).
# A command anyone will run more than once becomes a target here.

SHELL := /bin/bash
LEAKCHECK := uv run --quiet --script scripts/leakcheck.py
.DEFAULT_GOAL := help
.PHONY: help hooks check test test-utc lint leaks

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

check: test test-utc lint leaks ## Everything a task runs before review: the suite, again under TZ=UTC, lint, the leak scan

test: ## Run the test suite
	echo "no test command yet: the plan's CI task sets it"; exit 1

test-utc: ## Run the test suite again under TZ=UTC, as CI does
	export TZ=UTC; echo "no test command yet: the plan's CI task sets it"; exit 1

lint: ## Run the linters
	echo "no lint command yet: the plan's CI task sets it"; exit 1

leaks: ## Scan every tracked file with the leak check and this machine's denylist
	$(LEAKCHECK) --tracked
