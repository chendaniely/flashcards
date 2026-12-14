# flashcards Phase 7: Sign-in, private repos and saving to GitHub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sign in with a fine-grained GitHub token held in memory only, read private deck repos, and
save progress to GitHub: each deck's review log committed beside it, merged by union, never
overwritten, auto saved, only for repos the learner said are theirs and the token can write to; and
commit decks from Import and the editor.

**Architecture:** `src/github/` gains the token (one module's memory, keyed by owner), the host and
path checks inside Phase 1's `request()`, `canWrite` and `isPublicRepo`, and `commitFiles` over
GitHub's Git Data API. `src/progress/` gains `canCommitLog` (Phase 2's "This repo's progress is mine",
confirmed by the token), one read, merge, commit and retry helper that saving and the editor share
(`commitWithLogs`), `saveAllProgress` and `AutoSaver`; every cached log, a refresh's or a save's, is
written through `mine.ts`'s one writer (`cacheLog`). `src/store/` gains unsaved records by id, the
public-repo answer, and a cached log written only over the copy its writer read (`putLogOver`). `src/ui/` adds the sign-in page and the header's sign-in status, saving in
Review's Progress region, and the Library's hint beside the "mine" answer. Phase 2 built everything
else this rests on without a token: the log, its replay, Review, the device's cache, export and
import. `scripts/verify_github.py` (`make verify-github`, Dan's alone) checks GitHub's real answers
first.

**Tech Stack:** as Phases 1–6 leave it (TypeScript, React, Vite, Vitest with jsdom and
fake-indexeddb, Playwright, idb, `ts-fsrs`); no new npm package. Python 3.11 or later's standard
library, run by `uv`, for `scripts/verify_github.py` and its tests.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Dan's start checks: make verify-github, open.

***

> **This phase runs last, after Phase 6** (Phase 2 Q&A item 3: "let's build the app right now and put
> in the token stuff at the very end"). Its listings were written at Phase 2's start, 2026-12-02:
> Tasks 2–6, 8 and 9 are Phase 2's old Tasks 1–5, 10 and 11, which ran then in a scratch build
> (`.superpowers/sdd/2026-11-30-flashcards-phase-2/listing-run.md`, marked *deferred* there), moved
> here with their fixes from that run (R1's Expected wording, R6, R7, R10); Tasks 1, 7 and 10 are new
> and have not run, except Task 1's script and its tests, offline; Task 11 is an outline. By the
> time this phase starts, Phases 2–6 will have moved the code on, so **this phase's start council and
> listing run revise every listing** against the code as Phase 6 leaves it, quoting each file afresh,
> and apply the start-council items below marked "at Phase 7's start". The phase starts with Dan's run
> of `make verify-github` (Task 1); its answers correct Tasks 3–6 before they are built.

### From Phase 2's start council

- **For this phase's start council to decide (Phase 2 Task 9, ruling R18):** whether S51, review logs kept per learner, moves from the spec's Later into this phase. With commits, a student who forks a teacher's deck repo and ticks "mine" would otherwise inherit the teacher's log as their own; Phase 2 only warns on ticking a fork. Moving S51 is a spec change, logged as decided without Dan in fully vibed mode, or put to him.

Every token-related finding of `docs/superpowers/plans/2026-11-30-flashcards-phase-2-start-council.md`,
and Dan's answer on the origin, with where it lands. "Now" means this plan's listing applies it;
"at Phase 7's start" means the start council writes it into the listing then.

- **Dan's item 2** (Phase 2 Q&A item 2: stay on the shared origin, narrow the token): the sign-in
  page and the Guide tell the learner to make a fine-grained token limited to the deck repos ("Only
  select repositories"), with "Contents: Read and write" its only permission and a short expiry.
  Task 6, **now** (two tests); the spec's shared-origin risk names it as the mitigation.
- **Goal 3** (Important): "save later" has no way back from sign-in, and Save gives no feedback when
  signed out. Review's saving offers "Sign in to save" with `back` to Review: Task 10, **now**. The
  header's "Sign in" link carrying `back`, and a save on sign-in or as a Review session starts with
  reviews waiting (with a browser test): Tasks 6 and 10, at Phase 7's start.
- **Goal 7** (Important, Dan's): the own-origin question before sign-in ships. **Answered:** Phase 2
  Q&A item 2, stay and narrow the token (above). Nothing more to build.
- **Goal 8** (Important, Dan's): the "Verify at Phase 2's start" checks need Dan's tokens and changes
  on GitHub. Task 1, `make verify-github`, a [Dan] step; until he reports, S17, S19 and S24 read
  "built (GitHub's answers unverified)". **Now.**
- **Goal 11** (Minor): "Keep it on this device" for a public repo can't be undone. The answer can be
  changed (`setRepoChoice`, Task 7), the deck's progress line offers "Save it to GitHub instead"
  (`RepoChoiceNote`, Task 10), and About says where. **Now.**
- **Reliability 1** (Important): a save that finds its reviews already on GitHub leaves the cache
  stale, then deletes them. `commitWithLogs` caches every log it read from GitHub, the
  nothing-to-commit return included, before the save deletes anything; a test. Task 8, **now**.
- **Reliability 2, the save side** (Important): Phase 2's `refreshLogs` replaces a deck's cached log
  with no lock against a save; two saves or a refresh and a save can meet. `refreshLogs`' read and
  put take the per-repo lock a save holds, with `serialised` moved into `commitWithLogs` so the
  editor's commits hold it too, and a refresh that read before a save landed doesn't undo it (a
  test). Task 8, at Phase 7's start (it quotes Phase 2's `refreshLogs` as built). **Rewritten at
  Phase 2's end** (its end council's reliability 5: a per-tab lock can't stop another tab's
  refresh): every write of a cached log, `refreshLogs`' and a save's, goes through `mine.ts`'s one
  writer, `cacheLog`, over the copy the writer read only (the store's `putLogOver`, Phase 2's
  `confirmLog` rule for new content), so no tab's older read replaces a newer copy; a save deletes
  only the records of the decks whose cache took its write. A test with a second IndexedDB
  connection for each writer. Task 8, **now** (it quotes `mine.ts` as built at 45968cb).
  `serialised` stays in `save.ts`, for one tab's saves; whether the editor's commits hold it is Task
  11's.
- **Reliability 3, the commit side** (Important): a cached log with unreadable lines counts as no
  cache for a save, which reads GitHub's copy and refuses with `LogFormatError`. Task 8, **now**.
- **Security 2** (Important): a token typed into the login field reaches an error message and the
  page. Never echo the typed login; refuse one that isn't GitHub-shaped; the login field
  uncontrolled or cleared on refusal; a test typing the token into both fields. Tasks 3 and 6, at
  Phase 7's start.
- **Security 3** (Minor): `Headers.set`'s TypeError quotes an unusable token. `signIn` refuses
  characters outside `[A-Za-z0-9_]` with a fixed sentence; the header built in a `try` with fixed
  text; tests with `\n` and `\0`. Task 3, at Phase 7's start.
- **Security 4** (Important, process): the real-GitHub checks are Dan's; no agent uses `gh`'s or any
  real token; each unverified behaviour fails closed (recorded in Tasks 1, 4, 5 and 6). Task 1,
  **now**. A classic token told by its prefix (`github_pat_` fine-grained; `ghp_`, `gho_`, `ghu_`
  warn): Task 3, at Phase 7's start. Dan's one real sign-in and save after the merge: phase end
  step 9, **now**.
- **Security 5** (Important, process): whose log counts is the gate for every commit and every
  trusted log. Task 7 is Tier 1 with the security checklist, its permissions line as the council
  wrote it, and the phase end's checklist names Tasks 7 and 9. **Now.**
- **Security 6** (Minor): `request` and `requestJson` in the `src/github` barrel attach the held
  token to any `/repos/{owner}` call. Drop them from the barrel; `no-restricted-imports` for
  `**/github/token` and `**/github/client` outside `src/github/`, with a case in
  `src/test/network-rule.test.ts` (a guard added, none removed). Task 3, at Phase 7's start.
- **Security 7** (Minor): `commitFiles` writes whatever paths it is given. Refuse a path that fails
  `safeSegments`, has a `.git` segment or starts with `/`, before any request, a test each. Task 5,
  at Phase 7's start (Task 11's imported names make it matter).
- **Security 8** (Minor): Cache Storage keeps request headers, and S17's browser test can't see a
  cached token. `everythingKept` also reads each cached request's headers; one S17 run with the
  worker allowed; a check that the built `sw.js` has one runtime route, cross-site images. Task 6,
  at Phase 7's start.
- **Security 9** (Minor): every save is a push that carries deck-chosen text. A `[skip ci]` line in
  each commit body, and a logged ruling on `#` and `@` in deck names in `commitMessage`. Tasks 5 and
  8, at Phase 7's start.
- **Security 10** (Minor): Forget token leaves private decks and logs on the device. The signed-in
  text and About say so, and Forget token offers "also remove private repos' decks and progress from
  this device", a logged ruling. Task 6, at Phase 7's start.
- **Security 11** (Minor): a 401 keeps the refused token held and in use. On a 401 to a request that
  carried the held token, `forgetTokens()`; `onAuthChange` updates the header; a test. Task 3, at
  Phase 7's start.

## Global Constraints

Every task's requirements include these, copied from the spec.

- **The token:** "a fine-grained personal access token with "Contents: read and write" on the deck
  repos Dan picks"; "one token, one sign-in"; "Tokens are held keyed by owner inside the app, so
  more owners can be added later as a sign-in change only." The sign-in page and the Guide tell the
  learner to limit it to the deck repos, with the Contents permission only and a short expiry (Dan,
  Phase 2 Q&A item 2).
- **Memory only:** "It is held in memory only: never in `localStorage`, `sessionStorage`,
  IndexedDB, a URL, a log or an error message; cleared when the tab closes and by "Forget token".
  `src/github/` is the only module that makes requests, and with a token present it refuses any
  host but `api.github.com`." AGENTS.md adds: never in a test fixture. No agent ever handles a real
  token: `make verify-github` and the real sign-in after the merge are Dan's.
- **The form:** "a sign-in form a password manager can fill (GitHub login, then the token as the
  password)."
- **Without a token:** "public repos are read-only, and progress is kept on the device, queued, and
  committed once signed in." Phase 2 already keeps every grade on the device before the card moves
  on, and exports and imports logs; this phase adds the commit.
- **Whose log counts:** Phase 2's answer per repo, "This repo's progress is mine", unticked until the
  learner ticks it, decides whose committed log is read; signed in, a save also needs the token to
  write to the repo. "Decks in this app's own repo (`decks/`, the recipes) are never given a
  committed log." A student studying Dan's public repo never inherits his schedule (S55).
- **Public repos:** "Before the first log commit to a public repo, the app asks once for that repo:
  commit the log, or keep it on this device. It remembers the answer, and About says so."
- **Merging:** "logs merge by union, duplicates dropped, sorted by time. A commit that finds the
  file changed on GitHub fetches it, merges and tries again; it never overwrites."
- **Saving:** "auto save commits at a session's end and at most every 5 minutes; Save commits now;
  the screen shows how many reviews aren't saved yet. … Without write access (someone else's repo),
  the log stays on the device, with export. Commit message: `flashcards: 23 reviews of
  hsk1/chapter-3`." The app never writes a log back without a line it can't read.
- **The editor and Import** (Task 11): "Save commits only if the deck is unchanged on GitHub since it
  was loaded; otherwise the app reloads it and shows both versions"; Import's "save to a repo,
  which commits it".
- **GitHub's limits:** "60 requests an hour per device without a token, 5,000 with one."
- **Failure even if it works:** "review history lost without you being told"; "the token stored on
  the device, logged, or sent anywhere but `api.github.com`".
- **Dependencies:** no new npm package; the script uses Python's standard library only; all
  computing in the browser.
- **The kickoff council's rows for this phase** (`docs/superpowers/specs/2026-11-30-flashcards-kickoff-council.md`,
  *Decisions*): G3, R1, R3, R11, R16, R17, R22, S7, S11, S17, S18, S21, Y5, Y9, moved from Phase 2
  with the tasks that carry them. Each task names the rows it carries; the phase-end review checks
  every one.

## Review Focus

The inputs the spec implies but doesn't spell out that are most likely to bite, each with the test
that pins it:

1. **Two saves at once, or a review or an older import arriving while a save runs:** one commit,
   nothing lost, and only the records the save committed deleted, by id (council R3). Task 8 "runs
   one save per repo at a time", "keeps a review graded while the save runs …" and "keeps older
   events imported while the save runs …".
2. **The browser's HTTP cache:** GitHub answers `Cache-Control: private, max-age=60`. With the token,
   nothing is cached (`no-store`, council S7); without it, every answer is revalidated, so a re-read
   after a conflict never gets a stale log. Task 3 "keeps nothing in the browser's cache while it
   carries the token, and revalidates without it".
3. **Dan's own deck in a new tab, signed out or offline:** the token is gone, but his schedule isn't:
   Phase 2 caches the committed log of a repo he answered "mine" on every refresh, and reviews made
   meanwhile commit at the next save signed in with write access. Task 8 "reviews made signed out are
   committed at the next save signed in with write access".
4. **A save whose last answer was lost** (the PATCH landed, the reply didn't): the next save finds its
   reviews already on GitHub, caches GitHub's log before deleting anything, and nothing drops out
   (Phase 2 start council, reliability 1). Task 8 "reviews already committed (an answer lost) …".
5. **A repo answered "mine" by mistake:** its log is read (the learner's word), but nothing is ever
   committed there without write access, and the Library says so signed in (S55). Task 7
   "is false for a repo answered "mine" that the token can't write to"; Task 8 "signed in without
   write access, the same, even answered "mine" by mistake".
6. **GitHub's real answers** for `permissions.push`, a refused fast-forward, a protected branch, an
   empty repo and `X-OAuth-Scopes`: checked by Dan before Tasks 3–6 (Task 1); each guess fails closed
   meanwhile.

## Listings

The moved tasks' listings ran on 2026-12-02 in the scratch build of Phase 2's start (Phase 1 as
merged plus Phase 2's tasks, `ts-fsrs` 6.0.0 installed with `--ignore-scripts`): each task's line
gives its counts. The changes made since, for Phase 2's re-plan (the "mine" answer in place of
`logIsMine`'s sign-in check, the store's moved parts, reliability 1 and 3) and for Dan's item 2,
have not run, and nor have Tasks 7 and 10. Task 1's script and its tests ran offline. Phase 2's end
(step 5, the forward look) rewrote parts of Tasks 2, 3, 6, 7, 8 and 10 against Phase 2 as built at
45968cb, each named in its `Forward (Phase 2 end)` note; those haven't run either. Every listing
runs again at Phase 7's start, against Phase 6 as merged.

***

### Task 1: Dan's start checks: make verify-github

> **Forward (Phase 3 end):** Step 1's `.PHONY` quote now holds Phase 3's `anki-check` (e8ef487); the
> `check:` line, CI's tests job and the *Commands* line it replaces match the code as Phase 3 left them.

> **Forward (Phase 2 end):** the `Makefile`'s `.PHONY` and `check:` lines, CI's tests job and
> AGENTS.md's *Commands* lines match this listing's quotes at 45968cb; Phase 2 changed none of them
> (its end changed AGENTS.md's Tier 1 line, which this task doesn't quote). The Phase 6 plan adds
> `build-android` and `apk` to `.PHONY` and *Commands*; so Phase 7's start quotes those lines as
> Phase 6 leaves them, adding only `test-scripts` and `verify-github`. Phase 2's `no-cache` (R29) changes
> nothing here: the script talks to GitHub on its own, from Dan's shell.

> **Forward (Phase 2 start):** new. Phase 2's Tasks 3, 4 and 5 each had a "Verify at Phase 2's
> start" check that needs real tokens and a write to a real repo; the start council (goal 8, security
> 4) found that those are Dan's steps, never an agent's (AGENTS.md *Stops*: secrets, anything
> outside the repo), and Dan then moved all token work here (Phase 2 Q&A item 3). This task builds
> the tool and its offline tests; its last step is Dan's run. Its listing was written at Phase 2's
> start: the script and its tests ran there, offline, in a scratch copy (6 of 6); the Makefile, CI and
> AGENTS.md edits quote those files as they stood on 2026-12-02 and are re-quoted at Phase 7's start.

**Tier:** 1 (it handles tokens, if only Dan's, in his shell) · **Scenarios:** none of its own; it
checks the GitHub that S17, S19, S24 and S60 rely on · **Council:** Phase 2 start council goal 8,
security 4

Listing run: 2026-12-02, at Phase 2's start, in a scratch folder: `test_verify_github.py` 6 of 6
under `uv run --script` (Python 3.14), offline; failing first with `FileNotFoundError` before the
script existed. The Makefile, CI and AGENTS.md edits haven't run. Run again at Phase 7's start.

What it checks, each against what this plan's listings assume, so each answer either confirms a
guess or names the task to correct before it is built:
- **`permissions.push`** (Task 4's `canWrite`): with a fine-grained token holding "Contents: Read
  and write" on the test repo, then one holding "Contents: Read-only": does `GET /repos/o/r` say
  `push: true` and then `false`, or only the account's role?
- **A refused fast-forward** (Task 5, the fake in Task 2): on a scratch branch it makes and then
  deletes, a `PATCH` to a commit that isn't a fast-forward: 422 "Update is not a fast forward"?
- **A protected branch** (Task 5), if Dan names one: GitHub's status and own sentence, not a conflict.
- **An empty repo** (Task 5, and Phase 1's `listTree`), if Dan names one: the branch ref and the
  tree, 409?
- **`X-OAuth-Scopes`** (Task 3's `signIn`, Task 6's warning): absent or empty for a fine-grained
  token, scope names for a classic one?

Until Dan reports, each guess fails closed (start council, security 4): a push answer that means the
role only makes a commit get GitHub's 403, shown with its sentence, and the reviews stay unsaved;
any other status or sentence for a refused update is a `StatusError`, never retried, nothing
overwritten; a classic token not detected is only missing its warning. S17, S19 and S24 read "built
(GitHub's answers unverified)" until then (goal 8).

**No agent runs `make verify-github`, reads a token, or uses `gh`'s or any other real credential**
(start council, security 4; AGENTS.md *Stops*). The tokens stay in Dan's shell, by reference.

**Files:**
- Create: `scripts/verify_github.py`, `scripts/test_verify_github.py`
- Modify: `Makefile` (`test-scripts`, run by `check`; `verify-github`), `.github/workflows/ci.yml`
  (the tests job runs `make test-scripts`), `AGENTS.md` (*Commands*)

**Interfaces:**
- Consumes: the Makefile's `uv run --script` habit (`LEAKCHECK`), CI's pinned `astral-sh/setup-uv`
  (the leaks job's), Python's standard library only.
- Produces: `make verify-github REPO=owner/repo [PROTECTED=branch] [EMPTY=owner/repo]`, reading
  `FLASHCARDS_RW_TOKEN`, `FLASHCARDS_RO_TOKEN` and optionally `FLASHCARDS_CLASSIC_TOKEN` from the
  environment; one line per check, `<check>: <status> "<GitHub's sentence>"; <what was read>; as
  assumed | DIFFERS: correct Task N`. `make test-scripts` (in `make check` and CI).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test, and the target that runs it.** `scripts/test_verify_github.py`:

  ```python
  #!/usr/bin/env -S uv run --script
  # /// script
  # requires-python = ">=3.11"
  # dependencies = []
  # ///
  """Offline tests for scripts/verify_github.py: a local fake of GitHub's API, made-up tokens.

  No real token and no network: the script is pointed at 127.0.0.1 (its test-only --api), and every
  test checks that no token's value reaches stdout or stderr (Phase 2 start council, security 4).
  Run by `make test-scripts`, which `make check` and CI run.
  """

  from __future__ import annotations

  import contextlib
  import importlib.util
  import io
  import json
  import sys
  import threading
  import unittest
  from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
  from pathlib import Path
  from secrets import token_hex

  HERE = Path(__file__).resolve().parent
  spec = importlib.util.spec_from_file_location("verify_github", HERE / "verify_github.py")
  assert spec is not None and spec.loader is not None
  verify = importlib.util.module_from_spec(spec)
  sys.modules["verify_github"] = verify  # dataclasses look their module up by name
  spec.loader.exec_module(verify)

  RW = f"github_pat_{token_hex(20)}"
  RO = f"github_pat_{token_hex(20)}"
  CLASSIC = f"ghp_{token_hex(18)}"


  class FakeGitHub(BaseHTTPRequestHandler):
      """GitHub as Phase 7's listings assume it: push follows the token's grant, scopes only for a
      classic token, 422 for a refused fast-forward and a protected branch, 409 for an empty repo."""

      refs: dict[str, str] = {}
      seen: list[tuple[str, str]] = []

      def log_message(self, format: str, *args: object) -> None:  # noqa: A002 - quiet
          return

      def _send(self, status: int, body: object, headers: dict[str, str] | None = None) -> None:
          raw = json.dumps(body).encode()
          self.send_response(status)
          self.send_header("Content-Type", "application/json")
          for key, value in (headers or {}).items():
              self.send_header(key, value)
          self.send_header("Content-Length", str(len(raw)))
          self.end_headers()
          self.wfile.write(raw)

      def _token(self) -> str:
          return self.headers.get("Authorization", "").removeprefix("Bearer ")

      def _body(self) -> dict:
          length = int(self.headers.get("Content-Length", "0"))
          return json.loads(self.rfile.read(length) or b"{}")

      def do_GET(self) -> None:  # noqa: N802
          FakeGitHub.seen.append(("GET", self.path))
          token = self._token()
          if self.path == "/user":
              self._send(200, {"login": "deck-owner"}, {"X-OAuth-Scopes": "repo"} if token == CLASSIC else {})
          elif self.path == "/repos/deck-owner/test-decks":
              self._send(200, {"default_branch": "main", "permissions": {"push": token == RW}})
          elif self.path == "/repos/deck-owner/empty":
              self._send(200, {"default_branch": "main", "permissions": {"push": True}})
          elif self.path.startswith("/repos/deck-owner/empty/git/"):
              self._send(409, {"message": "Git Repository is empty."})
          elif self.path.startswith("/repos/deck-owner/test-decks/git/ref/heads/"):
              self._send(200, {"object": {"sha": "a" * 40}})
          elif self.path.startswith("/repos/deck-owner/test-decks/git/commits/"):
              self._send(200, {"tree": {"sha": "b" * 40}})
          else:
              self._send(404, {"message": "Not Found"})

      def do_POST(self) -> None:  # noqa: N802
          FakeGitHub.seen.append(("POST", self.path))
          body = self._body()
          if self.path.endswith("/git/refs"):
              FakeGitHub.refs[body["ref"]] = body["sha"]
              self._send(201, {"ref": body["ref"]})
          elif self.path.endswith("/git/commits"):
              self._send(201, {"sha": ("c" if body["parents"] == [] else "d") * 40})
          else:
              self._send(404, {"message": "Not Found"})

      def do_PATCH(self) -> None:  # noqa: N802
          FakeGitHub.seen.append(("PATCH", self.path))
          body = self._body()
          if body.get("force") is not False:
              self._send(400, {"message": "force must be false"})
          elif self.path.endswith("/heads/main"):
              self._send(422, {"message": "Protected branch update failed for refs/heads/main."})
          elif body["sha"] == "c" * 40:
              self._send(422, {"message": "Update is not a fast forward"})
          else:
              self._send(200, {"object": {"sha": body["sha"]}})

      def do_DELETE(self) -> None:  # noqa: N802
          FakeGitHub.seen.append(("DELETE", self.path))
          FakeGitHub.refs.pop("refs/heads/" + self.path.rsplit("/git/refs/heads/", 1)[-1], None)
          self.send_response(204)
          self.end_headers()


  class VerifyGitHubTest(unittest.TestCase):
      @classmethod
      def setUpClass(cls) -> None:
          cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeGitHub)
          cls.api = f"http://127.0.0.1:{cls.server.server_address[1]}"
          threading.Thread(target=cls.server.serve_forever, daemon=True).start()

      @classmethod
      def tearDownClass(cls) -> None:
          cls.server.shutdown()

      def setUp(self) -> None:
          FakeGitHub.refs.clear()
          FakeGitHub.seen.clear()

      def run_script(self, argv: list[str], env: dict[str, str]) -> tuple[int, str, str]:
          out, err = io.StringIO(), io.StringIO()
          with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
              code = verify.main(argv, env)
          return code, out.getvalue(), err.getvalue()

      def assert_no_token(self, *texts: str) -> None:
          for text in texts:
              for token in (RW, RO, CLASSIC):
                  self.assertNotIn(token, text)

      def test_every_check_prints_status_and_sentence_and_never_a_token(self) -> None:
          env = {"FLASHCARDS_RW_TOKEN": RW, "FLASHCARDS_RO_TOKEN": RO, "FLASHCARDS_CLASSIC_TOKEN": CLASSIC}
          code, out, err = self.run_script(["--repo", "deck-owner/test-decks", "--protected", "main", "--empty", "deck-owner/empty", "--api", self.api], env)
          self.assertEqual(code, 0, err)
          self.assert_no_token(out, err)
          lines = out.splitlines()
          self.assertIn("push-read-write: 200; permissions.push = true; as assumed", lines)
          self.assertIn("push-read-only: 200; permissions.push = false; as assumed", lines)
          self.assertIn("scopes-fine-grained: 200; X-OAuth-Scopes absent or empty; as assumed", lines)
          self.assertIn('scopes-classic: 200; X-OAuth-Scopes = "repo"; as assumed', lines)
          self.assertIn('not-fast-forward: 422 "Update is not a fast forward"; as assumed', lines)
          self.assertIn("scratch-branch: 204; deleted", lines)
          self.assertIn('protected-branch: 422 "Protected branch update failed for refs/heads/main."; refused with its own sentence, not a conflict: as assumed', lines)
          self.assertIn('empty-repo-ref: 409 "Git Repository is empty."; as assumed', lines)
          self.assertEqual(FakeGitHub.refs, {}, "the scratch branch is deleted")

      def test_a_token_the_answer_echoes_is_still_never_printed(self) -> None:
          report = verify.Report([RW])
          out = io.StringIO()
          with contextlib.redirect_stdout(out):
              report.say("echo", verify.Answer(401, {"message": f"Bad credentials {RW}"}), f"seen {RW}")
          self.assert_no_token(out.getvalue())
          self.assertIn("<token>", out.getvalue())

      def test_missing_tokens_are_named_by_variable_never_by_value(self) -> None:
          code, out, err = self.run_script(["--repo", "deck-owner/test-decks", "--api", self.api], {"FLASHCARDS_RW_TOKEN": RW})
          self.assertEqual(code, 1)
          self.assertIn("FLASHCARDS_RO_TOKEN", err)
          self.assert_no_token(out, err)
          self.assertEqual(FakeGitHub.seen, [], "nothing is sent")

      def test_a_value_that_isnt_a_token_is_refused_without_showing_it(self) -> None:
          bad = f"{RW}\nX-Other: 1"
          code, out, err = self.run_script(["--repo", "deck-owner/test-decks", "--api", self.api], {"FLASHCARDS_RW_TOKEN": bad, "FLASHCARDS_RO_TOKEN": RO})
          self.assertEqual(code, 1)
          self.assertNotIn(bad, err)
          self.assert_no_token(out, err)
          self.assertEqual(FakeGitHub.seen, [])

      def test_the_tokens_go_to_api_github_com_or_a_local_test_server_only(self) -> None:
          env = {"FLASHCARDS_RW_TOKEN": RW, "FLASHCARDS_RO_TOKEN": RO}
          code, out, err = self.run_script(["--repo", "deck-owner/test-decks", "--api", "https://example.com"], env)
          self.assertEqual(code, 1)
          self.assertIn("api.github.com alone", err)
          self.assert_no_token(out, err)

      def test_a_crash_prints_its_type_only(self) -> None:
          def boom(*_args: object, **_kwargs: object) -> int:
              raise ValueError(RW)

          real = verify.run
          verify.run = boom
          try:
              code, out, err = self.run_script([], {})
          finally:
              verify.run = real
          self.assertEqual(code, 2)
          self.assertEqual(err.strip(), "verify-github stopped: ValueError")
          self.assert_no_token(out, err)


  if __name__ == "__main__":
      unittest.main()
  ```

  In the `Makefile`, replace

  ```make
  .PHONY: help hooks check test test-utc test-dst lint leaks dev build e2e anki-check add
  ```

  with

  ```make
  .PHONY: help hooks check test test-utc test-dst test-scripts lint leaks dev build e2e anki-check add verify-github
  ```

  and add to its end (each recipe line starts with a tab):

  ```make

  test-scripts: ## Run the scripts' own offline tests (no network, no real token)
  	uv run --quiet --script scripts/test_verify_github.py
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test-scripts`. Expected: FAIL,
  `FileNotFoundError: [Errno 2] No such file or directory: '…/scripts/verify_github.py'`.
- [ ] **Step 3: Write the code.** `scripts/verify_github.py`:

  ```python
  #!/usr/bin/env -S uv run --script
  # /// script
  # requires-python = ">=3.11"
  # dependencies = []
  # ///
  """Checks the GitHub answers Phase 7's sign-in and commits were built on, with Dan's own tokens.

  Dan runs it in his own shell, never an agent, and no agent ever runs it or uses `gh`'s credential
  (Phase 2 start council, security 4): `make verify-github REPO=owner/test-repo`. The tokens are read
  from environment variables, by reference, and never printed or written anywhere:

  - FLASHCARDS_RW_TOKEN: fine-grained, "Contents: Read and write" on REPO (and EMPTY, if given);
  - FLASHCARDS_RO_TOKEN: fine-grained, "Contents: Read-only" on REPO;
  - FLASHCARDS_CLASSIC_TOKEN: optional, a classic token, for the X-OAuth-Scopes check only.

  Each check prints one line: its name, GitHub's status, GitHub's own sentence (its `message`, one
  line, at most 300 characters) and what was read from the answer, then whether it matches what Phase
  7's listings assumed. Nothing else from an answer is printed, no header but X-OAuth-Scopes (scope
  names, not a secret), and every printed line has each token's value replaced by <token> as a last
  guard. Requests go to https://api.github.com only, follow no redirect and use no proxy.

  What it writes to REPO: a scratch branch `flashcards-verify-<random>`, made at the default branch's
  head and deleted at the end, and one commit object no branch ever takes (the refused update). With
  --protected BRANCH it also tries to move BRANCH to an empty commit on top of its head: refused when
  the branch is protected; if GitHub accepts it (an admin past the rule), BRANCH gains that empty
  commit, and the line says so. Use a test repo.
  """

  from __future__ import annotations

  import argparse
  import json
  import os
  import re
  import sys
  import urllib.error
  import urllib.parse
  import urllib.request
  from collections.abc import Mapping
  from dataclasses import dataclass, field
  from secrets import token_hex

  API = "https://api.github.com"
  LOCAL_API = re.compile(r"^http://127\.0\.0\.1:\d{1,5}$")  # the self-test's fake only
  ENV = {"rw": "FLASHCARDS_RW_TOKEN", "ro": "FLASHCARDS_RO_TOKEN", "classic": "FLASHCARDS_CLASSIC_TOKEN"}
  REPO = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9._-]{1,100}$")
  BRANCH = re.compile(r"^[A-Za-z0-9._/-]{1,200}$")
  TOKEN = re.compile(r"^[A-Za-z0-9_]{20,255}$")
  MAX_SENTENCE = 300


  @dataclass
  class Answer:
      """One answer from GitHub. status None: none came (offline, refused, timed out)."""

      status: int | None
      body: object = None
      headers: dict[str, str] = field(default_factory=dict)
      error: str = ""


  class _NoRedirect(urllib.request.HTTPRedirectHandler):
      def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001, ANN201
          return None  # a redirect comes back as an HTTPError: the token never follows it


  _OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())


  def _json(raw: bytes) -> object:
      try:
          return json.loads(raw.decode("utf-8"))
      except (UnicodeDecodeError, json.JSONDecodeError):
          return None


  class Session:
      """Requests to one API origin, each carrying one token."""

      def __init__(self, api: str, token: str) -> None:
          self.api = api
          self.token = token

      def call(self, method: str, path: str, body: object | None = None) -> Answer:
          data = None if body is None else json.dumps(body).encode("utf-8")
          request = urllib.request.Request(self.api + path, data=data, method=method)
          request.add_header("Accept", "application/vnd.github+json")
          request.add_header("Authorization", f"Bearer {self.token}")
          if data is not None:
              request.add_header("Content-Type", "application/json")
          try:
              with _OPENER.open(request, timeout=30) as response:
                  return Answer(response.status, _json(response.read()), {k.lower(): v for k, v in response.headers.items()})
          except urllib.error.HTTPError as error:
              return Answer(error.code, _json(error.read()), {k.lower(): v for k, v in error.headers.items()})
          except (urllib.error.URLError, TimeoutError, OSError) as error:
              return Answer(None, error=type(error).__name__)


  def sentence(answer: Answer) -> str:
      """GitHub's own sentence, one line, at most 300 characters; never anything else from the body."""
      message = answer.body.get("message") if isinstance(answer.body, dict) else None
      if not isinstance(message, str):
          return ""
      return " ".join(message.split())[:MAX_SENTENCE]


  def _field(answer: Answer, *keys: str) -> object:
      value: object = answer.body
      for key in keys:
          value = value.get(key) if isinstance(value, dict) else None
      return value


  class Report:
      """Prints one line per check, each token's value replaced by <token>."""

      def __init__(self, tokens: list[str]) -> None:
          self.tokens = [t for t in tokens if t]
          self.lines: list[str] = []

      def say(self, check: str, answer: Answer | None, finding: str) -> None:
          if answer is None:
              head = "-"
          elif answer.status is None:
              head = f"no answer ({answer.error})"
          else:
              said = sentence(answer)
              head = f"{answer.status}" + (f' "{said}"' if said else "")
          line = f"{check}: {head}; {finding}"
          for token in self.tokens:
              line = line.replace(token, "<token>")
          self.lines.append(line)
          print(line, flush=True)


  def check_push(report: Report, session: Session, repo: str, check: str, expected: bool) -> None:
      """Phase 7 Task 4's guess: permissions.push follows the fine-grained token's own grant."""
      answer = session.call("GET", f"/repos/{repo}")
      push = _field(answer, "permissions", "push")
      verdict = "as assumed" if push is expected else f"DIFFERS (assumed {json.dumps(expected)}): correct Task 4"
      report.say(check, answer, f"permissions.push = {json.dumps(push)}; {verdict}")


  def check_scopes(report: Report, session: Session, check: str, classic: bool) -> None:
      """Phase 7 Task 3's guess: a classic token has OAuth scopes, a fine-grained one none."""
      answer = session.call("GET", "/user")
      scopes = (answer.headers.get("x-oauth-scopes") or "").strip()
      seen = "X-OAuth-Scopes absent or empty" if scopes == "" else f'X-OAuth-Scopes = "{scopes}"'
      right = (scopes != "") == classic
      report.say(check, answer, f"{seen}; {'as assumed' if right else 'DIFFERS: correct signIn in Task 3'}")


  def _head(session: Session, repo: str, branch: str) -> tuple[Answer, str | None, str | None]:
      ref = session.call("GET", f"/repos/{repo}/git/ref/heads/{urllib.parse.quote(branch, safe='/')}")
      head = _field(ref, "object", "sha")
      if not isinstance(head, str):
          return ref, None, None
      commit = session.call("GET", f"/repos/{repo}/git/commits/{head}")
      tree = _field(commit, "tree", "sha")
      return ref, head, tree if isinstance(tree, str) else None


  def check_not_fast_forward(report: Report, session: Session, repo: str) -> None:
      """Phase 7 Task 5's guess: a refused fast-forward is 422 "Update is not a fast forward"."""
      info = session.call("GET", f"/repos/{repo}")
      branch = _field(info, "default_branch")
      if not isinstance(branch, str):
          report.say("not-fast-forward", info, "couldn't read the default branch; not checked")
          return
      ref, head, tree = _head(session, repo, branch)
      if head is None or tree is None:
          report.say("not-fast-forward", ref, "couldn't read the branch head; not checked")
          return
      scratch = f"flashcards-verify-{token_hex(4)}"
      made = session.call("POST", f"/repos/{repo}/git/refs", {"ref": f"refs/heads/{scratch}", "sha": head})
      if made.status != 201:
          report.say("not-fast-forward", made, "couldn't make the scratch branch; not checked")
          return
      try:
          # A root commit: never a fast-forward of the scratch branch, and no branch takes it.
          root = session.call("POST", f"/repos/{repo}/git/commits", {"message": "flashcards verify-github: no branch takes this commit", "tree": tree, "parents": []})
          sha = _field(root, "sha")
          if not isinstance(sha, str):
              report.say("not-fast-forward", root, "couldn't make the test commit; not checked")
              return
          update = session.call("PATCH", f"/repos/{repo}/git/refs/heads/{scratch}", {"sha": sha, "force": False})
          right = update.status == 422 and re.search(r"not a fast.?forward", sentence(update), re.I) is not None
          report.say("not-fast-forward", update, "as assumed" if right else "DIFFERS: correct commitFiles' conflict test in Task 5 and the fake in Task 2")
      finally:
          gone = session.call("DELETE", f"/repos/{repo}/git/refs/heads/{scratch}")
          report.say("scratch-branch", gone, "deleted" if gone.status == 204 else f"NOT deleted: remove {scratch} by hand")


  def check_protected(report: Report, session: Session, repo: str, branch: str) -> None:
      """Phase 7 Task 5's guess: a protected branch is refused with GitHub's own sentence, not as a conflict."""
      ref, head, tree = _head(session, repo, branch)
      if head is None or tree is None:
          report.say("protected-branch", ref, "couldn't read the branch head; not checked")
          return
      empty = session.call("POST", f"/repos/{repo}/git/commits", {"message": "flashcards verify-github: an empty commit, refused if the branch is protected", "tree": tree, "parents": [head]})
      sha = _field(empty, "sha")
      if not isinstance(sha, str):
          report.say("protected-branch", empty, "couldn't make the test commit; not checked")
          return
      update = session.call("PATCH", f"/repos/{repo}/git/refs/heads/{urllib.parse.quote(branch, safe='/')}", {"sha": sha, "force": False})
      if update.status == 200:
          report.say("protected-branch", update, f"ACCEPTED: {branch} moved to an empty commit {sha[:7]}; protection didn't stop this token")
      elif update.status is not None and re.search(r"not a fast.?forward", sentence(update), re.I) is None:
          report.say("protected-branch", update, "refused with its own sentence, not a conflict: as assumed")
      else:
          report.say("protected-branch", update, "DIFFERS: correct Task 5's refusal tests")


  def check_empty(report: Report, session: Session, repo: str) -> None:
      """Phase 7 Task 5's guess: an empty repo's branch ref is 409 (Phase 1's listTree reads 409 so too)."""
      info = session.call("GET", f"/repos/{repo}")
      branch = _field(info, "default_branch")
      branch = branch if isinstance(branch, str) else "main"
      ref = session.call("GET", f"/repos/{repo}/git/ref/heads/{urllib.parse.quote(branch, safe='/')}")
      report.say("empty-repo-ref", ref, "as assumed" if ref.status == 409 else "DIFFERS: correct commitFiles' no-commits test in Task 5")
      tree = session.call("GET", f"/repos/{repo}/git/trees/{urllib.parse.quote(branch, safe='/')}?recursive=1")
      report.say("empty-repo-tree", tree, "as Phase 1's listTree reads it" if tree.status == 409 else "DIFFERS from Phase 1's listTree (409): check src/github/repo.ts")


  def run(argv: list[str], env: Mapping[str, str]) -> int:
      parser = argparse.ArgumentParser(prog="make verify-github", description="Check GitHub's real answers with Dan's tokens.")
      parser.add_argument("--repo", required=True, help="owner/repo: a test repo both fine-grained tokens cover")
      parser.add_argument("--protected", help="a protected branch of --repo (optional)")
      parser.add_argument("--empty", help="owner/repo with no commits yet, covered by the read-write token (optional)")
      parser.add_argument("--api", default=API, help=argparse.SUPPRESS)  # the self-test's local fake only
      args = parser.parse_args(argv)

      if args.api != API and not LOCAL_API.match(args.api):
          print("--api takes only a local test server; the tokens go to https://api.github.com alone.", file=sys.stderr)
          return 1
      for name, value in (("--repo", args.repo), ("--empty", args.empty)):
          if value is not None and not REPO.match(value):
              print(f"{name} takes owner/repo.", file=sys.stderr)
              return 1
      if args.protected is not None and not BRANCH.match(args.protected):
          print("--protected takes a branch name.", file=sys.stderr)
          return 1
      tokens: dict[str, str] = {}
      for kind, name in ENV.items():
          value = env.get(name, "")
          if value == "":
              continue
          if not TOKEN.match(value):
              print(f"{name} isn't a token (letters, digits and _ only): not used, and not shown.", file=sys.stderr)
              return 1
          tokens[kind] = value
      missing = [ENV[kind] for kind in ("rw", "ro") if kind not in tokens]
      if missing:
          print(f"Set {' and '.join(missing)} in this shell first (read -rs NAME; export NAME), then run again.", file=sys.stderr)
          return 1

      report = Report(list(tokens.values()))
      rw = Session(args.api, tokens["rw"])
      ro = Session(args.api, tokens["ro"])
      check_push(report, rw, args.repo, "push-read-write", True)
      check_push(report, ro, args.repo, "push-read-only", False)
      check_scopes(report, rw, "scopes-fine-grained", False)
      if "classic" in tokens:
          check_scopes(report, Session(args.api, tokens["classic"]), "scopes-classic", True)
      else:
          report.say("scopes-classic", None, f"skipped: {ENV['classic']} not set")
      check_not_fast_forward(report, rw, args.repo)
      if args.protected:
          check_protected(report, rw, args.repo, args.protected)
      else:
          report.say("protected-branch", None, "skipped: no --protected branch named")
      if args.empty:
          check_empty(report, rw, args.empty)
      else:
          report.say("empty-repo", None, "skipped: no --empty repo named")
      print("Put these lines on the Phase 7 Q&A page; each DIFFERS line names the task to correct.")
      return 0


  def main(argv: list[str] | None = None, env: Mapping[str, str] | None = None) -> int:
      try:
          return run(sys.argv[1:] if argv is None else argv, os.environ if env is None else env)
      except Exception as error:  # noqa: BLE001 - only the type, never a message that might hold a value
          print(f"verify-github stopped: {type(error).__name__}", file=sys.stderr)
          return 2


  if __name__ == "__main__":
      sys.exit(main())
  ```

  In the `Makefile`, replace

  ```make
  check: test test-utc test-dst lint leaks e2e ## Everything a task runs before review: the suite, again under TZ=UTC and a daylight-saving zone, lint, the leak scan, a build and the browser tests
  ```

  with

  ```make
  check: test test-utc test-dst test-scripts lint leaks e2e ## Everything a task runs before review: the suite, again under TZ=UTC and a daylight-saving zone, the scripts' tests, lint, the leak scan, a build and the browser tests
  ```

  and add to its end, after `test-scripts` (each recipe line starts with a tab):

  ```make

  # Dan's only: no agent runs it (Phase 2 start council, security 4). The tokens stay in his shell's
  # environment, by reference: the script reads them and prints statuses, never a value.
  verify-github: ## [Dan only] Check GitHub's real answers with your tokens: make verify-github REPO=owner/test-repo [PROTECTED=branch] [EMPTY=owner/empty-repo]
  	@[ -n "$(REPO)" ] || { echo 'name a test repo: make verify-github REPO=owner/test-repo'; exit 1; }
  	@uv run --quiet --script scripts/verify_github.py --repo "$(REPO)" $(if $(PROTECTED),--protected "$(PROTECTED)",) $(if $(EMPTY),--empty "$(EMPTY)",)
  ```

  In `.github/workflows/ci.yml`, the tests job, replace

  ```yaml
        - run: |
            make lint
            make test
            make test-utc
            make test-dst
  ```

  with

  ```yaml
        # uv runs the scripts' offline tests, pinned as in the leaks job.
        - uses: astral-sh/setup-uv@c18668ad3cf93ea998bef934396af7bb5c839dc7 # v10.2.0
          with:
            version: "0.12.18"
            enable-cache: false
        - run: |
            make lint
            make test
            make test-utc
            make test-dst
            make test-scripts
  ```

  In `AGENTS.md`, *Commands*, replace

  ```markdown
  `make test-dst`, `make lint`, `make leaks`, `make dev`, `make build`, `make e2e` and `make add`. Name targets,
  ```

  with

  ```markdown
  `make test-dst`, `make test-scripts`, `make lint`, `make leaks`, `make dev`, `make build`, `make e2e`
  and `make add`; `make verify-github` is Dan's alone, never an agent's. Name targets,
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, the scripts' tests, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests. Also `make help` lists both new targets.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  build(scripts): 🤖 make verify-github, Dan's check of GitHub's real answers

  Phase 7's sign-in and commits rest on answers GitHub's docs don't settle: whether
  permissions.push follows a fine-grained token's own grant; the status and sentence for a refused
  fast-forward, a protected branch and an empty repo; and X-OAuth-Scopes for fine-grained and
  classic tokens. scripts/verify_github.py checks each with tokens Dan names by environment
  variable, prints statuses and GitHub's own sentences only, sends to api.github.com alone with no
  redirect followed, and tries the refused update on a scratch branch it deletes. Only Dan runs it
  (Phase 2 start council, goal 8 and security 4). Its offline tests, against a local fake with
  made-up tokens, run in make check and CI.

  New test failed first with: FileNotFoundError: [Errno 2] No such file or directory:
  '…/scripts/verify_github.py' (the path shortened: the full one names this machine)

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add scripts/verify_github.py scripts/test_verify_github.py Makefile .github/workflows/ci.yml AGENTS.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, the start council's goal 8 and security 4 (`docs/superpowers/plans/2026-11-30-flashcards-phase-2-start-council.md`) and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most." The reviewers read the script; they never run `make verify-github`.

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** tokens only from the environment, never from an argument, a file or a prompt the script makes; no line prints one (every line scrubbed, tests with an answer that echoes it); a value that isn't token-shaped is refused without being shown (test); a crash prints its type only (test); the tests' tokens are made at run time, so no fixture holds one; no agent runs it.
  - **Permissions:** Dan's own tokens on a test repo he names; its writes are a scratch branch it makes and deletes, one commit object no branch takes, and, with `PROTECTED`, an empty commit only if protection lets the token through (the line says so).
  - **Network exposure:** `https://api.github.com` only, or `127.0.0.1` for the self-test (test); no redirect followed, no proxy; nothing else is reached.
  - **Failing closed:** with a token missing, nothing is sent (test); a check that can't read what it needs prints "not checked" rather than a guess; the scratch branch is deleted in a `finally`, and a line says if it wasn't.
  - **Injection:** `REPO`, `EMPTY` and `PROTECTED` must match GitHub's name rules before any request; values travel in JSON bodies or quoted path segments; the Makefile passes them quoted.
  - **Logging:** each line holds a status, GitHub's sentence (one line, 300 characters at most) and what was read; no header but `X-OAuth-Scopes` (scope names); no body beyond `message`.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 3–6 each name the line of Dan's results that settles their guess ("Checked by Task 1"); check each still names the right check.

  Docs: `AGENTS.md`'s *Commands* (in the step); the README, if it lists targets.

  Close, in its own commit: tick this task's boxes, set **Now** to `Task 2: The shared GitHub fake: sign-in, private repos and commits, open. Waiting on Dan: make verify-github's results, before Task 3.`, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list. The message:

  ```text
  docs(plan): 🤖 close Task 1: Dan's start checks: make verify-github

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 1: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 1: CI red`).
- [ ] **Step 7: [Dan] Run it, and record what GitHub said.** A never-relaxed stop (secrets): the
  agent puts the steps below to Dan in the *Asking Dan* format, one at a time, and waits. Task 2 may
  be built meanwhile; Tasks 3–6 wait for his results. For Dan, in his own shell:
  1. In GitHub's settings, make two fine-grained tokens for one test repo (and, for the empty-repo
     check, an empty repo, added to the read-write token): one with "Contents: Read and write", one
     with "Contents: Read-only", each expiring in a day. A classic token is optional.
  2. In one shell: `read -rs FLASHCARDS_RW_TOKEN; export FLASHCARDS_RW_TOKEN`, then the same for
     `FLASHCARDS_RO_TOKEN` (and `FLASHCARDS_CLASSIC_TOKEN`): pasted at a silent prompt, so nothing
     lands in the shell's history.
  3. `make verify-github REPO=<owner>/<test-repo>`, adding `PROTECTED=<branch>` and
     `EMPTY=<owner>/<empty-repo>` for those checks.
  4. `unset FLASHCARDS_RW_TOKEN FLASHCARDS_RO_TOKEN FLASHCARDS_CLASSIC_TOKEN`, and delete the tokens in
     GitHub's settings.
  5. Paste the printed lines back (statuses and GitHub's sentences; no token is in them).

  The agent records the lines on the Phase 7 Q&A page (its *Waiting on Dan* item until then) in a
  commit `docs(plan): 🤖 record Dan's make verify-github results`, whose trailer paragraph is
  `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 1` and the `Co-Authored-By:`
  line, then corrects Tasks 3–6's
  listings for each DIFFERS line before they are built; a correction that changes a scenario's
  expected outcome is the fifth stop. With every line "as assumed", S17, S19 and S24 lose
  "unverified" as their tasks close.

***

### Task 2: The shared GitHub fake: sign-in, private repos and commits

> **Forward (Phase 2 end):** checked against `src/test/fake-github.ts` and `e2e/fake-github.ts` at
> 45968cb. Phase 2's Task 9 (1cf5137, ruling R18) gave `FakeRepo` a `fork?: { owner; repo }` and the
> repo's answer `fork` and `parent`, which `forkOf` reads and the Library's fork warning tests use;
> the whole-file listing below lacked both, so writing it whole would have broken those tests. Both are
> now in the listing, beside `private?` and `permissions`. Every other line of Phase 1's and Phase 2's
> parts matches the files as they are. Phase 2's `exchange()` now sends every request with
> `cache: 'no-cache'` (R29); the fake's `fetch` builds a `Request` from that `init` as before, and
> answers no conditional request differently, so nothing here changes for it.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 1 when Dan put all token work in this
> last phase (Phase 2 Q&A item 3). Phase 2 tested only against Phase 1's read-only fake (`requests`,
> `answer`, `setFile`, `sha`, `file`), so this task extends Phase 1's files as they are then. The
> whole-file listings below transcribe Phase 1's parts as of 2026-12-02; Phase 7's start turns them
> into replace-or-add edits against the files as Phases 2–6 leave them (Phase 2 start council,
> simplicity 11). Fixed from the listing run (R6): Step 2's Expected line.

> **Forward (Phase 1 end):** checked against `phase-1` at f905bd5: Phase 1's parts of both files
> match this listing, except `e2e/fake-github.ts`'s header, which now says the offline spec keeps
> the worker; the listing keeps that sentence.

**Tier:** 3 · **Scenarios:** none of its own; it is the GitHub that S17, S19, S23, S24, S55 (signed in)
and S60's tests run against (Tier 3: test-only code) · **Council:** Y5

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 1 (listing-run.md): `fake-github-writes.test.ts` 6 of 6 once the code was in; `tsc --noEmit` and ESLint clean. Before the code, the run saw `expected 200 to be 404`, `expected 404 to be 200`, `401` and `422`, `expected null to be 'repo'` and `TypeError: fake.failNextPatch is not a function` (R6). Run again at Phase 7's start, against the code as Phase 6 leaves it.

Council Y5: one fake. Phase 1 creates `src/test/fake-github.ts` (reads only, with `answer()` for
canned replies) and `e2e/fake-github.ts` wrapping it; this task adds the sign-in, private repos and
the Git Data API writes to the same class, and `signInAs` to the wrapper. Both files are given
whole below; the parts Phase 1 wrote stay as Phase 1 wrote them, and the diff should show only
Phase 7's additions. If the file as Phases 2–6 leave it differs from the listing in Phase 1's parts,
keep theirs and add Phase 7's members to it.

**Files:**
- Modify: `src/test/fake-github.ts`, `e2e/fake-github.ts` (both Phase 1's)
- Test: `src/test/fake-github-writes.test.ts` (Phase 1's `fake-github.test.ts` keeps the reads)

**Interfaces:**
- Consumes: Phase 1's `FakeFile`, `FakeRepo`, `FakeResponse { status; body; headers? }`, `blobSha`,
  `fakeToken`, `class FakeGitHub` (`constructor({ repos })`, `requests`, `fetch`, `handle`, `file`,
  `sha`, `setFile`, `answer(path, response)`), and `fakeGitHub(page, repos)` in `e2e/fake-github.ts`.
- Produces (this phase's tests, and Task 11's deck commits, use these):
  - `FakeRepo` gains `private?: boolean`; the constructor takes `login?`, `token?` and
    `classicToken?` (then `/user` answers with `X-OAuth-Scopes: repo`).
  - `calls: { method; path; authorized }[]`; `commits: { owner; repo; message; paths }[]` (the
    changed paths, sorted).
  - It answers `GET /user`, permissions in `GET /repos/o/r` (`push` only for the login's own
    repos), and the Git Data API writes: `POST git/blobs`, `git/trees`, `git/commits`, and `PATCH
    git/refs/heads/{b}`, fast-forward only (else 422 "Update is not a fast forward"). It keeps
    state: a commit changes later reads, trees and the head.
  - `e2e/fake-github.ts`: `fakeGitHub(page: Page, repos: FakeRepo[], auth?: { login: string; token: string }): Promise<FakeGitHub>`;
    `signInAs(page: Page, login: string, token: string): Promise<void>` (it drives Task 6's page;
    never reload after it, which forgets the token by design).

The rules, as GitHub's: a wrong `Authorization` gets 401; a private repo read without it gets 404;
writes need the token and the owner's login (else 401 or 403). Playwright 1.65.1 answers a routed
request's CORS preflight itself (checked in a scratch probe: the route handler never saw an
`OPTIONS`); the `OPTIONS` branch stays as Phase 1 wrote it.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/test/fake-github-writes.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { FakeGitHub, fakeToken } from './fake-github';

  const token = fakeToken();
  const auth = { authorization: `Bearer ${token}` };
  const repos = [
    { owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/a.txt', text: 'one' }] },
    { owner: 'deck-owner', repo: 'secret', branch: 'main', private: true, files: [{ path: 'b.md', text: 'two' }] },
    { owner: 'someone-else', repo: 'course', branch: 'trunk', files: [] },
  ];
  const api = (path: string): string => `https://api.github.com${path}`;
  const post = (fake: FakeGitHub, path: string, body: unknown) => fake.handle('POST', api(path), auth, JSON.stringify(body));

  describe('the fake GitHub signed in, and writing', () => {
    it('reads public repos without a token, and private ones only with it', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      expect(fake.handle('GET', api('/repos/deck-owner/decks/contents/hsk1/a.txt?ref=main'), {}, null).status).toBe(200);
      expect(fake.handle('GET', api('/repos/deck-owner/secret'), {}, null).status).toBe(404);
      expect(fake.handle('GET', api('/repos/deck-owner/secret'), auth, null).body).toMatchObject({ private: true, permissions: { push: true } });
      expect(fake.handle('GET', api('/repos/someone-else/course'), auth, null).body).toMatchObject({ permissions: { push: false } });
      expect(fake.handle('GET', api('/user'), { authorization: 'Bearer wrong' }, null).status).toBe(401);
      expect(fake.handle('GET', api('/user'), auth, null).body).toMatchObject({ login: 'deck-owner' });
      expect(fake.requests).toContain('/repos/deck-owner/decks/contents/hsk1/a.txt?ref=main');
      expect(fake.calls.at(-1)).toEqual({ method: 'GET', path: '/user', authorized: true });
    });

    it('commits through the Git Data API, and later reads see the commit', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      const head = (fake.handle('GET', api('/repos/deck-owner/decks/git/ref/heads/main'), auth, null).body as { object: { sha: string } }).object.sha;
      const tree = (fake.handle('GET', api(`/repos/deck-owner/decks/git/commits/${head}`), auth, null).body as { tree: { sha: string } }).tree.sha;
      const blob = (post(fake, '/repos/deck-owner/decks/git/blobs', { content: Buffer.from('log').toString('base64'), encoding: 'base64' }).body as { sha: string }).sha;
      const newTree = (post(fake, '/repos/deck-owner/decks/git/trees', {
        base_tree: tree,
        tree: [{ path: 'hsk1/a.reviews.tsv', mode: '100644', type: 'blob', sha: blob }, { path: 'hsk1/a.txt', mode: '100644', type: 'blob', sha: null }],
      }).body as { sha: string }).sha;
      const commit = (post(fake, '/repos/deck-owner/decks/git/commits', { message: 'm', tree: newTree, parents: [head] }).body as { sha: string }).sha;
      expect(fake.handle('PATCH', api('/repos/deck-owner/decks/git/refs/heads/main'), auth, JSON.stringify({ sha: commit, force: false })).status).toBe(200);
      expect(fake.file('deck-owner', 'decks', 'hsk1/a.reviews.tsv')).toBe('log');
      expect(fake.file('deck-owner', 'decks', 'hsk1/a.txt')).toBeUndefined();
      expect(fake.commits).toEqual([{ owner: 'deck-owner', repo: 'decks', message: 'm', paths: ['hsk1/a.reviews.tsv', 'hsk1/a.txt'] }]);
    });

    it('refuses a branch update that is not a fast forward', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      const head = (fake.handle('GET', api('/repos/deck-owner/decks/git/ref/heads/main'), auth, null).body as { object: { sha: string } }).object.sha;
      const tree = (fake.handle('GET', api(`/repos/deck-owner/decks/git/commits/${head}`), auth, null).body as { tree: { sha: string } }).tree.sha;
      const commit = (post(fake, '/repos/deck-owner/decks/git/commits', { message: 'm', tree, parents: [head] }).body as { sha: string }).sha;
      fake.setFile('deck-owner', 'decks', 'hsk1/a.txt', 'changed elsewhere');
      expect(fake.handle('PATCH', api('/repos/deck-owner/decks/git/refs/heads/main'), auth, JSON.stringify({ sha: commit, force: false })).status).toBe(422);
      expect(fake.file('deck-owner', 'decks', 'hsk1/a.txt')).toBe('changed elsewhere');
    });

    it('refuses the next branch update when told to', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      fake.failNextPatch();
      const head = (fake.handle('GET', api('/repos/deck-owner/decks/git/ref/heads/main'), auth, null).body as { object: { sha: string } }).object.sha;
      expect(fake.handle('PATCH', api('/repos/deck-owner/decks/git/refs/heads/main'), auth, JSON.stringify({ sha: head, force: false }))).toEqual({ status: 422, body: { message: 'Update is not a fast forward' } });
    });

    it('refuses writes without a token, or to another owner\'s repo', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      expect(fake.handle('POST', api('/repos/deck-owner/decks/git/blobs'), {}, '{}').status).toBe(401);
      expect(post(fake, '/repos/someone-else/course/git/blobs', { content: 'x' }).status).toBe(403);
    });

    it('says a classic token has OAuth scopes, as GitHub does', async () => {
      const classic = new FakeGitHub({ repos, login: 'deck-owner', token, classicToken: true });
      const res = await classic.fetch(api('/user'), { headers: auth });
      expect(res.headers.get('x-oauth-scopes')).toBe('repo');
      const fine = await new FakeGitHub({ repos, login: 'deck-owner', token }).fetch(api('/user'), { headers: auth });
      expect(fine.headers.get('x-oauth-scopes')).toBeNull();
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/test/fake-github-writes.test.ts`.
  Expected: FAIL, `expected 200 to be 404` (a private repo read without the token), `expected
  404 to be 200` (no commit's PATCH yet; also `401` and `422`), `expected null to be 'repo'` and
  `TypeError: fake.failNextPatch is not a function`.
- [ ] **Step 3: Write the code.** `src/test/fake-github.ts`, the whole file after this task:

  ```ts
  // A stateful stand-in for api.github.com, shared by the unit tests (`vi.stubGlobal('fetch',
  // github.fetch)`) and the browser tests (e2e/fake-github.ts routes the page through `handle`). It
  // answers the reads src/github makes: the repo, trees, contents, blobs, the branch ref and commits.
  // Phase 7 added the sign-in (`login`, `token`), private repos and the Git Data API writes: a
  // commit changes what later reads return. Test-only: nothing in the app imports it.
  import { createHash, randomUUID } from 'node:crypto';

  export interface FakeFile { path: string; text?: string; bytes?: Buffer }
  /** `fork` names the repo this one was forked from: GitHub's answer for the repo then says so, with that parent. */
  export interface FakeRepo { owner: string; repo: string; branch: string; files: FakeFile[]; fork?: { owner: string; repo: string }; private?: boolean }
  export interface FakeResponse { status: number; body: unknown; headers?: Record<string, string> }
  export interface FakeCall { method: string; path: string; authorized: boolean }
  export interface FakeCommit { owner: string; repo: string; message: string; paths: string[] }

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
    readonly calls: FakeCall[] = [];
    readonly commits: FakeCommit[] = [];
    private readonly login: string | undefined;
    private readonly token: string | undefined;
    private readonly classicToken: boolean;
    private nextPatchFailure: FakeResponse | null = null;
    private readonly repos = new Map<string, RepoState>();
    private readonly blobs = new Map<string, Buffer>();
    private readonly trees = new Map<string, Tree>();
    private readonly commitObjects = new Map<string, CommitObject>();
    private readonly answers = new Map<string, FakeResponse>();

    constructor(opts: { repos: FakeRepo[]; login?: string; token?: string; classicToken?: boolean }) {
      this.login = opts.login;
      this.token = opts.token;
      this.classicToken = opts.classicToken ?? false;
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

    /** The next branch update is refused, as if the head moved during the commit (or, with another sentence, as GitHub refuses otherwise). */
    failNextPatch(status: 409 | 422 = 422, message = 'Update is not a fast forward'): void {
      this.nextPatchFailure = { status, body: { message } };
    }

    /** The next request for exactly this path (no query) gets this answer, once: a 403, a 409, a truncated tree. */
    answer(path: string, response: FakeResponse): void {
      this.answers.set(path, response);
    }

    handle(method: string, url: string, headers: Record<string, string>, body: string | null): FakeResponse {
      const u = new URL(url);
      if (u.origin !== 'https://api.github.com') throw new TypeError(`fake GitHub: no route to ${u.origin}`);
      const path = decodeURIComponent(u.pathname);
      this.requests.push(`${u.pathname}${u.search}`);
      const auth = headers.authorization ?? headers.Authorization;
      const authorized = auth !== undefined && this.token !== undefined && auth === `Bearer ${this.token}`;
      this.calls.push({ method, path, authorized });
      const canned = this.answers.get(u.pathname);
      if (canned) {
        this.answers.delete(u.pathname);
        return canned;
      }
      if (auth !== undefined && !authorized) return { status: 401, body: { message: 'Bad credentials' } };

      if (method === 'GET' && path === '/user') {
        if (!authorized) return { status: 401, body: { message: 'Requires authentication' } };
        return { status: 200, body: { login: this.login, id: 1, type: 'User' }, ...(this.classicToken ? { headers: { 'x-oauth-scopes': 'repo' } } : {}) };
      }
      const m = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(path);
      if (!m) return notFound();
      const [, owner = '', repoName = '', rest = ''] = m;
      const state = this.repos.get(this.repoKey(owner, repoName));
      if (!state || (state.def.private && !authorized)) return notFound();
      const canPush = authorized && this.login?.toLowerCase() === state.def.owner.toLowerCase();
      const json = (b: unknown): Record<string, unknown> => JSON.parse(b === null ? '{}' : String(b)) as Record<string, unknown>;

      if (method === 'GET') {
        if (rest === '') {
          const { fork } = state.def;
          const parent = fork ? { parent: { name: fork.repo, full_name: `${fork.owner}/${fork.repo}`, owner: { login: fork.owner } } } : {};
          return {
            status: 200,
            body: {
              name: state.def.repo, full_name: `${state.def.owner}/${state.def.repo}`, private: state.def.private ?? false,
              default_branch: state.def.branch, fork: fork !== undefined, ...parent,
              ...(authorized ? { permissions: { admin: canPush, maintain: canPush, push: canPush, triage: canPush, pull: true } } : {}),
            },
          };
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
            body: {
              type: 'file', name: filePath.split('/').pop(), path: filePath, sha, size: b.length,
              encoding: big ? 'none' : 'base64', content: big ? '' : b.toString('base64'),
            },
          };
        }
        return notFound();
      }

      if (!authorized) return { status: 401, body: { message: 'Requires authentication' } };
      if (!canPush) return { status: 403, body: { message: 'Resource not accessible by personal access token' } };

      if (method === 'POST' && rest === '/git/blobs') {
        const b = json(body);
        const bytes = b.encoding === 'base64' ? Buffer.from(String(b.content), 'base64') : Buffer.from(String(b.content), 'utf8');
        return { status: 201, body: { sha: this.putBlob(bytes) } };
      }
      if (method === 'POST' && rest === '/git/trees') {
        const b = json(body);
        const base = typeof b.base_tree === 'string' ? this.trees.get(b.base_tree) : new Map<string, string>();
        if (!base) return { status: 422, body: { message: 'base_tree is not a tree' } };
        const tree = new Map(base);
        for (const entry of b.tree as { path: string; sha: string | null }[]) {
          if (entry.sha === null) {
            if (!tree.delete(entry.path)) return { status: 422, body: { message: `${entry.path} does not exist` } };
          } else {
            if (!this.blobs.has(entry.sha)) return { status: 422, body: { message: `${entry.sha} is not a blob` } };
            tree.set(entry.path, entry.sha);
          }
        }
        const sha = this.putTree(tree);
        return { status: 201, body: { sha, truncated: false, tree: treeEntries(tree, this.blobs, true) } };
      }
      if (method === 'POST' && rest === '/git/commits') {
        const b = json(body);
        const tree = String(b.tree);
        if (!this.trees.has(tree)) return { status: 422, body: { message: 'tree is not a tree' } };
        const sha = this.putCommit({ tree, parents: b.parents as string[], message: String(b.message) });
        return { status: 201, body: { sha, tree: { sha: tree }, parents: (b.parents as string[]).map((p) => ({ sha: p })) } };
      }
      const patch = /^\/git\/refs\/heads\/(.+)$/.exec(rest);
      if (method === 'PATCH' && patch) {
        if (patch[1] !== state.def.branch) return { status: 422, body: { message: 'Reference does not exist' } };
        if (this.nextPatchFailure !== null) {
          const failure = this.nextPatchFailure;
          this.nextPatchFailure = null;
          return failure;
        }
        const b = json(body);
        const next = this.commitObjects.get(String(b.sha));
        if (!next) return { status: 422, body: { message: 'Object does not exist' } };
        if (b.force !== true && next.parents[0] !== state.head) return { status: 422, body: { message: 'Update is not a fast forward' } };
        const before = this.headTree(state);
        state.head = String(b.sha);
        const after = this.headTree(state);
        const paths = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p)).sort();
        this.commits.push({ owner: state.def.owner, repo: state.def.repo, message: next.message, paths });
        return { status: 200, body: { ref: `refs/heads/${state.def.branch}`, object: { type: 'commit', sha: state.head } } };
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

  `e2e/fake-github.ts`, the whole file after this task:

  ```ts
  // A fake api.github.com for the browser tests, through Playwright's routing, with the CORS headers
  // the real API sends. The answers come from the shared fake in src/test/fake-github.ts, so the
  // browser tests and the unit tests see the same GitHub: public and private repos, the sign-in, and
  // commits through the Git Data API (a commit changes what later reads return). Phase 1's
  // `fakeGitHub(page, repos)` keeps working. Specs that route the API set
  // `test.use({ serviceWorkers: 'block' })`, except the offline spec, which needs the worker.
  import { expect, type Page } from '@playwright/test';
  import { FakeGitHub, type FakeRepo } from '../src/test/fake-github';

  export { blobSha, FakeGitHub, fakeToken, type FakeFile, type FakeRepo } from '../src/test/fake-github';

  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'ETag, Link, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Used, X-RateLimit-Resource, X-OAuth-Scopes',
  };

  /** Answers GitHub API requests for these repos (and, with `auth`, that login's token). */
  export async function fakeGitHub(page: Page, repos: FakeRepo[], auth?: { login: string; token: string }): Promise<FakeGitHub> {
    const fake = new FakeGitHub({ repos, ...auth });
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

  /** Signs in through the sign-in page, as a password manager would fill it. */
  export async function signInAs(page: Page, login: string, token: string): Promise<void> {
    await page.goto('#/signin');
    await page.getByLabel('GitHub login').fill(login);
    await page.getByLabel('Token').fill(token);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('group', { name: 'GitHub sign-in' }).getByText(`Signed in as ${login}`)).toBeVisible();
  }
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  test(github): 🤖 teach the shared GitHub fake sign-in, private repos and commits

  Phase 1's one fake of api.github.com now also answers the sign-in, hides private repos from
  requests without the token, reports push permission, and takes commits through the Git Data API,
  fast-forward only, so a commit changes what later reads return. The browser wrapper gains the
  sign-in and signInAs. This phase's sign-in, private-repo and saving tests, and the deck commits
  moved here from Phases 3 and 5, run against it (council Y5: one fake, not two).

  New test failed first with: expected 200 to be 404

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/test/fake-github.ts src/test/fake-github-writes.test.ts e2e/fake-github.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 3: a self-review of `git diff "$(cat "$(git rev-parse --git-dir)/TASK_BASE")"...HEAD` under the two headings (Standards: AGENTS.md's rules; Spec: the scenario rows), plus the mechanical checks; Minor recorded, never looped; an Important fixed and counted.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 3–8, 10 and 11 consume the fake as Produces gives it (`FakeGitHub`, `fakeToken`, `setFile`, `answer`, `signInAs`, `fake.fetch`, `commits`, `calls`); check each still matches.

  Docs: none expected (test-only); if a Phase 1 spec needed a change to pass, name it under `Drift:`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 2: The shared GitHub fake: sign-in, private repos and commits

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 3
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 2: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 2: CI red`).

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 13's Standards M6–M14 that concern `src/test/fake-github.ts` (`task-13-review-standards.md`).

***

### Task 3: The memory-only token, sent only to api.github.com

> **Forward (Phase 3, Task 0c):** The `docs/architecture.md` line now lists the page lines to replace (`RateLimitError`, `StatusError`) and add (`onAuthChange`, `request`'s token parameter), each within the 160 characters `src/architecture.test.ts` allows; `signIn`'s `classic` and `ConflictError.path` were already on the trimmed page.

> **Forward (Phase 2 end):** checked against `client.ts`, `errors.ts`, `index.ts` and
> `refresh.test.ts` at 45968cb. Phase 2's end moved this task's no-token half into `exchange()`
> already (add2e9f, Phase 2 Q&A R29: `cache: 'no-cache'` on every request, after the caller's
> `init`); the whole-file `client.ts` listing kept the behaviour but dropped its comment, so the
> comment is back in `exchange()`, beside the token's `no-store`, and "What changes in `request()`"
> and the commit message now say the `no-cache` half is Phase 2's. The `no-cache` half of "keeps
> nothing in the browser's cache …" passes on Phase 2's code (it pins it, as Phase 2's
> `read.test.ts` "never answers from the browser's cache …" does); Step 2's expected failure, from
> `signIn`, is unchanged. Every `replace` quote here (`RateLimitError`, `StatusError`, the barrel's
> errors line, the refresh test's M1 line) matches the files as they are.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 2 (Phase 2 Q&A item 3). From Phase 2's
> start council, for Phase 7's start to apply to this listing (the list at this plan's head): security
> 2 (never echo the typed login; refuse one that isn't GitHub-shaped), 3 (refuse a token with
> characters outside `[A-Za-z0-9_]`; build the header in a `try` with fixed text), 4 (a classic token
> told by its prefix: `ghp_`, `gho_`, `ghu_`), 6 (`request` and `requestJson` out of the barrel, and
> `no-restricted-imports` for `token` and `client` outside `src/github/`) and 11 (a 401 to a request
> that carried the held token forgets it). Task 1's `make verify-github` checks `X-OAuth-Scopes` for
> a fine-grained and a classic token: correct `signIn`'s `classic` from Dan's results before this
> task is built.

> **Forward (Phase 1 end):** rewritten against `phase-1` at f905bd5 (wave 4a's review, I1). The `RateLimitError` replace quotes Phase 1's constructor as it is now (the reset time in
> the device's local time, wave 4a item 9), and the secondary limit's sentence uses local time too.
> The whole-file `client.ts` listing keeps what Phase 1 added after this plan was written: the idle
> deadline, restarted as each part of a body arrives (`readBody`, `arrived`; the final fix wave's
> item 5), and the refusal's body is read under it too; a 403 or 429 with no requests left and no
> reset time is the hourly limit, reset within the hour (wave 4a item 9); and the error classes
> refresh's stop-on-error rule reads (edc190e): a body that isn't JSON still throws an `Error`
> whose `cause` is the `SyntaxError` (one file's failure), a body cut off partway one whose cause is
> the reader's `TypeError` (stops the refresh). Phase 1's `REFUSED` sentence is
> `HostRefusedError`'s default, so its tests still read it. Phase 1's refresh test "M1: GitHub
> answering 401 …" now expects `AuthRequiredError`'s sentence for the 401: its edit is below.

**Tier:** 1 · **Scenarios:** S17 (the unit part), S18, S27 (the error) · **Council:** S7, S17,
S18 (the detection), R11 and R17 (GitHub's sentence and the secondary limit)

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 2 (listing-run.md): `token.test.ts` 8 of 8, `client.test.ts` 19 of 19, Phase 1's `read.test.ts` 25 of 25; the expected failure seen first; `tsc --noEmit` and ESLint clean. Run again at Phase 7's start, against the code as Phase 6 leaves it.

**Files:**
- Create: `src/github/token.ts` (the token's only home), `src/github/auth.ts` (sign-in)
- Modify: `src/github/errors.ts` (Phase 1's `RateLimitError` and `StatusError` extended; three
  errors added), `src/github/client.ts` (the whole file below), `src/github/index.ts`,
  `src/ui/library/refresh.test.ts` (Phase 1's M1 test: a 401 is now `AuthRequiredError`)
- Test: `src/github/token.test.ts`, `src/github/client.test.ts`

**Interfaces:**
- Consumes: Phase 1's `request(path, init?)` (with its 30-second idle deadline, restarted as each
  part of a body arrives, and `RequestTimeoutError`; council R10, Phase 1's final fix wave item 5),
  `requestJson`, `API_ORIGIN`, `RateLimitError` (its message in local time; a spent limit with no
  reset time resets within the hour), `NotFoundError`, `StatusError`, `readText(ref, path)`, and
  `refresh.ts`'s stop-on-error rule (`fileOwnFailure`: a `NotFoundError`, `FileTooLargeError`, other
  4xx `StatusError`, bad base64 or a JSON `SyntaxError` cause is one file's; anything else, this
  task's `AuthRequiredError` and `HostRefusedError` included, stops the refresh); Task 2's
  `FakeGitHub`, `fakeToken`.
- Produces:
  - From the `src/github` barrel: `signIn(login: string, token: string): Promise<{ login: string; classic: boolean }>`
    (checks `GET /user`; refuses a token that belongs to another login; `classic` when GitHub
    reports OAuth scopes for it), `signOut(): void`, `signedIn(): string | null`, **added**
    `onAuthChange(listener: () => void): () => void`; `class AuthRequiredError`
    (`constructor(message, options?: ErrorOptions)`), `class ConflictError`
    (`constructor(message, options?: ErrorOptions & { path?: string })`, **added** `readonly path`:
    the file whose expected sha didn't match, undefined when the branch moved), `class
    HostRefusedError` (`constructor(message = 'Refused a request outside https://api.github.com.')`,
    Phase 1's words). Phase 1's `StatusError` gains `readonly detail: string | undefined` (GitHub's
    own sentence; message `GitHub answered <status> for <path>: <detail>`, or Phase 1's words
    without one) and `RateLimitError` gains `readonly secondary: boolean`
    (`constructor(resetAt, secondary = false)`).
  - Inside `src/github` only: `token.ts`'s `holdToken`, `tokenFor(owner)`, `heldLogin`,
    `forgetTokens`, `onTokenChange`; `client.ts`'s `tokenForPath(pathname)` and a third parameter
    on `request(path, init = {}, token?)` and `requestJson`.

What changes in `request()`:
- A path with a `.` or `..` segment (`%2e` too), a backslash, or any control character or space
  (checked on the raw path before `new URL`, which would strip a tab, LF or CR and trim the ends:
  Phase 1's Task 13 review, I1) is refused before it is sent, and
  the owner whose token goes along is read from the normalised path (council S17). Every off-origin
  refusal is `HostRefusedError` (S18).
- With a token: `Authorization: Bearer …`; `cache: 'no-store'`, so nothing authenticated reaches
  the disk cache (council S7); `redirect: 'manual'`, so a redirect is refused, never followed.
  Without one: `cache: 'no-cache'`, every answer revalidated, so a save never works from GitHub's
  60-second copy. That half is Phase 2's already (`exchange()` since add2e9f, Phase 2 Q&A R29),
  set after the caller's `init` so no caller can loosen it; this task keeps it, and keeps its comment.
- A 401 is `AuthRequiredError`.
- A 403 or 429 with `retry-after` is `RateLimitError(…, true)`, GitHub's secondary limit (council
  R17).
- Any other failure is `StatusError` with GitHub's `message` from the body, one line, at most 300
  characters (council R11), and never a header.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/github/token.test.ts` (S17):

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { onAuthChange, readText, signIn, signOut, signedIn } from './index';

  const token = fakeToken();
  const fake = (): FakeGitHub => new FakeGitHub({
    login: 'deck-owner', token,
    repos: [{ owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'a.txt', text: 'Front|Back\nx|y\n' }] }],
  });

  /** Everything a page can persist or show, as text, to search for the token. */
  async function everythingStored(): Promise<string> {
    const parts: string[] = [location.href, document.cookie, document.title];
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i) ?? '';
        parts.push(k, store.getItem(k) ?? '');
      }
    }
    for (const info of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(info.name ?? '');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      for (const name of Array.from(db.objectStoreNames)) {
        const all = await new Promise<unknown[]>((resolve, reject) => {
          const req = db.transaction(name).objectStore(name).getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        parts.push(JSON.stringify(all));
      }
      db.close();
    }
    return parts.join('\n');
  }

  describe('the token lives in memory only (S17)', () => {
    let logged: unknown[][];
    beforeEach(() => {
      logged = [];
      for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
        vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged.push(args); });
      }
    });
    afterEach(() => signOut());

    it('signs in with a login and token, and shows the login, never the token', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      await expect(signIn('deck-owner', token)).resolves.toEqual({ login: 'deck-owner', classic: false });
      expect(signedIn()).toBe('deck-owner');
      expect(gh.calls).toEqual([{ method: 'GET', path: '/user', authorized: true }]);
    });

    it('writes the token to no storage, URL or log', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await signIn('deck-owner', token);
      await readText({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' }, 'a.txt');
      expect(await everythingStored()).not.toContain(token);
      expect(JSON.stringify(logged)).not.toContain(token);
    });

    it('sends it with requests for its owner\'s repos, and with no others', async () => {
      const gh = new FakeGitHub({
        login: 'deck-owner', token,
        repos: [
          { owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'a.txt', text: 'x' }] },
          { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: 'b.txt', text: 'y' }] },
        ],
      });
      vi.stubGlobal('fetch', gh.fetch);
      await signIn('Deck-Owner', token);
      await readText({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' }, 'a.txt');
      await readText({ owner: 'a-course', repo: 'decks', branch: 'main' }, 'b.txt');
      expect(gh.calls.map((c) => [c.path, c.authorized])).toEqual([
        ['/user', true],
        ['/repos/deck-owner/private-decks/contents/a.txt', true],
        ['/repos/a-course/decks/contents/b.txt', false],
      ]);
    });

    it('keeps nothing, and names no token, when GitHub refuses it', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      const wrong = fakeToken();
      const err = await signIn('deck-owner', wrong).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(Error);
      expect(String((err as Error).message)).not.toContain(wrong);
      expect(String((err as Error).stack)).not.toContain(wrong);
      expect(signedIn()).toBeNull();
      expect(JSON.stringify(logged)).not.toContain(wrong);
    });

    it('refuses a token that belongs to another login', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await expect(signIn('someone-else', token)).rejects.toThrow('That token belongs to deck-owner, not someone-else.');
      expect(signedIn()).toBeNull();
    });

    it('forgets the token on sign-out, and requests go without it', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      const changes = vi.fn();
      const stop = onAuthChange(changes);
      await signIn('deck-owner', token);
      signOut();
      stop();
      expect(signedIn()).toBeNull();
      expect(changes).toHaveBeenCalledTimes(2);
      await expect(readText({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' }, 'a.txt')).rejects.toThrow();
      expect(gh.calls.at(-1)?.authorized).toBe(false);
    });

    it('says when the token is a classic one, which reaches every repo the account can (council S18)', async () => {
      vi.stubGlobal('fetch', new FakeGitHub({ login: 'deck-owner', token, classicToken: true, repos: [] }).fetch);
      await expect(signIn('deck-owner', token)).resolves.toEqual({ login: 'deck-owner', classic: true });
    });

    it('asks for both fields', async () => {
      await expect(signIn(' ', token)).rejects.toThrow('Enter your GitHub login and a token.');
      await expect(signIn('deck-owner', '')).rejects.toThrow('Enter your GitHub login and a token.');
    });
  });
  ```

  `src/github/client.test.ts` (S18, S27; council S7, S17, R11, R17):

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { request } from './client';
  import { HostRefusedError, RateLimitError, signIn, signOut, StatusError } from './index';

  const token = fakeToken();

  async function signInWithFake(): Promise<ReturnType<typeof vi.fn<typeof fetch>>> {
    const gh = new FakeGitHub({ login: 'deck-owner', token, repos: [] });
    const spy = vi.fn<typeof fetch>(gh.fetch);
    vi.stubGlobal('fetch', spy);
    await signIn('deck-owner', token);
    spy.mockClear();
    return spy;
  }

  describe('with a token held, requests go to api.github.com only (S18)', () => {
    afterEach(() => signOut());

    it.each([
      'https://example.com/repos/deck-owner/x',
      '//example.com/repos/deck-owner/x',
      'http://api.github.com/repos/deck-owner/x',
      'https://api.github.com.example.com/repos/deck-owner/x',
      'https://api.github.com:8443/repos/deck-owner/x',
      'data:text/plain,hello',
    ])('refuses %s before it is sent', async (target) => {
      const spy = await signInWithFake();
      await expect(request(target)).rejects.toBeInstanceOf(HostRefusedError);
      await expect(request(target, {}, token)).rejects.toBeInstanceOf(HostRefusedError);
      expect(spy).not.toHaveBeenCalled();
    });

    it('says what it refused, and never the token', async () => {
      await signInWithFake();
      const err = await request('https://example.com/x', {}, token).catch((e: unknown) => e);
      expect((err as Error).message).toBe('Refused a request outside https://api.github.com.');
      expect((err as Error).message).not.toContain(token);
    });

    it('never follows a redirect while it carries the token', async () => {
      const spy = vi.fn<typeof fetch>(async () => ({ type: 'opaqueredirect', ok: false, status: 0, headers: new Headers() }) as Response);
      vi.stubGlobal('fetch', spy);
      await expect(request('/repos/deck-owner/x', {}, token)).rejects.toBeInstanceOf(HostRefusedError);
      expect(spy.mock.calls[0]?.[1]?.redirect).toBe('manual');
    });

    it('keeps nothing in the browser\'s cache while it carries the token, and revalidates without it (council S7)', async () => {
      const spy = await signInWithFake();
      await request('/repos/deck-owner/x').catch(() => undefined);
      expect(spy.mock.calls[0]?.[1]?.cache).toBe('no-store');
      await request('/repos/a-course/x').catch(() => undefined);
      expect(spy.mock.calls[1]?.[1]?.cache).toBe('no-cache');
    });

    it.each([
      '/repos/a-course/../deck-owner/x',
      '/repos/a-course/%2e%2e/deck-owner/x',
      '/repos/a-course/./x',
      '/repos/deck-owner\\x',
    ])('refuses %s, a path with a dot segment or a backslash (council S17)', async (target) => {
      const spy = await signInWithFake();
      await expect(request(target)).rejects.toBeInstanceOf(HostRefusedError);
      expect(spy).not.toHaveBeenCalled();
    });

    it('takes the owner from the path as GitHub will read it', async () => {
      const spy = await signInWithFake();
      await request('/repos/Deck-Owner/x').catch(() => undefined);
      await request('/repos/deck%2Downer/x').catch(() => undefined);
      for (const call of spy.mock.calls) expect(new Headers(call[1]?.headers).get('Authorization')).toBe(`Bearer ${token}`);
    });
  });

  describe('GitHub\'s hourly limit (S27)', () => {
    it('reached without a token: a RateLimitError with the time it resets', async () => {
      const reset = new Date(2026, 11, 1, 14, 5);
      const spy = vi.fn<typeof fetch>(async () => new Response('{"message":"API rate limit exceeded"}', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset.getTime() / 1000) },
      }));
      vi.stubGlobal('fetch', spy);
      const err = await request('/repos/a-course/decks/git/trees/main?recursive=1').catch((e: unknown) => e);
      expect(err).toBeInstanceOf(RateLimitError);
      expect((err as RateLimitError).resetAt).toEqual(reset);
      expect(new Headers(spy.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
    });

    it.each([403, 429])('a %i with retry-after is the secondary limit: try again after that (council R17)', async (status) => {
      vi.useFakeTimers({ now: new Date(2026, 11, 1, 14, 0) });
      try {
        vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('{"message":"You have exceeded a secondary rate limit."}', { status, headers: { 'retry-after': '120' } })));
        const err = await request('/repos/a-course/decks').catch((e: unknown) => e);
        expect(err).toBeInstanceOf(RateLimitError);
        expect((err as RateLimitError).resetAt).toEqual(new Date(2026, 11, 1, 14, 2));
        expect((err as RateLimitError).secondary).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('any other refusal', () => {
    it('carries GitHub\'s own sentence, and its status', async () => {
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('{"message":"Protected branch update failed for refs/heads/main."}', { status: 422 })));
      const err = await request('/repos/a-course/decks/git/refs/heads/main', { method: 'PATCH' }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(StatusError);
      expect((err as StatusError).status).toBe(422);
      expect((err as StatusError).message).toBe('GitHub answered 422 for /repos/a-course/decks/git/refs/heads/main: Protected branch update failed for refs/heads/main.');
    });

    it('without a sentence, says the status and the path', async () => {
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('oops', { status: 500 })));
      await expect(request('/repos/a-course/decks')).rejects.toThrow('GitHub answered 500 for /repos/a-course/decks.');
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/github/token.test.ts`, then
  `make test ARGS=src/github/client.test.ts`. Expected: FAIL, `TypeError: signIn is not a function`
  in both. The first S27 test passes already on Phase 1's code: it pins it.
- [ ] **Step 3: Write the code.**

  In `src/github/errors.ts`, replace

  ```ts
  export class RateLimitError extends Error {
    readonly resetAt: Date;

    constructor(resetAt: Date) {
      // The reset time in the device's own time, as the Library says it.
      super(`GitHub's hourly request limit is used up; it resets at ${resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
      this.name = 'RateLimitError';
      this.resetAt = resetAt;
    }
  }
  ```

  with

  ```ts
  export class RateLimitError extends Error {
    readonly resetAt: Date;
    /** GitHub's secondary limit (a 403 or 429 with retry-after): try again at resetAt. */
    readonly secondary: boolean;

    constructor(resetAt: Date, secondary = false) {
      // The time in the device's own time, as the Library says it.
      const time = resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      super(secondary ? `GitHub asked this app to slow down; try again after ${time}.` : `GitHub's hourly request limit is used up; it resets at ${time}.`);
      this.name = 'RateLimitError';
      this.resetAt = resetAt;
      this.secondary = secondary;
    }
  }
  ```

  In `src/github/errors.ts`, replace

  ```ts
  /** Any other answer GitHub refused with: its status and the path, never a header or the body. */
  export class StatusError extends Error {
    readonly status: number;

    constructor(status: number, path: string) {
      super(`GitHub answered ${status} for ${path}.`);
      this.name = 'StatusError';
      this.status = status;
    }
  }
  ```

  with

  ```ts
  /** Any other answer GitHub refused with: its status, the path, and GitHub's own sentence when it sent one (never a header). */
  export class StatusError extends Error {
    readonly status: number;
    readonly detail: string | undefined;

    constructor(status: number, path: string, detail?: string) {
      super(detail === undefined ? `GitHub answered ${status} for ${path}.` : `GitHub answered ${status} for ${path}: ${detail}`);
      this.name = 'StatusError';
      this.status = status;
      this.detail = detail;
    }
  }
  ```

  Add to the end of `src/github/errors.ts`:

  ```ts
  // Phase 7. No message ever carries the token: messages name a repo, a path or a host only.

  /** Reading needs a token GitHub accepts: none held for the repo's owner, or the one held was refused. */
  export class AuthRequiredError extends Error {
    constructor(message: string, options?: ErrorOptions) {
      super(message, options);
      this.name = 'AuthRequiredError';
    }
  }

  /**
   * A file changed on GitHub since it was loaded (`path` names it), or the branch moved during the
   * commit (`path` undefined). Nothing was written.
   */
  export class ConflictError extends Error {
    readonly path: string | undefined;

    constructor(message: string, options?: ErrorOptions & { path?: string }) {
      super(message, options);
      this.name = 'ConflictError';
      this.path = options?.path;
    }
  }

  /** A request that would have left api.github.com, or whose path was malformed, refused before it was sent. */
  export class HostRefusedError extends Error {
    constructor(message = 'Refused a request outside https://api.github.com.') {
      super(message);
      this.name = 'HostRefusedError';
    }
  }
  ```

  `src/github/token.ts`:

  ```ts
  // The GitHub token, held in this module's memory and nowhere else (AGENTS.md, This project): never
  // in localStorage, sessionStorage, IndexedDB, a URL, a log or an error message. It goes when the tab
  // closes or on signOut(). Held per owner (the login, in lower case), so more owners can be added later.
  // Only src/github/ imports this file; the barrel exports signedIn(), never the token.

  const held = new Map<string, { login: string; token: string }>();
  const listeners = new Set<() => void>();

  function changed(): void {
    for (const listener of listeners) listener();
  }

  export function holdToken(login: string, token: string): void {
    held.set(login.toLowerCase(), { login, token });
    changed();
  }

  export function tokenFor(owner: string): string | undefined {
    return held.get(owner.toLowerCase())?.token;
  }

  export function heldLogin(): string | null {
    for (const { login } of held.values()) return login;
    return null;
  }

  export function forgetTokens(): void {
    held.clear();
    changed();
  }

  /** Calls `listener` whenever a token is held or forgotten; returns the unsubscribe. */
  export function onTokenChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  ```

  `src/github/client.ts`, the whole file after this task (Phase 1's idle deadline, `readBody` and
  its rate-limit rules are Phase 1's, kept as they are):

  ```ts
  // The only code in the app that makes network requests. Every request goes through request(),
  // which can reach api.github.com and nowhere else (Tier 1).
  import { AuthRequiredError, HostRefusedError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
  import { tokenFor } from './token';

  export const API_ORIGIN = 'https://api.github.com';
  /**
   * How long a request may go with nothing from GitHub before it is abandoned: first for the
   * headers, then between parts of the body. An idle deadline, not a total one, so a 10 MB file on a
   * slow but steady link is read in full.
   */
  export const REQUEST_TIMEOUT_MS = 30_000;

  /** GitHub's rate-limit window: a limit with no reset time resets within this. */
  const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

  /** True when a path would leave the API's own paths: a // start, a backslash, or a . or .. segment. */
  function unsafePath(path: string): boolean {
    // new URL() silently drops tabs and line breaks and trims control characters and spaces at the
    // ends, which can turn "/.\t./x" into a dot segment after this check: refuse them all, raw.
    for (let i = 0; i < path.length; i += 1) {
      const code = path.charCodeAt(i);
      if (code <= 0x20 || code === 0x7f) return true;
    }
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

  /** The token held for the owner a normalised path names (`/repos/{owner}/…`), if any (council S17). */
  export function tokenForPath(pathname: string): string | undefined {
    const owner = /^\/repos\/([^/]+)(?:\/|$)/.exec(pathname)?.[1];
    if (owner === undefined) return undefined;
    try {
      return tokenFor(decodeURIComponent(owner));
    } catch {
      return undefined;
    }
  }

  /**
   * Sends one request to GitHub's API. `path` starts with "/" and may carry a query; anything that
   * could leave the API's paths is refused before it is sent. No cookies, no referrer, and at most
   * REQUEST_TIMEOUT_MS with nothing from GitHub. The token (the third argument, or by default the one
   * held for the owner the normalised path names) goes in `Authorization: Bearer …`; with it, no
   * redirect is followed and nothing is kept in the browser's cache (`no-store`, council S7); without
   * it, every answer is revalidated (`no-cache`), so a save never works from a stale copy. Errors: an
   * unsafe path or another origin is HostRefusedError; a 404 is NotFoundError; a 401 is
   * AuthRequiredError; a 403 or 429 for the rate limit (no requests left, or a retry-after) is
   * RateLimitError (`secondary` when GitHub says when to retry, council R17); a timeout is
   * RequestTimeoutError; any other failure is StatusError, with GitHub's own sentence (council R11),
   * never a header.
   */
  export async function request(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
    return send(path, init, token, async (response) => response);
  }

  /**
   * One request, with an idle deadline running until `read` has finished with the response: it starts
   * again whenever `read` calls `arrived` for a part of the body, so a body that stalls after its
   * headers is abandoned too, and one that keeps arriving is not. A refusal's body (GitHub's sentence)
   * is read under the same deadline. `read` runs only for an OK answer.
   */
  async function send<T>(
    path: string,
    init: RequestInit,
    token: string | undefined,
    read: (response: Response, path: string, arrived: () => void) => Promise<T>,
  ): Promise<T> {
    if (unsafePath(path)) throw new HostRefusedError();
    const url = new URL(path, API_ORIGIN);
    if (url.origin !== API_ORIGIN) throw new HostRefusedError();
    const auth = token ?? tokenForPath(url.pathname);
    const headers = new Headers(init.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');
    if (auth !== undefined) headers.set('Authorization', `Bearer ${auth}`);

    const timeout = new AbortController();
    const expire = () => timeout.abort(new RequestTimeoutError());
    let timer = setTimeout(expire, REQUEST_TIMEOUT_MS);
    /** Something came from GitHub: the deadline starts again. */
    const arrived = (): void => {
      if (timeout.signal.aborted) return;
      clearTimeout(timer);
      timer = setTimeout(expire, REQUEST_TIMEOUT_MS);
    };
    const outer = init.signal;
    if (outer) {
      if (outer.aborted) timeout.abort(outer.reason);
      else outer.addEventListener('abort', () => timeout.abort(outer.reason), { once: true });
    }
    // Rejects when the deadline or the caller aborts, even if a stalled body ignores the signal.
    const aborted = new Promise<never>((_resolve, reject) => {
      const fail = (): void => reject(timeout.signal.reason);
      if (timeout.signal.aborted) fail();
      else timeout.signal.addEventListener('abort', fail, { once: true });
    });
    aborted.catch(() => undefined);
    try {
      return await Promise.race([exchange(url, init, headers, auth, timeout.signal, arrived, (response, pathname) => read(response, pathname, arrived)), aborted]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function exchange<T>(
    url: URL,
    init: RequestInit,
    headers: Headers,
    auth: string | undefined,
    signal: AbortSignal,
    arrived: () => void,
    read: (response: Response, path: string) => Promise<T>,
  ): Promise<T> {
    // Set after the caller's `init`, so no caller can loosen either. With the token, `no-store`: nothing
    // authenticated reaches the disk cache (council S7). Without it, `no-cache`: GitHub answers with
    // max-age=60, and an answer from the browser's cache could hide a log another device committed in the
    // last minute (the Phase 2 end council's reliability 2; Phase 2 Q&A R29). Every answer is revalidated
    // by its ETag instead; a 304 still counts toward the 60 requests an hour.
    const response = await fetch(url, {
      ...init,
      headers,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: auth === undefined ? 'no-cache' : 'no-store',
      redirect: auth === undefined ? 'follow' : 'manual',
      signal,
    });
    if (response.type === 'opaqueredirect') {
      throw new HostRefusedError(`GitHub redirected ${url.pathname}; a request carrying the token never follows a redirect.`);
    }
    if (response.ok) return read(response, url.pathname);

    if (response.status === 404) throw new NotFoundError(`GitHub has nothing at ${url.pathname}.`);
    if (response.status === 401) throw new AuthRequiredError("GitHub refused the token. Sign in again with one that hasn't expired.");
    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      const retryAfter = Number(response.headers.get('retry-after'));
      if (remaining === '0' && reset > 0) throw new RateLimitError(new Date(reset * 1000));
      if (retryAfter > 0) throw new RateLimitError(new Date(Date.now() + retryAfter * 1000), true);
      // No requests left and no reset time: GitHub's window is an hour, so that is the latest it resets.
      if (remaining === '0') throw new RateLimitError(new Date(Date.now() + RATE_LIMIT_WINDOW_MS));
    }
    throw new StatusError(response.status, url.pathname, await githubMessage(response, arrived));
  }

  /** The body as text, read part by part, calling `arrived` as each part comes. */
  async function readBody(response: Response, arrived: () => void): Promise<string> {
    if (!response.body) return response.text();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      arrived();
      text += decoder.decode(value, { stream: true });
    }
  }

  /** GitHub's own sentence from a refused request's body, if it sent one: one line, at most 300 characters. */
  async function githubMessage(response: Response, arrived: () => void): Promise<string | undefined> {
    try {
      const body = JSON.parse(await readBody(response, arrived)) as { message?: unknown };
      return typeof body.message === 'string' ? body.message.replace(/\s+/g, ' ').trim().slice(0, 300) : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * request(), then the body as JSON, under the idle deadline. A body that isn't JSON gets a fixed
   * sentence, never a quote of it; its `cause` is the parser's SyntaxError (one file's failure, to a
   * refresh), or the reader's TypeError when the body was cut off (the connection's).
   */
  export async function requestJson<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
    return send(path, init, token, async (response, pathname, arrived) => {
      try {
        return JSON.parse(await readBody(response, arrived)) as T;
      } catch (error) {
        if (error instanceof RequestTimeoutError) throw error;
        throw new Error(`GitHub's answer (${response.status}) for ${pathname} wasn't valid JSON.`, { cause: error });
      }
    });
  }
  ```

  In `src/ui/library/refresh.test.ts` (Phase 1's "M1: GitHub answering %i stops the refresh …"),
  a 401 now says what to do about it; replace

  ```ts
        expect(errorMessage(error)).toBe(`GitHub answered ${status} for /repos/learner/${repo}/contents/b.txt.`);
  ```

  with

  ```ts
        // A 401 is AuthRequiredError from Phase 7 on; it still stops the refresh (not one file's failure).
        expect(errorMessage(error)).toBe(status === 401 ? "GitHub refused the token. Sign in again with one that hasn't expired." : `GitHub answered ${status} for /repos/learner/${repo}/contents/b.txt.`);
  ```

  `src/github/auth.ts`:

  ```ts
  import { request } from './client';
  import { AuthRequiredError } from './errors';
  import { forgetTokens, heldLogin, holdToken, onTokenChange } from './token';

  /**
   * Checks the token with GitHub (GET /user) and, if it belongs to `login`, holds it in memory for
   * that owner. `classic` is true when GitHub reports OAuth scopes for it (`X-OAuth-Scopes`): a
   * classic token, which reaches every repo the account can, where a fine-grained one reaches only
   * the repos it names. Throws AuthRequiredError, naming the login but never the token, when GitHub
   * refuses it or it belongs to someone else.
   */
  export async function signIn(login: string, token: string): Promise<{ login: string; classic: boolean }> {
    const name = login.trim();
    const secret = token.trim();
    if (name === '' || secret === '') throw new AuthRequiredError('Enter your GitHub login and a token.');
    const response = await request('/user', {}, secret);
    const user = (await response.json()) as { login?: unknown };
    if (typeof user.login !== 'string') throw new AuthRequiredError('GitHub sent no login for that token.');
    if (user.login.toLowerCase() !== name.toLowerCase()) {
      throw new AuthRequiredError(`That token belongs to ${user.login}, not ${name}.`);
    }
    holdToken(user.login, secret);
    return { login: user.login, classic: (response.headers.get('x-oauth-scopes') ?? '').trim() !== '' };
  }

  /** Forgets every token held. */
  export function signOut(): void {
    forgetTokens();
  }

  /** The login signed in, never the token; null when signed out. */
  export function signedIn(): string | null {
    return heldLogin();
  }

  /** Calls `listener` on every sign-in and sign-out; returns the unsubscribe. For React's useSyncExternalStore. */
  export function onAuthChange(listener: () => void): () => void {
    return onTokenChange(listener);
  }
  ```

  In `src/github/index.ts`, replace

  ```ts
  export { FileTooLargeError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
  ```

  with

  ```ts
  export { AuthRequiredError, ConflictError, FileTooLargeError, HostRefusedError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
  ```

  and add to its end (`token.ts` is never exported):

  ```ts
  export { onAuthChange, signIn, signOut, signedIn } from './auth';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 hold the token in memory and send it only to api.github.com

  Sign-in checks the token with GET /user and holds it in one module's memory, keyed by
  owner; nothing writes it to storage, a URL, a log or an error message (S17), and a classic token is
  reported so the page can warn. request() sends it only with its owner's repos, reading the owner
  from the normalised path and refusing dot segments and backslashes; it refuses any origin but
  api.github.com before fetch (S18), and follows no redirect and caches nothing while carrying the
  token; every other answer is still revalidated, as Phase 2 made it (R29). A 403 with retry-after
  is GitHub's secondary limit, and any other refusal carries GitHub's own sentence (council S7, S17,
  R11, R17).

  New tests failed first with: TypeError: signIn is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/token.ts src/github/auth.ts src/github/errors.ts src/github/client.ts src/github/index.ts src/github/token.test.ts src/github/client.test.ts src/ui/library/refresh.test.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** the token lives in `token.ts`'s Map and the one request header; grep the diff for `localStorage`, `sessionStorage`, `indexedDB`, `console.` and any string built from the token besides the header. Messages name a login, a path or a host; GitHub's `detail` is its own sentence, capped.
  - **Permissions:** the token goes only with its owner's `/repos/{owner}/…` paths, the owner read from the normalised path, and with `/user` at sign-in (tests "sends it with requests for its owner's repos, and with no others", "takes the owner from the path as GitHub will read it").
  - **Network exposure:** each refused form has a test: another host, protocol-relative, `http:`, a look-alike host, another port, `data:`, `..`, `%2e%2e`, `.`, a backslash; no redirect is followed and nothing is cached while signed in.
  - **Failing closed:** a refused path throws before `fetch`; a refused or mismatched token holds nothing; an unreadable `/user` answer holds nothing.
  - **Injection:** the owner only selects a token; URLs come from `new URL(path, API_ORIGIN)` after Phase 1's and these path checks, never by joining a host.
  - **Logging:** nothing in `src/github` logs; the test spies every console level through sign-in, success and failure.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 4–10 consume `signIn`, `signedIn`, `onAuthChange`, `tokenFor`, the errors and `request`'s third parameter; Task 11 (the deck commits moved from Phases 3 and 5) consumes `ConflictError.path`, `StatusError.detail` and `RateLimitError.secondary`. Rewrite any listing the build changed.

  Docs: `docs/architecture.md`'s `src/github` block, each line within 160 characters (`src/architecture.test.ts`). `signIn`'s `classic` and `ConflictError.path` are on the page already. Replace the `RateLimitError` and `StatusError` lines, and add `onAuthChange` and a comment on `request`'s token parameter after the `signedIn` line:

  ```ts
  export class RateLimitError extends Error { resetAt: Date; secondary: boolean }  // its message gives resetAt in local time; secondary: retry-after
  export class StatusError extends Error { status: number; detail: string | undefined }  // any other refusal: status, path, GitHub's one-line sentence
  export function onAuthChange(listener: () => void): () => void;        // called when a token is held or forgotten; returns its unsubscribe
  // request() and requestJson() take a token as a third parameter, for src/github's own files only: the barrel does not export them
  ```

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 3: The memory-only token, sent only to api.github.com

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 3: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 3: CI red`).

  Carried here from Phase 1, on files this task touches (fix now if cheap, else the phase-end list): Task 13's "the outer abort listener is never removed" and rereview 4a's note that a body cut off partway reads "GitHub's answer (200) … wasn't valid JSON", which misnames the cause (`client.ts`; the refresh still stops rightly); phase end step 1's "the hard-coded '30 seconds'" in `RequestTimeoutError`'s sentence (`errors.ts`, beside `REQUEST_TIMEOUT_MS`); Task 13's Standards M6–M14 that concern `src/github` (`task-13-review-standards.md`).

***

### Task 4: Private repos, write access, and whether a repo is public

> **Forward (Phase 3, Task 0c):** the trimmed page already lists `isPublicRepo`, without a comment, and `canWrite` has none, so the docs line replaces both lines (each within 160 characters) instead of "adding" one and changing a comment.

> **Forward (Phase 2, Task 9's close):** Phase 2's Task 9 (1cf5137, standards I4) made `repo.ts` keep
> GitHub's whole answer for a repo (`answers`, `repoAnswer`), which `defaultBranch` and the new
> `forkOf` both read. So this task's `repo.ts` edits quote `const answers = …` and `repoAnswer`'s
> request, where they quoted `const branches = …` and `defaultBranch`'s own request; `hiddenRepo` now
> wraps that one request, so both functions say "sign in" for a private repo. Nothing else here changed.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 3 (Phase 2 Q&A item 3). Task 1's
> `make verify-github` answers this task's open question with Dan's tokens (whether
> `permissions.push` follows a fine-grained token's own grant): correct `canWrite` and its test from
> his results before this task is built. Phase 2's Task 0a dropped `repo.ts`'s `repoPath` alias
> (Phase 2 start council, simplicity 9), so this task's `repo.ts` edits quote `repoApiPath(ref)`.
>
> **Forward (Phase 1 end):** `access.ts` keys its answers with Phase 2's Task 0a's `repoKey` and asks
> for `repoApiPath(ref)`, rather than a fourth hand-built copy of each.

**Tier:** 1 · **Scenarios:** S19 (the unit part); S60 (whether a repo is public) · **Council:** G3

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 3 (listing-run.md): `access.test.ts` 6 of 6, Phase 1's `read.test.ts` green with its one edit below; the expected failure seen first; `tsc --noEmit` and ESLint clean. Run again at Phase 7's start, against the code as Phase 6 leaves it.

**Files:**
- Create: `src/github/access.ts` (`canWrite`, `isPublicRepo`)
- Modify: `src/github/repo.ts` (a repo hidden without a token reads as "sign in to read this
  repo", from `defaultBranch` and `listTree`), `src/github/read.test.ts` (one of Phase 1's tests,
  whose expectation this changes),
  `src/github/index.ts`
- Test: `src/github/access.test.ts`

**Interfaces:**
- Consumes: Task 3's `tokenFor`, `onTokenChange`, `requestJson`, `AuthRequiredError`; Phase 1's
  `NotFoundError`, `StatusError`, `defaultBranch`, `listTree`, `listFiles`, `RepoRef`
  (`src/github/types.ts`).
- Produces: `canWrite(ref: RepoRef): Promise<boolean>`. No token for `ref.owner` is false without a
  request; otherwise `GET /repos/{owner}/{repo}`'s `permissions.push === true`, false on a 404.
  **Added:** `isPublicRepo(ref: RepoRef): Promise<boolean>`, `private === false` from the same
  answer. Both are asked once per repo until the sign-in changes. `defaultBranch(ref)`,
  `listTree(ref)` and so `listFiles(ref)` throw `AuthRequiredError` with the message `<owner>/<repo> wasn't found. If it's
  private, sign in to read this repo.` when GitHub answers 404 and no token is held for the owner.

Phase 1's Library calls `defaultBranch` before `listFiles` (`refreshRepo`), so both map the 404:
`defaultBranch` in its promise, `listTree` (which `listFiles` reads) in its catch.
Phase 1's test "maps a 404 to NotFoundError" listed a missing repo without a token, which now reads
as `AuthRequiredError` (S19); it moves to a missing file, still `NotFoundError`.

**Checked by Task 1 (`make verify-github`, run by Dan):** GitHub's docs don't say whether
`permissions.push` reflects a fine-grained token's own grant or only the user's role. Task 1's
`push-read-write` and `push-read-only` lines answer it with a token holding "Contents: Read and
write" and one holding "Contents: Read-only"; record the answer here. If it is the role only,
`canWrite` stays, and a commit's 403 shows GitHub's sentence (`StatusError.detail`): it fails closed,
the reviews stay unsaved (start council, security 4). Rule on it then and log the ruling.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/github/access.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { AuthRequiredError, canWrite, defaultBranch, isPublicRepo, listFiles, NotFoundError, signIn, signOut } from './index';

  const token = fakeToken();
  const fake = (): FakeGitHub => new FakeGitHub({
    login: 'deck-owner', token,
    repos: [
      { owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'hsk1/a.txt', text: 'x' }, { path: 'README.md', text: 'y' }] },
      { owner: 'deck-owner', repo: 'public-decks', branch: 'main', files: [] },
      { owner: 'a-course', repo: 'decks', branch: 'main', files: [] },
    ],
  });
  afterEach(() => signOut());

  describe('a private repo (S19, the unit part)', () => {
    it('without a token: "sign in to read this repo", whether or not the branch is named', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      const err = await listFiles({ owner: 'deck-owner', repo: 'private-decks' }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AuthRequiredError);
      expect((err as Error).message).toBe('deck-owner/private-decks wasn\'t found. If it\'s private, sign in to read this repo.');
      await expect(listFiles({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' })).rejects.toBeInstanceOf(AuthRequiredError);
      await expect(defaultBranch({ owner: 'deck-owner', repo: 'private-decks' })).rejects.toBeInstanceOf(AuthRequiredError);
    });

    it('with a token: listed', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await signIn('deck-owner', token);
      const files = await listFiles({ owner: 'deck-owner', repo: 'private-decks', folder: 'hsk1' });
      expect(files.map((f) => f.path)).toEqual(['hsk1/a.txt']);
    });

    it('signed in, a repo that isn\'t there is still not found', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await signIn('deck-owner', token);
      await expect(listFiles({ owner: 'deck-owner', repo: 'no-such-repo' })).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('canWrite', () => {
    it('is false without a token for the owner, with no request', async () => {
      const spy = vi.fn<typeof fetch>(fake().fetch);
      vi.stubGlobal('fetch', spy);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(false);
      expect(spy).not.toHaveBeenCalled();
    });

    it('follows GitHub\'s push permission, asking once per repo until the sign-in changes', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      await signIn('deck-owner', token);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(true);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(true);
      expect(gh.calls.filter((c) => c.path === '/repos/deck-owner/public-decks')).toHaveLength(1);
      expect(await canWrite({ owner: 'a-course', repo: 'decks' })).toBe(false);
      expect(await canWrite({ owner: 'deck-owner', repo: 'no-such-repo' })).toBe(false);
      signOut();
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(false);
    });
  });

  describe('isPublicRepo', () => {
    it('says whether anyone can read the repo, so committed progress there would be public (council G3)', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      await signIn('deck-owner', token);
      expect(await isPublicRepo({ owner: 'deck-owner', repo: 'public-decks' })).toBe(true);
      expect(await isPublicRepo({ owner: 'deck-owner', repo: 'private-decks' })).toBe(false);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(true);
      expect(gh.calls.filter((c) => c.path === '/repos/deck-owner/public-decks')).toHaveLength(1);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/access.test.ts`. Expected:
  FAIL, `TypeError: canWrite is not a function`, and `expected NotFoundError: GitHub has nothing at
  /repos/deck-owner/private-decks. to be an instance of AuthRequiredError`.
- [ ] **Step 3: Write the code.** `src/github/access.ts`:

  ```ts
  import { requestJson } from './client';
  import { NotFoundError } from './errors';
  import { repoApiPath, repoKey } from './ref';
  import type { RepoRef } from './types';
  import { onTokenChange, tokenFor } from './token';

  // What GitHub says about each repo, for this sign-in; a sign-in or sign-out starts over.
  const answers = new Map<string, Promise<{ push: boolean; public: boolean }>>();
  onTokenChange(() => answers.clear());

  function repoAccess(ref: RepoRef): Promise<{ push: boolean; public: boolean }> {
    const key = repoKey(ref);
    let answer = answers.get(key);
    if (!answer) {
      answer = requestJson<{ private?: boolean; permissions?: { push?: boolean } }>(repoApiPath(ref)).then(
        (repo) => ({ push: repo.permissions?.push === true, public: repo.private === false }),
        (error: unknown) => {
          if (error instanceof NotFoundError) return { push: false, public: false };
          throw error;
        },
      );
      answer.catch(() => answers.delete(key));
      answers.set(key, answer);
    }
    return answer;
  }

  /**
   * Whether the token held for the repo's owner can write to it: GitHub's `permissions.push` for
   * the repo. No token for that owner means no, without a request.
   */
  export async function canWrite(ref: RepoRef): Promise<boolean> {
    if (tokenFor(ref.owner) === undefined) return false;
    return (await repoAccess(ref)).push;
  }

  /** Whether anyone can read the repo, so progress committed there is public (asked with the token, when one is held). */
  export async function isPublicRepo(ref: RepoRef): Promise<boolean> {
    return (await repoAccess(ref)).public;
  }
  ```

  In `src/github/repo.ts`, replace

  ```ts
  import { FileTooLargeError, NotFoundError, StatusError } from './errors';
  ```

  with

  ```ts
  import { AuthRequiredError, FileTooLargeError, NotFoundError, StatusError } from './errors';
  import { tokenFor } from './token';
  ```

  then replace

  ```ts
  const answers = new Map<string, Promise<RepoAnswer>>();
  ```

  with

  ```ts
  const answers = new Map<string, Promise<RepoAnswer>>();

  /** GitHub answers 404 for a private repo read without a token: say that, rather than "not found". */
  function hiddenRepo(ref: RepoRef, error: unknown): unknown {
    if (error instanceof NotFoundError && tokenFor(ref.owner) === undefined) {
      return new AuthRequiredError(`${ref.owner}/${ref.repo} wasn't found. If it's private, sign in to read this repo.`, { cause: error });
    }
    return error;
  }
  ```

  then replace

  ```ts
      answer = requestJson<RepoAnswer>(repoApiPath(ref));
  ```

  with

  ```ts
      answer = requestJson<RepoAnswer>(repoApiPath(ref)).catch((error: unknown) => {
        throw hiddenRepo(ref, error);
      });
  ```

  and, in `listTree`'s catch (Phase 1's: a 409 is an empty repo),

  ```ts
      if (error instanceof StatusError && error.status === 409) return { files: [], truncated: false };
      throw error;
  ```

  with

  ```ts
      if (error instanceof StatusError && error.status === 409) return { files: [], truncated: false };
      throw hiddenRepo(ref, error);
  ```

  In `src/github/read.test.ts`, the test "maps a 404 to NotFoundError" reads a missing file instead
  of listing a missing repo without a token. Replace

  ```ts
      await expect(listFiles({ owner: 'learner', repo: 'missing', branch: 'main' })).rejects.toBeInstanceOf(NotFoundError);
  ```

  with

  ```ts
      await expect(readText({ owner: 'learner', repo: 'missing', branch: 'main' }, 'a.txt')).rejects.toBeInstanceOf(NotFoundError);
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { canWrite, isPublicRepo } from './access';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 read private repos signed in, and ask whether the token can write

  Without a token, a repo GitHub hides reads as "sign in to read this repo" rather than
  "not found", from defaultBranch and listFiles alike (S19). canWrite asks GitHub for the repo's push
  permission, and isPublicRepo whether anyone can read it, once per repo per sign-in; no token for the
  owner is no, without a request. Saving uses both: whose log counts, and whether to ask before the
  first commit to a public repo (council G3). Phase 1's 404 test moves to a missing file.

  New test failed first with: TypeError: canWrite is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/access.ts src/github/access.test.ts src/github/repo.ts src/github/read.test.ts src/github/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** no new place holds the token; `access.ts` caches booleans.
  - **Permissions:** `canWrite` answers only for the token's owner; any other owner is false with no request; the cache empties on every sign-in and sign-out (test).
  - **Network exposure:** one `GET /repos/{owner}/{repo}` per repo per sign-in, through `request()`.
  - **Failing closed:** a 404 is "can't write" and "not public"; any other failure (offline, the rate limit) propagates rather than answering yes.
  - **Injection:** owner and repo are `encodeURIComponent`-ed into the path, by Phase 2's Task 0a's `repoApiPath`.
  - **Logging:** none added; the message names the repo only.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 6's specs quote the exact message; Tasks 7 and 8 consume `canWrite` and `isPublicRepo`; Task 11 (the editor's save, moved from Phase 5) uses `canWrite` to offer repos. Rewrite any listing the build changed.

  Docs: `docs/architecture.md`'s `src/github` block: `isPublicRepo` is on the page already, without a comment, and `canWrite` has none; replace both lines (each within 160 characters):

  ```ts
  export function isPublicRepo(ref: RepoRef): Promise<boolean>;          // `private === false` from GitHub's answer, asked once per repo per sign-in
  export function canWrite(ref: RepoRef): Promise<boolean>;              // push permission, asked once per repo per sign-in
  ```

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 4: Private repos, write access, and whether a repo is public

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 4: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 4: CI red`).

***

### Task 5: Commits through the Git Data API

> **Forward (Phase 3, Task 0c):** the page has no `commitFiles` comment line: the rule is the three comment lines above `FileChange`, whose last one ("any mismatch, or a 409/422 … throws ConflictError") is wrong now. The docs line replaces it with two lines, each within the 160 characters `src/architecture.test.ts` allows.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 4 (Phase 2 Q&A item 3). Task 1's
> `make verify-github` checks GitHub's real answers for a refused fast-forward, a protected branch and
> an empty repo: correct the tests' statuses and sentences from Dan's results before this task is
> built. From Phase 2's start council, for Phase 7's start to apply: security 7 (`commitFiles` refuses
> a path that fails `safeSegments`, has a `.git` segment or starts with `/`, before any request, a test
> each) and 9 (a `[skip ci]` line in every commit body, and a ruling on `#` and `@` in deck names).
>
> **Forward (Phase 1 end):** `commit.ts` builds its API path, branch segments and repo name with
> Phase 2's Task 0a's `repoApiPath`, `encodePath` and `repoName`, not by hand.

**Tier:** 1 · **Scenarios:** S24 (the check that never overwrites; Task 8 adds fetch, merge, retry)
· **Council:** R11 (only a refused fast-forward is a conflict), Y9 (`ConflictError.path`)

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 4 (listing-run.md): `commit.test.ts` 11 of 11; the expected failure seen first; `tsc --noEmit` and ESLint clean. Run again at Phase 7's start, against the code as Phase 6 leaves it.

GitHub's REST docs, read 2026-11-30: `GET …/git/ref/heads/{b}` (singular `ref`); `GET
…/git/commits/{sha}` (`tree.sha`); `GET …/git/trees/{sha}?recursive=1` (`truncated` past 100,000
entries or 7 MB); `POST …/git/blobs` (`encoding: "base64"`); `POST …/git/trees` (`base_tree`; an
entry with `sha: null` deletes, and deleting a path that isn't there is an error); `POST
…/git/commits` (`parents: [head]`); `PATCH …/git/refs/heads/{b}` (plural `refs`; `force: false`
allows a fast-forward only; 409 and 422 listed). **Checked by Task 1 (`make verify-github`, run
by Dan):** the status and sentence GitHub gives for a refused fast-forward (the fake says 422 "Update is not a fast
forward"), for a protected branch (council R11: unverified), and for the ref of an empty repository
(the docs don't tie it to 409). Correct the tests' statuses and the matched sentence if GitHub
answers otherwise. Each fails closed meanwhile: another status or sentence is a `StatusError`, never
retried, and nothing is overwritten (start council, security 4).

**Files:**
- Create: `src/github/commit.ts`
- Modify: `src/github/index.ts`
- Test: `src/github/commit.test.ts`

**Interfaces:**
- Consumes: Task 3's `request`, `requestJson`, `tokenFor`, `AuthRequiredError`, `ConflictError`,
  `StatusError`; Phase 1's `defaultBranch(ref)`, `RepoRef`.
- Produces (as `docs/architecture.md` gives them; Tasks 8 and 11 build on them):
  - `interface FileChange { path: string; content: string | Uint8Array | null; expectedSha?: string | null }`:
    content null deletes; `expectedSha` undefined, don't check; null, the file must not exist yet;
    a sha, the file must still have it. Paths are from the repo root.
  - `commitFiles(ref: RepoRef, changes: FileChange[], message: string): Promise<{ commitSha: string; shas: Record<string, string> }>`:
    one commit for every change; `shas`, each written path's new blob sha. An expected sha that
    doesn't match throws `ConflictError` with that `path`; a branch that moved meanwhile (GitHub's
    422 "not a fast forward") throws `ConflictError` with no path; any other refusal of the branch
    update is GitHub's `StatusError`, with its sentence, and is not a conflict (council R11).
    Nothing is written on the branch in any of these cases. No token for `ref.owner`:
    `AuthRequiredError`, nothing sent. A repo with no commits: `Error('<owner>/<repo> has no commits
    yet: add a README on GitHub first, then save again.')`.

The calls, in order: [`GET /repos/{o}/{r}` for the default branch, when `ref.branch` is unset] →
`GET git/ref/heads/{b}` → `GET git/commits/{head}` → [`GET git/trees/{tree}?recursive=1`, when a
change has an `expectedSha` or deletes] → `POST git/blobs` per written file → `POST git/trees` →
`POST git/commits` → `PATCH git/refs/heads/{b}` with `force: false`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/github/commit.test.ts`:

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { AuthRequiredError, ConflictError, commitFiles, signIn, signOut, StatusError } from './index';

  const token = fakeToken();
  const ref = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  let gh: FakeGitHub;
  let bodies: { method: string; path: string; body: unknown }[];

  beforeEach(async () => {
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [{
        owner: 'deck-owner', repo: 'decks', branch: 'main',
        files: [{ path: 'hsk1/ch3.txt', text: 'English|Hanzi\nhello|你好\n' }, { path: 'hsk1/old.png', bytes: Buffer.from([1, 2]) }],
      }],
    });
    bodies = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const method = init?.method ?? 'GET';
      bodies.push({ method, path: new URL(String(input)).pathname, body: init?.body ? JSON.parse(String(init.body)) : null });
      return gh.fetch(input, init);
    }));
    await signIn('deck-owner', token);
  });
  afterEach(() => signOut());

  const writes = (): string[] => bodies.filter((b) => b.method !== 'GET').map((b) => `${b.method} ${b.path}`);

  describe('commitFiles', () => {
    it('writes several files, text and bytes, in one commit through the Git Data API', async () => {
      const deckSha = gh.sha('deck-owner', 'decks', 'hsk1/ch3.txt');
      const result = await commitFiles(ref, [
        { path: 'hsk1/ch3.txt', content: 'English|Hanzi\nhello|你好\ntea|茶\n', expectedSha: deckSha },
        { path: 'hsk1/ch3.reviews.tsv', content: '2026-12-01T09:00:00.000Z\t你好\treview\tEnglish>Hanzi\tgood\n', expectedSha: null },
        { path: 'hsk1/media/tea.png', content: new Uint8Array([137, 80, 78, 71, 0, 255]) },
      ], 'flashcards: edit hsk1/ch3 (1 added)');
      expect(gh.commits).toEqual([{ owner: 'deck-owner', repo: 'decks', message: 'flashcards: edit hsk1/ch3 (1 added)', paths: ['hsk1/ch3.reviews.tsv', 'hsk1/ch3.txt', 'hsk1/media/tea.png'] }]);
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.txt')).toBe('English|Hanzi\nhello|你好\ntea|茶\n');
      expect(result.shas).toEqual({
        'hsk1/ch3.txt': gh.sha('deck-owner', 'decks', 'hsk1/ch3.txt'),
        'hsk1/ch3.reviews.tsv': gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv'),
        'hsk1/media/tea.png': gh.sha('deck-owner', 'decks', 'hsk1/media/tea.png'),
      });
      expect(writes()).toEqual([
        'POST /repos/deck-owner/decks/git/blobs',
        'POST /repos/deck-owner/decks/git/blobs',
        'POST /repos/deck-owner/decks/git/blobs',
        'POST /repos/deck-owner/decks/git/trees',
        'POST /repos/deck-owner/decks/git/commits',
        'PATCH /repos/deck-owner/decks/git/refs/heads/main',
      ]);
      expect(bodies.at(-1)?.body).toMatchObject({ force: false });
    });

    it('checks every expected sha before writing anything (S24)', async () => {
      await expect(commitFiles(ref, [
        { path: 'hsk1/ch3.reviews.tsv', content: 'x', expectedSha: null },
        { path: 'hsk1/ch3.txt', content: 'changed', expectedSha: 'a'.repeat(40) },
      ], 'm')).rejects.toBeInstanceOf(ConflictError);
      expect(writes()).toEqual([]);
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.txt')).toBe('English|Hanzi\nhello|你好\n');
    });

    it('with expectedSha null, refuses to replace a file that appeared meanwhile (S24)', async () => {
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', 'another device\'s log\n');
      await expect(commitFiles(ref, [{ path: 'hsk1/ch3.reviews.tsv', content: 'mine\n', expectedSha: null }], 'm')).rejects.toBeInstanceOf(ConflictError);
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv')).toBe('another device\'s log\n');
    });

    it('refuses when the branch moves during the commit, and keeps the other commit (S24)', async () => {
      const inner = gh.fetch;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        const res = await inner(input, init);
        if (init?.method === 'POST' && String(input).endsWith('/git/commits')) gh.setFile('deck-owner', 'decks', 'other.txt', 'elsewhere');
        return res;
      }));
      await expect(commitFiles(ref, [{ path: 'hsk1/ch3.reviews.tsv', content: 'mine\n' }], 'm')).rejects.toBeInstanceOf(ConflictError);
      expect(gh.file('deck-owner', 'decks', 'other.txt')).toBe('elsewhere');
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv')).toBeUndefined();
    });

    it('names the file whose expected sha didn\'t match, and no file when the branch moved', async () => {
      const stale = await commitFiles(ref, [{ path: 'hsk1/ch3.txt', content: 'x', expectedSha: 'a'.repeat(40) }], 'm').catch((e: unknown) => e);
      expect((stale as ConflictError).path).toBe('hsk1/ch3.txt');
      gh.answer('/repos/deck-owner/decks/git/refs/heads/main', { status: 422, body: { message: 'Update is not a fast forward' } });
      const moved = await commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm').catch((e: unknown) => e);
      expect(moved).toBeInstanceOf(ConflictError);
      expect((moved as ConflictError).path).toBeUndefined();
    });

    it.each([
      [422, 'Protected branch update failed for refs/heads/main.'],
      [409, 'Reference update failed'],
    ])('shows any other refusal of the branch update (%i) as GitHub says it, not as a conflict (council R11)', async (status, message) => {
      gh.answer('/repos/deck-owner/decks/git/refs/heads/main', { status, body: { message } });
      const err = await commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm').catch((e: unknown) => e);
      expect(err).toBeInstanceOf(StatusError);
      expect((err as StatusError).message).toBe(`GitHub answered ${status} for /repos/deck-owner/decks/git/refs/heads/main: ${message}`);
      expect(gh.file('deck-owner', 'decks', 'a.txt')).toBeUndefined();
    });

    it('deletes a file with content null, and skips deleting one that is not there', async () => {
      await commitFiles(ref, [{ path: 'hsk1/old.png', content: null }, { path: 'never-was.png', content: null }, { path: 'a.txt', content: 'x' }], 'm');
      expect(gh.file('deck-owner', 'decks', 'hsk1/old.png')).toBeUndefined();
      expect(gh.commits[0]?.paths).toEqual(['a.txt', 'hsk1/old.png']);
    });

    it('uses the default branch when the ref names none', async () => {
      await commitFiles({ owner: 'deck-owner', repo: 'decks' }, [{ path: 'a.txt', content: 'x' }], 'm');
      expect(gh.file('deck-owner', 'decks', 'a.txt')).toBe('x');
    });

    it('needs a token for the repo\'s owner, and sends nothing without one', async () => {
      signOut();
      bodies = [];
      await expect(commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm')).rejects.toBeInstanceOf(AuthRequiredError);
      expect(bodies).toEqual([]);
    });

    it('says so when the repo has no commits yet', async () => {
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('{"message":"Git Repository is empty."}', { status: 409 })));
      await expect(commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm')).rejects.toThrow('deck-owner/decks has no commits yet: add a README on GitHub first, then save again.');
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/commit.test.ts`. Expected:
  FAIL, `TypeError: commitFiles is not a function`.
- [ ] **Step 3: Write the code.** `src/github/commit.ts`:

  ```ts
  import { request, requestJson } from './client';
  import { AuthRequiredError, ConflictError, StatusError } from './errors';
  import { encodePath, repoApiPath, repoName } from './ref';
  import { defaultBranch } from './repo';
  import type { RepoRef } from './types';
  import { tokenFor } from './token';

  /**
   * One file in a commit. `content` null deletes the file. `expectedSha`: undefined, don't check;
   * null, the file must not exist yet; a sha, the file must still have that blob sha.
   */
  export interface FileChange { path: string; content: string | Uint8Array | null; expectedSha?: string | null }

  function toBase64(content: string | Uint8Array): string {
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }

  function send(method: 'POST' | 'PATCH', body: unknown): RequestInit {
    return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  }

  /**
   * Writes every change as one commit on the branch, through GitHub's Git Data API: blobs, a tree on
   * the head's tree, a commit whose parent is the head, then a fast-forward-only branch update. Every
   * expectedSha is checked against the head's tree before anything is written. A mismatch throws
   * ConflictError naming the path, a head that moved meanwhile ConflictError with no path, and
   * either way nothing is written: a commit never overwrites. Any other refusal of the branch update
   * is GitHub's StatusError, with its message. Returns the commit and each written path's new blob sha.
   */
  export async function commitFiles(
    ref: RepoRef,
    changes: FileChange[],
    message: string,
  ): Promise<{ commitSha: string; shas: Record<string, string> }> {
    const name = repoName(ref);
    if (tokenFor(ref.owner) === undefined) throw new AuthRequiredError(`Sign in to save to ${name}.`);
    if (new Set(changes.map((c) => c.path)).size !== changes.length) throw new Error('A commit changes each path once.');
    const base = repoApiPath(ref);
    const branch = encodePath(ref.branch ?? (await defaultBranch(ref)));

    let head: string;
    try {
      head = (await requestJson<{ object: { sha: string } }>(`${base}/git/ref/heads/${branch}`)).object.sha;
    } catch (e) {
      if (e instanceof StatusError && e.status === 409) {
        throw new Error(`${name} has no commits yet: add a README on GitHub first, then save again.`, { cause: e });
      }
      throw e;
    }
    const baseTree = (await requestJson<{ tree: { sha: string } }>(`${base}/git/commits/${head}`)).tree.sha;

    let current = new Map<string, string>();
    if (changes.some((c) => c.expectedSha !== undefined || c.content === null)) {
      const tree = await requestJson<{ truncated: boolean; tree: { path: string; type: string; sha: string }[] }>(
        `${base}/git/trees/${baseTree}?recursive=1`,
      );
      current = new Map(tree.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
      for (const c of changes) {
        if (c.expectedSha === undefined && c.content !== null) continue;
        const sha = current.get(c.path) ?? null;
        if (sha === null && tree.truncated) throw new Error(`${name} is too large to check ${c.path} before saving.`);
        if (c.expectedSha !== undefined && sha !== c.expectedSha) {
          throw new ConflictError(`${c.path} changed on GitHub since it was loaded.`, { path: c.path });
        }
      }
    }

    const entries: { path: string; mode: '100644'; type: 'blob'; sha: string | null }[] = [];
    const shas: Record<string, string> = {};
    for (const c of changes) {
      if (c.content === null) {
        if (current.has(c.path)) entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null });
        continue;
      }
      const blob = await requestJson<{ sha: string }>(`${base}/git/blobs`, send('POST', { content: toBase64(c.content), encoding: 'base64' }));
      shas[c.path] = blob.sha;
      entries.push({ path: c.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    if (entries.length === 0) return { commitSha: head, shas };

    const tree = await requestJson<{ sha: string }>(`${base}/git/trees`, send('POST', { base_tree: baseTree, tree: entries }));
    const commit = await requestJson<{ sha: string }>(`${base}/git/commits`, send('POST', { message, tree: tree.sha, parents: [head] }));
    try {
      await request(`${base}/git/refs/heads/${branch}`, send('PATCH', { sha: commit.sha, force: false }));
    } catch (e) {
      // Only a refused fast-forward means the branch moved; any other refusal (a protected branch,
      // a deleted one) is GitHub's to explain, and retrying wouldn't help.
      if (e instanceof StatusError && e.status === 422 && /not a fast.?forward/i.test(e.detail ?? '')) {
        throw new ConflictError(`${name} changed on GitHub while saving.`, { cause: e });
      }
      throw e;
    }
    return { commitSha: commit.sha, shas };
  }
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { commitFiles, type FileChange } from './commit';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 commit any number of files at once, never over a newer version

  commitFiles writes every change as one commit through GitHub's Git Data API. It checks
  each expected blob sha against the head's tree before writing anything (null: the file must not
  exist yet) and moves the branch fast-forward only, so a file or branch that changed on GitHub
  meanwhile raises ConflictError, naming the file when it was one, instead of being overwritten
  (S24). Any other refusal of the branch update shows GitHub's own sentence rather than posing as a
  conflict (council R11). It returns each written path's new blob sha for the caller to keep.

  New test failed first with: TypeError: commitFiles is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/commit.ts src/github/commit.test.ts src/github/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** the token is only in `request()`'s header; messages and contents come from the caller.
  - **Permissions:** writing needs the owner's token (AuthRequiredError otherwise, nothing sent); a 403 from GitHub surfaces as `StatusError` and is never retried.
  - **Network exposure:** seven or eight requests per commit, all through `request()`; no `force: true` anywhere (the test reads the PATCH body).
  - **Failing closed:** every expected sha is checked before the first POST; a truncated tree that hides a checked path throws; only a refused fast-forward is a conflict; nothing is ever forced.
  - **Injection:** paths travel in JSON bodies, never in URLs; branch segments are `encodeURIComponent`-ed; the message is the caller's plain text.
  - **Logging:** none; ConflictError names a path or the repo.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 8's `commitWithLogs` consumes `commitFiles`, `FileChange`, `shas` and `ConflictError.path`; Task 11's deck commits (Import's and the editor's) go through `commitWithLogs` and `commitFiles`. Rewrite any listing that quotes a call or message the build changed.

  Docs: `docs/architecture.md`'s `src/github` block has no comment on the `commitFiles` line; its comment is the three lines above `FileChange`. Replace the third, `// ref moved with force: false; any mismatch, or a 409/422 on the ref update, throws ConflictError.`, with these two (each within 160 characters; `src/architecture.test.ts`):

  ```ts
  // ref moved with force: false; only a refused fast-forward (422) or a stale expectedSha is a ConflictError, whose path names a stale file
  // (none when the branch moved); any other refusal of the ref update is a StatusError with GitHub's sentence
  ```

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 5: Commits through the Git Data API

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 5: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 5: CI red`).

***

### Task 6: The sign-in page, Forget token, and private repos in the Library

> **Forward (Phase 2 end):** checked against `pages.tsx`, `Header.tsx`, `messages.ts`,
> `refresh.test.ts`, `GuidePage.tsx` and `e2e/library.spec.ts` at 45968cb: every quote here matches.
> Phase 2's end added three sentences that say the app waits for sign-in: the Guide's "Each grade is
> kept on this device first. The app doesn't write to GitHub yet: … sign-in comes in a later version
> of the app (Phase 7 of its plan)." (Dan's Q&A item 6, pinned by `GuidePage.test.tsx`), Settings'
> "Until sign-in comes, …" and the Library's help under "This repo's progress is mine". This task's
> sign-in makes "sign-in comes later" stale, while what they say of the reviews (kept on this
> device, exported by hand) stays true until Task 10 brings saving; so Task 10 rewrites all three,
> with the Guide's test, and this task's close logs that as a ruling (decided without Dan: one
> phase, one PR, nothing released between). This task's Guide paragraph, on a private repo's token,
> goes after "the deck format spec", before "Review and your progress", as the quote places it.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 5 (Phase 2 Q&A item 3). **Applied
> now, Dan's decision (Phase 2 Q&A item 2: stay on the shared origin, narrow the token):** the sign-in
> page and the Guide tell the learner to make a fine-grained token limited to the deck repos ("Only
> select repositories"), with "Contents" as its only permission and a short expiry; a test pins each.
> Fixed from the listing run (R7): how `PAGES` gains its entry. From Phase 2's start council, for
> Phase 7's start to apply: goal 3 (the header's "Sign in" link carries `back=<the current route>`),
> security 2 (the login field uncontrolled or cleared on refusal; a test types the token into both
> fields), 8 (`everythingKept` also reads each cached request's headers; one S17 run with the worker
> allowed; a check that the built `sw.js` has one runtime route) and 10 (Signed in and About say that
> Forget token leaves private decks and logs on the device, and Forget offers to remove them, a
> logged ruling). Task 1's `make verify-github` checks `X-OAuth-Scopes`, which the classic-token
> warning relies on.

> **Forward (Phase 1 end):** checked against `phase-1` at f905bd5: `messages.ts`, `pages.tsx`,
> `Header.tsx` and `e2e/library.spec.ts` still hold the text this task replaces. Added: Phase 1's
> refresh test "says what went wrong in a sentence" (wave 4a item 9) pins the signed-out limit
> sentence, so it gains "Signing in raises it to 5,000." here.

**Tier:** 1 · **Scenarios:** S17 (the browser part), S19 (the browser part), S27 (the message) ·
**Council:** S11, S18 (the warning), S21, R17 (the sentence)

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 5 (listing-run.md): `SignIn.test.tsx` 7 of 7, `messages.test.ts` 4 of 4; the browser tests 17 of 17 with `signin.spec.ts` and `private-repo.spec.ts`; `tsc --noEmit` and ESLint clean; the `PAGES` entry added as R7 says. Dan's item 2 (the token's narrowing, two tests) is new since and hasn't run. Run again at Phase 7's start, against the code as Phase 6 leaves it.

**Files:**
- Create: `src/ui/signin/useSignedIn.ts`, `src/ui/signin/SignInPage.tsx`,
  `src/ui/signin/SignInStatus.tsx`, `e2e/signin.spec.ts`, `e2e/private-repo.spec.ts`
- Modify (Dan's item 2): `src/ui/guide/GuidePage.tsx` (which token to make)
- Modify: `src/ui/pages.tsx` (the `/signin` page, off the nav), `src/ui/Header.tsx` (the
  `header-end` slot), `src/ui/library/messages.ts` (the 404 and rate-limit sentences, now that
  sign-in exists), `e2e/library.spec.ts` (Phase 1's "a repo GitHub does not have" expectation),
  `src/ui/library/refresh.test.ts` (Phase 1's limit sentence)
- Test: `src/ui/signin/SignIn.test.tsx`, `src/ui/library/messages.test.ts`

**Interfaces:**
- Consumes: Task 3's `signIn` (with `classic`), `signOut`, `signedIn`, `onAuthChange`,
  `RateLimitError.secondary`; Task 4's message; Task 2's `fakeGitHub(page, repos, auth)`,
  `signInAs`, `fakeToken`; Phase 1's `PAGES`, `Header`, `useRoute`, `navigate`, `href`,
  `errorMessage(error: unknown): string`, the Library's labels ("Repo", "Add", "Refresh", each repo
  an `article` named `<owner>/<repo> decks`).
- Produces: route `#/signin` (`?back=<path>` returns there; else `#/library`); labels "GitHub login"
  (`autocomplete="username"`, controlled) and "Token" (`type="password"`,
  `autocomplete="current-password"`, **uncontrolled**: read once at submit, then emptied, so React
  never writes it into the page, council S11), button "Sign in", in a `<form method="post">` whose
  inputs have no `name`. After a classic token, the page stays and warns (council S18). Inside a
  frame there is no form (council S21). The header's `role="group"` named "GitHub sign-in" holds a
  "Sign in" link or "Signed in as <login>" and a "Forget token" button. `useSignedIn(): string | null`.
  `errorMessage` says when to try again after GitHub's secondary limit.

Why no `name` on the inputs: a native submission (script failed, or a stray Enter before React
loads) sends only named fields, so the token can't reach a URL or a server. Phase 1's policy also
has `form-action 'none'`, which blocks native submission outright. Password managers fill by
`autocomplete` and the field types.

**Checked by Task 1 (`make verify-github`, run by Dan):** that GitHub sends no `X-OAuth-Scopes`
value for a fine-grained token and a non-empty one for a classic token (the council found the header
exposed to CORS); Task 3 corrects the detection in `signIn` if not. Unverified, it fails closed: a
classic token not detected is still a token GitHub accepts, only without the warning.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/ui/signin/SignIn.test.tsx`:

  ```tsx
  import { render, screen, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { signOut, signedIn } from '../../github';
  import { resetDb } from '../../store';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { App } from '../App';

  const token = fakeToken();

  beforeEach(async () => {
    await resetDb();
    vi.stubGlobal('fetch', new FakeGitHub({ login: 'deck-owner', token, repos: [] }).fetch);
    window.location.hash = '#/signin';
  });
  afterEach(() => signOut());

  async function fill(secret: string) {
    await userEvent.type(await screen.findByLabelText('GitHub login'), 'deck-owner');
    await userEvent.type(screen.getByLabelText('Token'), secret);
  }

  describe('the sign-in form (S17)', () => {
    it('is a real form a password manager can fill: a username field and a password field, neither named', async () => {
      render(<App />);
      const login = await screen.findByLabelText('GitHub login');
      const secret = screen.getByLabelText('Token');
      expect(login.getAttribute('autocomplete')).toBe('username');
      expect(secret.getAttribute('type')).toBe('password');
      expect(secret.getAttribute('autocomplete')).toBe('current-password');
      expect(login.closest('form')).toBe(secret.closest('form'));
      expect(login.closest('form')?.getAttribute('method')).toBe('post');
      expect(login.hasAttribute('name')).toBe(false);
      expect(secret.hasAttribute('name')).toBe(false);
    });

    it('never writes the typed token into the page (council S11)', async () => {
      render(<App />);
      await fill(token);
      expect((screen.getByLabelText('Token') as HTMLInputElement).value).toBe(token);
      expect(document.documentElement.outerHTML).not.toContain(token);
    });

    it('signs in, goes on to the Library, and shows the login in the header', async () => {
      render(<App />);
      await fill(token);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(await within(screen.getByRole('group', { name: 'GitHub sign-in' })).findByText('Signed in as deck-owner')).toBeTruthy();
      expect(signedIn()).toBe('deck-owner');
      expect(window.location.hash).toBe('#/library');
      expect(document.documentElement.outerHTML).not.toContain(token);
    });

    it('says why when GitHub refuses the token, empties the field, and shows no token', async () => {
      render(<App />);
      const wrong = fakeToken();
      await fill(wrong);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect((await screen.findByRole('alert')).textContent).toBe("GitHub refused the token. Sign in again with one that hasn't expired.");
      expect((screen.getByLabelText('Token') as HTMLInputElement).value).toBe('');
      expect(document.documentElement.outerHTML).not.toContain(wrong);
      expect(signedIn()).toBeNull();
    });

    it("says which token to make: limited to the deck repos, Contents only, a short expiry (Phase 2 Q&A item 2)", async () => {
      render(<App />);
      const advice = (await screen.findByRole('note', { name: 'Which token to make' })).textContent ?? '';
      expect(advice).toContain('"Only select repositories"');
      expect(advice).toContain('"Contents: Read and write"');
      expect(advice).toContain('and no other permission');
      expect(advice).toContain('a short expiry');
    });

    it('the Guide says the same, for a private repo (Phase 2 Q&A item 2)', async () => {
      window.location.hash = '#/guide';
      render(<App />);
      expect((await screen.findByText(/For a private repo, sign in/)).textContent).toBe(
        'For a private repo, sign in with a fine-grained personal access token limited to your deck repos ("Only select repositories"), with "Contents: Read and write" as its only permission and a short expiry. Public repos need no sign-in.',
      );
    });

    it('warns about a classic token, and stays to say so (council S18)', async () => {
      vi.stubGlobal('fetch', new FakeGitHub({ login: 'deck-owner', token, classicToken: true, repos: [] }).fetch);
      render(<App />);
      await fill(token);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect((await screen.findByRole('alert')).textContent).toMatch(/^This is a classic token: it reaches every repo your account can\./);
      expect(window.location.hash).toBe('#/signin');
      expect(signedIn()).toBe('deck-owner');
    });

    it('shows no form when the app is inside another site\'s frame (council S21)', async () => {
      vi.spyOn(window, 'top', 'get').mockReturnValue({} as Window);
      render(<App />);
      expect(await screen.findByText('This page is shown inside another site. Open the app in its own tab to sign in.')).toBeTruthy();
      expect(screen.queryByLabelText('Token')).toBeNull();
    });

    it('Forget token in the header signs out', async () => {
      render(<App />);
      await fill(token);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      const status = await screen.findByRole('group', { name: 'GitHub sign-in' });
      await userEvent.click(await within(status).findByRole('button', { name: 'Forget token' }));
      expect(signedIn()).toBeNull();
      expect(within(status).getByRole('link', { name: 'Sign in' })).toBeTruthy();
    });
  });
  ```

  `src/ui/library/messages.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { AuthRequiredError, NotFoundError, RateLimitError, signIn, signOut } from '../../github';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { errorMessage } from './messages';

  afterEach(() => signOut());

  describe('what the Library says', () => {
    it('GitHub\'s hourly limit without a token: the time it resets, and that signing in raises it (S27)', () => {
      const reset = new Date(2026, 11, 1, 14, 5);
      const time = reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      expect(errorMessage(new RateLimitError(reset))).toBe(`GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}. Signing in raises it to 5,000.`);
    });

    it('GitHub\'s secondary limit: when to try again (council R17)', () => {
      const reset = new Date(2026, 11, 1, 14, 5);
      const time = reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      expect(errorMessage(new RateLimitError(reset, true))).toBe(`GitHub asked this app to slow down. Try again after ${time}.`);
    });

    it('the same limit signed in', async () => {
      const token = fakeToken();
      vi.stubGlobal('fetch', new FakeGitHub({ login: 'deck-owner', token, repos: [] }).fetch);
      await signIn('deck-owner', token);
      const reset = new Date(2026, 11, 1, 14, 5);
      const time = reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      expect(errorMessage(new RateLimitError(reset))).toBe(`GitHub's hourly limit for this token (5,000 requests) is used up. It resets at ${time}.`);
    });

    it('a private repo without sign-in, and a repo that isn\'t there', () => {
      expect(errorMessage(new AuthRequiredError('deck-owner/private-decks wasn\'t found. If it\'s private, sign in to read this repo.'))).toBe('deck-owner/private-decks wasn\'t found. If it\'s private, sign in to read this repo.');
      expect(errorMessage(new NotFoundError('x'))).toBe('GitHub can\'t find that repo, branch or folder. Check the spelling, and that your token covers a private repo.');
    });
  });
  ```

  `e2e/signin.spec.ts` (S17 in the browser: storage, address, page, console, every request; the
  typed token before it is sent):

  ```ts
  // S17: signing in with a login and a token from a password manager. The token is held in memory
  // only: in no browser storage, address, page or log, and sent to api.github.com alone; Forget and
  // closing the tab clear it. GitHub is faked; the service worker is off so routing sees every request.
  import { expect, test, type Page } from '@playwright/test';
  import { fakeGitHub, fakeToken, signInAs, type FakeRepo } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Private words\n#columns:English|Hanzi\n#key:Hanzi\nhello|你好\n';
  const repos: FakeRepo[] = [{ owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'words.txt', text: DECK }] }];

  /** Everything the page keeps or shows, as one text to search. */
  async function everythingKept(page: Page): Promise<string> {
    return page.evaluate(async () => {
      const parts: string[] = [location.href, document.cookie, document.documentElement.outerHTML];
      for (const store of [localStorage, sessionStorage]) {
        for (let i = 0; i < store.length; i += 1) {
          const key = store.key(i) ?? '';
          parts.push(key, store.getItem(key) ?? '');
        }
      }
      for (const info of await indexedDB.databases()) {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const open = indexedDB.open(info.name ?? '');
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(open.error ?? new Error('open failed'));
        });
        for (const name of Array.from(db.objectStoreNames)) {
          const all = await new Promise<unknown[]>((resolve, reject) => {
            const request = db.transaction(name).objectStore(name).getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('read failed'));
          });
          parts.push(JSON.stringify(all));
        }
        db.close();
      }
      for (const name of await caches.keys()) {
        for (const request of await (await caches.open(name)).keys()) parts.push(request.url);
      }
      return parts.join('\n');
    });
  }

  test('S17: the token is held in memory only, sent only to api.github.com, and forgotten', async ({ page, context }) => {
    const token = fakeToken();
    const github = await fakeGitHub(page, repos, { login: 'deck-owner', token });
    const logs: string[] = [];
    page.on('console', (message) => logs.push(message.text()));
    page.on('pageerror', (error) => logs.push(String(error)));
    const sent: { url: string; auth: string | undefined; body: string | null }[] = [];
    page.on('request', (request) => sent.push({ url: request.url(), auth: request.headers().authorization, body: request.postData() }));

    // Typed but not yet sent: the page holds it only in the field's value (council S11).
    await page.goto('#/signin');
    await page.getByLabel('Token').fill(token);
    expect(await everythingKept(page)).not.toContain(token);

    await signInAs(page, 'deck-owner', token);
    await page.getByLabel('Repo').fill('deck-owner/private-decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const repo = page.getByRole('article', { name: 'deck-owner/private-decks decks' });
    await expect(repo.getByRole('link', { name: 'Private words' })).toBeVisible();

    expect(await everythingKept(page)).not.toContain(token);
    expect(logs.join('\n')).not.toContain(token);
    for (const request of sent) {
      expect(request.url).not.toContain(token);
      expect(request.body ?? '').not.toContain(token);
      if (request.auth !== undefined) expect(new URL(request.url).origin).toBe('https://api.github.com');
    }
    expect(github.calls.filter((call) => call.authorized).length).toBeGreaterThan(1);

    // Forget token: signed out, and the next request goes without it.
    const status = page.getByRole('group', { name: 'GitHub sign-in' });
    await status.getByRole('button', { name: 'Forget token' }).click();
    await expect(status.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await repo.getByRole('button', { name: 'Refresh' }).click();
    await expect(repo.getByRole('alert')).toHaveText("deck-owner/private-decks wasn't found. If it's private, sign in to read this repo.");
    expect(github.calls.at(-1)?.authorized).toBe(false);

    // Closing the tab: the next tab starts signed out.
    await signInAs(page, 'deck-owner', token);
    await page.close();
    const next = await context.newPage();
    await fakeGitHub(next, repos, { login: 'deck-owner', token });
    await next.goto('#/library');
    await expect(next.getByRole('group', { name: 'GitHub sign-in' }).getByRole('link', { name: 'Sign in' })).toBeVisible();
    expect(await everythingKept(next)).not.toContain(token);
  });
  ```

  `e2e/private-repo.spec.ts` (S19):

  ```ts
  // S19: a private repo in the Library: without a token, "sign in to read this repo"; with one, its
  // decks listed and read. GitHub is faked; the service worker is off so routing sees every request.
  import { expect, test } from '@playwright/test';
  import { fakeGitHub, fakeToken, signInAs } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Private words\n#columns:English|Hanzi\n#key:Hanzi\nhello|你好\n';

  test('S19: a private repo is read once signed in', async ({ page }) => {
    const token = fakeToken();
    await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'words.txt', text: DECK }] }], { login: 'deck-owner', token });

    await page.goto('#/library');
    await page.getByLabel('Repo').fill('deck-owner/private-decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const repo = page.getByRole('article', { name: 'deck-owner/private-decks decks' });
    await expect(repo.getByRole('alert')).toHaveText("deck-owner/private-decks wasn't found. If it's private, sign in to read this repo.");

    await signInAs(page, 'deck-owner', token);
    await repo.getByRole('button', { name: 'Refresh' }).click();
    await expect(repo.getByRole('link', { name: 'Private words' })).toBeVisible();
    await repo.getByRole('link', { name: 'Private words' }).click();
    await expect(page.getByRole('article', { name: 'Card from Private words' })).toBeVisible();
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/signin/SignIn.test.tsx`:
  FAIL, `Unable to find a label with the text of: GitHub login` (the route shows Study).
  `make test ARGS=src/ui/library/messages.test.ts`: FAIL on the sentences. `make e2e
  ARGS=e2e/signin.spec.ts`: FAIL, `getByLabel('Token')` not found.
- [ ] **Step 3: Write the code.** `src/ui/signin/useSignedIn.ts`:

  ```ts
  // The signed-in login for React: re-renders on every sign-in and sign-out. Never the token.
  import { useSyncExternalStore } from 'react';
  import { onAuthChange, signedIn } from '../../github';

  export function useSignedIn(): string | null {
    return useSyncExternalStore(onAuthChange, signedIn, () => null);
  }
  ```

  `src/ui/signin/SignInPage.tsx`:

  ```tsx
  // Sign-in: a GitHub login and a fine-grained token, in a form a password manager can fill (the
  // token is the password). The token goes to src/github's memory and nowhere else: its input is
  // uncontrolled, so React never writes it into the page, and is read once at submit, then emptied;
  // neither input has a name, so even a native submission couldn't carry it, and the policy's
  // form-action 'none' blocks one anyway. Inside a frame there is no form at all.
  import { useRef, useState, type FormEvent } from 'react';
  import { signIn, signOut } from '../../github';
  import { href, navigate, useRoute } from '../router';
  import { useSignedIn } from './useSignedIn';

  const CLASSIC =
    'This is a classic token: it reaches every repo your account can. A fine-grained token limited to your deck repos, with "Contents: Read and write" as its only permission and a short expiry, is safer: make one in GitHub\'s settings and sign in again.';

  export function SignInPage() {
    const login = useSignedIn();
    const { params } = useRoute();
    const tokenInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [warning, setWarning] = useState<string | null>(null);
    const next = params.get('back') ?? '/library';

    const submit = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const token = tokenInput.current?.value ?? '';
      if (tokenInput.current) tokenInput.current.value = '';
      setBusy(true);
      setError(null);
      try {
        const result = await signIn(name, token);
        if (result.classic) setWarning(CLASSIC);
        else navigate(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Signing in failed.');
      } finally {
        setBusy(false);
      }
    };

    if (window.top !== window.self) {
      return (
        <section className="page">
          <h2>Sign in to GitHub</h2>
          <p className="note">This page is shown inside another site. Open the app in its own tab to sign in.</p>
        </section>
      );
    }
    if (login !== null) {
      return (
        <section className="page">
          <h2>Signed in</h2>
          <p>{`You're signed in to GitHub as ${login}. The token is held in this tab's memory only: closing the tab forgets it.`}</p>
          {warning !== null && <p className="note error" role="alert">{warning}</p>}
          <p>
            <a href={href(next)}>Go on</a>{' '}
            <button type="button" className="btn" onClick={signOut}>Forget token</button>
          </p>
        </section>
      );
    }
    return (
      <section className="page">
        <h2>Sign in to GitHub</h2>
        <p className="note">
          Signing in reads your private deck repos and saves your progress to them. Keep the token in your password manager:
          this app holds it in this tab's memory, sends it to api.github.com and nowhere else, and never stores it.
        </p>
        {/* Dan's decision (Phase 2 Q&A item 2): the app shares its address with every GitHub Pages site on the
            account, so the token is kept narrow; a stolen one then reaches only the deck repos, and not for long. */}
        <div className="note" role="note" aria-label="Which token to make">
          <p>Make a fine-grained personal access token in GitHub's settings for this app:</p>
          <ul>
            <li>Repository access: "Only select repositories", and pick your deck repos.</li>
            <li>Permissions: "Contents: Read and write", and no other permission.</li>
            <li>Expiration: a short expiry, such as 30 days; make a new token when it ends.</li>
          </ul>
          <p>This app's address is shared with other GitHub Pages sites, so a narrow token is the safe one.</p>
        </div>
        <form method="post" onSubmit={(event) => void submit(event)}>
          <label className="lbl" htmlFor="signin-login">GitHub login</label>
          <input id="signin-login" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={name} onChange={(event) => setName(event.target.value)} />
          <label className="lbl" htmlFor="signin-token">Token</label>
          <input id="signin-token" ref={tokenInput} type="password" autoComplete="current-password" required />
          <button type="submit" className="btn primary" disabled={busy}>Sign in</button>
          {error !== null && <p className="note error" role="alert">{error}</p>}
        </form>
      </section>
    );
  }
  ```

  `src/ui/signin/SignInStatus.tsx`:

  ```tsx
  // The header's end: a Sign in link, or the login and Forget token.
  import { signOut } from '../../github';
  import { href } from '../router';
  import { useSignedIn } from './useSignedIn';

  export function SignInStatus() {
    const login = useSignedIn();
    return (
      <div role="group" aria-label="GitHub sign-in" className="signin-status">
        {login === null ? (
          <a href={href('/signin')}>Sign in</a>
        ) : (
          <>
            <span>{`Signed in as ${login}`}</span>{' '}
            <button type="button" className="btn" onClick={signOut}>Forget token</button>
          </>
        )}
      </div>
    );
  }
  ```

  In `src/ui/pages.tsx`, replace

  ```tsx
  import { SettingsPage } from './settings/SettingsPage';
  ```

  with

  ```tsx
  import { SettingsPage } from './settings/SettingsPage';
  import { SignInPage } from './signin/SignInPage';
  ```

  and add `  { path: '/signin', label: 'Sign in', nav: false, Component: SignInPage },` as `PAGES`'
  last entry, on its own line before the closing `];`, indented as the entries above it (R7).

  In `src/ui/Header.tsx`, replace

  ```tsx
  import { href } from './router';
  ```

  with

  ```tsx
  import { href } from './router';
  import { SignInStatus } from './signin/SignInStatus';
  ```

  and

  ```tsx
  <div className="header-end" />
  ```

  with

  ```tsx
  <div className="header-end">
          <SignInStatus />
        </div>
  ```

  In `src/ui/library/messages.ts`, replace

  ```ts
  import { NotFoundError, RateLimitError } from '../../github';
  ```

  with

  ```ts
  import { NotFoundError, RateLimitError, signedIn } from '../../github';
  ```

  then

  ```ts
      const time = error.resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  ```

  with

  ```ts
      const time = error.resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (error.secondary) return `GitHub asked this app to slow down. Try again after ${time}.`;
  ```

  then

  ```ts
      return `GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}.`;
  ```

  with

  ```ts
      return signedIn() === null
        ? `GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}. Signing in raises it to 5,000.`
        : `GitHub's hourly limit for this token (5,000 requests) is used up. It resets at ${time}.`;
  ```

  and

  ```ts
      return "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.";
  ```

  with

  ```ts
      return "GitHub can't find that repo, branch or folder. Check the spelling, and that your token covers a private repo.";
  ```

  In `src/ui/library/refresh.test.ts`, replace

  ```ts
      expect(errorMessage(new RateLimitError(resetAt))).toBe(`GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${local}.`);
  ```

  with

  ```ts
      expect(errorMessage(new RateLimitError(resetAt))).toBe(`GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${local}. Signing in raises it to 5,000.`);
  ```

  In `src/ui/guide/GuidePage.tsx` (Dan's item 2), replace

  ```tsx
          <a href={SPEC_URL} target="_blank" rel="noopener noreferrer">the deck format spec</a>.
        </p>
  ```

  with

  ```tsx
          <a href={SPEC_URL} target="_blank" rel="noopener noreferrer">the deck format spec</a>.
        </p>
        <p>
          For a private repo, sign in with a fine-grained personal access token limited to your deck repos ("Only select
          repositories"), with "Contents: Read and write" as its only permission and a short expiry. Public repos need no
          sign-in.
        </p>
  ```

  In `e2e/library.spec.ts`, replace

  ```ts
    await expect(page.getByRole('alert')).toHaveText(
      "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.",
    );
  ```

  with

  ```ts
    await expect(page.getByRole('alert')).toHaveText("learner/no-such-repo wasn't found. If it's private, sign in to read this repo.");
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 sign in from a password manager, forget the token, read private repos

  A sign-in page at #/signin takes the GitHub login and the token in a form a password
  manager fills. The token field is uncontrolled and unnamed, so neither React nor a native
  submission can carry it; there is no form inside a frame; a classic token gets a warning. The
  header shows who is signed in, with Forget token. The browser test searches every storage, the
  address, the page, the console and every request for the token, before and after it is sent, and
  checks a new tab starts signed out (S17). The page and the Guide say which token to make: limited
  to the deck repos, Contents only, a short expiry (Dan, Phase 2 Q&A item 2). A private repo in the Library says "sign in to read this
  repo", then reads once signed in (S19); the rate-limit sentences say when to try again (S27,
  council S11, S18, S21, R17).

  New tests failed first with: Unable to find a label with the text of: GitHub login

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/signin/useSignedIn.ts src/ui/signin/SignInPage.tsx src/ui/signin/SignInStatus.tsx src/ui/signin/SignIn.test.tsx src/ui/pages.tsx src/ui/Header.tsx src/ui/library/messages.ts src/ui/library/messages.test.ts src/ui/library/refresh.test.ts src/ui/guide/GuidePage.tsx e2e/signin.spec.ts e2e/private-repo.spec.ts e2e/library.spec.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** the token is never in React state: the uncontrolled field is read once at submit and emptied on success and failure alike; tests check `outerHTML` while it is typed and after; the browser test searches localStorage, sessionStorage, every IndexedDB store, Cache Storage, cookies, the address and the page.
  - **Permissions:** Forget token drops it at once (test); a new tab starts signed out (browser test); a classic token is named as such (test); the page and the Guide ask for a token limited to the deck repos, Contents only, with a short expiry (Dan, Phase 2 Q&A item 2; tests).
  - **Network exposure:** every request that carried an Authorization header went to api.github.com (browser test over all requests); no request body or URL holds the token.
  - **Failing closed:** the inputs are unnamed and the form is `method="post"`; with the policy's `form-action 'none'` a native submission goes nowhere; framed, there is no form (test). Check `src/csp.ts` still holds `form-action 'none'` (Phase 1's).
  - **Injection:** the login and any error are rendered as React text, never as HTML.
  - **Logging:** the browser test collects console messages and page errors through the whole flow: none holds the token.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 10 and 11's browser tests sign in through this page (`signInAs`, the "GitHub sign-in" group). Rewrite any listing that quotes a label the build changed.

  Docs: the README's feature list (if it lists pages) gains Sign in; the spec's Scenarios: S17 and S19 proofs as built; the spec's *Deck repos, tokens and security* and its shared-origin risk name the narrowed token as built (Dan, Phase 2 Q&A item 2).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 6: The sign-in page, Forget token, and private repos in the Library

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 6: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 6: CI red`).

***

### Task 7: Whose log counts once signed in, and the public-repo answer

> **Forward (Phase 3, Task 0c):** the docs line now gives the page's new and replaced lines in full: `RepoChoice` is the one `saving.ts` name the page lacked (the other four are under its `// Phase 7 (moved from Phase 2)` marker), `writable.ts`'s `mineToOffer` and `readCommittedLog` are new, and the two `mine.ts` comment lines are named by their text. Each is within 160 characters; `src/architecture.test.ts` checks the progress and store barrels name every export.

> **Forward (Phase 2 end):** checked against `src/store/{db,reviews,index}.ts`, `src/progress/mine.ts`
> and `src/github/ref.ts` at 45968cb. `logIsMine`, `isMine`, `setMine` (an untick forgets the repo's
> cached logs in the same transaction, R23), `DeckPlace` and `repoKey` are as this task consumes
> them, and `getLog` and the cached log's currency (`stale`, `checkedAt`) aren't touched here.
> Changed: the `db.ts` meta replace now quotes the line as Phase 5's Task 8 leaves it (Phase 2's line
> plus `` `draft:${string}` `` and `KeptDraft`), and keeps both, since Phase 5 comes first; the test's
> deck ids come from `deckId` and `localDeckId` (Phase 2's one home for ids: a `local:` id must pass
> `isLocalName`, R27). Phase 2's phase-end row Task 9's re-review O3 (an untick after a save drops the
> device's copy of committed reviews) gets its line in `writable.ts`'s header and the failing-closed
> checklist line, as in Task 8.

> **Forward (Phase 2 start):** new, from the token parts of Phase 2's Tasks 8 and 9 (Phase 2 Q&A
> item 3). Phase 2 decides whose log counts without a token: each Library entry's answer "This repo's
> progress is mine", default no, keyed by `repoKey` (ruling logged on Phase 2's Q&A page, *Decided
> without Dan*), so a student never gets a course owner's log (S55). This task **confirms that answer,
> never replaces it**: reading and caching a repo's log still follows the learner's answer, signed in
> or out; committing to it also needs the signed-in token to write to the repo (`canCommitLog`); and,
> signed in with write access to a repo not answered yet, the Library offers the answer and never
> gives it. From Phase 2's Task 8 come back, with their tests, the parts nothing in Phase 2 used:
> `listUnsavedRecords` and `deleteUnsaved` (council R3: a save deletes by id) and the public-repo
> answer (`RepoChoice`, meta `'publicLogs'`; council G3), now keyed by the repo
> (`getRepoChoice(ref)`; Phase 2 start council, simplicity 2) and changeable (goal 11). They go in
> their own files (`src/store/saving.ts`, `src/progress/writable.ts`), so nothing here quotes Phase
> 2's `reviews.ts` or `mine.ts`. Tier 1 with the security checklist (start council, security 5).
> Written at Phase 2's start against Phase 2's plan as re-planned; not yet run. Two edits name their
> place rather than quote it (`db.ts`'s meta line as Phase 2's Task 13 leaves it; the Library's
> checkbox): Phase 7's start quotes them against the code as Phase 6 leaves it.

**Tier:** 1 · **Scenarios:** S55 (signed in: the answer confirmed, never given), S60 (the answer
kept, and changed) · **Council:** G3 (a public repo kept on this device), R3 (delete by id); Phase 2
start council security 5, goal 11, simplicity 2

Listing run: none yet. `listUnsavedRecords`, `deleteUnsaved` and the `RepoChoice` functions ran on
2026-12-02 inside Phase 2's Task 8 (`reviews.test.ts` 8 of 8 then); here they move to their own file
and the answer is keyed by the repo, which hasn't run. Run at Phase 7's start.

**Ruling** (logged at close, decided without Dan): Phase 7 confirms the learner's "This repo's
progress is mine" and never sets it. Signed out, it is all the device knows; signed in, a save also
needs `canWrite`; signed in with write access to a repo not answered, the Library says so and offers
the answer. What it costs if wrong: a learner who ticks someone else's public repo replays its log
(the Library says, signed in, that the token can't write to it); nothing is ever committed there.

**Files:**
- Create: `src/store/saving.ts`, `src/store/saving.test.ts`, `src/progress/writable.ts`,
  `src/progress/writable.test.ts`, `src/ui/library/MineHint.tsx`, `src/ui/library/MineHint.test.tsx`
- Modify: `src/store/db.ts` (the `'publicLogs'` meta key), `src/store/index.ts`,
  `src/progress/index.ts`, `src/ui/library/LibraryPage.tsx` (the hint beside "This repo's progress
  is mine")

**Interfaces:**
- Consumes: Phase 2's Task 8's `openDb`, `resetDb`, `addUnsaved`, `listUnsaved`, `isMine`, `setMine`
  and `db.ts`'s meta line as Phase 5's Task 8 leaves it; Phase 2's Task 9's `logIsMine` (repo not
  null, not `APP_REPO`, answered "mine"), `DeckPlace`, and the Library's checkbox "This repo's
  progress is mine"; Phase 2's Task 6's `logPath`, `writeLog`; Phase 2's Task 0a's `repoKey`,
  `repoName`, `sameRepo`, `deckId`, `localDeckId`; Phase 1's `APP_REPO`, `readText`, `NotFoundError`; Task 3's `signIn`,
  `signOut`; Task 4's `canWrite`; Task 6's `useSignedIn`; Task 2's `FakeGitHub`, `fakeToken`.
- Produces:
  - `src/store` (`saving.ts`): `type RepoChoice = 'commit' | 'device'`;
    `getRepoChoice(ref: RepoRef): Promise<RepoChoice | undefined>`,
    `setRepoChoice(ref: RepoRef, choice: RepoChoice): Promise<void>` (by `repoKey`; an answer can be
    changed); `listUnsavedRecords(deckId: string): Promise<{ id: number; event: LogEvent }[]>` (in
    the order added); `deleteUnsaved(ids: number[]): Promise<void>` (one transaction).
  - `src/progress` (`writable.ts`): `canCommitLog(deck: DeckPlace): Promise<boolean>` (the learner's
    answer, then not a public repo kept on the device, then `canWrite`); `mineToOffer(repo: RepoRef):
    Promise<boolean>` (signed in with write access, not this app's repo, not answered yet);
    `readCommittedLog(deck: DeckPlace): Promise<{ text: string; sha: string | null }>` (a missing log
    is empty, sha null). If Phase 2's `mine.ts` kept a `readCommittedLog`, Phase 7's start drops this
    copy and its export.
  - `<MineHint repo mine />` (`src/ui/library/MineHint.tsx`): nothing signed out; signed in, the
    offer for a repo the token can write to and the learner hasn't answered, or the warning for a
    repo answered "mine" the token can't write to.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/store/saving.test.ts` (council R3, G3):

  ```ts
  import { beforeEach, describe, expect, it } from 'vitest';
  import type { LogEvent } from '../progress/types';
  import { resetDb } from './db';
  import { addUnsaved, listUnsaved } from './reviews';
  import { deleteUnsaved, getRepoChoice, listUnsavedRecords, setRepoChoice } from './saving';

  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'A>B', grade: 'good' });

  beforeEach(async () => {
    await resetDb();
  });

  describe('unsaved records, deleted by id (council R3)', () => {
    it('are listed with their ids, in the order added', async () => {
      await addUnsaved('deck-1', review('2026-12-01T09:02:00.000Z', 'b'));
      await addUnsaved('deck-2', review('2026-12-01T09:00:00.000Z', 'x'));
      await addUnsaved('deck-1', review('2026-12-01T09:01:00.000Z', 'a'));
      const records = await listUnsavedRecords('deck-1');
      expect(records.map((r) => r.event.key)).toEqual(['b', 'a']);
      expect(records[0]!.id).toBeLessThan(records[1]!.id);
    });

    it('are deleted exactly by id, whatever their times', async () => {
      await addUnsaved('deck-1', review('2026-12-01T09:05:00.000Z', 'saved'));
      await addUnsaved('deck-1', review('2026-12-01T09:00:00.000Z', 'older, added later'));
      await addUnsaved('deck-2', review('2026-12-01T09:00:00.000Z', 'x'));
      const [first] = await listUnsavedRecords('deck-1');
      await deleteUnsaved([first?.id ?? -1]);
      expect((await listUnsaved('deck-1')).map((e) => e.key)).toEqual(['older, added later']);
      expect(await listUnsaved('deck-2')).toHaveLength(1);
    });
  });

  describe('the answer for a public repo (council G3)', () => {
    it('is kept per repo, in any case, and can be changed (start council, goal 11)', async () => {
      expect(await getRepoChoice({ owner: 'Deck-Owner', repo: 'Decks' })).toBeUndefined();
      await setRepoChoice({ owner: 'Deck-Owner', repo: 'Decks', branch: 'main' }, 'device');
      await setRepoChoice({ owner: 'deck-owner', repo: 'other' }, 'commit');
      expect(await getRepoChoice({ owner: 'deck-owner', repo: 'decks' })).toBe('device');
      expect(await getRepoChoice({ owner: 'deck-owner', repo: 'other', folder: 'hsk1' })).toBe('commit');
      await setRepoChoice({ owner: 'deck-owner', repo: 'decks' }, 'commit');
      expect(await getRepoChoice({ owner: 'Deck-Owner', repo: 'Decks' })).toBe('commit');
    });
  });
  ```

  `src/progress/writable.test.ts` (S55, signed in; start council security 5):

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { APP_REPO, deckId, localDeckId, signIn, signOut, type RepoRef } from '../github';
  import { setMine, setRepoChoice, type LoadedDeck } from '../store';
  import { resetDb } from '../store/db';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { writeLog } from './log';
  import type { LogEvent } from './types';
  import { canCommitLog, mineToOffer, readCommittedLog } from './writable';

  const token = fakeToken();
  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
  const committed = [review('2026-11-20T09:00:00.000Z', '你好')];
  const ownRepo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  const courseRepo = { owner: 'a-course', repo: 'decks', branch: 'main' };

  function loaded(repo: RepoRef | null, path = 'hsk1/ch3.txt'): LoadedDeck {
    const id = repo ? deckId(repo, repo.branch ?? 'main', path) : localDeckId(path);
    return {
      id, repo, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
      deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
    };
  }
  const own = loaded(ownRepo);
  const course = loaded(courseRepo);
  const recipe = loaded(APP_REPO, 'decks/chinese.txt');
  const local = loaded(null, 'imported.csv');

  let gh: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [
        { ...ownRepo, files: [{ path: 'hsk1/ch3.reviews.tsv', text: writeLog(committed) }] },
        { ...courseRepo, files: [{ path: 'hsk1/ch3.reviews.tsv', text: writeLog(committed) }] },
      ],
    });
    vi.stubGlobal('fetch', gh.fetch);
  });
  afterEach(() => signOut());

  describe('canCommitLog: the learner\'s answer, confirmed by the token (S55)', () => {
    it('is true only for a repo answered "mine", signed in as its owner with write access', async () => {
      await setMine(ownRepo, true);
      expect(await canCommitLog(own)).toBe(false);
      await signIn('deck-owner', token);
      expect(await canCommitLog(own)).toBe(true);
      expect(await canCommitLog(local)).toBe(false);
    });

    it('never answers for the learner: write access alone commits nothing', async () => {
      await signIn('deck-owner', token);
      expect(await canCommitLog(own)).toBe(false);
    });

    it('is false for a repo answered "mine" that the token can\'t write to', async () => {
      await setMine(courseRepo, true);
      await signIn('deck-owner', token);
      expect(await canCommitLog(course)).toBe(false);
    });

    it('is false for a public repo whose progress the learner keeps on this device (council G3)', async () => {
      await setMine(ownRepo, true);
      await signIn('deck-owner', token);
      await setRepoChoice(ownRepo, 'device');
      expect(await canCommitLog(own)).toBe(false);
    });

    it("is false for this app's own decks, even signed in as their owner, and asks GitHub nothing", async () => {
      const app = new FakeGitHub({ login: APP_REPO.owner, token, repos: [{ owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [] }] });
      vi.stubGlobal('fetch', app.fetch);
      await setMine(APP_REPO, true);
      await signIn(APP_REPO.owner, token);
      expect(await canCommitLog(recipe)).toBe(false);
      expect(app.calls.filter((c) => c.path !== '/user')).toEqual([]);
    });
  });

  describe('mineToOffer: the Library offers the answer, and never gives it', () => {
    it('offers a repo the token can write to that the learner hasn\'t answered, and nothing signed out', async () => {
      expect(await mineToOffer(ownRepo)).toBe(false);
      await signIn('deck-owner', token);
      expect(await mineToOffer(ownRepo)).toBe(true);
      expect(await mineToOffer(courseRepo)).toBe(false);
      expect(await mineToOffer(APP_REPO)).toBe(false);
      await setMine(ownRepo, true);
      expect(await mineToOffer(ownRepo)).toBe(false);
    });
  });

  describe('readCommittedLog', () => {
    it('reads the log beside the deck, and a missing one as empty with sha null', async () => {
      await signIn('deck-owner', token);
      expect(await readCommittedLog(own)).toEqual({ text: writeLog(committed), sha: gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') });
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', null);
      expect(await readCommittedLog(own)).toEqual({ text: '', sha: null });
      expect(await readCommittedLog(local)).toEqual({ text: '', sha: null });
    });
  });
  ```

  `src/ui/library/MineHint.test.tsx`:

  ```tsx
  import { act, render, screen } from '@testing-library/react';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { signIn, signOut } from '../../github';
  import { isMine, resetDb } from '../../store';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { MineHint } from './MineHint';

  const token = fakeToken();
  const ownRepo = { owner: 'deck-owner', repo: 'decks' };
  const courseRepo = { owner: 'a-course', repo: 'decks' };

  beforeEach(async () => {
    await resetDb();
    vi.stubGlobal('fetch', new FakeGitHub({
      login: 'deck-owner', token,
      repos: [{ ...ownRepo, branch: 'main', files: [] }, { ...courseRepo, branch: 'main', files: [] }],
    }).fetch);
  });
  afterEach(() => signOut());

  describe('the hint beside "This repo\'s progress is mine" (S55, signed in)', () => {
    it('says nothing signed out', async () => {
      let container: HTMLElement | undefined;
      await act(async () => {
        container = render(<MineHint repo={ownRepo} mine={false} />).container;
      });
      expect(container?.textContent).toBe('');
    });

    it('offers the answer for a repo the token can write to, and leaves it unanswered', async () => {
      await signIn('deck-owner', token);
      render(<MineHint repo={ownRepo} mine={false} />);
      expect(await screen.findByText('You can write to deck-owner/decks. If its progress is yours, tick "This repo\'s progress is mine" to save it there.')).toBeTruthy();
      expect(await isMine(ownRepo)).toBe(false);
    });

    it("says so when a repo answered \"mine\" can't be written to", async () => {
      await signIn('deck-owner', token);
      render(<MineHint repo={courseRepo} mine />);
      expect(await screen.findByText("This token can't write to a-course/decks, so its progress stays on this device. If the repo isn't yours, untick it.")).toBeTruthy();
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/store/saving.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./saving" from "src/store/saving.test.ts". Does the file
  exist?`; the same for `"./writable"` in `src/progress/writable.test.ts` and `"./MineHint"` in
  `src/ui/library/MineHint.test.tsx`.
- [ ] **Step 3: Write the code.** `src/store/saving.ts`:

  ```ts
  // The store's parts for saving to GitHub (Phase 7): unsaved records with their ids, so a save
  // deletes exactly what it committed (council R3), and the answer per public repo to "commit progress
  // there, or keep it on this device?" (council G3), kept by repoKey (any case, any branch or folder)
  // and changeable (Phase 2 start council, goal 11).
  import { repoKey, type RepoRef } from '../github';
  import type { LogEvent } from '../progress/types';
  import { openDb } from './db';

  /** A deck's unsaved events with each record's id, in the order added: a save deletes exactly these. */
  export async function listUnsavedRecords(deckId: string): Promise<{ id: number; event: LogEvent }[]> {
    const records = await (await openDb()).getAllFromIndex('unsaved', 'deckId', deckId);
    return records
      .flatMap((r) => (r.id === undefined ? [] : [{ id: r.id, event: r.event }]))
      .sort((a, b) => a.id - b.id);
  }

  /** Deletes these unsaved records, all in one transaction: the ones a commit has just saved. */
  export async function deleteUnsaved(ids: number[]): Promise<void> {
    const tx = (await openDb()).transaction('unsaved', 'readwrite');
    await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
  }

  export type RepoChoice = 'commit' | 'device';

  async function choices(): Promise<Record<string, RepoChoice>> {
    const saved = await (await openDb()).get('meta', 'publicLogs');
    return saved !== null && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Record<string, RepoChoice>) : {};
  }

  /** The answer to "commit progress to this public repo, or keep it on this device?", if given. */
  export async function getRepoChoice(ref: RepoRef): Promise<RepoChoice | undefined> {
    return (await choices())[repoKey(ref)];
  }

  /** Keeps (or changes) the answer for a public repo. */
  export async function setRepoChoice(ref: RepoRef, choice: RepoChoice): Promise<void> {
    const db = await openDb();
    const tx = db.transaction('meta', 'readwrite');
    const saved = (await tx.store.get('publicLogs')) as Record<string, RepoChoice> | undefined;
    const current = saved !== undefined && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    await tx.store.put({ ...current, [repoKey(ref)]: choice }, 'publicLogs');
    await tx.done;
  }
  ```

  In `src/store/db.ts`, the meta line as Phase 5's Task 8 leaves it (Phase 2's line, as it is at
  45968cb, plus Phase 5's `` `draft:${string}` `` and `KeptDraft`), replace

  ```ts
    meta: {
      key: 'settings' | 'practice' | 'review' | 'mode' | 'repos' | 'mine' | `skipped:${string}` | `draft:${string}`;
      value: Settings | PracticeChoices | ReviewChoices | StudyMode | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[] | KeptDraft;
    };
  ```

  with

  ```ts
    meta: {
      key: 'settings' | 'practice' | 'review' | 'mode' | 'repos' | 'mine' | 'publicLogs' | `skipped:${string}` | `draft:${string}`;
      value: Settings | PracticeChoices | ReviewChoices | StudyMode | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[] | KeptDraft | Record<string, 'commit' | 'device'>;
    };
  ```

  (`meta` has no key path, so a new key needs no `DB_VERSION` change.)

  Add to the end of `src/store/index.ts`:

  ```ts
  export { deleteUnsaved, getRepoChoice, listUnsavedRecords, setRepoChoice, type RepoChoice } from './saving';
  ```

  `src/progress/writable.ts`:

  ```ts
  // What a signed-in learner adds to "whose log counts" (Phase 7). Phase 2 reads and caches a repo's
  // log by the learner's own answer, "This repo's progress is mine" (logIsMine), signed in or out.
  // Committing to that log also needs the token to confirm it: write access to the repo, and, for a
  // public repo, the learner's yes to making the progress public (council G3). The app offers the
  // answer when the token can write; it never gives it (S55). Unticking still forgets the repo's
  // cached logs (Phase 2 Q&A R23), and once Task 8's save has deleted the records it committed, that
  // cache is the device's only copy of them: GitHub keeps them, but offline they are missing until the
  // repo is ticked again and refreshed (Phase 2's phase-end list, Task 9's re-review O3).
  import { APP_REPO, canWrite, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
  import { getRepoChoice, isMine } from '../store';
  import { logPath } from './log';
  import { logIsMine, type DeckPlace } from './mine';

  /**
   * Whether a save may commit this deck's log: the learner said the repo's progress is theirs (not
   * this app's own repo), hasn't kept this public repo's progress on the device, and the token signed
   * in can write to it (canWrite answers false, with no request, without the owner's token).
   */
  export async function canCommitLog(deck: DeckPlace): Promise<boolean> {
    if (deck.repo === null || !(await logIsMine(deck))) return false;
    if ((await getRepoChoice(deck.repo)) === 'device') return false;
    return canWrite(deck.repo);
  }

  /** Whether the Library should offer "This repo's progress is mine": the token can write, and no answer yet. */
  export async function mineToOffer(repo: RepoRef): Promise<boolean> {
    if (sameRepo(repo, APP_REPO) || (await isMine(repo))) return false;
    return canWrite(repo);
  }

  /** The deck's committed log on GitHub, or an empty one with sha null if none is committed. */
  export async function readCommittedLog(deck: DeckPlace): Promise<{ text: string; sha: string | null }> {
    if (deck.repo === null) return { text: '', sha: null };
    try {
      return await readText(deck.repo, logPath(deck.path));
    } catch (e) {
      if (e instanceof NotFoundError) return { text: '', sha: null };
      throw e;
    }
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { canCommitLog, mineToOffer, readCommittedLog } from './writable';
  ```

  `src/ui/library/MineHint.tsx`:

  ```tsx
  // Beside each Library entry's "This repo's progress is mine" (Phase 2), once signed in: the offer
  // for a repo the token can write to and the learner hasn't answered, or the warning for one answered
  // "mine" that the token can't write to. Signed out it says nothing. It never ticks the box (S55).
  import { useEffect, useState } from 'react';
  import { canWrite, repoName, type RepoRef } from '../../github';
  import { mineToOffer } from '../../progress';
  import { useSignedIn } from '../signin/useSignedIn';

  export function MineHint({ repo, mine }: { repo: RepoRef; mine: boolean }) {
    const login = useSignedIn();
    const [note, setNote] = useState<string | null>(null);
    useEffect(() => {
      let live = true;
      const read = async (): Promise<string | null> => {
        if (login === null) return null;
        if (!mine) {
          return (await mineToOffer(repo)) ? `You can write to ${repoName(repo)}. If its progress is yours, tick "This repo's progress is mine" to save it there.` : null;
        }
        return (await canWrite(repo)) ? null : `This token can't write to ${repoName(repo)}, so its progress stays on this device. If the repo isn't yours, untick it.`;
      };
      read().then((next) => live && setNote(next), () => live && setNote(null));
      return () => {
        live = false;
      };
    }, [login, mine, repo]);
    return note === null ? null : <p className="note">{note}</p>;
  }
  ```

  In `src/ui/library/LibraryPage.tsx`, add `import { MineHint } from './MineHint';` with its other
  `./` imports, and render `<MineHint repo={ref} mine={mine} />` straight after the element holding
  Phase 2's checkbox "This repo's progress is mine", where `ref` is that entry's `RepoRef` and `mine`
  the checkbox's checked state as the entry holds it. (Phase 7's start writes this as a quoted
  replace against the file as Phase 6 leaves it.)

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, the scripts' tests, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 signed in, the token confirms whose log a save may commit

  Phase 2 reads a repo's review log as the learner's only when they say "This repo's progress is
  mine" (default no, S55). Signed in, canCommitLog also needs the token to write to that repo, and
  never this app's own decks or a public repo kept on the device (council G3). The app offers the
  answer when the token can write to an unanswered repo, and warns when a repo answered "mine" can't
  be written to; it never gives the answer itself. The store regains what saving needs: unsaved
  records by id, deleted exactly (council R3), and the public-repo answer, kept by the repo in any
  case and changeable (Phase 2 start council, simplicity 2 and goal 11).

  New tests failed first with: Error: Failed to resolve import "./saving" from
  "src/store/saving.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/store/saving.ts src/store/saving.test.ts src/store/db.ts src/store/index.ts src/progress/writable.ts src/progress/writable.test.ts src/progress/index.ts src/ui/library/MineHint.tsx src/ui/library/MineHint.test.tsx src/ui/library/LibraryPage.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, S55 and S60's rows, Phase 2's ruling on S55 (Phase 2 Q&A page, *Decided without Dan*) and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** no token handled here; the hint names a repo and a login state, never a token.
  - **Permissions** (start council, security 5): commits and caches only for repos the learner answered "mine"; commits only with the signed-in token's push; never `APP_REPO`; never a public repo answered "device" (tests for each); the app never sets "mine" itself (test).
  - **Network exposure:** one `GET /repos/{owner}/{repo}` per repo per sign-in (`canWrite`'s cache) and the log's read; nothing for this app's own decks (test).
  - **Failing closed:** a malformed `'publicLogs'` record reads as no answer, so the question is asked again, never "commit"; any failure in the hint shows nothing; a repo answered "mine" without write access keeps its progress on the device; an untick after Task 8's save forgets the cached log, the device's only copy of the reviews that save committed, which GitHub keeps (Phase 2's phase-end list, Task 9's re-review O3: say so in the review, or the ruling that leaves it).
  - **Injection:** repo names are rendered as React text; keys go through `repoKey`.
  - **Logging:** none added.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 8's save uses `canCommitLog`, `readCommittedLog`, `listUnsavedRecords`, `deleteUnsaved` and `getRepoChoice(ref)`; Task 10 uses `setRepoChoice` and `getRepoChoice`. Check their listings.

  Docs: `docs/architecture.md`, each line within 160 characters (`src/architecture.test.ts`). `src/store`'s `// Phase 7 (moved from Phase 2)` lines already have `listUnsavedRecords`, `deleteUnsaved`, `getRepoChoice` and `setRepoChoice`: replace the last two and add `RepoChoice` before them:

  ```ts
  export type RepoChoice = 'commit' | 'device';                             // saving.ts: the learner's answer for a public repo, by repoKey; it can be changed
  export function getRepoChoice(ref: RepoRef): Promise<RepoChoice | undefined>; // asked once per public repo
  export function setRepoChoice(ref: RepoRef, choice: RepoChoice): Promise<void>;
  ```

  `src/progress` gains `writable.ts`'s names before its `// Phase 7 (moved from Phase 2)` line (after Phase 5's rename lines):

  ```ts
  // writable.ts (Phase 7): whether a log can be committed, and the offer to tick "mine"
  export function canCommitLog(deck: DeckPlace): Promise<boolean>;       // the learner's answer, then not a public repo kept on the device, then canWrite
  export function mineToOffer(repo: RepoRef): Promise<boolean>;          // signed in with write access, not this app's repo, not answered yet
  export function readCommittedLog(deck: DeckPlace): Promise<{ text: string; sha: string | null }>;  // a missing log is empty, sha null
  ```

  and the two `mine.ts` comment lines containing "whose log counts" (`// mine.ts: whose log counts: until Phase 7, the learner's answer, …` and `// Phase 7 confirms that answer …`) become the learner's answer, confirmed by the token for commits:

  ```ts
  // mine.ts: whose log counts: the learner's answer, a repo ticked "mine", confirmed by the token for commits; never APP_REPO, never a device-only deck
  // Signed in, Phase 7 asks canCommitLog before a commit; it never gives or replaces the learner's answer
  ```

  The spec's *Studying and progress*, "Whose log counts": what sign-in adds, as built; the ruling above on the Phase 7 Q&A page.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 7: Whose log counts once signed in, and the public-repo answer

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 7: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 7: CI red`).

***

### Task 8: Saving progress: one read, merge, commit and retry helper

> **Forward (Phase 3 end):** `commitMessage` counts its reviews with `src/format`'s `count`, Phase 3's one plural helper (its start council's simplicity 4); the words are unchanged.

> **Forward (Phase 3, Task 0c):** the docs line now lists every page line: the page's `commitWithLogs` is a one-line placeholder with `unknown` types, `saveProgress`'s `'ask'` is already there, and the barrel's `LogAddition`, `CommitPlan`, `RetryOptions`, `SaveResult`, `saveAllProgress`, `commitMessage` had no lines (the progress barrel's test would fail). The long signatures are wrapped across lines; each line is within 160 characters.

> **Forward (Phase 2 end):** rewritten against `src/progress/{mine,transfer,log}.ts` and
> `src/store/{reviews,index}.ts` at 45968cb (the wave 4a spec review's M12; the end council's
> reliability 5):
> - **One writer of the cache, written only over the copy read.** Phase 2's end keeps a cached log's
>   currency on its record (`stale: false | 'changed' | 'unreached'`, `checkedAt`; R20, R30, R32),
>   written by `refreshLogs` alone, and its check by `confirmLog` only over the copy it read. This
>   listing's `commitWithLogs` called `putLog` itself, a second writer that also wrote over whatever
>   was there. Now the store gains `putLogOver` (one transaction; written only while the record is the
>   copy the writer read: `confirmLog`'s rule, for new content), and `mine.ts` gains `cacheLog`, the
>   one writer through which `refreshLogs`' writes, its `mark`, and a save's write all go. A save's
>   write is the repo's log at the sha it just committed, so it keeps no reason (`stale: false`, read
>   and checked now); Phase 2's Q&A R20 says the reason is "written by `refreshLogs` alone", so this
>   task's close logs a ruling beside it (the Docs line below).
> - **The cross-tab guard** (reliability 5): the plan's `serialised` is a per-tab lock, so a refresh
>   in another tab (or Android's installed app beside a Chrome tab) could put an older read over a
>   save's copy after the save had deleted its records: those reviews were then nowhere on the device.
>   Compare-and-set is the guard: IndexedDB runs readwrite transactions on a store one at a time
>   across tabs, so no older read replaces a newer copy, and a save deletes the records of a deck only
>   when its cache took the save's write (`held`); the others wait for the next save, which finds them
>   on GitHub (reliability 1's path). A Web Lock would only spare a duplicate try between tabs, and
>   jsdom has none, so it isn't added. `serialised` stays in `save.ts` for one tab's saves. Two tests,
>   each with a second IndexedDB connection as "another tab": a refresh's write
>   (`mine.test.ts`), and a save's (`save.test.ts`). Phase 2's two tests that make the store refuse
>   the cache's writes (`transfer.test.ts`, `DeckProgress.test.tsx`) spied on `putLog`, which
>   `refreshLogs` no longer calls; they spy on `putLogOver` now.
> - **Names as built.** `LogFormatError`'s replace quotes the class as Phase 2's end left it
>   (`LogNote[]`, the `too-large` kind; the line-0 sentinel is gone) and keeps it; the test's
>   `putLog(…, [{ line: 2, … }])` gains `kind: 'unreadable'`, which `LogNote` requires; `remoteLog`
>   reads with `readLog` (events and notes in one pass); `getLog` gives `{ events, sha, problems:
>   LogNote[], readAt, checkedAt, stale: LogStale }`; `refreshLogs` returns `{ unchecked, changed }`
>   (these tests ignore it). The tests' deck ids come from `deckId` and `localDeckId`, the one home for
>   ids (a `local:` id must pass `isLocalName`).
> - **Phase 2's phase-end row (Task 9 re-review O3):** once a save deletes the records it committed,
>   the cached log is the device's only copy of those reviews until the next refresh, and unticking the
>   repo forgets it (R23): a line in `save.ts` says so, and the security checklist's failing-closed
>   line.
> - The note below that `putLog` keeps its four arguments is superseded: a save writes through
>   `cacheLog`.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 10 (Phase 2 Q&A item 3), without
> `transfer.ts` (export and import need no token: Phase 2's Task 9a builds them, and this task's
> tests import `importProgress` from it). Changed for Phase 2's re-plan: a save commits only what
> `canCommitLog` (Task 7) allows, the learner's "This repo's progress is mine" confirmed by the token,
> in place of `logIsMine`; the store's `listUnsavedRecords`, `deleteUnsaved` and the public-repo
> answer come from Task 7 (`src/store/saving.ts`), the answer keyed by the repo (`getRepoChoice(ref)`,
> simplicity 2); the tests answer "mine" with Phase 2's `setMine`; a cached log with unreadable lines
> counts as no cache, so a save reads GitHub's and refuses (Phase 2 start council, reliability 3);
> and, applied now, a save caches every log it read from GitHub, even with nothing new to commit,
> before any record is deleted (reliability 1). For Phase 7's start to apply: reliability 2's save
> side (Phase 2's `refreshLogs` replaces the cache: it takes the same per-repo lock as a save, with
> `serialised` moved into `commitWithLogs` so the editor's commits hold it too) and security 9
> (`[skip ci]`). Simplicity 2's save key (`entryKey` rather than a lower-cased `repoPrefix`) and
> simplicity 11's whole-file habits are Phase 7's start's to settle too. Summaries went to Later at
> Phase 2's start, so the functions take Phase 2's `DeckPlace` of a whole deck.
>
> **Forward (Phase 2, Task 9a's close): one class, not two.** Phase 2's Task 9a built
> `LogFormatError(path, problems)` in `src/progress/transfer.ts`, exported from `src/progress`, for
> an export refused over lines the app can't read. This listing first had a second class of the same
> name in `src/progress/errors.ts`, which the barrel can't export twice (council Y11: each helper
> written once; Task 9a's spec review, I4). Now:
> - `errors.ts` is gone. `commit.ts` and `commit.test.ts` import Phase 2's class from `./transfer`;
>   `save.ts` no longer re-exports it, and the barrel exports it once, from `./transfer`.
> - Step 3 gives the class a third argument, `refused: 'export' | 'save'` (default `'export'`), and
>   `commit.ts` passes `'save'`. A refused save keeps its own sentence (the test at "Not saved: …"),
>   with Phase 2's cap: the first 100 lines, then "and more from line N"; a log over 10 MB says so.
>   It ran in Task 9a's close's scratch clone at 7264bf4: the three sentences as listed, Phase 2's
>   `transfer.test.ts` unchanged and green, the full suite 603 of 603, `tsc --noEmit` and ESLint
>   clean.
> - `getLog` now also returns `readAt` and `stale` (Phase 2 Q&A R20), so the two tests that compared
>   its whole result use `toMatchObject` with `stale: false`. `putLog` keeps its four arguments here:
>   its fifth, `read`, defaults to "read now, not stale", which is what a save's write means.

**Tier:** 1 · **Scenarios:** S24, S55 (the commit side), S60 · **Council:** Y9 (one helper, the editor's too), R1
(unreadable lines refused), R3 (delete by id), R11 (a 1–3 s backoff; no retry on another
refusal), R17 (one commit per repo), G3 (ask before a public repo's first log commit)

Tier 1 although outside `src/github/`: if wrong, it loses review history, one of the spec's
"Failure even if it works" lines (AGENTS.md's tier table: "lose or leak data").

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 10 (listing-run.md): `commit.test.ts` 7 of 7, `save.test.ts` 19 of 19 (23 with Task 9's four, R10); the expected failures seen first; `tsc --noEmit` and ESLint clean. Since then the export test moved to Phase 2's Task 9a (18 here), and the changes in the note above are new and haven't run. Run again at Phase 7's start, against the code as Phase 6 leaves it.

**Files:**
- Create: `src/progress/commit.ts` (`commitWithLogs`), `src/progress/save.ts`
- Modify: `src/progress/index.ts`, `src/progress/transfer.ts` (`LogFormatError`'s third argument;
  Phase 2's Task 9a's close), `src/progress/mine.ts` (`cacheLog`, the one writer; `refreshLogs`'
  writes and `mark` through it), `src/store/reviews.ts` (`putLogOver`), `src/store/index.ts`
- Test: `src/progress/commit.test.ts`, `src/progress/save.test.ts`, `src/progress/mine.test.ts`
  (Phase 2's: one `describe` block appended); Phase 2's `src/progress/transfer.test.ts` and
  `src/ui/progress/DeckProgress.test.tsx` (their store-refusal spies move from `putLog` to
  `putLogOver`)

**Interfaces:**
- Consumes: Task 5's `commitFiles`, `FileChange`, `ConflictError` (with `path`); Task 4's
  `isPublicRepo`; Task 7's `canCommitLog`, `readCommittedLog`, `listUnsavedRecords`, `deleteUnsaved`,
  `getRepoChoice(ref)`; Phase 2's Task 9's `DeckPlace`, `refreshLogs` (returning `{ unchecked: string[];
  changed: string[] }` since Phase 2's end), `loadReviewLogs`; Phase 2's Task 9a's `importProgress`
  and `LogFormatError` (`problems: LogNote[]`); Phase 2's Task 0a's `repoPrefix`, `deckId`,
  `localDeckId`; Phase 2's Task 8's `getLog` (`CachedLog`: `{ events, sha, problems: LogNote[], readAt,
  checkedAt, stale: LogStale }`, the currency fields from Task 9a's fix round and Phase 2's end),
  `putLog`, `confirmLog` (its rule), `addUnsaved`, `listUnsaved`, `setMine`, `DB_NAME`, `DB_VERSION`,
  `FlashcardsDB`; Phase 2's Task 6's log functions (`readLog`, `writeLog`, `mergeLogs`, `logPath`,
  `parseLog`); Phase 3's `count(n, noun)` (`src/format`).
- Produces:
  - **Added (Phase 2's end council, reliability 5):** in `src/store`,
    `putLogOver(deckId, seen: { sha: string | null; readAt: string | null } | undefined, events, sha, problems?, read?): Promise<boolean>`
    (`putLog`'s arguments after `seen`; written only while the record is `seen`, undefined meaning
    none; true when it wrote); in `src/progress/mine.ts`,
    `cacheLog(deckId, seen: CachedLog | undefined, events, sha, problems?, read?): Promise<'refused' | 'unchanged' | 'changed'>`,
    the one writer of a cached log, which counts a change in `logRewrites`.
  - **Added (council Y9; Task 11's deck commits, the editor's included, save through it):**
    `commitWithLogs(plan: CommitPlan, opts?: RetryOptions): Promise<{ commitSha: string | null; shas: Record<string, string>; logs: Map<string, LogEvent[]>; held: Set<string> }>`,
    with `interface LogAddition { deck: DeckPlace; add: LogEvent[] }`,
    `interface CommitPlan { repo: RepoRef; logs: LogAddition[]; extra?: (attempt: number) => FileChange[]; message: string }`,
    `interface RetryOptions { pause?: (ms: number) => Promise<void>; tries?: number }`. Each log's
    base is its cached copy, or GitHub's when none is cached or the cached one has unreadable lines
    (reliability 3; one with unreadable lines throws
    `LogFormatError`, council R1); `add` is merged in; a log with nothing new is left out. The
    commit holds `extra(attempt)` and the logs. A conflict over a log, or a branch that moved,
    re-reads every log from GitHub, merges, waits 1–3 s (`pause`) and tries again, three tries in
    all; a conflict over an extra file, or any other refusal, comes straight back (council R11).
    Each log is cached with its new sha, and every log read from GitHub is cached even when there
    was nothing to commit (reliability 1), through `cacheLog`, over the copy read at the start only.
    `held` names the decks whose cache now holds their `add`: written, or already holding it. A deck
    whose cache another tab or refresh changed meanwhile isn't in it, and its caller keeps those
    events unsaved (Phase 2's end council, reliability 5). `commitSha` is null when there was
    nothing to commit.
  - `saveProgress(deck: DeckPlace, opts?: RetryOptions): Promise<SaveResult>` and **added**
    `saveAllProgress(decks: DeckPlace[], opts?: RetryOptions): Promise<Map<string, SaveResult>>`,
    with **added** `type SaveResult = 'saved' | 'nothing' | 'local-only' | 'ask'` (`'ask'` extends
    the architecture's union: a public repo with no answer yet, nothing sent; council G3). All of a
    repo's changed logs go in one commit (council R17); afterwards exactly the records committed
    are deleted, by id (council R3), of the decks in `held` only. One save per repo runs at a time
    in a tab; across tabs, the cache's compare-and-set keeps every review.
  - **Changed:** Phase 2's `LogFormatError(path, problems, refused: 'export' | 'save' = 'export')`, a
    save's sentence beside the export's. **Added:** `commitMessage(deckPaths: string | string[], reviews: number): string`
    (`flashcards: 23 reviews of hsk1/chapter-3`; several decks: `… of hsk1/ch3, hsk1/ch4`).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/progress/commit.test.ts` (council Y9, R1, R11):

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { ConflictError, deckId, signIn, signOut, StatusError } from '../github';
  import { getLog, putLog, type LoadedDeck } from '../store';
  import { resetDb } from '../store/db';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { commitWithLogs } from './commit';
  import { LogFormatError } from './transfer';
  import { parseLog, writeLog } from './log';
  import type { LogEvent } from './types';

  const token = fakeToken();
  const repo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
  const committed = [review('2026-11-20T09:00:00.000Z', '你好')];
  const deckAt = (path: string): LoadedDeck => ({
    id: deckId(repo, repo.branch, path), repo, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
    deck: { format: 'table', settings: { deck: path, sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
  });
  const ch3 = deckAt('hsk1/ch3.txt');
  const ch4 = deckAt('hsk1/ch4.txt');
  const noPause = { pause: async () => undefined };

  let gh: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [{ ...repo, private: true, files: [{ path: 'hsk1/ch3.txt', text: 'Hanzi|English\n你好|hello\n' }, { path: 'hsk1/ch3.reviews.tsv', text: writeLog(committed) }] }],
    });
    vi.stubGlobal('fetch', gh.fetch);
    await signIn('deck-owner', token);
  });
  afterEach(() => signOut());

  describe('commitWithLogs: one read, merge, commit and retry loop (council Y9)', () => {
    it('writes several logs and other files in one commit, and caches each log with its new sha', async () => {
      const result = await commitWithLogs({
        repo,
        logs: [{ deck: ch3, add: [review('2026-12-01T09:00:00.000Z', '谢谢')] }, { deck: ch4, add: [review('2026-12-01T09:01:00.000Z', '茶')] }],
        extra: () => [{ path: 'hsk1/ch4.txt', content: 'Hanzi|English\n茶|tea\n', expectedSha: null }],
        message: 'm',
      }, noPause);
      expect(gh.commits).toEqual([{ owner: 'deck-owner', repo: 'decks', message: 'm', paths: ['hsk1/ch3.reviews.tsv', 'hsk1/ch4.reviews.tsv', 'hsk1/ch4.txt'] }]);
      expect(parseLog(gh.file('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') ?? '')).toHaveLength(2);
      expect(await getLog(ch4.id)).toMatchObject({ events: [review('2026-12-01T09:01:00.000Z', '茶')], sha: gh.sha('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv'), problems: [], stale: false });
      expect(result.shas['hsk1/ch4.txt']).toBe(gh.sha('deck-owner', 'decks', 'hsk1/ch4.txt'));
    });

    it('commits only the other files when there is no log, and nothing when there is nothing new', async () => {
      await commitWithLogs({ repo, logs: [], extra: () => [{ path: 'a.txt', content: 'x' }], message: 'm' }, noPause);
      await putLog(ch3.id, committed, gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') ?? null);
      const nothing = await commitWithLogs({ repo, logs: [{ deck: ch3, add: committed }], message: 'm' }, noPause);
      expect(nothing.commitSha).toBeNull();
      expect(gh.commits).toHaveLength(1);
    });

    it('on a log that changed on GitHub: reads it, merges, waits 1 to 3 seconds, and tries again; nothing overwritten', async () => {
      await putLog(ch3.id, committed, gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') ?? null);
      const phone = review('2026-12-01T08:00:00.000Z', '谢谢');
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', writeLog([...committed, phone]));
      const pauses: number[] = [];
      await commitWithLogs({ repo, logs: [{ deck: ch3, add: [review('2026-12-01T09:00:00.000Z', '再见')] }], message: 'm' }, { pause: async (ms) => { pauses.push(ms); } });
      expect(parseLog(gh.file('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') ?? '').map((e) => e.key)).toEqual(['你好', '谢谢', '再见']);
      expect(pauses).toHaveLength(1);
      expect(pauses[0]).toBeGreaterThanOrEqual(1000);
      expect(pauses[0]).toBeLessThan(3000);
    });

    it('returns a conflict over another file at once, with its path, without retrying', async () => {
      const pause = vi.fn(async () => undefined);
      const err = await commitWithLogs({
        repo,
        logs: [{ deck: ch3, add: [review('2026-12-01T09:00:00.000Z', '再见')] }],
        extra: () => [{ path: 'hsk1/ch3.txt', content: 'edited', expectedSha: 'a'.repeat(40) }],
        message: 'm',
      }, { pause }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).path).toBe('hsk1/ch3.txt');
      expect(pause).not.toHaveBeenCalled();
      expect(gh.commits).toEqual([]);
    });

    it('rebuilds the other files on every try', async () => {
      const extra = vi.fn((attempt: number) => [{ path: 'note.txt', content: `try ${attempt}` }]);
      gh.answer('/repos/deck-owner/decks/git/refs/heads/main', { status: 422, body: { message: 'Update is not a fast forward' } });
      await commitWithLogs({ repo, logs: [], extra, message: 'm' }, noPause);
      expect(extra.mock.calls.map(([attempt]) => attempt)).toEqual([1, 2]);
      expect(gh.file('deck-owner', 'decks', 'note.txt')).toBe('try 2');
    });

    it('refuses to save over lines it can\'t read, and says which (council R1)', async () => {
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', `${writeLog(committed)}a line someone typed\n`);
      const err = await commitWithLogs({ repo, logs: [{ deck: ch3, add: [review('2026-12-01T09:00:00.000Z', '再见')] }], message: 'm' }, noPause).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(LogFormatError);
      expect((err as Error).message).toBe("Not saved: hsk1/ch3.reviews.tsv has lines this app can't read (line 2). Fix them on GitHub, then save again.");
      expect(gh.commits).toEqual([]);
    });

    it('reviews already committed (an answer lost): caches GitHub\'s log, so nothing drops out (start council, reliability 1)', async () => {
      const graded = review('2026-12-01T09:00:00.000Z', '再见');
      // The last save's PATCH landed but its answer was lost: GitHub holds the review, the cache doesn't.
      await putLog(ch3.id, committed, 'b'.repeat(40));
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', writeLog([...committed, graded]));
      const result = await commitWithLogs({ repo, logs: [{ deck: ch3, add: [graded] }], message: 'm' }, noPause);
      expect(result.commitSha).toBeNull();
      expect(result.held).toEqual(new Set([ch3.id]));
      expect(gh.commits).toEqual([]);
      expect(await getLog(ch3.id)).toMatchObject({ events: [...committed, graded], sha: gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv'), problems: [], stale: false });
    });

    it('treats a cached log with unreadable lines as no cache: reads GitHub\'s, and refuses (start council, reliability 3)', async () => {
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', `${writeLog(committed)}a line someone typed\n`);
      await putLog(ch3.id, committed, gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') ?? null, [{ kind: 'unreadable', line: 2, message: '"a line someone typed" is not a UTC time like 2026-12-01T09:30:00.000Z.' }]);
      const err = await commitWithLogs({ repo, logs: [{ deck: ch3, add: [review('2026-12-01T09:00:00.000Z', '再见')] }], message: 'm' }, noPause).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(LogFormatError);
      expect(gh.commits).toEqual([]);
    });

    it('stops at once on any other refusal, showing GitHub\'s sentence (council R11)', async () => {
      const pause = vi.fn(async () => undefined);
      gh.answer('/repos/deck-owner/decks/git/refs/heads/main', { status: 422, body: { message: 'Protected branch update failed for refs/heads/main.' } });
      const err = await commitWithLogs({ repo, logs: [{ deck: ch3, add: [review('2026-12-01T09:00:00.000Z', '再见')] }], message: 'm' }, { pause }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(StatusError);
      expect(pause).not.toHaveBeenCalled();
    });
  });
  ```

  `src/progress/save.test.ts` (S24, S55, S60; council R3, R17):

  ```ts
  import { openDB } from 'idb';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { APP_REPO, deckId, localDeckId, signIn, signOut, type RepoRef } from '../github';
  import { addUnsaved, getLog, getRepoChoice, listUnsaved, putLog, setMine, setRepoChoice, type LoadedDeck } from '../store';
  import { DB_NAME, DB_VERSION, resetDb, type FlashcardsDB } from '../store/db';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { parseLog, writeLog } from './log';
  import { loadReviewLogs, refreshLogs } from './mine';
  import { commitMessage, saveAllProgress, saveProgress } from './save';
  import { importProgress } from './transfer';
  import type { LogEvent } from './types';

  const token = fakeToken();
  const review = (time: string, key: string, grade: 'again' | 'good' = 'good'): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade });
  const committed = [review('2026-11-20T09:00:00.000Z', '你好')];
  const LOG = 'hsk1/ch3.reviews.tsv';
  const noPause = { pause: async () => undefined };

  function loaded(repo: RepoRef | null, path = 'hsk1/ch3.txt'): LoadedDeck {
    const id = repo ? deckId(repo, repo.branch ?? 'main', path) : localDeckId(path);
    return {
      id, repo, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
      deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
    };
  }
  const ownRepo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  const openRepo = { owner: 'deck-owner', repo: 'open-decks', branch: 'main' };
  const own = loaded(ownRepo);
  const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
  const open = loaded(openRepo);
  /** The learner's own answer, "This repo's progress is mine" (Phase 2's Task 9), for the repos a save may commit to. */
  const answerMine = async () => {
    await setMine(ownRepo, true);
    await setMine(openRepo, true);
  };
  const course = loaded({ owner: 'a-course', repo: 'decks', branch: 'main' });
  const recipe = loaded(APP_REPO, 'decks/chinese.txt');

  let gh: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [
        { owner: 'deck-owner', repo: 'decks', branch: 'main', private: true, files: [{ path: LOG, text: writeLog(committed) }] },
        { owner: 'deck-owner', repo: 'open-decks', branch: 'main', files: [] },
        { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
      ],
    });
    vi.stubGlobal('fetch', gh.fetch);
  });
  afterEach(() => signOut());

  describe('saveProgress', () => {
    it('commits the unsaved reviews into the log beside the deck, then clears them', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await addUnsaved(own.id, review('2026-12-01T09:01:00.000Z', '再见', 'again'));
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(writeLog([...committed, review('2026-12-01T09:00:00.000Z', '谢谢'), review('2026-12-01T09:01:00.000Z', '再见', 'again')]));
      expect(gh.commits.map((c) => c.message)).toEqual(['flashcards: 2 reviews of hsk1/ch3']);
      expect(await listUnsaved(own.id)).toEqual([]);
      expect((await getLog(own.id))?.sha).toBe(gh.sha('deck-owner', 'decks', LOG));
    });

    it('starts the log when none is committed yet', async () => {
      await answerMine();
      gh.setFile('deck-owner', 'decks', LOG, null);
      await signIn('deck-owner', token);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]));
    });

    it('has nothing to do without unsaved reviews', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      expect(await saveProgress(own, noPause)).toBe('nothing');
      expect(gh.commits).toEqual([]);
    });

    it('names the decks and counts reviews in the commit message', () => {
      expect(commitMessage('hsk1/chapter-3.txt', 23)).toBe('flashcards: 23 reviews of hsk1/chapter-3');
      expect(commitMessage('reactions.md', 1)).toBe('flashcards: 1 review of reactions');
      expect(commitMessage(['hsk1/ch3.txt', 'hsk1/ch4.md'], 5)).toBe('flashcards: 5 reviews of hsk1/ch3, hsk1/ch4');
    });

    it('saves every changed log in a repo in one commit (council R17)', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await addUnsaved(ch4.id, review('2026-12-01T09:01:00.000Z', '茶'));
      const results = await saveAllProgress([own, ch4, course], noPause);
      expect(Object.fromEntries(results)).toEqual({ [own.id]: 'saved', [ch4.id]: 'saved', [course.id]: 'local-only' });
      expect(gh.commits).toEqual([{ owner: 'deck-owner', repo: 'decks', message: 'flashcards: 2 reviews of hsk1/ch3, hsk1/ch4', paths: ['hsk1/ch3.reviews.tsv', 'hsk1/ch4.reviews.tsv'] }]);
    });

    it('keeps a review graded while the save runs for the next save', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      const during = review('2026-12-01T09:00:30.000Z', '再见');
      const inner = gh.fetch;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        if (init?.method === 'PATCH') await addUnsaved(own.id, during);
        return inner(input, init);
      }));
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(await listUnsaved(own.id)).toEqual([during]);
    });

    it('keeps older events imported while the save runs: it deletes only what it committed (council R3)', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      const fromPhone = writeLog([review('2026-11-25T09:00:00.000Z', '再见')]);
      const inner = gh.fetch;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        if (init?.method === 'PATCH') await importProgress(own, fromPhone);
        return inner(input, init);
      }));
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(await listUnsaved(own.id)).toEqual([review('2026-11-25T09:00:00.000Z', '再见')]);
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(parseLog(gh.file('deck-owner', 'decks', LOG) ?? '').map((e) => e.key)).toEqual(['你好', '再见', '谢谢']);
    });

    it('runs one save per repo at a time', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      const [a, b] = await Promise.all([saveProgress(own, noPause), saveProgress(own, noPause)]);
      expect([a, b].sort()).toEqual(['nothing', 'saved']);
      expect(gh.commits).toHaveLength(1);
    });

    it("keeps the reviews unsaved when another tab cached a newer copy while the save ran; the next save lets them go (Phase 2's end council, reliability 5)", async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      const graded = review('2026-12-01T09:00:00.000Z', '谢谢');
      await addUnsaved(own.id, graded);
      // Another tab, on its own connection, caches its own read of the log while this save's commit lands.
      const theirs = { deckId: own.id, events: committed, sha: 'd'.repeat(40), problems: [], readAt: '2026-12-01T09:00:30.000Z', checkedAt: '2026-12-01T09:00:30.000Z', stale: false as const };
      const other = await openDB<FlashcardsDB>(DB_NAME, DB_VERSION);
      const inner = gh.fetch;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        const answer = await inner(input, init);
        if (init?.method === 'PATCH') await other.put('logs', theirs);
        return answer;
      }));
      try {
        expect(await saveProgress(own, noPause)).toBe('saved');
      } finally {
        other.close();
      }
      // The save didn't write over the other tab's copy, which may not hold its review: the review stays kept here.
      expect((await getLog(own.id))?.sha).toBe(theirs.sha);
      expect(await listUnsaved(own.id)).toEqual([graded]);
      // The next save finds the review on GitHub already, caches GitHub's log, and only then lets it go.
      vi.stubGlobal('fetch', gh.fetch);
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(await listUnsaved(own.id)).toEqual([]);
      expect(gh.commits).toHaveLength(1);
      expect((await getLog(own.id))?.events).toEqual([...committed, graded]);
    });
  });

  describe('when the log changed on GitHub since it was loaded (S24)', () => {
    it('fetches it, merges, and tries again; nothing is overwritten', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      const phone = review('2026-12-01T08:00:00.000Z', '谢谢');
      gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, phone]));
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '再见'));
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(parseLog(gh.file('deck-owner', 'decks', LOG) ?? '')).toEqual([...committed, phone, review('2026-12-01T09:00:00.000Z', '再见')]);
      expect((await getLog(own.id))?.events).toHaveLength(3);
    });

    it('gives up after three tries, keeping the reviews unsaved', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '再见'));
      const inner = gh.fetch;
      let patches = 0;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        if (init?.method === 'PATCH') {
          patches += 1;
          gh.answer('/repos/deck-owner/decks/git/refs/heads/main', { status: 422, body: { message: 'Update is not a fast forward' } });
        }
        return inner(input, init);
      }));
      await expect(saveProgress(own, noPause)).rejects.toThrow('changed on GitHub');
      expect(patches).toBe(3);
      expect(await listUnsaved(own.id)).toHaveLength(1);
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(writeLog(committed));
    });
  });

  describe('a public repo, before its first log commit (council G3, S60)', () => {
    it('asks, and sends nothing until answered', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await addUnsaved(open.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await saveProgress(open, noPause)).toBe('ask');
      expect(gh.commits).toEqual([]);
      expect(gh.calls.some((c) => c.method !== 'GET')).toBe(false);
    });

    it('commits once the answer is "commit", and remembers it', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await addUnsaved(open.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await setRepoChoice(openRepo, 'commit');
      expect(await saveProgress(open, noPause)).toBe('saved');
      expect(await getRepoChoice({ owner: 'Deck-Owner', repo: 'Open-Decks' })).toBe('commit');
    });

    it('keeps the progress on this device when the answer is "device"', async () => {
      await answerMine();
      await signIn('deck-owner', token);
      await addUnsaved(open.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await setRepoChoice(openRepo, 'device');
      expect(await saveProgress(open, noPause)).toBe('local-only');
      expect(await listUnsaved(open.id)).toHaveLength(1);
      expect(gh.commits).toEqual([]);
    });
  });

  describe('studying a repo the token can\'t write to (S25)', () => {
    it('keeps the log on the device', async () => {
      await signIn('deck-owner', token);
      await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '你好'));
      expect(await saveProgress(course, noPause)).toBe('local-only');
      expect(gh.commits).toEqual([]);
      expect(await listUnsaved(course.id)).toHaveLength(1);
    });

  });

  describe('whose log counts (S55)', () => {
    it('signed out, a committed log is ignored and a device-only log is used', async () => {
      await refreshLogs([own, course]);
      await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect((await loadReviewLogs([course])).get(course.id)).toEqual([review('2026-12-01T09:00:00.000Z', '谢谢')]);
      expect(await saveProgress(course, noPause)).toBe('local-only');
      expect(gh.requests.some((r) => r.endsWith('.reviews.tsv?ref=main'))).toBe(false);
    });

    it('signed in without write access, the same, even answered "mine" by mistake', async () => {
      await setMine({ owner: 'a-course', repo: 'decks' }, true);
      await signIn('deck-owner', token);
      await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await saveProgress(course, noPause)).toBe('local-only');
      expect(gh.commits).toEqual([]);
      await setMine({ owner: 'a-course', repo: 'decks' }, false);
      await refreshLogs([course]);
      expect(await getLog(course.id)).toBeUndefined();
      expect((await loadReviewLogs([course])).get(course.id)).toEqual([]);
    });

    it('a recipe deck from this app\'s repo is never committed, whoever is signed in', async () => {
      const app = new FakeGitHub({ login: APP_REPO.owner, token, repos: [{ owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [] }] });
      vi.stubGlobal('fetch', app.fetch);
      await signIn(APP_REPO.owner, token);
      await addUnsaved(recipe.id, review('2026-12-01T09:00:00.000Z', '你好'));
      expect(await saveProgress(recipe, noPause)).toBe('local-only');
      expect(app.commits).toEqual([]);
      expect(await listUnsaved(recipe.id)).toHaveLength(1);
    });

    it('reviews made signed out are committed at the next save signed in with write access', async () => {
      await answerMine();
      await putLog(own.id, committed, gh.sha('deck-owner', 'decks', LOG) ?? null);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await saveProgress(own, noPause)).toBe('local-only');
      await signIn('deck-owner', token);
      expect(await saveProgress(own, noPause)).toBe('saved');
      expect(parseLog(gh.file('deck-owner', 'decks', LOG) ?? '')).toHaveLength(2);
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/commit.test.ts`, then
  `make test ARGS=src/progress/save.test.ts`, then `make test ARGS=src/progress/mine.test.ts`.
  Expected: FAIL, `Error: Failed to resolve import "./commit" from "src/progress/commit.test.ts".
  Does the file exist?`, and the same for `"./save"` in `save.test.ts`; in `mine.test.ts`, the new
  test alone, on Phase 2's `putLog`: `expected { unchecked: [], changed: [ 'deck-owner/decks@main:hsk1/ch3.txt' ] }
  to deeply equal { unchecked: [], changed: [] }` (the refresh wrote its older read over the save's copy).
- [ ] **Step 3: Write the code.** First Phase 2's `src/progress/transfer.ts`, as Phase 2's end left it:
  one `LogFormatError`, with a save's sentence beside the export's. Replace

  ```ts
  /**
   * A committed log holds lines this app can't read, or is too large to read: any file the app writes in
   * its place would leave out what it holds, so it writes none until that's fixed (docs/deck-format.md,
   * Review logs; reliability 3). A log over 10 MB has a `too-large` note (Phase 2 Q&A R17) and gets its
   * own sentence; past the first 100 lines named, the sentence says where the rest start (Task 9's
   * re-review, N5).
   */
  export class LogFormatError extends Error {
    readonly problems: LogNote[];
    constructor(path: string, problems: LogNote[]) {
      const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
      const rest = problems[MAX_LOG_PROBLEMS];
      super(
        problems.some((problem) => problem.kind === 'too-large')
          ? `${path} is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.`
          : `${path} has lines this app can't read (${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}). Fix them in the repo and refresh first, so the file you commit keeps them.`,
      );
  ```

  with

  ```ts
  /**
   * A committed log holds lines this app can't read, or is too large to read: any file the app writes in
   * its place would leave out what it holds, so it writes none until that's fixed (docs/deck-format.md,
   * Review logs; reliability 3). A log over 10 MB has a `too-large` note (Phase 2 Q&A R17) and gets its
   * own sentence; past the first 100 lines named, the sentence says where the rest start (Task 9's
   * re-review, N5). What was refused, an export or (Phase 7) a save, chooses the sentence: one class for
   * both (simplicity 9).
   */
  export class LogFormatError extends Error {
    readonly problems: LogNote[];
    constructor(path: string, problems: LogNote[], refused: 'export' | 'save' = 'export') {
      const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
      const rest = problems[MAX_LOG_PROBLEMS];
      const lines = `${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}`;
      const tooLarge = problems.some((problem) => problem.kind === 'too-large');
      if (refused === 'save') {
        super(
          tooLarge
            ? `Not saved: ${path} is over 10 MB, the most this app reads. Make it smaller on GitHub, then save again.`
            : `Not saved: ${path} has lines this app can't read (${lines}). Fix them on GitHub, then save again.`,
        );
      } else {
        super(
          tooLarge
            ? `${path} is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.`
            : `${path} has lines this app can't read (${lines}). Fix them in the repo and refresh first, so the file you commit keeps them.`,
        );
      }
  ```

  Then the cache's one writer (Phase 2's end council, reliability 5). Add to the end of Phase 2's
  `src/store/reviews.ts`:

  ```ts

  /**
   * Caches a deck's committed log over the copy the caller read, and only over it: confirmLog's rule, for
   * a write of new content. In one transaction, written only while the record is still `seen` (its sha
   * and read time; undefined: no record yet), so a newer copy another tab, refresh or save cached in
   * between is never replaced by an older one. IndexedDB runs one readwrite transaction on a store at a
   * time, across tabs, so once a save deletes the reviews it committed, no tab's older read can drop them
   * from the device (the Phase 2 end council's reliability 5). The arguments after `seen` are putLog's.
   * True when it wrote. Only mine.ts's cacheLog, and refreshLogs' mark, call it.
   */
  export async function putLogOver(
    deckId: string,
    seen: { sha: string | null; readAt: string | null } | undefined,
    events: LogEvent[],
    sha: string | null,
    problems: LogNote[] = [],
    read: { readAt?: string | null; checkedAt?: string | null; stale?: LogStale } = {},
  ): Promise<boolean> {
    const readAt = read.readAt === undefined ? new Date().toISOString() : read.readAt;
    const checkedAt = read.checkedAt === undefined ? readAt : read.checkedAt;
    const tx = (await openDb()).transaction('logs', 'readwrite');
    const record = await tx.store.get(deckId);
    const same = seen === undefined ? record === undefined : record !== undefined && record.sha === seen.sha && (record.readAt ?? null) === seen.readAt;
    if (same) await tx.store.put({ deckId, events, sha, problems, readAt, checkedAt, stale: read.stale ?? false });
    await tx.done;
    return same;
  }
  ```

  In Phase 2's `src/store/index.ts`, replace

  ```ts
  export { addUnsaved, addUnsavedEvents, confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLog, setMine, type CachedLog } from './reviews';
  ```

  with

  ```ts
  export { addUnsaved, addUnsavedEvents, confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLog, putLogOver, setMine, type CachedLog } from './reviews';
  ```

  In Phase 2's `src/progress/mine.ts`, replace

  ```ts
  import { confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLog, type CachedLog, type LoadedDeck, type LogStale } from '../store';
  ```

  with

  ```ts
  import { confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLogOver, type CachedLog, type LoadedDeck, type LogStale } from '../store';
  ```

  then, after `logRewrites()`'s closing `}`, add

  ```ts

  /**
   * The one writer of a deck's cached committed log: refreshLogs' writes, and (Phase 7) a save's, go
   * through it. It writes only over the copy the caller read (`seen`, getLog's answer then; undefined
   * when none was cached), in one transaction (the store's putLogOver: confirmLog's rule, for new
   * content), so an older read never replaces a newer copy another tab, refresh or save cached in
   * between; a write it refuses is left to the next refresh, or the next save (the Phase 2 end council's
   * reliability 5). `read` is putLog's: read now, checked now, no reason it may not be current, unless
   * given; a save's copy is the repo's log at the sha it just committed, so it gives none. A write that
   * changes what Review replays or names is counted (logRewrites).
   */
  export async function cacheLog(
    deckId: string,
    seen: CachedLog | undefined,
    events: LogEvent[],
    sha: string | null,
    problems: LogNote[] = [],
    read?: Parameters<typeof putLogOver>[5],
  ): Promise<'refused' | 'unchanged' | 'changed'> {
    const over = seen === undefined ? undefined : { sha: seen.sha, readAt: seen.readAt };
    if (!(await putLogOver(deckId, over, events, sha, problems, read))) return 'refused';
    if (!rewrites(seen, sha, events, problems)) return 'unchanged';
    rewritten += 1;
    return 'changed';
  }
  ```

  then, in `refreshLogs`' doc comment, replace

  ```ts
   * The one writer of why a copy may not be the repo's log (LogStale, kept on the device; the Phase 2
   * end council's simplicity 1):
  ```

  with

  ```ts
   * The one writer of why a copy may not be the repo's log (LogStale, kept on the device; the Phase 2
   * end council's simplicity 1), through cacheLog, over the copy it read only; a save's commit writes
   * through cacheLog too (Phase 7), and keeps no reason, since its copy is the repo's log at the sha it
   * wrote:
  ```

  then replace its `write`

  ```ts
    /** Writes a deck's copy (putLog), and notes the deck as changed when its events or notes are new to Review. */
    const write = async (deckId: string, cached: CachedLog | undefined, events: LogEvent[], sha: string | null, problems: LogNote[] = [], read?: Parameters<typeof putLog>[4]): Promise<void> => {
      await putLog(deckId, events, sha, problems, read);
      if (!rewrites(cached, sha, events, problems)) return;
      changed.push(deckId);
      rewritten += 1;
    };
  ```

  with

  ```ts
    /**
     * Writes a deck's copy through cacheLog, over the copy read here only, and notes the deck as changed
     * when its events or notes are new to Review. A write refused because another tab, refresh or save
     * cached a newer copy meanwhile changes nothing: that copy stays, for the next refresh to check.
     */
    const write = async (deckId: string, cached: CachedLog | undefined, events: LogEvent[], sha: string | null, problems: LogNote[] = [], read?: Parameters<typeof putLogOver>[5]): Promise<void> => {
      if ((await cacheLog(deckId, cached, events, sha, problems, read)) === 'changed') changed.push(deckId);
    };
  ```

  and, in `mark`, replace

  ```ts
    await putLog(deckId, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, checkedAt: cached.checkedAt, stale });
  ```

  with

  ```ts
    // Over the copy read only: a newer copy another tab or a save cached meanwhile is never put back to this one.
    await putLogOver(deckId, { sha: cached.sha, readAt: cached.readAt }, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, checkedAt: cached.checkedAt, stale });
  ```

  Add to the end of Phase 2's `src/progress/mine.test.ts` (its store mock, `openDB`, `DB_NAME`,
  `DB_VERSION`, `FlashcardsDB`, `own`, `ownRepo`, `committed`, `review`, `LOG`, `NOW`, `LATER` and
  `gh` are the file's own):

  ```ts

  describe("a refresh never puts an older read over a newer copy (Phase 2's end council, reliability 5; Phase 7's Task 8)", () => {
    beforeEach(async () => {
      vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });
      await setMine(ownRepo, true);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("another tab's save, landing between this refresh's read of the cache and its write, stays", async () => {
      await refreshLogs([own]);
      // Another device commits, so this refresh will read a newer log than the copy it holds.
      const phone = review('2026-12-02T07:30:00.000Z', '谢谢');
      gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, phone]));
      // Another tab's save, on its own connection, commits the learner's review on top and caches it; it has
      // deleted its unsaved record, so this copy is the device's only one of that review.
      const graded = review('2026-12-02T07:45:00.000Z', '再见');
      const saved = { deckId: own.id, events: [...committed, phone, graded], sha: 'c'.repeat(40), problems: [], readAt: LATER, checkedAt: LATER, stale: false as const };
      const other = await openDB<FlashcardsDB>(DB_NAME, DB_VERSION);
      const { getLog: realGetLog } = await vi.importActual<typeof import('../store')>('../store');
      vi.mocked(getLog).mockImplementationOnce(async (deckId) => {
        const read = await realGetLog(deckId);
        await other.put('logs', saved);
        return read;
      });
      try {
        // This refresh read the cache before the save landed, and reads GitHub's log without the save's review.
        expect(await refreshLogs([own])).toEqual({ unchecked: [], changed: [] });
      } finally {
        other.close();
      }
      expect(await getLog(own.id)).toEqual({ events: saved.events, sha: saved.sha, problems: [], readAt: LATER, checkedAt: LATER, stale: false });
    });
  });
  ```

  Two of Phase 2's tests make the store refuse the cache's writes by spying on `putLog`, which
  `refreshLogs` no longer calls: they spy on `putLogOver` now, so they still refuse what
  `refreshLogs` writes. In `src/progress/transfer.test.ts`, replace

  ```ts
  import { addUnsaved, addUnsavedEvents, listUnsaved, openDb, progressDeckIds, putDeck, putLog, resetDb, setMine, type LoadedDeck } from '../store';
  ```

  with

  ```ts
  import { addUnsaved, addUnsavedEvents, listUnsaved, openDb, progressDeckIds, putDeck, putLog, putLogOver, resetDb, setMine, type LoadedDeck } from '../store';
  ```

  then

  ```ts
    return { ...actual, addUnsavedEvents: vi.fn(actual.addUnsavedEvents), listUnsaved: vi.fn(actual.listUnsaved), putLog: vi.fn(actual.putLog) };
  ```

  with

  ```ts
    return { ...actual, addUnsavedEvents: vi.fn(actual.addUnsavedEvents), listUnsaved: vi.fn(actual.listUnsaved), putLogOver: vi.fn(actual.putLogOver) };
  ```

  then

  ```ts
    vi.mocked(putLog).mockReset(); // back to the real putLog (restoreMocks leaves a vi.fn's own implementations)
  ```

  with

  ```ts
    vi.mocked(putLogOver).mockReset(); // back to the real putLogOver (restoreMocks leaves a vi.fn's own implementations)
  ```

  and, in "R20: a refresh that couldn't check the log still makes the Export warn when the store
  refused to keep the mark …",

  ```ts
      vi.mocked(putLog).mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
  ```

  with

  ```ts
      vi.mocked(putLogOver).mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
  ```

  In `src/ui/progress/DeckProgress.test.tsx`, replace

  ```ts
  import { addUnsaved, listUnsaved, putDeck, putLog, resetDb, setMine, type LoadedDeck } from '../../store';
  ```

  with

  ```ts
  import { addUnsaved, listUnsaved, putDeck, putLog, putLogOver, resetDb, setMine, type LoadedDeck } from '../../store';
  ```

  then

  ```ts
    return { ...actual, putLog: vi.fn(actual.putLog) };
  ```

  with

  ```ts
    return { ...actual, putLogOver: vi.fn(actual.putLogOver) };
  ```

  then

  ```ts
    vi.mocked(putLog).mockReset(); // back to the real putLog (restoreMocks leaves a vi.fn's own implementations)
  ```

  with

  ```ts
    vi.mocked(putLogOver).mockReset(); // back to the real putLogOver (restoreMocks leaves a vi.fn's own implementations)
  ```

  and, in "an Export that couldn't reach GitHub warns, and the line stops naming the file to commit,
  even when the store refused to keep the mark …",

  ```ts
      vi.mocked(putLog).mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
  ```

  with

  ```ts
      vi.mocked(putLogOver).mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
  ```

  `src/progress/commit.ts`:

  ```ts
  import { commitFiles, ConflictError, type FileChange, type RepoRef } from '../github';
  import { getLog, type CachedLog } from '../store';
  import { logPath, mergeLogs, readLog, writeLog } from './log';
  import { cacheLog, type DeckPlace } from './mine';
  import { LogFormatError } from './transfer';
  import type { LogEvent } from './types';
  import { readCommittedLog } from './writable';

  /** Events to merge into one deck's log, beside the deck. */
  export interface LogAddition {
    deck: DeckPlace;
    add: LogEvent[];
  }

  /** One commit to a repo: logs to merge, and other files (rebuilt on every try, e.g. the editor's deck). */
  export interface CommitPlan {
    repo: RepoRef;
    logs: LogAddition[];
    extra?: (attempt: number) => FileChange[];
    message: string;
  }

  export interface RetryOptions {
    /** Waits between tries; tests pass one that doesn't. */
    pause?: (ms: number) => Promise<void>;
    tries?: number;
  }

  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  /** GitHub's copy of a deck's log; one with lines this app can't read is refused, never rewritten. */
  async function remoteLog(deck: DeckPlace): Promise<{ events: LogEvent[]; sha: string | null }> {
    const { text, sha } = await readCommittedLog(deck);
    const { events, problems } = readLog(text);
    if (problems.length > 0) throw new LogFormatError(logPath(deck.path), problems, 'save');
    return { events, sha };
  }

  /**
   * The one read, merge, commit and retry loop (council Y9), for saving progress and for the
   * editor. Each log is its cached copy (or GitHub's, when none is cached or the cached one has
   * lines this app can't read) merged with `add`, written with that copy's sha as the expected one;
   * a log with nothing new is left out. All of it goes in one commit with `extra`. On a conflict
   * over a log, or a branch that moved, it re-reads every log from GitHub, merges, waits 1 to 3
   * seconds and tries again, three tries in all; a conflict over an extra file comes straight back.
   * A log is never overwritten. On success each log written is cached with its new sha, and a log
   * read from GitHub is cached even when nothing was committed (start council, reliability 1), each
   * through mine.ts's one writer, cacheLog, over the copy read at the start only. `held` names the
   * decks whose cache now holds their `add`, so the caller may delete those; a deck whose cache
   * another tab, refresh or save changed meanwhile isn't in it, and its events wait for the next save,
   * which finds them on GitHub (the Phase 2 end council's reliability 5). Pass only decks whose log
   * the device may commit.
   */
  export async function commitWithLogs(
    plan: CommitPlan,
    opts: RetryOptions = {},
  ): Promise<{ commitSha: string | null; shas: Record<string, string>; logs: Map<string, LogEvent[]>; held: Set<string> }> {
    const pause = opts.pause ?? wait;
    const tries = opts.tries ?? 3;
    // Each deck's cached record as read here: the only copy this commit may write its log over.
    const seen = new Map<string, CachedLog | undefined>();
    const bases = new Map<string, { events: LogEvent[]; sha: string | null }>();
    // The logs whose base came from GitHub (a first read or a re-read), cached before returning.
    const fromGitHub = new Set<string>();
    for (const { deck } of plan.logs) {
      const cached = await getLog(deck.id);
      seen.set(deck.id, cached);
      if (cached !== undefined && cached.problems.length === 0) {
        bases.set(deck.id, { events: cached.events, sha: cached.sha });
      } else {
        bases.set(deck.id, await remoteLog(deck));
        fromGitHub.add(deck.id);
      }
    }
    const logPaths = new Set(plan.logs.map(({ deck }) => logPath(deck.path)));
    /**
     * Caches what GitHub now holds of each log, as far as this commit knows it: a log it wrote, at its
     * new sha (`written`), and a log it read from GitHub; a log with nothing new whose base was the cached
     * copy is held there already. Returns the decks whose cache holds their `add`.
     */
    const cache = async (merged: Map<string, LogEvent[]>, written: Record<string, string>): Promise<Set<string>> => {
      const held = new Set<string>();
      for (const { deck } of plan.logs) {
        const sha = written[logPath(deck.path)];
        if (sha === undefined && !fromGitHub.has(deck.id)) {
          held.add(deck.id);
          continue;
        }
        const wrote = await cacheLog(deck.id, seen.get(deck.id), merged.get(deck.id) ?? [], sha ?? bases.get(deck.id)?.sha ?? null);
        if (wrote !== 'refused') held.add(deck.id);
      }
      return held;
    };
    for (let attempt = 1; ; attempt++) {
      const merged = new Map<string, LogEvent[]>();
      const changes: FileChange[] = [...(plan.extra?.(attempt) ?? [])];
      for (const { deck, add } of plan.logs) {
        const base = bases.get(deck.id) ?? { events: [], sha: null };
        const events = mergeLogs(base.events, add);
        merged.set(deck.id, events);
        const text = writeLog(events);
        if (base.sha !== null && text === writeLog(base.events)) continue;
        changes.push({ path: logPath(deck.path), content: text, expectedSha: base.sha });
      }
      try {
        if (changes.length === 0) return { commitSha: null, shas: {}, logs: merged, held: await cache(merged, {}) };
        const { commitSha, shas } = await commitFiles(plan.repo, changes, plan.message);
        return { commitSha, shas, logs: merged, held: await cache(merged, shas) };
      } catch (e) {
        if (!(e instanceof ConflictError) || attempt >= tries) throw e;
        if (e.path !== undefined && !logPaths.has(e.path)) throw e;
        for (const { deck } of plan.logs) {
          const base = bases.get(deck.id) ?? { events: [], sha: null };
          const remote = await remoteLog(deck);
          bases.set(deck.id, { events: mergeLogs(base.events, remote.events), sha: remote.sha });
          fromGitHub.add(deck.id);
        }
        await pause(1000 + Math.floor(Math.random() * 2000));
      }
    }
  }
  ```

  `src/progress/save.ts`:

  ```ts
  import { count } from '../format';
  import { isPublicRepo, repoPrefix, type RepoRef } from '../github';
  import { deleteUnsaved, getRepoChoice, listUnsavedRecords } from '../store';
  import { commitWithLogs, type LogAddition, type RetryOptions } from './commit';
  import type { DeckPlace } from './mine';
  import { canCommitLog } from './writable';

  /**
   * What a save came to for one deck: committed; nothing to commit; kept on this device (the log
   * isn't the user's to commit); or waiting on the user's answer to "this repo is public: commit
   * progress there, or keep it on this device?" (council G3), nothing sent.
   */
  export type SaveResult = 'saved' | 'nothing' | 'local-only' | 'ask';

  /** "flashcards: 23 reviews of hsk1/chapter-3"; several decks in one commit: "… of hsk1/chapter-3, hsk1/chapter-4". */
  export function commitMessage(deckPaths: string | string[], reviews: number): string {
    const names = (typeof deckPaths === 'string' ? [deckPaths] : deckPaths).map((path) => path.replace(/\.[^./]+$/, ''));
    return `flashcards: ${count(reviews, 'review')} of ${names.join(', ')}`;
  }

  // One save per repo at a time in this tab: a second waits for the first, then finds what is left.
  // Across tabs (or Android's installed app beside a Chrome tab, which share the storage) the guard is
  // the cache's compare-and-set (cacheLog): two tabs' saves of one repo meet at GitHub's fast-forward
  // check, and neither tab's write of the cache can replace a newer copy (the Phase 2 end council's
  // reliability 5).
  const saving = new Map<string, Promise<unknown>>();

  function serialised<T>(key: string, run: () => Promise<T>): Promise<T> {
    const before = saving.get(key) ?? Promise.resolve();
    const next = before.catch(() => undefined).then(run);
    saving.set(key, next);
    void next.catch(() => undefined).finally(() => {
      if (saving.get(key) === next) saving.delete(key);
    });
    return next;
  }

  /**
   * Commits the unsaved events of every deck this device may commit (canCommitLog: the learner said
   * the repo's progress is theirs, and the token can write to it), one commit per repo (council R17),
   * through commitWithLogs: merged, never overwritten, retried on a conflict. Afterwards it deletes
   * exactly the unsaved records it committed, by id (council R3), so an event added meanwhile (a
   * review, an import, older or newer) waits for the next save; and only of the decks whose cached log
   * took the commit (`held`), so a deck whose cache another tab changed meanwhile keeps its records
   * for the next save (the Phase 2 end council's reliability 5). A public repo with no answer yet
   * gets 'ask' and nothing is sent. Every other deck gets 'local-only': its progress stays on the
   * device, with export.
   */
  export async function saveAllProgress(decks: DeckPlace[], opts: RetryOptions = {}): Promise<Map<string, SaveResult>> {
    const results = new Map<string, SaveResult>();
    const byRepo = new Map<string, { repo: RepoRef; decks: DeckPlace[] }>();
    for (const deck of decks) {
      if (deck.repo === null || !(await canCommitLog(deck))) {
        results.set(deck.id, 'local-only');
        continue;
      }
      // One commit per repo and branch, the repo in any case (Phase 2's Task 0a's prefix).
      const key = repoPrefix(deck.repo, deck.repo.branch ?? '').toLowerCase();
      const group = byRepo.get(key) ?? { repo: deck.repo, decks: [] };
      group.decks.push(deck);
      byRepo.set(key, group);
    }
    for (const [key, { repo, decks: group }] of byRepo) {
      if ((await isPublicRepo(repo)) && (await getRepoChoice(repo)) === undefined) {
        for (const deck of group) results.set(deck.id, 'ask');
        continue;
      }
      await serialised(key, async () => {
        const logs: LogAddition[] = [];
        const ids = new Map<string, number[]>();
        let reviews = 0;
        for (const deck of group) {
          const records = await listUnsavedRecords(deck.id);
          if (records.length === 0) {
            results.set(deck.id, 'nothing');
            continue;
          }
          logs.push({ deck, add: records.map((r) => r.event) });
          ids.set(deck.id, records.map((r) => r.id));
          reviews += records.filter((r) => r.event.event === 'review').length;
        }
        if (logs.length === 0) return;
        const { held } = await commitWithLogs({ repo, logs, message: commitMessage(logs.map((l) => l.deck.path), reviews) }, opts);
        await deleteUnsaved(logs.flatMap(({ deck }) => (held.has(deck.id) ? (ids.get(deck.id) ?? []) : [])));
        // From here the cached log is the device's only copy of these reviews until the next refresh, and
        // unticking the repo forgets it (Phase 2 Q&A R23): offline they are then missing until the repo is
        // ticked again and refreshed, though GitHub keeps them (Phase 2's phase-end list, Task 9's
        // re-review O3).
        for (const { deck } of logs) results.set(deck.id, 'saved');
      });
    }
    return results;
  }

  /** saveAllProgress for one deck. */
  export async function saveProgress(deck: DeckPlace, opts: RetryOptions = {}): Promise<SaveResult> {
    return (await saveAllProgress([deck], opts)).get(deck.id) ?? 'nothing';
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { commitWithLogs, type CommitPlan, type LogAddition, type RetryOptions } from './commit';
  export { commitMessage, saveAllProgress, saveProgress, type SaveResult } from './save';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 save the review logs to GitHub without ever overwriting them

  commitWithLogs is the one read, merge, commit and retry loop, for saving and for the editor's
  commits (Task 11; council Y9): each log merged from its cached or committed copy, all in one
  commit with any other files, retried after 1 to 3 seconds when a log or the branch changed on
  GitHub, never overwriting (S24), refusing a log with lines it can't read (council R1), and stopping at once on
  any other refusal (council R11). A log read from GitHub is cached even when nothing was new, so a
  save whose last answer was lost deletes nothing GitHub doesn't hold (start council, reliability 1).
  saveAllProgress commits every changed log of a repo in one commit (council R17), only where the
  learner said the repo's progress is theirs and the token can write to it, deletes exactly the
  records it committed (council R3), keeps someone else's repo and this app's decks on the device
  (S55), and asks before a public repo's first log commit (S60, council G3).

  Every write of a cached log, a refresh's and a save's, now goes through mine.ts's one writer,
  cacheLog, and the store's putLogOver writes it only over the copy the writer read, in one
  transaction: so no tab's older read replaces a newer copy, and a save deletes the records of a deck
  only once its cache holds them (Phase 2's end council, reliability 5: a per-tab lock let another
  tab's refresh drop committed reviews from the device).

  New tests failed first with: Error: Failed to resolve import "./commit" from
  "src/progress/commit.test.ts". Does the file exist? And in mine.test.ts: expected { unchecked: [],
  changed: [ 'deck-owner/decks@main:hsk1/ch3.txt' ] } to deeply equal { unchecked: [], changed: [] }

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/transfer.ts src/progress/commit.ts src/progress/save.ts src/progress/mine.ts src/store/reviews.ts src/store/index.ts src/progress/commit.test.ts src/progress/save.test.ts src/progress/mine.test.ts src/progress/transfer.test.ts src/ui/progress/DeckProgress.test.tsx src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** no token handled here; commit messages hold a count and deck paths.
  - **Permissions:** commits only when `canCommitLog` (the learner said the repo's progress is theirs, the signed-in token can write to it, not this app's repo, not a public repo kept on the device), and a public repo only after the user said commit; tests cover signed out, no write access (answered "mine" by mistake included), the app's own decks even signed in as their owner, and the public-repo question.
  - **Network exposure:** only through `src/github`: a read of each log on conflict and one commit per try, three tries at most, 1–3 s apart; one commit per repo per save.
  - **Failing closed:** a conflict re-reads and merges; a third conflict throws and keeps every event unsaved; a log with unreadable lines, in the cache or on GitHub, throws `LogFormatError` and writes nothing; any other refusal stops at once; events added during a save, older ones included, stay unsaved; a log GitHub already holds is cached before any record goes (tests); every cache write is over the copy its writer read, so another tab's refresh or save can't drop a committed review from the device, and a deck whose cache took no write keeps its records (two tests, each with a second IndexedDB connection; Phase 2's end council, reliability 5); once a save has deleted its records, an untick of the repo forgets the cache, the device's only copy of them until the next refresh, though GitHub keeps them (Phase 2's phase-end list, Task 9's re-review O3: say so, or the ruling that leaves it).
  - **Injection:** events reach the file through `writeLog`'s escaping; an imported file goes through `readLog`, unreadable lines skipped and reported.
  - **Logging:** none; errors name the log's path and line numbers.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 9 and 10 consume `saveAllProgress`; Task 11's deck commits (the editor's save, moved from Phase 5) call `commitWithLogs` with the deck and uploads as `extra` and `rename` lines as `add`, and delete only what `held` names. Check Task 11's listing against Produces.

  Docs: `docs/architecture.md`, each line within 160 characters (`src/architecture.test.ts`; wrap a longer signature across lines). In the saving sequence, `P->>G: readFile(log), mergeLogs, commit again` becomes `P->>G: commitWithLogs: read each log, merge, commit, and on a conflict read, merge and commit again`. In `src/progress`'s block, the placeholder line `export function commitWithLogs(plan: unknown, opts?: unknown): Promise<unknown>; // exact types …` and the `saveProgress` line (its `'ask'` is already there) are replaced by:

  ```ts
  export function commitWithLogs(plan: CommitPlan, opts?: RetryOptions): Promise<{ commitSha: string | null; shas: Record<string, string>;
    logs: Map<string, LogEvent[]>; held: Set<string> }>;  // read, merge, commit; a conflict re-reads and tries again, three tries
  // held: the decks whose cache now holds their add, so their unsaved records may go; commitSha is null when there was nothing to commit
  export interface LogAddition { deck: DeckPlace; add: LogEvent[] }
  export interface CommitPlan { repo: RepoRef; logs: LogAddition[]; extra?: (attempt: number) => FileChange[]; message: string }
  export interface RetryOptions { pause?: (ms: number) => Promise<void>; tries?: number }  // pause: 1–3 s between tries
  export type SaveResult = 'saved' | 'nothing' | 'local-only' | 'ask';   // 'ask': a public repo with no choice yet
  export function saveProgress(deck: DeckPlace, opts?: RetryOptions): Promise<SaveResult>;
  export function saveAllProgress(decks: DeckPlace[], opts?: RetryOptions): Promise<Map<string, SaveResult>>;  // one commit per repo
  export function commitMessage(deckPaths: string | string[], reviews: number): string;  // "flashcards: 23 reviews of hsk1/chapter-3"
  ```

  Beside `refreshLogs`:

  ```ts
  export function cacheLog(deckId: string, seen: CachedLog | undefined, events: LogEvent[], sha: string | null, problems?: LogNote[],
    read?: { readAt?: string | null; checkedAt?: string | null; stale?: LogStale }): Promise<'refused' | 'unchanged' | 'changed'>;  // a cached log's one writer
  ```

  In `src/store`'s block, after `putLog`'s two lines, and `putLog`'s own comment `// refreshLogs' only: the committed log` becomes `// every cache write goes through cacheLog, over the copy read`:

  ```ts
  export function putLogOver(deckId: string, seen: { sha: string | null; readAt: string | null } | undefined, events: LogEvent[], sha: string | null,
    problems?: LogNote[], read?: { readAt?: string | null; checkedAt?: string | null; stale?: LogStale }): Promise<boolean>;  // only while the record is seen
  ```

  The `LogFormatError` line (in `src/progress`) becomes:

  ```ts
  export class LogFormatError extends Error { problems: LogNote[]; refused: 'export' | 'save' }  // an export or a save refused over lines the app can't read
  ```

  Phase 2's Q&A page has R20's reason "written by `refreshLogs` alone": log at the close, as a ruling (decided without Dan) on the Phase 7 Q&A page, that a save's own write goes through the same writer and keeps no reason, since its copy is the repo's log at the sha it wrote; the spec's *Saving before Phase 7* names no writer, so only its "until Phase 7" changes, at the phase end.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 8: Saving progress: one read, merge, commit and retry helper

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 8: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 8: CI red`).

***

### Task 9: Auto save

> **Forward (Phase 3, Task 0c):** the docs line gives `AutoSaver`'s lines in full (the barrel's `AUTO_SAVE_EVERY_MS` and `AutoSaver` must be named on the page), each within 160 characters.

> **Forward (Phase 2 start):** moved here from Phase 2's Task 11 (Phase 2 Q&A item 3), unchanged;
> Task 10 wires it to Review. Phase 2 kept the `autoSave` setting (Phase 1's, default on) but showed
> no control for it; Task 10 adds "Save progress automatically" to Settings.

**Tier:** 2 · **Scenarios:** S23 · **Council:** R22 (`end()` also serves "the page was hidden")

Listing run: 2026-12-02, at Phase 2's start, as Phase 2's Task 11 (listing-run.md): `save.test.ts` 23 of 23 with this task's four (R10; 22 now that the export test is Phase 2's Task 9a's); the expected failure seen first; `tsc --noEmit` and ESLint clean. Run again at Phase 7's start, against the code as Phase 6 leaves it.

**Files:**
- Create: `src/progress/autosave.ts`
- Modify: `src/progress/index.ts`
- Test: `src/progress/save.test.ts` (four tests added)

**Interfaces:**
- Consumes: nothing beyond timers; the screen passes `save` (Task 10).
- Produces: `AUTO_SAVE_EVERY_MS = 300000`;
  `class AutoSaver` with `constructor(opts: { save: () => Promise<void>; enabled: () => boolean; onError: (e: unknown) => void })`,
  `reviewed(): void` (a save at the 5-minute mark since the last one, unless one is waiting),
  `end(): Promise<void>` (saves now when auto save is on: the session's end, or the page hidden),
  `saveNow(): Promise<void>` (Save, on or off), `dispose(): void`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** In `src/progress/save.test.ts`, add below
  `import { loadReviewLogs, refreshLogs } from './mine';`:

  ```ts
  import { AUTO_SAVE_EVERY_MS, AutoSaver } from './autosave';
  ```

  and at the end of the file:

  ```ts
  describe('auto save (S23)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date(2026, 11, 1, 9, 0) });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    function saver(enabled = true) {
      const save = vi.fn(async () => undefined);
      const onError = vi.fn();
      return { save, onError, auto: new AutoSaver({ save, enabled: () => enabled, onError }) };
    }

    it('saves at most every 5 minutes while reviewing', async () => {
      const { save, auto } = saver();
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS - 1000);
      auto.reviewed();
      expect(save).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000);
      expect(save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60_000);
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS - 60_001);
      expect(save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(save).toHaveBeenCalledTimes(2);
    });

    it('saves at the session\'s end, and on Save at once', async () => {
      const { save, auto } = saver();
      auto.reviewed();
      await auto.end();
      expect(save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS);
      expect(save).toHaveBeenCalledTimes(1);
      await auto.saveNow();
      expect(save).toHaveBeenCalledTimes(2);
    });

    it('with auto save off, only Save saves', async () => {
      const { save, auto } = saver(false);
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS * 2);
      await auto.end();
      expect(save).not.toHaveBeenCalled();
      await auto.saveNow();
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('reports a failed save and tries again at the next mark', async () => {
      const { save, onError, auto } = saver();
      save.mockRejectedValueOnce(new Error('offline'));
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS);
      expect(onError).toHaveBeenCalledWith(new Error('offline'));
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS);
      expect(save).toHaveBeenCalledTimes(2);
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/save.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./autosave" from "src/progress/save.test.ts". Does the file exist?`.
- [ ] **Step 3: Write the code.** `src/progress/autosave.ts`:

  ```ts
  /** Auto save commits at most this often during a session (spec, Saving). */
  export const AUTO_SAVE_EVERY_MS = 5 * 60 * 1000;

  /**
   * When a session's progress gets saved: at most every 5 minutes while reviewing, at the session's
   * end or when the page is hidden, and at once on Save. `save` does the work (saveProgress for each deck); a failure goes to
   * `onError` and the reviews stay unsaved for the next try.
   */
  export class AutoSaver {
    private timer: ReturnType<typeof setTimeout> | null = null;
    private lastSave = Date.now();

    constructor(private readonly opts: { save: () => Promise<void>; enabled: () => boolean; onError: (e: unknown) => void }) {}

    /** After each graded review: a save at the 5-minute mark since the last one, if none is waiting. */
    reviewed(): void {
      if (!this.opts.enabled() || this.timer !== null) return;
      const wait = Math.max(0, this.lastSave + AUTO_SAVE_EVERY_MS - Date.now());
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.run();
      }, wait);
    }

    /** The session ended, or the page was hidden (council R22): save now, if auto save is on. */
    async end(): Promise<void> {
      this.cancel();
      if (this.opts.enabled()) await this.run();
    }

    /** The Save button: save now, auto save on or off. */
    async saveNow(): Promise<void> {
      this.cancel();
      await this.run();
    }

    /** Stops a waiting save (the screen closed without ending the session). */
    dispose(): void {
      this.cancel();
    }

    private cancel(): void {
      if (this.timer !== null) clearTimeout(this.timer);
      this.timer = null;
    }

    private async run(): Promise<void> {
      this.lastSave = Date.now();
      try {
        await this.opts.save();
      } catch (e) {
        this.opts.onError(e);
      }
    }
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { AUTO_SAVE_EVERY_MS, AutoSaver } from './autosave';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 auto save at most every 5 minutes and at a session's end

  AutoSaver decides when a session's progress is saved: at the 5-minute mark after the last
  save while reviewing, at the session's end or when the page is hidden, when auto save is on, and
  at once on Save; a failed save is reported and the reviews wait for the next (S23, council R22).

  New tests failed first with: Error: Failed to resolve import "./autosave" from
  "src/progress/save.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/autosave.ts src/progress/save.test.ts src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 10 wires `AutoSaver` to the Review screen, the page's hiding included; check its listing.

  Docs: none beyond `docs/architecture.md`'s `src/progress` block gaining `AutoSaver` (each line within 160 characters), after the `saveAllProgress` line Task 8 added:

  ```ts
  // autosave.ts (Phase 7): auto save during Review
  export const AUTO_SAVE_EVERY_MS = 300000;                              // a save at the 5-minute mark since the last one
  export class AutoSaver {
    constructor(opts: { save: () => Promise<void>; enabled: () => boolean; onError: (e: unknown) => void });
    reviewed(): void;                // after a grade: a save at the mark, unless one is waiting
    end(): Promise<void>;            // saves now when auto save is on: the session's end, or the page hidden
    saveNow(): Promise<void>;        // Save, on or off
    dispose(): void;
  }
  ```

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 9: Auto save

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 9: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 9: CI red`).

***

### Task 10: Saving from Review: Save, auto save and the public-repo question; About

> **Forward (Phase 3 end):** `SaveControls` counts the reviews not saved with `src/format`'s `count`, Phase 3's one plural helper; the words are unchanged. Every quoted replace in this task matches the files as Phase 3 left them.

> **Forward (Phase 2 end):** checked against `DeckProgress.tsx`, `words.ts`, `ReviewSession.tsx`,
> `SettingsPage.tsx`, `AboutPage.tsx`, `GuidePage.tsx`, `LibraryPage.tsx` and their tests at 45968cb
> (the wave 4b spec review's M7; the end council's goal fit 3 and 4, Dan's Q&A items 4 and 6):
> - **`RepoChoiceNote`'s place.** Since 59ababe every deck's line has the progress group, a deck with
>   no history too (folded, "No progress on this device yet.", Import only). The note would have
>   shown on those, where no progress waits to be saved. It now goes inside the with-history branch,
>   after the "Export gives this deck's log. …" paragraph, and only while `info.mine` (the choice
>   decides nothing for a repo not ticked).
> - **The quoted sentence.** The Task 14-close note below now quotes `whereItGoes` as built: "last
>   checked" (Phase 2's end keeps the check time apart from the read), and the "Use exactly that
>   name: …" sentence (4d14382).
> - **About** is now Step 3's own replace, not only the Task 13-close note's: Phase 2's paragraph
>   still says of Review progress "Nothing sends it anywhere.", byte for byte.
> - **Three sentences say "until sign-in comes"**, and one says the app doesn't write to GitHub yet:
>   the Guide's "Each grade is kept on this device first. The app doesn't write to GitHub yet: …
>   (Phase 7 of its plan)." (Dan's item 6, which `GuidePage.test.tsx` pins), Settings' "Progress on
>   this device" note, and the Library's help under "This repo's progress is mine". Task 6's sign-in
>   makes "until sign-in comes" stale; this task, which brings saving, rewrites all three with their
>   test (decided without Dan, for Task 6's close to log: the reviews do stay on the device until
>   this task, and the phase ships as one PR). The Guide keeps both of Dan's saving paths, for a deck
>   no save commits and for a learner signed out. Phase 6's plan, as rewritten at Phase 2's end, adds
>   two more: `BackupSetting.tsx`'s "Until sign-in comes, … live on this device alone." and the
>   README's Android sentence; Step 3 rewords both. Phase 6 also changes `SettingsPage.tsx` (its
>   `../../progress` import takes `makeBackup, restoreBackup`; it imports `../../android`,
>   `./RemindersSetting` and `./BackupSetting`, with `const notifier` after the imports; both settings
>   after the Theme fieldset) and `App.tsx` (`useEffect`, `startAppReminders`): the anchors this task
>   quotes there are untouched by it, and Phase 7's start quotes the files as Phase 6 leaves them.
> - **Review's export note.** Signed in, `ProgressBar`'s "Export them from the Library to save them
>   to the repo." would sit beside Save. Signed out it reads "Export them from the Library, then
>   commit the file beside the deck." (Phase 2's phase-end row, Task 13's spec M11), and signed in
>   it gives way to `SaveControls`.
> - Nothing here consumes a removed name: `refreshLogs`' `{ unchecked, changed }` is the Task
>   14-close note's; the progress line reads `progressOf`'s `current` and the stored reason, never
>   the deleted `unchecked.ts`.

> **Forward (Phase 2, Task 14's close):** Phase 2's Task 14 as built (d9fccfb; fix round
> 454d720..df78d73) gives this task the Library's and Settings' parts as follows (Task 14's review,
> spec M9):
> - **"Save progress automatically" is this task's, not Task 9's.** Task 14's brief said Task 9;
>   Task 9's note gives it here, and Step 3's Settings replace adds it. Its anchor, the retention
>   note ("How likely you are to remember a card when it comes due. …"), is in
>   `src/ui/settings/SettingsPage.tsx` as built, byte for byte.
> - **`RepoChoiceNote` goes last in the deck's progress group**, the `<details>` named "Progress:
>   <deck>" in `src/ui/progress/DeckProgress.tsx`, after its status line (`role="status"`).
>   *Superseded at Phase 2's end (the note above):* inside the group's with-history branch, and only
>   for a repo ticked mine.
> - **Two of Task 14's sentences stop being the way to save once Save exists**, and this task
>   changes them for a signed-in learner with write access:
>   - `progressWords` in `src/ui/progress/words.ts` ("N reviews kept on this device; export to save
>     them to the repo.");
>   - `whereItGoes` in `DeckProgress.tsx`, which for a repo ticked mine says when the device last
>     checked the repo's log (`readTime` of `checkedAt`, since Phase 2's end), then "Commit it as
>     <log> in <repo> (branch <b>), in place of the one there. Use exactly that name: a browser that
>     downloaded it before may save it as <deck>.reviews (1).tsv." (the last sentence since 4d14382,
>     the end council's goal fit 4) only while the copy is current (`progressOf`'s `current`, from
>     the stored reason) and the last Export's refresh didn't name the deck `unchecked`. Its other
>     cases cover a log never read, a log changed since (`stale: 'changed'`), and a log that couldn't
>     be checked since its last check (`'unreached'`, any refresh's, R30).
>   - Phase 2's phase-end list carries Task 13's spec M11 on the same words, and Task 14's re-review
>     N1 (the "couldn't check" mark lasts until the decks reload).
> - **`refreshLogs` returns `Promise<{ unchecked: string[]; changed: string[] }>`** (since the Phase 2
>   end; it was `Promise<string[]>`, the ids now in `unchecked`): the ids of the decks it couldn't
>   check, and those whose cached events or notes it rewrote. Callers that ignore it, as this task's
>   do, are unchanged; Review's start rebuilds only when `changed` isn't empty.
> - **A refusal's words come from `reasonOf`**, in `src/ui/reason.ts`; `useReview.ts` no longer has
>   its own. A listing that edits `useReview.ts` near its old `reasonOf` quotes the file as built.

> **Forward (Phase 2, Task 13's close):** Phase 2's Task 13 as built (6810eed; fix round
> bf1233b..86b1805) differs from the note below in four places. This task takes it as built (Task
> 13's review, spec M1):
> - **The words.** The region's status is "N reviews kept on this device.", "In the repo's log." or
>   "Nothing from these decks is kept on this device yet." It counts Review's decks only (Task 13's
>   review, spec I2). A separate note follows the status: "Export them from the Library to save them
>   to the repo." when a deck's repo is ticked mine, and "Export from the Library to keep a copy."
>   for any other deck. The note below quotes one sentence, "…; export to save them to the repo.",
>   that was never built. Signed in, Save's words join these; `src/ui/study/Review.test.tsx` and
>   `ReviewStorage.test.tsx` quote them.
> - **The placement.** `ReviewSession.tsx` draws the region with `ProgressBar({ kept })` in two
>   places. One is the "Nothing to review today" panel. The other is `SessionShell`'s `below`, which
>   is drawn during the session and after "Review done" alike. `ProgressBar` takes no children, so
>   Step 3 gives it a `children` prop and passes `<SaveControls … />` at both call sites. The
>   instruction below to render it "in both places that region is drawn (during the session and
>   after 'Review done')" means those two call sites.
> - **The hook.** `useReview` takes a third argument, `takeLogs`, and `ReviewState` has `waiting`
>   besides the `loading`, `queue`, `index` and `graded` this task reads. The line Step 3 adds
>   `useSaving` after is
>   `const { review, kept, item, grade, reveal } = useReview(plan.decks, settings, takeLogs);`.
> - **About.** Task 13 added a paragraph under "What stays on this device" that says of Review
>   progress "Nothing sends it anywhere.". That becomes false once this task commits progress. Step 3
>   also replaces, in `src/ui/about/AboutPage.tsx`,
>
>   ```tsx
>         Your Review progress is kept here too: each review's time, card, grade and any typed answer. Nothing sends it anywhere.
>   ```
>
>   with
>
>   ```tsx
>         Your Review progress is kept here too: each review's time, card, grade and any typed answer. Signed out, nothing
>         sends it anywhere; signed in, Save commits it as the list above says.
>   ```

> **Forward (Phase 2 start):** new, from Phase 2's Task 13's token part (Phase 2 Q&A item 3; the
> listing run's dependency notes): Save, auto save at most every 5 minutes, at the session's end and
> when the page is hidden (council R22), the public-repo question with "Save my progress there" and
> "Keep it on this device" (council G3), About's line on committed progress, the five Review tests
> that need a token, and `e2e/review.spec.ts`'s commit half. Phase 2's Task 13 builds Review without
> them: each grade kept with `addUnsaved` before the card moves on, a status region named "Progress"
> with the words "N reviews kept on this device; export to save them to the repo." and "In the repo's
> log.", and no Save. This task adds the saving in two new files (`useSaving.ts`, `SaveControls.tsx`)
> that Phase 2's `ReviewSession` renders inside that region, so it touches Phase 2's code only at two
> named places; Phase 7's start writes those as quoted replaces against the code as Phase 6 leaves it.
> Also from Phase 2's start council: goal 3's "Sign in to save" link, with `back` to Review (applied
> here; the header's link and a save on sign-in are Task 6's and Phase 7's start's), goal 11 (a public
> repo kept on the device can be changed back, from the deck's progress line in the Library, and About
> says where; applied here), and reliability 8's "Saving…" that never ends (a `finally`; applied
> here). Written at Phase 2's start; not yet run.

**Tier:** 2 (its saving goes through Task 8's Tier 1 helper; the review adds the failing-closed line,
Phase 2 start council reliability 9) · **Scenarios:** S23 (Save, auto save, the count of reviews not
saved), S21 (in the browser: one committed line per review), S60 (the question, remembered and
changeable) · **Council:** G3, R16 (a fixed clock), R22; Phase 2 start council goal 3, goal 11,
reliability 8

Listing run: none yet. The tests are Phase 2's Task 13's five token tests as the 2026-12-02 run moved
them (listing-run.md, "Dependencies on deferred tasks"), rewritten for the learner's "mine" answer and
the new controls; run at Phase 7's start.

**Files:**
- Create: `src/ui/study/useSaving.ts`, `src/ui/study/SaveControls.tsx`,
  `src/ui/progress/RepoChoiceNote.tsx`, `src/ui/study/ReviewSaving.test.tsx`,
  `src/ui/settings/AutoSaveSetting.test.tsx`, `e2e/review-save.spec.ts`
- Modify: `src/ui/study/ReviewSession.tsx` (Phase 2's Task 13: `useSaving`, and `SaveControls` in its
  "Progress" region; its export note signed out only), `src/ui/study/Review.test.tsx` (that note's
  sentence), `src/ui/progress/DeckProgress.tsx` (Phase 2's Task 14: `RepoChoiceNote`, in the
  with-history branch), `src/ui/progress/words.ts` (the signed-in words),
  `src/ui/settings/SettingsPage.tsx` ("Save progress automatically"; the "Progress on this device"
  note), `src/ui/about/AboutPage.tsx`, `src/ui/library/LibraryPage.tsx` (the help under "This repo's
  progress is mine"), `src/ui/guide/GuidePage.tsx` and `src/ui/guide/GuidePage.test.tsx` (Dan's item
  6's paragraph, now that the app saves), Phase 6's `src/ui/settings/BackupSetting.tsx` and
  `README.md` (the Android section's back-up sentence)

**Interfaces:**
- Consumes: Task 8's `saveAllProgress`, `SaveResult`; Task 9's `AutoSaver`; Task 7's
  `getRepoChoice`, `setRepoChoice`, `RepoChoice`, `canCommitLog`; Task 6's `useSignedIn`,
  `signInAs`; Task 3's `signIn`, `signOut`; Phase 2's Task 13's `ReviewSession` (its `plan.decks`,
  `settings`, and `useReview`'s `review` with `loading`, `queue`, `index`, `graded`; the "Progress"
  region; "Card N · M left", "Review done"); Phase 2's Task 14's `DeckProgress` and Settings' Review
  part; Phase 2's Task 9's `logIsMine`, `DeckPlace`, and the Library's "This repo's progress is mine";
  Phase 2's Task 8's `setMine`, `listUnsaved`, `putDeck`; Phase 1's `Settings.autoSave` (default
  true), `errorMessage`, `href`; Phase 3's `count(n, noun)` (`src/format`).
- Produces: `useSaving(decks: DeckPlace[], settings: Settings, progress: { graded: number; finished: boolean })`
  returning `{ saving, message, ask, waiting, saveNow(), choose(repo, choice) }`;
  `<SaveControls decks saving />`, a group named "Saving to GitHub": status "N reviews not saved
  yet", "Saving…", "All saved to the repo." or the error; Save; per public repo with no answer, a
  group "Progress in <owner>/<repo>" with "Save my progress there" and "Keep it on this device";
  signed out with progress for a repo answered "mine", the link "Sign in to save" with
  `back=<this route>`. `<RepoChoiceNote repo />`: "You chose to keep <owner>/<repo>'s progress on this
  device." with "Save it to GitHub instead". Settings' "Save progress automatically".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/ui/study/ReviewSaving.test.tsx`:

  ```tsx
  import { act, render, screen, waitFor, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { signIn, signOut } from '../../github';
  import { getRepoChoice, listUnsaved, putDeck, resetDb, setMine, setRepoChoice, type LoadedDeck } from '../../store';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { App } from '../App';
  import { RepoChoiceNote } from '../progress/RepoChoiceNote';

  const TEXT = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';
  const token = fakeToken();
  const ownRepo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  const openRepo = { owner: 'deck-owner', repo: 'open-decks', branch: 'main' };

  function loaded(id: string, repo: LoadedDeck['repo']): LoadedDeck {
    const result = parseDeck(TEXT, 'words.txt');
    if (!result.ok) throw new Error(result.errors[0]?.message);
    return { id, repo, path: 'words.txt', url: 'https://example.org/words.txt', sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: '2026-11-30T00:00:00Z' };
  }
  const own = loaded('deck-owner/decks@main:words.txt', ownRepo);
  const open = loaded('deck-owner/open-decks@main:words.txt', openRepo);

  let github: FakeGitHub;
  beforeEach(async () => {
    // A fixed clock (council R16): "today" and the requeue can't move under the test at midnight.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 9) });
    await resetDb();
    github = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [
        { ...ownRepo, private: true, files: [{ path: 'words.txt', text: TEXT }] },
        { ...openRepo, files: [{ path: 'words.txt', text: TEXT }] },
      ],
    });
    vi.stubGlobal('fetch', github.fetch);
    // The learner's own answer (Phase 2's Task 9): both repos' progress is theirs.
    await setMine(ownRepo, true);
    await setMine(openRepo, true);
  });
  afterEach(() => {
    signOut();
    vi.useRealTimers();
  });

  const press = async (key: string) => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    });
  };
  /** Grades the card with a key, then waits until the grade is kept and the next card (or the end) shows. */
  const grade = async (key: string, next: string) => {
    await press(key);
    await screen.findByText(next);
  };
  const saving = () => screen.getByRole('group', { name: 'Saving to GitHub' });

  describe('saving Review to GitHub (S23)', () => {
    it('signed in, counts what isn\'t saved, and Save commits it beside the deck', async () => {
      await putDeck(own);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await press('1');
      expect(await within(saving()).findByText('1 review not saved yet')).toBeTruthy();
      await userEvent.click(within(saving()).getByRole('button', { name: 'Save' }));
      expect(await within(saving()).findByText('All saved to the repo.')).toBeTruthy();
      expect(github.commits.map((c) => c.message)).toEqual(['flashcards: 1 review of words']);
      expect(github.file('deck-owner', 'decks', 'words.reviews.tsv')).toBe(`${new Date(2026, 11, 1, 9).toISOString()}\t茶\treview\tEnglish>Hanzi\tagain\n`);
      expect(await listUnsaved(own.id)).toEqual([]);
    });

    it('auto saves at the session\'s end', async () => {
      await putDeck(own);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      await grade('3', 'Review done');
      await waitFor(() => expect(github.commits).toHaveLength(1));
      expect(github.commits[0]?.message).toBe('flashcards: 2 reviews of words');
    });

    it('auto saves when the page is hidden (council R22)', async () => {
      await putDeck(own);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      await within(saving()).findByText('1 review not saved yet');
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      try {
        document.dispatchEvent(new Event('visibilitychange'));
        await waitFor(() => expect(github.commits).toHaveLength(1));
      } finally {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      }
    });

    it('signed out, offers to sign in and come back to Review (Phase 2 start council, goal 3)', async () => {
      await putDeck(own);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      const link = await within(saving()).findByRole('link', { name: 'Sign in to save' });
      expect(link.getAttribute('href')).toBe('#/signin?back=%2Fstudy%3Fmode%3Dreview');
      expect(github.commits).toEqual([]);
    });
  });

  describe('a public repo\'s first log commit (council G3, S60)', () => {
    it('asks first; "Keep it on this device" commits nothing, and is remembered', async () => {
      await putDeck(open);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      await userEvent.click(within(saving()).getByRole('button', { name: 'Save' }));
      const question = await within(saving()).findByRole('group', { name: 'Progress in deck-owner/open-decks' });
      expect(within(question).getByText('deck-owner/open-decks is public: progress saved there is public too, review times and typed answers included.')).toBeTruthy();
      await userEvent.click(within(question).getByRole('button', { name: 'Keep it on this device' }));
      await waitFor(async () => expect(await getRepoChoice(openRepo)).toBe('device'));
      expect(github.commits).toEqual([]);
      expect(await listUnsaved(open.id)).toHaveLength(1);
    });

    it('"Save my progress there" commits, and is remembered', async () => {
      await putDeck(open);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      await userEvent.click(within(saving()).getByRole('button', { name: 'Save' }));
      await userEvent.click(await within(saving()).findByRole('button', { name: 'Save my progress there' }));
      await waitFor(() => expect(github.commits).toHaveLength(1));
      expect(await getRepoChoice(openRepo)).toBe('commit');
    });

    it('"Keep it on this device" can be changed back (Phase 2 start council, goal 11)', async () => {
      await setRepoChoice(openRepo, 'device');
      render(<RepoChoiceNote repo={openRepo} />);
      expect(await screen.findByText(/You chose to keep deck-owner\/open-decks's progress on this device\./)).toBeTruthy();
      await userEvent.click(screen.getByRole('button', { name: 'Save it to GitHub instead' }));
      await waitFor(async () => expect(await getRepoChoice(openRepo)).toBe('commit'));
      expect(screen.queryByRole('button', { name: 'Save it to GitHub instead' })).toBeNull();
    });
  });
  ```

  `src/ui/settings/AutoSaveSetting.test.tsx`:

  ```tsx
  import { render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { getSettings, resetDb } from '../../store';
  import { App } from '../App';

  beforeEach(async () => {
    await resetDb();
    window.location.hash = '#/settings';
  });

  describe('auto save (S23)', () => {
    it('"Save progress automatically" is on by default, and kept on this device', async () => {
      render(<App />);
      const auto = (await screen.findByRole('checkbox', { name: /Save progress automatically/ })) as HTMLInputElement;
      expect(auto.checked).toBe(true);
      await userEvent.click(auto);
      await waitFor(async () => expect(await getSettings()).toMatchObject({ autoSave: false }));
    });
  });
  ```

  `e2e/review-save.spec.ts` (S21, S23 in the browser: the commit half of Phase 2's
  `e2e/review.spec.ts`):

  ```ts
  // Saving Review's progress to GitHub in the browser: signed in, the repo answered "mine", three
  // grades with the keys, and the session's end commits one line per review beside the deck (S21,
  // S23). GitHub is faked; the service worker is off so routing sees every request.
  import { expect, test } from '@playwright/test';
  import { parseLog } from '../src/progress/log';
  import { fakeGitHub, fakeToken, signInAs } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';

  test('S21, S23: Review saves one line per review beside the deck', async ({ page }) => {
    // A fixed clock (council R16): "today" can't move under the test at midnight.
    await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
    const token = fakeToken();
    const github = await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', private: true, files: [{ path: 'hsk/words.txt', text: DECK }] }], { login: 'deck-owner', token });
    await signInAs(page, 'deck-owner', token);
    await page.getByLabel('Repo').fill('deck-owner/decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const entry = page.getByRole('article', { name: 'deck-owner/decks decks' });
    const words = entry.getByRole('link', { name: 'Words', exact: true });
    await expect(words).toBeVisible();
    await entry.getByRole('checkbox', { name: "This repo's progress is mine" }).check();

    // Review, never a reload (the token lives in this tab's memory): two new cards, graded with the keys.
    await words.click();
    await page.getByRole('navigation', { name: 'Study mode' }).getByRole('link', { name: 'Review' }).click();
    await expect(page.getByText('Card 1 · 2 left')).toBeVisible();
    await page.keyboard.press('Space');
    await page.keyboard.press('3');
    await expect(page.getByText('1 review not saved yet')).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.getByText('Card 3 · 1 left')).toBeVisible();
    await page.keyboard.press('4');
    await expect(page.getByText('Review done')).toBeVisible();
    await expect(page.getByText('All saved to the repo.')).toBeVisible();

    expect(github.commits.map((commit) => commit.message)).toEqual(['flashcards: 3 reviews of hsk/words']);
    // The clock is fixed, so all three share one time; the log orders them by line text.
    const log = parseLog(github.file('deck-owner', 'decks', 'hsk/words.reviews.tsv') ?? '');
    expect(log.map((e) => (e.event === 'review' ? `${e.key} ${e.direction} ${e.grade}` : '')).sort()).toEqual([
      '你好 English>Hanzi again',
      '你好 English>Hanzi easy',
      '茶 English>Hanzi good',
    ]);
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/study/ReviewSaving.test.tsx`.
  Expected: FAIL, `Error: Failed to resolve import "../progress/RepoChoiceNote" from
  "src/ui/study/ReviewSaving.test.tsx". Does the file exist?`. `make test
  ARGS=src/ui/settings/AutoSaveSetting.test.tsx`: FAIL, `Unable to find role="checkbox" and name
  "/Save progress automatically/"`. `make e2e ARGS=e2e/review-save.spec.ts`: FAIL at "1 review not
  saved yet".
- [ ] **Step 3: Write the code.** `src/ui/study/useSaving.ts`:

  ```ts
  // Saving a Review session's progress to GitHub (Phase 7): on Save, and, with auto save on, at most
  // every 5 minutes, at the session's end and when the page is hidden (council R22). A public repo is
  // asked about once before its first log commit (council G3). Phase 2's useReview keeps each grade
  // on the device before the card moves on; this only commits what is kept, through saveAllProgress.
  import { useEffect, useRef, useState } from 'react';
  import { sameRepo, type RepoRef } from '../../github';
  import { AutoSaver, canCommitLog, saveAllProgress, type DeckPlace } from '../../progress';
  import { listUnsaved, setRepoChoice, type RepoChoice, type Settings } from '../../store';
  import { errorMessage } from '../library/messages';

  export interface SavingState {
    saving: boolean;
    /** What the last save came to: "All saved to the repo.", or why it failed; null before one. */
    message: string | null;
    /** Public repos waiting on "commit progress there, or keep it on this device?" (council G3). */
    ask: RepoRef[];
    /** Graded reviews kept on the device in decks a save can commit. */
    waiting: number;
  }

  /** Graded reviews kept on the device in decks a save can commit (canCommitLog). */
  async function waitingReviews(decks: DeckPlace[]): Promise<number> {
    let waiting = 0;
    for (const deck of decks) {
      if (await canCommitLog(deck)) waiting += (await listUnsaved(deck.id)).filter((e) => e.event === 'review').length;
    }
    return waiting;
  }

  export function useSaving(decks: DeckPlace[], settings: Settings, progress: { graded: number; finished: boolean }) {
    // The decks and settings the session started with, as useReview keeps them: a change is a new session.
    const [session] = useState(() => ({ decks, settings }));
    const [state, setState] = useState<SavingState>({ saving: false, message: null, ask: [], waiting: 0 });
    const saver = useRef<AutoSaver | null>(null);

    useEffect(() => {
      let live = true;
      const saveAll = async () => {
        setState((s) => ({ ...s, saving: true, message: null }));
        const ask: RepoRef[] = [];
        let message: string | null = null;
        try {
          const results = await saveAllProgress(session.decks);
          for (const deck of session.decks) {
            const repo = deck.repo;
            if (results.get(deck.id) === 'ask' && repo !== null && !ask.some((r) => sameRepo(r, repo))) ask.push(repo);
          }
          if ([...results.values()].includes('saved') && ask.length === 0) message = 'All saved to the repo.';
        } catch (error) {
          message = errorMessage(error);
        }
        // Whatever the save came to, "Saving…" ends (Phase 2 start council, reliability 8).
        const waiting = await waitingReviews(session.decks).catch(() => 0);
        if (live) setState({ saving: false, message, ask, waiting });
      };
      const auto = new AutoSaver({ save: saveAll, enabled: () => session.settings.autoSave, onError: () => undefined });
      saver.current = auto;
      const onHide = () => {
        if (document.visibilityState === 'hidden') void auto.end();
      };
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', onHide);
      void waitingReviews(session.decks).then((waiting) => live && setState((s) => ({ ...s, waiting })), () => undefined);
      return () => {
        live = false;
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onHide);
        void auto.end();
      };
    }, [session]);

    // Each grade useReview has kept on the device: recount, and save at the 5-minute mark.
    useEffect(() => {
      if (progress.graded === 0) return;
      let live = true;
      void waitingReviews(session.decks).then((waiting) => live && setState((s) => ({ ...s, waiting, message: null })), () => undefined);
      saver.current?.reviewed();
      return () => {
        live = false;
      };
    }, [progress.graded, session]);

    // The session's end saves now, with auto save on.
    useEffect(() => {
      if (progress.finished) void saver.current?.end();
    }, [progress.finished]);

    /** The answer to "this repo is public: commit progress there, or keep it on this device?", kept, then a save. */
    const choose = async (repo: RepoRef, choice: RepoChoice) => {
      await setRepoChoice(repo, choice);
      setState((s) => ({ ...s, ask: s.ask.filter((r) => !sameRepo(r, repo)) }));
      await saver.current?.saveNow();
    };

    return {
      ...state,
      saveNow: () => void saver.current?.saveNow(),
      choose: (repo: RepoRef, choice: RepoChoice) => void choose(repo, choice),
    };
  }
  ```

  `src/ui/study/SaveControls.tsx`:

  ```tsx
  // Saving to GitHub, inside Review's "Progress" region (Phase 7): how many reviews aren't saved yet,
  // Save, and the question a public repo needs answered before its first log commit (council G3).
  // Signed out, with progress for a repo the learner said is theirs, a link to sign in and come back
  // to this page (Phase 2 start council, goal 3).
  import { useEffect, useState } from 'react';
  import { count } from '../../format';
  import { repoName } from '../../github';
  import { logIsMine, type DeckPlace } from '../../progress';
  import { href } from '../router';
  import { useSignedIn } from '../signin/useSignedIn';
  import type { useSaving } from './useSaving';

  export function SaveControls({ decks, saving }: { decks: DeckPlace[]; saving: ReturnType<typeof useSaving> }) {
    const login = useSignedIn();
    const [ownProgress, setOwnProgress] = useState(false);
    useEffect(() => {
      let live = true;
      Promise.all(decks.map((deck) => logIsMine(deck))).then((answers) => live && setOwnProgress(answers.some(Boolean)), () => undefined);
      return () => {
        live = false;
      };
    }, [decks]);

    if (login === null) {
      if (!ownProgress) return null;
      const here = window.location.hash.replace(/^#/, '') || '/study';
      return (
        <div role="group" aria-label="Saving to GitHub">
          <a href={href(`/signin?back=${encodeURIComponent(here)}`)}>Sign in to save</a>
          <span className="note"> this progress to the repo.</span>
        </div>
      );
    }
    const waiting = `${count(saving.waiting, 'review')} not saved yet`;
    return (
      <div role="group" aria-label="Saving to GitHub">
        <span role="status">{saving.saving ? 'Saving…' : saving.message ?? (saving.waiting > 0 ? waiting : '')}</span>
        {saving.ask.map((repo) => (
          <div key={repoName(repo)} className="ask" role="group" aria-label={`Progress in ${repoName(repo)}`}>
            <p>{`${repoName(repo)} is public: progress saved there is public too, review times and typed answers included.`}</p>
            <button type="button" className="btn small" onClick={() => saving.choose(repo, 'commit')}>Save my progress there</button>
            <button type="button" className="btn small" onClick={() => saving.choose(repo, 'device')}>Keep it on this device</button>
          </div>
        ))}
        <button type="button" className="btn small" disabled={saving.saving} onClick={saving.saveNow}>Save</button>
      </div>
    );
  }
  ```

  `src/ui/progress/RepoChoiceNote.tsx`:

  ```tsx
  // In a deck's progress line in the Library: a public repo whose progress the learner chose to keep
  // on this device says so, and the choice can be changed back (Phase 2 start council, goal 11).
  import { useEffect, useState } from 'react';
  import { repoName, type RepoRef } from '../../github';
  import { getRepoChoice, setRepoChoice } from '../../store';

  export function RepoChoiceNote({ repo }: { repo: RepoRef }) {
    const [kept, setKept] = useState(false);
    useEffect(() => {
      let live = true;
      getRepoChoice(repo).then((choice) => live && setKept(choice === 'device'), () => undefined);
      return () => {
        live = false;
      };
    }, [repo]);
    if (!kept) return null;
    const change = () => void setRepoChoice(repo, 'commit').then(() => setKept(false), () => undefined);
    return (
      <p className="note">
        {`You chose to keep ${repoName(repo)}'s progress on this device. `}
        <button type="button" className="btn small" onClick={change}>Save it to GitHub instead</button>
      </p>
    );
  }
  ```

  In `src/ui/study/ReviewSession.tsx` (Phase 2's Task 13), add the imports
  `import { SaveControls } from './SaveControls';` and `import { useSaving } from './useSaving';`;
  straight after the line that calls Phase 2's `useReview(…)`, add

  ```tsx
    const saving = useSaving(plan.decks, settings, {
      graded: review.graded,
      finished: !review.loading && review.graded > 0 && review.index >= review.queue.length,
    });
  ```

  and render `<SaveControls decks={plan.decks} saving={saving} />` as the last child of the region
  named "Progress", in both places that region is drawn (during the session and after "Review
  done"). In that region's `ProgressBar`, the note for `kept.mine` ("Export them from the Library to
  save them to the repo.") shows signed out only (`useSignedIn() === null`), reading "Export them
  from the Library, then commit the file beside the deck." (Phase 2's phase-end row, Task 13's spec
  M11); signed in, `SaveControls` says what isn't saved and Save commits it. `Review.test.tsx`'s
  line that quotes the old sentence quotes the new one. (`plan.decks` and `settings` are the names
  Phase 2's listing gives the session's decks and settings; Phase 7's start writes these as quoted
  replaces against the file as Phase 6 leaves it, and settles, with the same rule, the signed-in
  words of `progressWords` in `src/ui/progress/words.ts` and of `whereItGoes` in `DeckProgress.tsx`
  for a deck `canCommitLog` allows: Review's Save commits them, so neither names an export as the
  way to the repo.)

  In `src/ui/progress/DeckProgress.tsx` (Phase 2's Task 14), add
  `import { RepoChoiceNote } from './RepoChoiceNote';` and, in the group's with-history branch (a
  deck with no history has a folded line with Import only since 59ababe, and no progress to place),
  replace

  ```tsx
            <p className="note">{`Export gives this deck's log. ${whereItGoes(deck, info, unchecked)} ${SPREADSHEET_NOTE}`}</p>
          </>
  ```

  with

  ```tsx
            <p className="note">{`Export gives this deck's log. ${whereItGoes(deck, info, unchecked)} ${SPREADSHEET_NOTE}`}</p>
            {info.mine && deck.repo !== null && <RepoChoiceNote repo={deck.repo} />}
          </>
  ```

  In `src/ui/library/LibraryPage.tsx` (Phase 2's Task 9), the help under "This repo's progress is
  mine" no longer waits for sign-in; replace

  ```tsx
                    Tick only for your own repo: Review then reads the review logs beside its decks as your history. Until sign-in comes,
                    your reviews stay on this device; export them to commit the file yourself.
  ```

  with

  ```tsx
                    Tick only for your own repo: Review then reads the review logs beside its decks as your history, and, signed in
                    with a token that can write to it, saves your reviews there. Otherwise they stay on this device; export them to
                    commit the file yourself.
  ```

  In `src/ui/settings/SettingsPage.tsx` (Phase 2's Task 14), the "Progress on this device" note,
  replace

  ```tsx
          {`Until sign-in comes, your reviews are kept on this device, and a phone may clear what a site keeps after days unused. Export progress saves every deck's reviews in one file, for a backup or another device; Import progress reads one back, adding only what this device doesn't have. ${SPREADSHEET_NOTE}`}
  ```

  with

  ```tsx
          {`Until Review saves them to a repo (signed in, for a repo you tick as yours that your token can write to), your reviews are kept on this device, and a phone may clear what a site keeps after days unused. Export progress saves every deck's reviews in one file, for a backup or another device; Import progress reads one back, adding only what this device doesn't have. ${SPREADSHEET_NOTE}`}
  ```

  In `src/ui/guide/GuidePage.tsx` (Dan's item 6, as Phase 2's end built it), replace

  ```tsx
          Each grade is kept on this device first. The app doesn&apos;t write to GitHub yet: writing to a repo, even a public
          one, needs a sign-in token, and sign-in comes in a later version of the app (Phase 7 of its plan). Until then, keep
          your progress in one of two ways, or both:
  ```

  with

  ```tsx
          Each grade is kept on this device first. Signed in, with a token that can write to the repo and &ldquo;This
          repo&apos;s progress is mine&rdquo; ticked on it in the Library, Review saves your progress beside each deck there:
          Save does it at once and, with Save progress automatically on in Settings, at most every 5 minutes and when a
          session ends. For any other deck, or signed out, keep your progress in one of two ways, or both:
  ```

  and in `src/ui/guide/GuidePage.test.tsx`, replace

  ```ts
    it("explains both ways to keep progress until the app writes to GitHub, and that writing needs a token, which comes in Phase 7 (Dan, phase 2 Q&A item 6)", () => {
      render(<GuidePage />);
      expect(screen.getByText(/^Each grade is kept on this device first\./).textContent).toMatch(
        /The app doesn't write to GitHub yet: writing to a repo, even a public one, needs a sign-in token, and sign-in comes in a later version of the app \(Phase 7 of its plan\)\./,
      );
  ```

  with

  ```ts
    it("explains Review's save to GitHub, signed in, and both ways to keep progress otherwise (Dan, phase 2 Q&A item 6; Phase 7's Task 10)", () => {
      render(<GuidePage />);
      const first = screen.getByText(/^Each grade is kept on this device first\./).textContent ?? '';
      expect(first).toMatch(/Review saves your progress beside each deck there: Save does it at once and, with Save progress automatically on in Settings, at most every 5 minutes and when a session ends\./);
      expect(first).toMatch(/For any other deck, or signed out, keep your progress in one of two ways, or both:/);
      expect(first).not.toMatch(/write to GitHub yet/);
  ```

  In `src/ui/settings/SettingsPage.tsx` (Phase 2's Task 14), replace

  ```tsx
        <p className="note">How likely you are to remember a card when it comes due. Higher means more reviews; 90% suits most people.</p>
  ```

  with

  ```tsx
        <p className="note">How likely you are to remember a card when it comes due. Higher means more reviews; 90% suits most people.</p>
        <label className="opt">
          <input type="checkbox" checked={settings.autoSave} onChange={(event) => change({ autoSave: event.target.checked })} />
          <span>
            Save progress automatically
            <small>Signed in, commits your reviews beside each deck at most every 5 minutes and when a session ends. Off: only Save does.</small>
          </span>
        </label>
  ```

  In `src/ui/about/AboutPage.tsx`, the list under "What leaves this device", replace

  ```tsx
        </ul>
        <h3>What stays on this device</h3>
  ```

  with

  ```tsx
          <li>
            Signed in, the app commits your progress beside each deck in the repos you said are yours ("This repo's progress
            is mine" in the <a href={href('/library')}>Library</a>) and your token can write to: each review's time, card,
            grade and any typed answer. In a public repo anyone can read it, so the app asks once per public repo before its
            first commit; a deck's progress line in the Library changes that answer.
          </li>
        </ul>
        <h3>What stays on this device</h3>
  ```

  Two of Phase 6's sentences wait for sign-in too (its Task 5; Phase 6's plan as rewritten at Phase
  2's end). In `src/ui/settings/BackupSetting.tsx`, replace

  ```tsx
          Until sign-in comes, the reviews made here and the decks kept only on this device live on this device alone.
  ```

  with

  ```tsx
          Reviews Review hasn't saved to a repo, and the decks kept only on this device, live on this device alone.
  ```

  and in `README.md`'s Android section, the sentence "Until sign-in comes (Phase 7), the app saves no
  review to GitHub, so back up first: …" begins instead "Reviews the app hasn't saved to a repo
  (signed in, Review saves them for a repo you tick as yours and your token can write to) are on the
  phone alone, so back up first: …", the rest as Phase 6 leaves it. Phase 7's start quotes both as
  Phase 6 leaves them.

  In `src/ui/about/AboutPage.tsx`, under "What stays on this device" (Phase 2's Task 13; the Task
  13-close note above), replace

  ```tsx
          Your Review progress is kept here too: each review's time, card, grade and any typed answer. Nothing sends it anywhere.
  ```

  with

  ```tsx
          Your Review progress is kept here too: each review's time, card, grade and any typed answer. Signed out, nothing
          sends it anywhere; signed in, Save commits it as the list above says.
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, the scripts' tests, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 save Review's progress to GitHub: Save, auto save, the public-repo question

  Signed in, Review's Progress region gains saving: how many reviews aren't saved yet, Save, and
  auto save at most every 5 minutes, at the session's end and when the page is hidden (S23,
  council R22), only for repos the learner said are theirs and the token can write to. A public repo
  is asked about once before its first log commit, and the answer can be changed from the deck's
  progress line (S60, council G3; Phase 2 start council, goal 11). Signed out, it offers to sign in
  and come back to Review (goal 3). Settings gains "Save progress automatically", and About says
  what is committed and where to change the answer. The browser test commits one line per review
  beside the deck (S21).

  The words that waited for sign-in now say when the app saves: the Guide's paragraph on keeping
  progress (Dan, Phase 2 Q&A item 6: both saving paths stay, for any deck no save commits, and
  signed out), Settings' note, the Library's help under "This repo's progress is mine", About's
  "Nothing sends it anywhere", Phase 6's backup note and README sentence, and Review's export note,
  now signed out only. The choice note sits
  in a deck's progress line only where there is progress, for a repo ticked as the learner's.

  New tests failed first with: Error: Failed to resolve import "../progress/RepoChoiceNote" from
  "src/ui/study/ReviewSaving.test.tsx". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/study/useSaving.ts src/ui/study/SaveControls.tsx src/ui/progress/RepoChoiceNote.tsx src/ui/study/ReviewSaving.test.tsx src/ui/settings/AutoSaveSetting.test.tsx e2e/review-save.spec.ts src/ui/study/ReviewSession.tsx src/ui/study/Review.test.tsx src/ui/progress/DeckProgress.tsx src/ui/progress/words.ts src/ui/settings/SettingsPage.tsx src/ui/about/AboutPage.tsx src/ui/library/LibraryPage.tsx src/ui/guide/GuidePage.tsx src/ui/guide/GuidePage.test.tsx src/ui/settings/BackupSetting.tsx README.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review; plus the failing-closed line." The failing-closed line (Phase 2 start council, reliability 9), in the review and under `Rounds:`: no path loses, or silently drops, a learner's reviews, whatever the tab, the network or storage does: a grade is kept before any save, a failed save leaves every review unsaved and says why, "Saving…" always ends, and nothing is sent for a public repo until it is answered.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 11's editor and Import commits may reuse `SaveControls`' public-repo question; Phase 6's Android build studies through this page. Check their listings.

  Docs: the spec's S23 and S60 rows: proofs `src/ui/study/ReviewSaving.test.tsx` and `e2e/review-save.spec.ts`; `docs/architecture.md`'s saving sequence turns solid.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 10: Saving from Review: Save, auto save and the public-repo question; About

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 10: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 10: CI red`).

***

### Task 11: Committing decks: Import's "save to a repo" (Phase 3) and the editor's save (Phase 5)

> **Forward (Phase 3 end):** checked against Phase 3 as built (e8ef487): the save names its files by "Download for your repo"'s rule (R13's match, the matched repo file's own name), keeps what it keeps on the device through `putImport`'s check, and the outline names Phase 3's code as built; the Phase 2 start note's Phase 3 part, now applied, is gone.

> **Forward (Phase 3 start):** Phase 3's start council cut Import's save from its plan (it used this
> phase's `commitFiles`, `ConflictError`, `canWrite` and `signedIn`, and didn't build). This task takes
> its rules, not its code, and writes the listing against this phase's `commitWithLogs` (council Y9:
> one read, merge, commit and retry helper, the editor's too), so there is no second commit loop:
> - **Chunks (council R17):** at most 40 files a commit, a minute apart, media before the decks that
>   name them, so a large import stays under GitHub's limit on content-creating requests; progress
>   shown as files committed of the total; a limit reached says what was saved and when to try again.
> - **Replace only what was shown (council R21):** a file already in the repo stops the save and shows
>   its sha; Replace commits only over that sha, and a repo that moved on since is a conflict that
>   overwrites nothing.
> - **Never into this app's own repo** (`sameRepo(ref, APP_REPO)`), and only into a repo the token can
>   write to (`canWrite`).
> - **The formats and the names are the download's**, never a second list or rule, so the save and
>   the download give the same file. The formats: `ImportPanel.tsx`'s `REPO_FORMATS`, Phase 3's
>   `EXPORT_OPTIONS` filtered to `table`, `blocks`, `csv` and `tsv` (the deck files the Library
>   reads); each option's `build(decks)` gives `ExportFile[]` (`{ name, blob, warnings? }`, named by
>   `exportNames`: the deck's own file stem, a repeat numbered by `distinctPaths`), and a refusal
>   throws `ExportError`, worded by `issuesOf`. The names: `exportedFrom(decks)` gives each imported
>   deck's `RepoMatch` (R13 among the repo decks: its path; else its folded file stem and deck name;
>   else a copy's number; `tie` matches none and says why, `copy` says it was found as a numbered
>   copy). A matched deck is built with `path` set to the matched file's own name, as `download()`
>   does, and goes in that file's folder, in its place (R21: the save stops at the file there and
>   shows its sha; Replace commits only over that sha), only when saved to the match's repo and
>   branch in the format of that file's extension; anything else is a new deck,
>   as the download's `commitLine` and the format hint say. An unmatched deck is named as `localDeck`
>   names it (its `suggestedPath`). Move that naming out of `download()` into one function both
>   call. `badName` (a name `isLocalName` refuses) and `skippedInRepo` (a file over the Library's
>   2 MB) say the same sentences for the save as for the download.
> - **What it keeps on this device** after a commit (the committed decks under their repo ids, with
>   the new shas, and their media) goes through Phase 3's `putImport(decks, media, replacing)` in one
>   transaction, over a stored record only as the learner was shown it (`replacing`, as Replace passes
>   `studyHere` its `held` decks; nothing for a deck new here); `'changed'` writes nothing and the
>   save says so, as `studyHere`'s `failed` does. Never a bare `putDeck`. A copy "Study on this device"
>   kept under `local:` stays a second deck once the repo's is read, as the download's `keptHere`
>   sentence says; the save says the same.
> - **What Phase 3 built that this extends:** `src/ui/import-export/ImportPanel.tsx` (its "Deck file"
>   select and "Download for your repo" button sit where "Save to a repo" goes; `commitLine` and
>   `keptHere` say what a commit replaces and what stays on the device), `importActions.ts`
>   (`studyHere(decks, now, replace?)` answering `studied`, `exists` with its `replacing` list, each
>   with `held`, `refused` or `failed`; `exportedFrom`; `localDeck`; `badName`), `exportFormats.ts`
>   (`EXPORT_OPTIONS`, `ExportFile`, `ExportOption`, `ExportError`, `issuesOf`, `skippedInRepo`),
>   `e2e/import.spec.ts` (seven tests) and `e2e/repo-download.spec.ts` (one), none signed in; and
>   the Guide's *Make a deck in a spreadsheet*, which names "Download for your repo" as the way to
>   every device: signed in, it names the save too. The commit message stays the
>   spec's style: `flashcards: import chinese/hsk-1.txt (120 cards)`, or `flashcards: import 2 decks
>   (240 cards)`, and `flashcards: import media for … (part N of M)` for a media chunk.

> **Forward (Phase 2 end):** for the listing Phase 7's start writes here, from Phase 2 as built and
> the Phase 5 plan's own Phase 2 end notes:
> - **The cache.** `commitWithLogs` (Task 8) now caches each log through `mine.ts`'s one writer,
>   `cacheLog`, over the copy it read only, and returns `held`, the decks whose cache took the
>   commit. The editor deletes a deck's unsaved `rename` and `rename-side` lines (kept there by Phase
>   5 until this task) only for decks in `held`, as `saveAllProgress` does. Phase 5's diagram and
>   Consumes line say "through Phase 7 Task 8's one writer"; that writer is `cacheLog`.
> - **Ids that change on commit.** A device-only deck committed to a repo changes id (`local:…` to
>   `owner/repo@branch:path`, or loses Phase 5's "device only" mark). Move its unsaved events, its
>   kept draft (`draft:<id>`), its `ReviewChoices` entry (`leftOut`, `added`: Dan's Q&A item 4 deals
>   every deck but the recipes unasked, so a stale entry would leave the new id dealt and keep a dead
>   one) and its `localMediaKey` uploads to the repo id in one step, or say what stays behind. A new
>   `local:` id is made only with `localDeckId`, from a name `isLocalName` takes (R27).
> - **Phase 2's hard constraint** (Phase 5's Task 10 note): a deck kept on this device only is never
>   deleted, by a commit or a Remove.
> - **History before a commit.** Phase 5 checks a rename and a new card against the history the
>   device counts as the learner's (`keysWithHistory` over `loadReviewLogs`, R9 and R11); a repo not
>   ticked "mine" contributes no committed log to that, so this task runs `renameEvents` again
>   against the committed log it reads before it commits, and the signed-in tests tick the repo
>   "mine" (Task 7 confirms the tick; it never gives it) before they expect the log in the commit.

> **Forward (Phase 2 start):** new, and **its listing is pending**. Dan moved every commit to GitHub
> to this last phase (Phase 2 Q&A item 3), decks included: until Phase 7, Phase 3's Import studies a
> file on this device, and Phase 5's editor saves a deck on the device and downloads the file.
> Phase 5's editor is built after this plan was written, and its plan still holds the commit steps
> as written before the split; its start council moves them here (Task 5's commit half, Task 6's and
> Task 8's sign-in gate, Task 9's conflict view (S40), Task 10's committed new deck), as Forward
> notes there say. Phase 3's Import is built, its save's rules in the note above. Phase 7's listing run
> writes this task's full listing against the code as Phase 6 leaves it; until then it is this
> outline, and no build starts on it. If the moved steps are large, Phase 7's start splits it (11a
> Import, 11b the editor).

**Tier:** 1 (it commits a learner's decks and logs to their repos: if wrong, it loses or overwrites
data) · **Scenarios:** S32 (save to a repo, which commits it), S40 (a deck changed on GitHub since it
was loaded: not saved; reloaded; both versions shown), S41 (the deck and its `rename` line in one
commit), S42 (an upload committed beside the deck), S43 (a new deck committed) · **Council:** Y9 (one
read, merge, commit and retry helper, the editor's too), R1 (a log with unreadable lines refused),
R11; Phase 2 start council security 7 (paths checked before any commit)

Listing run: none; the listing is written at Phase 7's start.

**Files** (expected; Phase 7's start confirms them):
- Modify: Phase 3's `src/ui/import-export/importActions.ts` (the save action) and `ImportPanel.tsx`
  (the "Save to a repo" choice, beside "Download for your repo"), `src/ui/guide/GuidePage.tsx` (*Make
  a deck in a spreadsheet*), Phase 5's `src/ui/editor/save.ts`, `open.ts`, `EditorPage.tsx` and the
  conflict view
- Test: Phase 3's `src/ui/import-export/importActions.test.ts` (commit and conflict cases),
  `ImportPanel.test.tsx` (the save's names match the download's), `e2e/import.spec.ts` (signed in);
  Phase 5's `src/ui/editor/save.test.ts` (signed in), `e2e/editor.spec.ts` (S40, S42, S43 committed)

**Interfaces:**
- Consumes: Task 5's `commitFiles`, `FileChange`, `ConflictError` (with `path`), `StatusError.detail`;
  Task 8's `commitWithLogs`, `CommitPlan`, `LogFormatError`; Task 7's `canCommitLog`; Task 4's
  `canWrite`, `isPublicRepo`; Task 3's `signIn`, `signedIn`, `onAuthChange`; Task 6's `useSignedIn`
  and the sign-in page's `back`; Task 2's `FakeGitHub`, `fakeToken`, `signInAs`; Task 10's
  public-repo question, if the editor reuses it; Phase 2's Task 9's `logIsMine`, `refreshLogs`;
  Phase 3's `exportedFrom`, `RepoMatch`, `studyHere`, `Replacing`, `localDeck`, `badName`
  (`importActions.ts`), `EXPORT_OPTIONS`, `ExportFile`, `ExportError`, `issuesOf`, `skippedInRepo`
  (`exportFormats.ts`) and `putImport(decks, media, replacing?): Promise<'kept' | 'changed'>` with
  `ImportedMedia` (`src/store`); Phase 5's `renameEvents` and the editor's draft (uploads waiting,
  each row's key when opened).
- Produces: Import's "Save to a repo" committing the imported decks and their media in chunks,
  never replacing a file the learner didn't see (Phase 3's design); the editor's Save as one commit
  through `commitWithLogs`, refused when the deck changed on GitHub since it was opened (S40, with
  "Use GitHub's version" and the learner's text kept to copy; no "Keep mine", S62), carrying `rename`
  and `rename-side` lines into the log in the same commit (S41), uploads committed beside the deck
  (S42), a new deck committed (S43). Exact names come with the listing.

The steps, as every task's (*Each task's loop*): Step 0 records the base; the failing tests (the
moved commit and conflict cases, against Task 2's fake); their Expected lines; the code; `make
check`; the commit (`feat(ui): 🤖 …`, trailer `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md
Task 11`); the Tier 1 review with the security checklist (secrets: no token in a message or a
commit; permissions: commits only to a repo the token can write to, a deck's log only with
`canCommitLog`; network: through `src/github` only; failing closed: nothing overwritten, a conflict
shown, never forced; injection: paths checked, security 7; logging: none); the close
(`docs(plan): 🤖 close Task 11: Committing decks: Import's "save to a repo" (Phase 3) and the
editor's save (Phase 5)`, `Tier: 1`), the ledger line in
`.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md`, and CI.

***

### Task 12: Phase end

> **Forward (Phase 2 start):** new, after Phase 2's old Task 15. Step 1's security checklist covers
> every Tier 1 task here (1, 3–8, 11) and Task 9 and Task 7 by name (Phase 2 start council, security
> 5); step 9 adds Dan's one real sign-in and save (security 4).

Each step is one box and ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`,
with the trailer `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Phase end`, which ticks the box and sets **Now** to the next step
(`**Now:** Phase end, step K: <title>.`). The first unticked box is where a resumed session starts.
Read the skill's `references/phase-end.md` before step 1.

- [ ] **1. The final whole-branch review:** Matt Pocock's two-axis `code-review` from
  `git merge-base main HEAD`, with the security checklist over Tasks 1, 3–9 and 11 (secrets,
  permissions, network exposure, failing closed, injection, logging; Tasks 7 and 9 by name, as the
  start council's security 5 asks), a line for each of the kickoff council's rows this phase carries
  (G3, R1, R3, R11, R16, R17, R22, S7, S11, S17, S18, S21, Y5, Y9), and one for each item of this
  plan's "From Phase 2's start council" list: done, and where, or the ruling that left it. Then one
  fix dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own
  commit.
- [ ] **2. The rest of the ledger copied into the plan:** whatever
  `.superpowers/sdd/2026-11-30-flashcards-phase-7/progress.md` holds that no closing commit carries,
  under its task, before superpowers deletes its workspace.
- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability,
  security, simplicity) on the whole branch, the report committed first in
  `docs/superpowers/plans/2026-11-30-flashcards-phase-7-end-council.md`; each claim checked against
  the code; each finding a severity and a decision. The security reviewer re-reads the shared-origin
  risk (the spec's *Open items and risks*) with the token now in the app, and checks the sign-in page
  and the Guide still ask for the narrowed token (Phase 2 Q&A item 2).
- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at its tier, or
  moved to the spec's Later with a reason. Missing docs written now: the About page's line on what
  leaves the device names the sign-in and the commits; `docs/architecture.md`'s diagrams turn this
  phase's parts solid (`src/github`'s token, access and commits, `src/progress`'s saving, the
  sign-in page) and its interfaces match the code; the spec's *Deck repos, tokens and security* and
  *Studying and progress* drop "until Phase 7".
- [ ] **5. The forward look:** no phase follows this one; the spec's Later rows that waited on
  sign-in (a "Keep mine" in the editor's conflict view, S62; a log per learner, S51) are re-read
  against what was built, each with a line in the commit.
- [ ] **6. The retro:** `docs/superpowers/plans/2026-11-30-flashcards-phase-7-retro.md`, its four
  parts, the metrics tallied from the closing commits, and what the split (token work moved from
  Phase 2 to the end) cost or saved.
- [ ] **7. A dated `CHANGELOG.md` entry,** and the spec's status line: `Phase 7 PR open (#N)`, the
  number filled in once step 8 opens the PR.
- [ ] **8. The PR:** title `chore(repo): 🤖 merge Phase 7: Sign-in, private repos and saving to GitHub`; the body
  summarises each task, the council's findings and the retro's link, lists every file the leak
  check couldn't scan, and ends `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-7.md Phase end`; the scans, then `gh pr create`, as the
  skill's *The PR* gives them. Fully vibed: merge once CI is green and the phase end is done, with
  `gh pr merge <N> --merge --match-head-commit <sha>`, never squash, rebase, `--admin` or
  `--delete-branch`.
- [ ] **9. After the merge:** the Pages URL (the spec's *Intent* gives it) serves the new build: open
  it at `#/signin` and see the sign-in form, with the advice on which token to make. Then a [Dan]
  step (Phase 2 start council, security 4; never an agent's): one real sign-in on Pages from his
  password manager, with a fine-grained token limited to a private test repo, and one Review save to
  it; the result goes on the Phase 7 Q&A page. The status line's `merged` entry comes with that
  record.

***

## Phase-end list

Findings deferred to the phase end, each fixed at step 4 at its tier or moved to the spec's Later
with a reason. None carried from Phases 1 or 2: their phase-end lists hold nothing that needs the
token.

| Source task | Severity | File | Status |
|---|---|---|---|
