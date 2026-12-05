# flashcards: architecture

Every diagram for the project lives here; other docs link to this page. Built parts are drawn
solid; planned parts are dashed and labelled with the phase that brings them. The spec is
[`docs/superpowers/specs/2026-11-30-flashcards-design.md`](superpowers/specs/2026-11-30-flashcards-design.md).

## Overview

The whole app runs in the browser. GitHub Pages serves it; GitHub's API is the only place it talks
to; everything else is on the device.

```mermaid
flowchart LR
  classDef planned stroke-dasharray: 5 5

  subgraph Device["Browser on a laptop or phone"]
    UI["src/ui: React screens<br/>(built in Phase 1: shell, Settings, About,<br/>Practice, Library, Guide; built in Phase 2:<br/>Review, Review's settings, each deck's<br/>progress, export and import, storage use;<br/>Phases 3–5: Import / Export, Editor;<br/>Phase 7: sign-in)"]
    FMT["src/format: read and write decks,<br/>and what kind a value is (values.ts: the classifier, resolveUrl)<br/>(Phase 1, built)"]
    REN["src/render: cleaned Markdown, KaTeX,<br/>code, SMILES, Hanzi grid, speech<br/>(Phase 1, built)"]
    STU["src/study<br/>(built in Phase 1: practice and typed answers;<br/>built in Phase 2: Review's FSRS queue, what<br/>it leaves out and Review's decks, review.ts)"]
    PRO["src/progress: the review log<br/>(built in Phase 2: its layout, reading,<br/>writing and merging, log.ts; replay<br/>through FSRS (ts-fsrs), replay.ts;<br/>whose log counts, and reading the logs<br/>of repos marked mine, mine.ts, the one<br/>writer of why a cached log may not be<br/>the repo's, kept on the device;<br/>exporting and importing it, a deck's<br/>or every deck's at once, transfer.ts;<br/>Phase 7: committing it)"]
    CON["src/convert: CSV, xlsx, Anki text,<br/>.apkg via sql.js WASM (Phase 3–4)"]:::planned
    GH["src/github: the only network code<br/>(built in Phase 1: public reads;<br/>built in Phase 2: one home for ids and paths;<br/>Phase 7: the token and commits)"]
    ST[("src/store: IndexedDB<br/>(built in Phase 1: decks, media, settings,<br/>Practice's choices, the repo list;<br/>built in Phase 2: reviews kept on the device,<br/>cached logs, the 'mine' answers,<br/>Review's choices, Study's last mode)")]
    SW["service worker: offline shell<br/>(Phase 1, built)<br/>caches app files and cross-site images once shown<br/>(CacheFirst, flashcards-media, 100 entries,<br/>emptied when storage is full, no age limit);<br/>never an API response"]
  end

  PAGES["GitHub Pages<br/>chendaniely.github.io/flashcards<br/>(built in Phase 1: CI's pages job deploys main)"]
  API["api.github.com<br/>deck repos: decks, media,<br/>*.reviews.tsv logs"]
  MEDIA["any https host<br/>images and audio by URL"]
  FILES["the learner's files: a deck's exported log,<br/>the progress file (built, Phase 2);<br/>committed by hand until Phase 7"]

  PAGES -- "app files" --> SW
  MEDIA -- "images, once shown" --> SW
  SW -- "new version waits; the banner's Reload applies it (app-owned)" --> UI
  UI --> FMT & REN & STU
  REN --> FMT
  STU --> FMT
  UI -.-> CON
  STU -- "Review's queue: replay, applyReview,<br/>logCollisions (review.ts)" --> PRO
  UI -- "the Library: refreshLogs when a repo is<br/>ticked mine, after each refresh of it, and<br/>before a deck's Export (exportLog, importProgress);<br/>each deck's line, once per load: progressWithEvents,<br/>logCollisions, unmatchedHistory, orphanedProgress;<br/>Settings: exportAllProgress, importAllProgress;<br/>Review: loadReviewLogs and progressOf, then<br/>refreshLogs in the background as it starts" --> PRO
  PRO -- "listTree, readText: the logs of<br/>repos marked mine, no token" --> GH
  PRO -- "the mine answers, cached logs,<br/>reviews kept on the device" --> ST
  UI --> ST
  UI --> GH
  APPJS["decks/ folder, bundled into<br/>the app's JavaScript at build"] -- "parsed once in memory,<br/>never stored, no network" --> UI
  GH -- "list, read (Phase 1); the logs of repos<br/>marked mine, no token (Phase 2)" --> API
  GH -. "commit, sign-in<br/>(Phase 7, token only here)" .-> API
  UI -- "Export, Import progress (built, Phase 2:<br/>downloadBlob out, a file picked in)" --> FILES
  REN -- "img (a full https address)" --> SW
  REN -- "audio (online only)" --> MEDIA
  REN -- "a deck's own media, first show (readBytes),<br/>one fetch per file while it's on the way;<br/>its media keys and paths (ref.ts)" --> GH
  REN -- "keeps and reads media" --> ST
  ST -- "media keys and whose they are, per-repo keys<br/>(ref.ts: names only, no requests)" --> GH
```

## Studying and saving progress

```mermaid
sequenceDiagram
  autonumber
  participant L as Library (src/ui)
  participant G as src/github
  participant S as src/store
  participant R as Review (src/study, src/ui/study)
  participant P as src/progress
  Note over L,G: built, Phase 1 (refreshRepo), Phase 2 Task 8a (the 10 MB folder prompt, the media prune), Task 9 (the logs of repos marked mine, read by the Library) and Review (its queue, buildReview in src/study, Task 12, the screen, src/ui/study, Task 13), and the Library's and Settings' export and import (Task 14, over src/progress's of Task 9a). Below that, planned: committing (Phase 7).
  L->>G: listTree(repo): the whole branch, one request
  G-->>L: files, sizes and shas (truncated: nothing is deleted)
  Note over L,G: a whole repo with over 10 MB of deck files still to read (not stored, 2 MB or less each, not remembered as no deck) reads none: the Library suggests a folder, or "Read them all" (Task 8a)
  L->>G: readText(path), only for deck files whose sha changed
  G-->>L: deck text, sha (the hourly limit stops here: what was read is kept, and when it resets is shown)
  L->>S: putDeck(parsed deck, media shas), and a file that does not read is remembered by sha (getSkipped, saveSkipped)
  L->>S: a full refresh that wrote or deleted a deck: pruneMedia(repo, the media keys its stored decks name), on every branch (Task 8a)
  Note over L,S: media is not fetched at refresh: SideValue (src/render) reads it through src/github on its first show and keeps it with putMedia
  opt built, Task 9: the repo is ticked "This repo's progress is mine" (when ticked, and after each refresh of it)
    L->>P: refreshLogs(placesOf(entry)): the entry's stored decks, from their ids. A repo not ticked, or this app's own, is never read
    P->>G: listTree, one per repo and branch, then readText(the deck's .reviews.tsv) only for a log whose sha changed, with no token
    P->>S: putLog(deck, readable events, sha, unreadable lines named, read and checked now). A log a full tree doesn't list is a read with nothing in it; a copy the tree shows unchanged is checked now, its read time kept (N3), the check time written once it moves by an hour or more (Phase 2 Q&A R32; wave 4b's probe: rewriting a year-long record costs 6 ms a deck, 23 ms at a phone's speed). The reason a copy may not be the repo's is kept on the record, written here only: 'changed' when the tree showed a newer log it couldn't read (over 10 MB, or the read failed, a 404 included), and after a read fails otherwise, for the repo's later changed logs, which aren't read (Task 14); 'unreached' when the tree couldn't be listed or the store refused partway, never over 'changed' (R20; the Phase 2 end council's simplicity 1)
  end
  R->>P: loadReviewLogs(every deck on the device) (built, Task 13): the cached log (repos marked mine only) merged with the unsaved events, from the device only, read once as Review opens, beside Review's kept deck choices (reviewDeckIds), to build its first queue
  R->>P: buildReview (built, Task 12): replay(log + unsaved), once a deck, the states handed to buildReview → the due directions, then new ones dealt in turn across the decks, a card's directions kept apart, the first card shows from the device at once
  R->>P: refreshLogs(Review's decks) in the background, once the first card shows (built, Task 13): as the Library's above, for decks whose repo is ticked mine; only when it reports a deck changed (its events or notes), or another writer changed the cache since the first build's read (logRewrites moved), are the logs loaded again and the queue rebuilt, only while nothing is graded, and shown only if it changed, so a start that finds nothing new replays each deck once (the Phase 2 end council's reliability 1)
  R->>S: addUnsaved(review event, at the time it counted), before the card moves on (built, Task 13), refused, the card stays and Review says why
  Note over R,P: built, Task 13: the Progress region counts the reviews of Review's decks kept on this device (progressOf), or says they are in the repo's log
  alt Phase 2: no token
    L->>P: Export (built, Task 14): a ticked repo's logs read again first (refreshLogs, this deck, best effort), then a deck's log (cached log + unsaved), with when the repo's log was read and a warning while it isn't current (R20), or every deck's in one progress file from Settings. The Library always says when the log was last checked, or read for a copy that has changed since, and names the file to commit in the log's place only while progressOf says current; when a refresh couldn't reach GitHub, the Export and the Library say so, with the check time, from the reason kept on the record, so a reload of the decks or of the app keeps it until a later refreshLogs checks that log (N1; the Phase 2 end council's simplicity 1)
    L->>P: Import (built, Task 14): a deck's log, or a progress file from Settings, its size checked before it is read (none over 10 MB, or 50 MB from Settings, R19). Each deck's events it lacks are kept in one write (addUnsavedEvents), nothing replaced
    Note over L,P: the learner commits a deck's log by hand beside the deck, and the next refresh reads it back, and its reviews count as in the repo's log
  else Phase 7: signed in with write access
    P->>G: commit log (expected sha)
    alt the log changed on GitHub
      G-->>P: ConflictError
      P->>G: readFile(log), mergeLogs, commit again
    end
    G-->>S: saved: delete exactly the unsaved records committed, by id
  end
```

## Removing a repo

Built, Phase 2 (Task 8a). Remove and the start-up that finishes it decide from deck ids alone: no
deck is loaded to remove it.

```mermaid
sequenceDiagram
  autonumber
  participant L as Library's Remove (LibraryPage.tsx)
  participant F as refreshes.ts
  participant R as refresh.ts
  participant S as src/store
  participant A as start-up (AppData)
  L->>S: markRemoval(entry): one write takes it off the saved list and marks it (removing: true)
  L->>F: stopRefresh(entry): its refresh stops before its next write, and Remove waits
  L->>S: listRepos(): the entries listed now, marked ones left out
  L->>R: forgetRepo(entry, listed)
  R->>S: listDeckIds (placesOf: ids only), then removeDeck for each deck no listed entry covers
  R->>S: forgetMedia and forgetSkipped, unless a listed entry names the repo
  L->>S: clearRemoval(entry): the mark goes
  Note over L,S: the app closed after markRemoval leaves the mark in the saved list
  A->>R: finishRemovals(), before the first listDecks
  R->>S: listRemovals and listRepos, then for each mark forgetRepo(mark, listed) as above, then clearRemoval
  Note over A,S: a repo deck no mark names stays (S43: a new deck in a repo the Library doesn't list), and a record holding an entry the app can't read finishes nothing
```

## Module interfaces

The names and types every phase builds against, as fixed at kickoff. Each phase's plan refines them
(its tasks' Produces lines), and each task updates this page as it builds, so until a phase is built
its plan is the more detailed source. A phase may add to a module; it changes an existing
signature only with a forward rewrite of every later plan that uses it (AGENTS.md, *Each task's
loop*, step 4).

### `src/format` (Phase 1)

```ts
export type DeckFormat = 'table' | 'blocks';
export interface Direction { prompt: string; reveal: string[] }
export interface DeckSettings {
  deck: string;                 // display name; defaults to the file name without extension
  sides: string[];              // ordered side names (table: #columns; blocks: sides)
  key: string[];                // one or more side names (`#key:Hanzi,Pinyin`); defaults to [sides[0]]
  tts?: string;                 // BCP 47 tag, e.g. "zh-CN"
  directions: Direction[];      // defaults to [{ prompt: sides[0], reveal: sides.slice(1) }]
  tags?: string;                // the side holding each card's space-separated tags; never studied
}
export interface Card { values: Record<string, string>; tags: string[] }
export interface TableLayout { separator: string; html: boolean; headerLines: boolean }
export interface Deck { format: DeckFormat; settings: DeckSettings; cards: Card[]; table?: TableLayout }
export type SettingName = 'deck' | 'sides' | 'key' | 'directions' | 'tags' | 'tts';
export interface Issue {
  line: number;           // 1-based in the file; 0 for a deck in memory
  message: string;
  card?: number;          // the 0-based card the issue is about
  setting?: SettingName;  // the setting a deck-level issue is about
  flag?: true;            // flags the deck instead of refusing it (empty or repeated key, two directions with one start)
}
export type ParseResult =
  | { ok: true; deck: Deck; warnings: Issue[]; flagged: Issue[] }   // flagged: still read, and studied in Practice
  | { ok: false; errors: Issue[] };
/** Where things sit in the file a reader read: each card's first line, and each setting's line. */
export interface SourceLines { cards: number[]; settings: Partial<Record<SettingName, number>> }
/** What readTable and readBlocks return: the deck before validateDeck, with its source lines. */
export type ReadResult =
  | { ok: true; deck: Deck; warnings: Issue[]; lines: SourceLines }
  | { ok: false; errors: Issue[] };

export function parseDeck(text: string, fileName: string): ParseResult;   // checkRead(readDeck(text, fileName))
export function readDeck(text: string, fileName: string): ReadResult;    // either format, by extension, without the checks
export function checkRead(read: ReadResult): ParseResult;               // validateDeck, each issue on its line ("Line N: …"); flag issues to `flagged`, the rest refuse
export function writeDeck(deck: Deck, format?: DeckFormat): string;   // stable: write(read(write(d))) === write(d)
export function readsBack(deck: Deck, format?: DeckFormat): Issue[];   // writes, reads back, names what differs; [] when the same. Every path that saves a deck calls it first
export function newTableLayout(fileName: string): TableLayout;          // tabs for .tsv, commas for .csv, else pipes; header lines on
export function formatDirection(direction: Direction): string;         // "Hanzi>English,Pinyin"
export function validateDeck(deck: Deck): Issue[];                     // empty or duplicate keys; unknown sides in directions; two directions with the same prompt and first revealed side
export function studySides(deck: { settings }): string[];              // the one, from ./settings: settings.sides without the tags side; takes a deck, or anything with its settings
export function cardKey(deck: Deck, card: Card): string;               // the key sides' values joined with " · "
// One table reader (council Y1): spreadsheets and Anki text build decks from cells through these.
export function readRows(text: string, separator: string): { cells: string[][]; lines: number[] };
export function deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string): ReadResult;
export function isHeaderLine(line: string): boolean;                   // a `#name:value` line the table format reads as a setting (Paste uses it to tell a deck from an answer's heading)
// Blocks: a value line that would read as a declared side name plus colon, or as `---`, is written with a
// leading backslash and unescaped on read (council R6, Y2). writeDeck never emits text that reads back differently.
// values.ts (moved from src/render/classify.ts, Task 0b): what kind a value is, and where its URLs point; pure, so code without a DOM uses it.
export type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown';
export function classifyValue(value: string): ValueKind;
export function valueBody(value: string): string;                      // the value without its kind's prefix
export function mediaRefs(value: string): string[];                    // the image and sound URLs a value names
export function resolveUrl(url: string, deckUrl: string): string;      // resolve first, then only https: (or the app's own origin for bundled decks); else ''
// The barrel exports what other modules use; readBlocks, writeBlocks, readTable, writeTable, DECK_EXTENSIONS, defaultDirections, KEY_JOINER, normalValue, parseDirections and parseKey are imported from their own files.
```

### `src/render` (Phase 1)

```ts
export function renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string; // marked + highlight.js, then DOMPurify to a DOM (no style, only the renderers' classes (hljs…, name_, language-…, math-display), no aria-live or its kin, only the roles img, math, presentation and none, tabindex only as -1, no color, bgcolor, face, size or background, border only on a table, no MathML mathcolor, mathbackground or mathsize, no attribute that names an element by id: the ARIA references, aria-actions, aria-labeledby (a misspelling Chromium follows), a label's for, a cell's headers and commandfor (the Phase 2 end council's security F4; the wave 4a reviews and re-review, N2), URLs resolved, ids prefixed), then each <details> a <div> and each <summary> a <p> (unfold: no fold, no Tab stop), then KaTeX (trust: false, maxSize 10) into text nodes; never throws: a side over 20,000 characters (MAX_SIDE_CHARACTERS) or nested over 50 deep (MAX_SIDE_DEPTH), or one that fails to draw, comes back as its text with a note; past 500 formulas (MAX_SIDE_FORMULAS) the rest show as their TeX, under a note
export function speak(text: string, lang: string, allowOnline: boolean): 'spoken' | 'no-voice' | 'unsupported'; // on-device voices only unless allowOnline, and then on-device first; never a Cantonese voice for Mandarin
// Imported from their own files, not exported from the barrel (Task 0b):
//   drawSmiles() smiles-drawer, loaded on first use; first word only; cleaned SVG that scales with its box; rejects what isn't SMILES, or is over 400 characters or 20 ring-closure digits (in a reaction: per molecule, and 60 in all)
//   loadVoices() the voice list, waiting up to 1.5 s for a browser that lists it after the page loads
//   whenVoicesReady() at once when voices are listed, else after loadVoices: Play and autoplay speak through it, so Chrome's late list isn't "no voice"
//   onlineVoiceSpeaks(lang: string): boolean; // a voice speaks lang once online voices are allowed
// React: <SideValue value={string} deck={LoadedDeck} autoplay? allowOnlineVoices?={boolean | null} onOnlineVoices?={(allow) => void} /> draws any value by its kind; inside an ErrorBoundary, so a value that throws shows as its text.
//   A tts: side's Play, with allowOnlineVoices null, an onOnlineVoices to keep the answer, and only an online voice for the language, asks once and hands the answer to it (phase Q&A item 1); Study passes one only once the stored settings are read
// React: <ErrorBoundary resetKey fallback> keeps a part that throws while drawing from blanking the app: one per side value (SideValue), one per page (App)
```

### `src/github` (Phase 1 public reads; Phase 2 ids, keys and paths in `ref.ts`; Phase 7 the token and commits)

```ts
export interface RepoRef { owner: string; repo: string; branch?: string; folder?: string }
export interface RepoFile { path: string; sha: string; size: number }  // size is Infinity when the tree does not say
export class RateLimitError extends Error { resetAt: Date }              // its message gives resetAt in local time
export class NotFoundError extends Error {}
export class StatusError extends Error { status: number }             // any other refusal: its status and path, never a header or body
export class RequestTimeoutError extends Error {}                      // nothing from GitHub for REQUEST_TIMEOUT_MS
export class FileTooLargeError extends Error { bytes: number }         // over MAX_FILE_BYTES
export class AuthRequiredError extends Error {}                        // Phase 7
export class ConflictError extends Error { path?: string }             // Phase 7: path of the file that conflicted
export class HostRefusedError extends Error {}                         // Phase 7

export const API_ORIGIN: string;                                       // https://api.github.com: the only origin
export const REQUEST_TIMEOUT_MS: number;                               // 30_000, an idle deadline: for the headers, then between parts of the body
export const MAX_FILE_BYTES: number;                                   // 10_000_000
export const APP_REPO: RepoRef;                                        // chendaniely/flashcards, decks/
// Every request goes through request(): it refuses, before sending, a path with another host, a // start,
// a backslash, a . or .. segment, or any control character or space; sends no cookies and no referrer;
// never takes an answer from the browser's cache without asking GitHub (`cache: 'no-cache'`, whatever the
// caller asks: GitHub's max-age=60 could hide a log committed in the last minute; a 304 still counts toward
// the 60 an hour; the Phase 2 end council's reliability 2); maps 404 to NotFoundError, a rate-limit 403/429 to RateLimitError (no requests left: at the reset time,
// or within the hour when GitHub gives none; or a retry-after), anything else to StatusError.
export function request(path: string, init?: RequestInit): Promise<Response>;
export function requestJson<T>(path: string, init?: RequestInit): Promise<T>;   // a body that isn't JSON: a fixed sentence, never a quote
export function defaultBranch(ref: RepoRef): Promise<string>;          // GitHub's answer for the repo, asked once per repo per session
export function forkOf(ref: RepoRef): Promise<Pick<RepoRef, 'owner' | 'repo'> | null>;  // built (Task 9's review, standards I4): the repo a fork was made from, from the same answer defaultBranch reads (no request after a refresh with no branch typed); null when it isn't a fork
export function listTree(ref: RepoRef): Promise<{ files: RepoFile[]; truncated: boolean }>;  // one trees request; a missing or non-numeric size is Infinity; truncated = GitHub's list is partial; an empty repo has no files
export function listFiles(ref: RepoRef): Promise<RepoFile[]>;          // listTree's files, dropping truncated: never decide a deletion from it
export function readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }>;
export function readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }>;  // contents API, blobs API over 1 MB; a file with no size or over MAX_FILE_BYTES is refused
// raw.ts: names only, never fetched; paths encoded and read back with ref.ts's encodePath and decodePath (rawPrefix stays in raw.ts, for its own test)
export function rawUrl(ref: RepoRef & { branch: string }, path: string): string;
export function repoPathFromRawUrl(url: string, ref: RepoRef & { branch: string }): string | null;  // null outside the branch, or where decodePath refuses: a climbing path, a malformed %, a backslash or control character
// ref.ts (Phase 2, Task 0a): the one home for repo ids, deck ids, entry keys, media keys and path encoding; pure, no requests.
// Owner and repo stay as written in ids (GitHub's answer, or the learner's typing); repoKey, sameRepo and entryKey read them in any case, as GitHub does.
export function repoName(ref: Pick<RepoRef, 'owner' | 'repo'>): string;       // "owner/repo" as written: a label, and the head of store ids (repoPrefix, deckId) and memo keys; never the key of an answer kept per repo (that is repoKey)
export function repoKey(ref: Pick<RepoRef, 'owner' | 'repo'>): string;        // "owner/repo" in lower case: the key for answers kept per repo
export function sameRepo(a: RepoRef, b: RepoRef): boolean;                     // one repo, in any case
export function repoApiPath(ref: Pick<RepoRef, 'owner' | 'repo'>): string;    // "/repos/owner/repo", each name percent-encoded
export function repoPrefix(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string): string;              // a repo's store ids on a branch: "owner/repo@branch:"
export function deckId(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string, path: string): string;    // "owner/repo@branch:hsk1/ch3.txt"
export function localDeckId(fileName: string): string;                         // a deck on this device only: "local:words.txt"
export function deckPathOf(id: string): string;                                // an id's path: everything after its first ":" (no owner, repo or branch holds one)
export function entryKey(ref: RepoRef): string;                                // a Library entry: its repo in lower case, its branch and folder as typed
export function encodePath(path: string): string;                              // each segment percent-encoded, its slashes kept
export function decodePath(encoded: string): string | null;                    // ?query and #fragment cut off; null for a malformed % escape or a path safeSegments refuses
export function safeSegments(path: string): boolean;                           // no empty, . or .. segment, and no backslash or control character
export function safeBranch(branch: string): boolean;                           // safeSegments and no ":" (git forbids one; ids and entry keys use it as a separator): the Library's branch rule
export function mediaKey(repo: RepoRef, path: string, sha: string | null): string;  // `owner/repo@branch:path#sha`, each part percent-encoded; no @… without a branch, no #… without a SHA
export function localMediaKey(deckId: string, path: string): string;           // a file beside a deck on this device only: `local:<deck id>:<path>`, the path encoded
export function mediaPrefixes(repo: RepoRef): string[];                        // a repo's media key ranges, as written: its branch, or every branch when it names none
export function isRepoMedia(key: string, repo: RepoRef): boolean;              // a media key in mediaPrefixes' ranges, the owner and repo read in any case (sameRepo), the branch and path as written
export function inRepo(id: string, ref: Pick<RepoRef, 'owner' | 'repo'>): { branch: string; path: string } | null;  // built (Task 8a): a store id's branch and path when it is one of the repo's decks, the repo in any case (sameRepo); null for "local:…" or another repo. From the id alone, so Remove reads no deck
export function deckRepoOf(id: string): { owner: string; repo: string; branch: string } | null;  // built (Task 9's review): a repo deck id's repo and branch as written; null for "local:…". From the id alone, for progress whose deck is gone
export function deckKey(id: string): string;                                   // built (Task 9a's review, standards I4): a deck's identity, the repo in any case (repoKey), the branch and path as written; a local id as it is. A progress file's ids find the device's decks by it
export function isDeckId(id: string): boolean;                                  // built (Task 9a's review, standards I5): an id this app could have made: "local:" and a name isLocalName takes, or owner/repo@branch:path with GitHub's owner and repo names, a safeBranch branch and a safeSegments path; a progress file's #deck lines are read with it
export const MAX_LOCAL_NAME = 1_000;                                            // the most characters a local deck's name holds (the Phase 2 end council's security F1)
export function isLocalName(name: string): boolean;                             // localDeckId's rule: a safeSegments path of 1 to MAX_LOCAL_NAME characters, with no C0 or C1 control character and no mark that turns the text's direction (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069; the wave 4a reviews); isDeckId reads local: ids with it, and a paste's file name is held to it (the Phase 2 end council's security F1)
export function fileKey(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string, path: string): string;  // built (Task 9): a file's identity in a checkout, `repoKey@branch:path` with the path in lower case (a Mac or Windows checkout holds Ch3 and ch3 as one file): logCollisions' key (council R7)
// Phase 7 (moved from Phase 2, phase 2 Q&A item 3): the token, private repos and commits
export function signIn(login: string, token: string): Promise<{ login: string; classic: boolean }>;  // checks GET /user; held in memory keyed by owner; classic: X-OAuth-Scopes present
export function isPublicRepo(ref: RepoRef): Promise<boolean>;
export function signOut(): void;
export function signedIn(): string | null;                             // the login, never the token
// A request for a repo whose owner has no token in memory goes unauthenticated (public read only).
// expectedSha: undefined = don't check; null = the file must not exist yet; a string = its current blob sha.
// content null deletes (a path not in the tree is skipped). One commit through the Git Data API,
// ref moved with force: false; any mismatch, or a 409/422 on the ref update, throws ConflictError.
export interface FileChange { path: string; content: string | Uint8Array | null; expectedSha?: string | null }
export function commitFiles(ref: RepoRef, changes: FileChange[], message: string): Promise<{ commitSha: string; shas: Record<string, string> }>;
export function canWrite(ref: RepoRef): Promise<boolean>;
```

### `src/store` (Phase 1; Phase 2 adds unsaved reviews and cached logs, built in `reviews.ts`, Task 8; Phase 7 deletes what it commits)

```ts
export interface LoadedDeck {
  id: string;                   // `${owner}/${repo}@${branch}:${path}`, or `local:${name}`
  repo: RepoRef | null;         // null for a deck imported to this device only
  path: string;
  url: string;                  // base for relative URLs
  sha: string | null;
  media?: Record<string, string>; // the deck's own media (relative, or a raw link in its branch): repo path → blob sha, from the last refresh
  deck: Deck;
  flagged: Issue[];             // parseDeck's flags when read, each "Line N: …", for the Library; empty when nothing was flagged (required since Task 0b)
  fetchedAt: string;            // ISO 8601
}
// db.ts: one IndexedDB database; each version's stores are created under `if (oldVersion < N)`: version 1 (Phase 1), then version 2 below it (Phase 2, Task 8)
export const DB_NAME: string;                                         // 'flashcards'
export const DB_VERSION: number;                                      // 2 (Phase 1's was 1); an older tab that holds version 1 open and never gives way is 'blocked': the app still draws, with the "close other tabs" notice
export function openDb(): Promise<IDBPDatabase<FlashcardsDB>>;        // opened once and shared; a refused open is reported as 'failed', and the next call tries again; after 'blocking' every call rejects with SupersededError and reports 'blocking' again
export class SupersededError extends Error {}                          // a newer version in another tab has the database: reload this tab
export function putDeck(d: LoadedDeck): Promise<void>;
export function getDeck(id: string): Promise<LoadedDeck | undefined>;
export function listDecks(): Promise<LoadedDeck[]>;
export function listDeckIds(prefix?: string): Promise<string[]>;          // built (Task 8a): every deck id, or those starting with prefix, by key range; reads no deck (start council reliability 6)
export function removeDeck(id: string): Promise<void>;
// Media is keyed by where it came from, not by URL alone (council S3): `${owner}/${repo}@${branch}:${path}#${blobSha}`,
// or `local:${deckId}:${path}` for imported decks; each part is percent-encoded. The keys are built by src/github's
// mediaKey and localMediaKey (ref.ts), re-exported here for the store's callers. Only allowlisted types are stored,
// checked by content (S5): one list, MEDIA_TYPES, and sniffMediaType reads a file's type from its bytes.
export { localMediaKey, mediaKey } from '../github';
export const MEDIA_TYPES: readonly ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'];
export function sniffMediaType(bytes: Uint8Array): (typeof MEDIA_TYPES)[number] | null;
export class MediaTypeError extends Error {}            // putMedia throws it for anything off the list
export function putMedia(key: string, blob: Blob): Promise<Blob>;       // gives the file back typed by its bytes, so a first showing doesn't read it again
export function getMedia(key: string): Promise<Blob | undefined>;       // undefined: not kept
export function forgetMedia(repo: RepoRef): Promise<void>;              // deletes a repo's media, the repo in any case (src/github's isRepoMedia): the ref's branch, or every branch when it names none; reads keys only
export function pruneMedia(repo: RepoRef, keep: Set<string>): Promise<number>; // built (Task 8a): a full refresh's prune: deletes the repo's media on every branch, the repo in any case (isRepoMedia), except the keys in keep and a file kept under no SHA; reads keys only, one transaction; returns how many went
// What a refresh remembers about files that did not read as decks, by blob sha (meta store key `skipped:${owner}/${repo}@${branch}:`; no DB version bump).
export type SkippedMemos = Record<string, { sha: string; reason: string }>;
export function getSkipped(prefix: string): Promise<SkippedMemos>;       // prefix: "owner/repo@branch:"
export function saveSkipped(prefix: string, memos: SkippedMemos): Promise<void>;
export function forgetSkipped(ref: Pick<RepoRef, 'owner' | 'repo'>): Promise<void>;  // every branch of the repo, its keys (`skipped:` and repoPrefix) read in any case
// The repos record (meta 'repos') is SavedRepo[]. Built (Task 8a): a Remove's mark is kept in it (removing: true) until the entry's
// decks, media and memos are gone, so one write both takes the entry off the Library's list and marks it (start council simplicity 7).
// An element the app can't read as { owner, repo } (another version's, say) is skipped by listRepos and kept as it is by every write
// (standards M2); while the record holds one, listRemovals is empty, so a start finishes no Remove (deleting fails closed).
export interface SavedRepo extends RepoRef { removing?: true }
export function listRepos(): Promise<RepoRef[]>;                          // the Library's entries: a marked one, or one it can't read, is left out
export function saveRepos(repos: RepoRef[]): Promise<void>;               // the Library's list; marked entries, and elements it can't read, stay in the record (one transaction)
export function markRemoval(ref: RepoRef): Promise<void>;                 // Remove's first write: the entry (by entryKey) off the list and marked
export function clearRemoval(ref: RepoRef): Promise<void>;                // Remove's last write, once its decks, media and memos are gone: the mark goes
export function listRemovals(): Promise<RepoRef[]>;                       // the marked entries, without their mark: what start-up finishes; none while any element can't be read
export interface Settings { newPerDay: number; retention: number; autoplay: boolean; allowOnlineVoices: boolean | null; theme: 'system' | 'light' | 'dark'; autoSave: boolean }
export function getSettings(): Promise<Settings>;
export function saveSettings(s: Settings): Promise<void>;
export const DEFAULT_SETTINGS: Settings;
export interface PracticeChoices extends PracticeOptions { deckIds: string[] | null; reveal: 'one' | 'all'; typed: string[] }  // deckIds null: every deck
export function getPracticeChoices(): Promise<PracticeChoices | null>;  // Practice's last choices (meta store key `practice`), null before any (goal F2)
export function savePracticeChoices(choices: PracticeChoices): Promise<void>;
// A newer version in another tab ('blocking': this tab closes its connection), a blocked open, or a refused one ('failed'); council R4.
export type DbTrouble = 'blocking' | 'blocked' | 'failed';
export function onDbTrouble(listener: (trouble: DbTrouble) => void): () => void;
export function askPersistentStorage(): Promise<boolean>;  // council R22
// Built (Task 8): db.ts's version 2 adds the stores `unsaved` (UnsavedRecord { id?, deckId, event }: an auto-increment id,
// indexed by deckId) and `logs` (LogRecord { deckId, events, sha, problems, readAt, checkedAt, stale }, keyed by deckId; checkedAt and the stale
// reason, LogStale = false | 'changed' | 'unreached', since the Phase 2 end, written by refreshLogs only); the meta store gains 'mine' (a sorted
// string[] of repoKeys), and, built (Task 13, settings.ts), 'review' and 'mode'. reviews.ts reads and writes the rest. Until Phase 7 commits,
// nothing deletes an unsaved event.
export function addUnsaved(deckId: string, e: LogEvent): Promise<void>;     // each grade, before the card moves on
// While an older tab holds version 1 open and never gives way, addUnsaved waits, neither resolving nor rejecting, until that tab closes (as every store call does).
export function addUnsavedEvents(deckId: string, events: LogEvent[]): Promise<void>; // built (Task 9a's fix round, Phase 2 Q&A R19): an import's events for one deck, in one write, in the order given
export function listUnsaved(deckId: string): Promise<LogEvent[]>;           // in the order added
export type LogStale = false | 'changed' | 'unreached';               // why a cached log may not be the repo's now: none; the tree showed a newer log it didn't read; a refresh couldn't reach GitHub (or the store) to check it (R20; the Phase 2 end council's simplicity 1)
export interface CachedLog { events: LogEvent[]; sha: string | null; problems: LogNote[]; readAt: string | null; checkedAt: string | null; stale: LogStale }
export function putLog(deckId: string, events: LogEvent[], sha: string | null, problems?: LogNote[], read?: { readAt?: string | null; checkedAt?: string | null; stale?: LogStale }): Promise<void>; // refreshLogs' only: the committed log, its notes (unreadable lines, or too large; start council reliability 3); read: when it was read (now unless given; null: never), last checked (its read time unless given; Task 14's re-review, N3), and why it may not be current (none unless given; Phase 2 Q&A R20)
export function getLog(deckId: string): Promise<CachedLog | undefined>; // a record from before R20: never read; from before the Phase 2 end: checked when read, a true stale 'changed', a note with no kind 'too-large' on line 0 and 'unreadable' elsewhere
export function confirmLog(deckId: string, seen: { sha: string | null; readAt: string | null }, checkedAt: string): Promise<boolean>; // refreshLogs' check of an unchanged copy: checkedAt and no reason, in one transaction, only while the record's sha and read time are still `seen` and it isn't 'changed', so a newer read another tab or refresh kept stays (the wave 4a standards review's M1); true when it wrote
export function progressDeckIds(): Promise<string[]>;                      // every deck id with unsaved events or a cached log, both read in one transaction
export function isMine(ref: RepoRef): Promise<boolean>;                    // the Library's "This repo's progress is mine", by repoKey (any case, branch or folder); no until answered, and a record that isn't a list counts as none (S55)
export function setMine(ref: RepoRef, mine: boolean): Promise<void>;     // no also forgets the repo's cached logs (every branch and spelling, inRepo) in the same transaction (a read already under way may cache one again, which no reader counts, since each asks the answer: Task 9's re-review, N2); unsaved reviews stay (Task 9's review, standards I1)
// Built (Task 13, settings.ts): Review's own decks, kept apart from Practice's (start council goal 4), and Study's last mode (goal 9); no DB version bump
export interface ReviewChoices { leftOut: string[]; added: string[] }      // meta 'review' (since the Phase 2 end; Dan, phase 2 Q&A item 4): the decks the learner unticked, left out, and the decks Review doesn't deal unasked (the recipes while another deck is here) the learner ticked in
export function getReviewChoices(): Promise<ReviewChoices | null>;         // null before any choice, and for a record of neither shape, so Review never throws on it (fails closed; final review, standards M9); the shape kept before the Phase 2 end, { ticked, unticked }, reads as { leftOut: unticked, added: ticked }, as the learner last saw it, less this app's recipe decks in leftOut, which that shape listed unasked, so they come back once no other deck is here (the wave 4b standards review's M2)
export function saveReviewChoices(choices: ReviewChoices): Promise<void>;
export type StudyMode = 'review' | 'practice';                             // meta 'mode'
export function getStudyMode(): Promise<StudyMode | null>;                 // null before any mode was chosen
export function saveStudyMode(mode: StudyMode): Promise<void>;
// Phase 7 (moved from Phase 2): deleting what a save committed, and the public-repo answer
export function listUnsavedRecords(deckId: string): Promise<{ id: number; event: LogEvent }[]>;
export function deleteUnsaved(ids: number[]): Promise<void>;              // exactly the records a save committed, in one transaction (council R3)
export function getRepoChoice(ref: RepoRef): Promise<'commit' | 'device' | undefined>; // asked once per public repo (council G3)
export function setRepoChoice(ref: RepoRef, choice: 'commit' | 'device'): Promise<void>;
```

### `src/ui/library` (Phase 1: the Library page, refresh and bundled decks)

UI modules get a line each (kickoff council Y7); the names listed are the ones a later phase uses.

```ts
// location.ts: one id and URL for a repo deck however it was opened, so Phase 5's editor's ids match; which Library entry covers a deck
export function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }>;  // id src/github's deckId, `${owner}/${repo}@${branch}:${path}`; url its raw URL
export function covers(ref: RepoRef, loaded: Pick<LoadedDeck, 'repo' | 'path'>): boolean;  // the same repo in any case (sameRepo), its branch (any, when the entry names none), inside its folder
// LibraryPage.tsx keys each entry by src/github's entryKey (the repo in any case), so one repo typed twice is one entry; refreshes.ts runs one refresh per entryKey.
// Add refuses a repo the Library holds under another spelling (sameRepo), naming that entry: ids, media keys and memos keep the repo as written,
// and covers, forgetRepo, forgetSkipped and forgetMedia read them in any case, so a repo spelled two ways in a Phase 1 list is cleared by its last Remove
// refresh.ts: a repo's deck files into the store, only those whose SHA changed, never media (council G8); a file's own failure (gone, not a file, too large, won't decode or won't read as a deck) is skipped with its reason
// (a review log saved under another name, "words.reviews (1).tsv" or "words.reviews-2.tsv", with a readable event: that it is one, and the name to give it, words.reviews.tsv beside it; the Phase 2 end council's goal fit 4), while GitHub failing or refusing (5xx, 401, 403, 429), the network or the hourly limit stops it once; Remove stops it (signal) and forgets the entry's decks and media
// Refresh, Remove and finishing a Remove decide from deck ids (listDeckIds, inRepo), never listDecks (Task 8a; start council reliability 6): Remove and finishing a Remove load no deck;
// a refresh loads a stored deck when its file comes up, one at a time, and a full refresh that wrote or deleted a deck then loads each of the repo's stored decks, every branch and folder, one at a time, for the media they name (pruneRepo)
export function refreshRepo(ref: RepoRef, signal?: AbortSignal, opts?: RefreshOptions): Promise<RefreshReport>;  // RefreshReport: the skipped files (no decks: they are in the store) and why, how many were read, whether the hourly limit or a partial list stopped it, and large
export interface RefreshOptions { all?: boolean }   // built (Task 8a): all reads a large repo whole (the Library's "Read them all")
export const LARGE_REPO_BYTES: number;              // built (Task 8a): 10_000_000. A whole repo (no folder) whose refresh would newly read more than this many bytes of deck files reads none: RefreshReport.large = { files, bytes }, and the Library suggests a folder (reliability 7). Only files it would read count: not a deck stored already (by any entry), a file over MAX_DECK_BYTES, or one remembered at its SHA as no deck (standards I1). Bytes only, not a file count (start council simplicity 5)
// built (Task 8a): a full refresh (not truncated, not limited, not stopped) that wrote or deleted a deck then prunes the repo's media no stored deck of the repo names, on any branch (pruneRepo reads each of those decks, one at a time; pruneMedia deletes; reliability 6); a file kept under no SHA stays. A renamed default branch's old decks stay until the entry is removed (the spec's Later, S68)
export function placesOf(ref: RepoRef): Promise<Pick<LoadedDeck, 'id' | 'repo' | 'path'>[]>;  // built (Task 8a): the stored decks an entry covers, from their ids alone; the repo in the entry's spelling, with the deck's branch
export function forgetRepo(ref: RepoRef, remaining?: RepoRef[]): Promise<void>;  // the entry's decks (placesOf) no remaining entry covers; its repo's media and memos unless a remaining entry names the repo
export function finishRemovals(): Promise<number>;  // built (Task 8a): each Remove the app closed during (a mark in the repos record): forgetRepo(mark, listRepos()), then clearRemoval; run as the app starts, before the decks are listed. Removal-based: a repo deck no mark names stays (S43)
// builtin.ts: this repo's decks/ folder, bundled into the app's JavaScript at build, parsed once in memory and never stored
// refreshes.ts: each entry's refresh under way, and what the last one said, kept outside the page: a refresh goes on while another page is open, starts no second one beside it (but never joins one being stopped), and Remove (stopRefresh) aborts it and waits
// LibraryPage.tsx: #/library: add a repo, this app's decks/, Paste a deck (its file name held to isLocalName, refused with a sentence otherwise: the Phase 2 end council's security F1), On this device, then each repo entry with its decks, flags and skipped files
export function LibraryPage(): JSX.Element;
// messages.ts: GitHub's errors as sentences
export function errorMessage(error: unknown): string;
// LibraryPage.tsx's Remove (built, Task 8a): markRemoval, stopRefresh and wait, listRepos, forgetRepo, clearRemoval ("Removing a repo", above)
// LibraryPage.tsx's refresh report (built, Task 8a): a large repo's says how many files and MB, with "Read them all" (refreshRepo with { all: true })
// LibraryPage.tsx's "This repo's progress is mine" (built, Task 9): a checkbox on each repo entry, unticked until the learner ticks it, kept per repo by repoKey (isMine, setMine);
// ticking it reads this entry's review logs at once (refreshLogs(placesOf(entry))), and every refresh of the entry reads them after its decks, unless Remove stopped it; best effort, so a store refusing there (placesOf, isMine) fails neither the refresh nor its report, nor a tick (standards M1).
// Once setMine settles, kept or refused, the box shows the answer read back from the store (isMine), never the click: a change refused stays as it was, with
// "That change wasn't kept" under the box and the storage-failed notice (Task 9's review, standards I2, spec I1). Then the decks are reloaded (reloadDecks), and again after
// a tick's log read, so each deck's progress line (DeckProgress) reads the answer again: unticked, no line still names the file to commit in place (Task 14's review, standards I2).
// A tick kept on a repo GitHub reports as a fork (forkOf) shows "This repo is a fork of owner/repo; its review logs may be that owner's." under the box after a tick, until the page is left: a warning, never a refusal (Phase 2 Q&A R18)
// Built (Task 14): each deck's progress (DeckProgress) in DeckList, so this app's decks and those on this device show theirs too; OrphanedProgress after the repo entries;
// and Remove asks first (window.confirm) when the entry's decks hold reviews kept on this device only (progressOf's kept), which then stay, under "Progress for decks no longer here"
```

### `src/study` (Phase 1 practice and typing; Phase 2 review)

```ts
export interface StudyItem { deckId: string; cardIndex: number; key: string; prompt: string; reveal: string[] }  // cardIndex: the card's index in its deck; a flagged deck can repeat a key
export type StartSide = { kind: 'random' } | { kind: 'first' } | { kind: 'side'; side: string };
export interface PracticeOptions { start: StartSide; hidden: string[]; order: 'shuffle' | 'deck' }
export function buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[];
export function requeueAgain(queue: StudyItem[], index: number): StudyItem[];   // re-inserts at index + 4
export function decksMissingSide(decks: LoadedDeck[], side: string): LoadedDeck[]; // ticked decks with no side of this name
export function pinyinFromNumbers(input: string): string;                       // "cha2" → "chá"
export type Suggestion = 'again' | 'hard' | 'good';
export type Grade = 'again' | 'hard' | 'good' | 'easy';                         // in src/study/types.ts; Phase 2 uses it
export function typeable(value: string): boolean;                              // one short text line: Markdown or Hanzi
export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string };
// Phase 2, built (Task 12): review.ts, Review's queue and what it leaves out. "Today" is the device's local day; the log's times are UTC.
export function buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings, states?: Map<string, Map<string, ScheduleState>>): StudyItem[];  // states: each deck's schedules the caller replayed from the same logs, so a queue build replays each deck at most once (useReview passes them; final review, standards M1); every direction due before the next local midnight, soonest first; then new directions up to s.newPerDay less those first reviewed today, dealt in turn across the decks (start council goal 5; each deck's every first direction in deck order, then its second ones); then a card's directions kept apart, three other cards between them where the queue has them (goal 12). A flagged deck loses only its clashing cards and directions; any other problem leaves it out
export function reviewable(ticked: LoadedDeck[], all: DeckPlace[]): { decks: LoadedDeck[]; notes: string[] };  // the ticked decks Review studies, less any whose log would be one file with another deck's on the device (logCollisions, council R7) or with a problem left once the clashes are out; one sentence per deck, group of cards, or group of directions sharing a start that it leaves out, and why (an empty key named by its card's number)
export function clashingKeys(deck: Deck): Set<string>;          // keys empty or held by more than one card: every card holding one is left out of Review (council G1)
export function clashingDirections(deck: Deck): Set<string>;    // directionIds two or more directions share (S57): each of those directions is left out of Review
export function reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent;  // the direction in full (formatDirection); typed answers as "Side: answer; …", blank ones dropped
export function afterGrade(queue: StudyItem[], index: number, prev: ScheduleState | undefined, e: ReviewEvent, retention: number): { state: ScheduleState; queue: StudyItem[] };  // the new schedule (applyReview); an item due again before the next local midnight comes back three cards later (requeueAgain)
export function startOfDay(now: Date): Date;      // local midnight at the start of now's day
export function startOfNextDay(now: Date): Date;  // the next local midnight, a calendar day on: 23 or 25 hours on a day the clocks change
// Built (Task 13), in review.ts: Review's own decks (start council goal 4); since the Phase 2 end, Dan's phase 2 Q&A item 4
export function reviewDeckIds(decks: DeckPlace[], choices: ReviewChoices | null): string[];  // the decks dealt unasked (every deck from a repo or a paste; this app's recipe decks, APP_REPO, only when no other deck is on the device, history or not) and those added, less those left out: a deck added later joins on its own
export function reviewChoicesFor(ids: string[], present: DeckPlace[]): ReviewChoices;  // what to keep when Review's ticks change: each deck dealt unasked that isn't ticked, left out; each other deck ticked, added; nothing of the rest
```

### `src/ui` (Phase 1: shell, Settings, About, Study, Library, Guide; Phase 2: Review, built in Task 13; Review's settings, each deck's progress, export and import, storage use and the download helper, built in Task 14)

UI modules get a line each (kickoff council Y7); the names listed are the ones a later phase uses.

```ts
// start.tsx: start-up, from main.tsx: watches for storage trouble before anything opens the database, draws the app at once with the bundled decks, asks the browser to keep the storage, and registers the service worker
// router.ts: hash routes, #/path?query, defaulting to /study
export function parseRoute(hash: string): Route;  export function useRoute(): Route;  export function href(path: string): string;  export function navigate(path: string): void;
// App.tsx: the shell: the header, the notice banner, and the route's page inside an error boundary and <Suspense>
export function Header(): JSX.Element;   // Header.tsx: the app name and the page nav
// notices.ts, appUpdate.ts: banners that offer a reload: a newer database in another tab, storage refused, a new app version; nothing reloads by itself
// AppData.tsx: the decks (bundled at once, the device's once the store answers) and the settings every page shares; before its first
// listDecks it runs finishRemovals (Task 8a), and lists the decks either way, a failed finish keeping its marks for the next start
export function AppDataProvider(props: { children: ReactNode }): JSX.Element;
export function useAppData(): { decks: LoadedDeck[]; settings: Settings; ready: boolean; reloadDecks(): Promise<void>; setSettings(s: Settings): Promise<void> };
// pages.tsx: one entry per page
export const PAGES: { path: string; label: string; nav: boolean; Component: ComponentType }[];
export function SettingsPage(): JSX.Element;   // settings/SettingsPage.tsx: #/settings, each change saved at once; built (Task 14): Review's "New cards a day" (whole numbers 0 to 999) and "Target retention" (70 to 99, a percent), the storage sentence when navigator.storage.estimate answers, and "Progress on this device": Export progress (exportAllProgress, flashcards-progress-<date>.tsv) and Import progress (importAllProgress, no file over MAX_PROGRESS_FILE_BYTES read, by its size); no "Save progress automatically" before Phase 7
export function AboutPage(): JSX.Element;      // about/AboutPage.tsx: #/about, what leaves the device and what stays
export function GuidePage(): JSX.Element;      // guide/: #/guide, how decks work, Review (a link to #/study?mode=review) and the decks it deals (Dan, phase 2 Q&A item 4), and until Phase 7 both ways to keep progress (Dan, item 6): Settings' progress file moved between devices and imported there, and a deck's Export committed by hand under exactly its log's name, with the repo ticked mine; that writing to GitHub needs the token Phase 7 brings; four recipes each with Study this, and the photo prompt with a copy button
// study/: Practice at #/study?mode=practice (#/study?deck=<id> opens Practice with only that deck); its last choices kept on the device (goal F2); usePractice.ts holds a session in memory
// Built (Task 13): Review at #/study?mode=review, beside Practice, with the "Study mode" navigation (links Review and Practice, each keeping the rest of the address).
// #/study with no mode opens the mode used last (meta 'mode', start council goal 9), Practice before any; an address naming a deck opens Practice and keeps no mode.
// Review's decks are its own (ReviewChoices; reviewDeckIds); how much each tap shows and the typed sides are Practice's. Nothing is committed: progress stays on the device until it is exported (Task 14)
export function reasonOf(error: unknown): string;               // reason.ts, built (Task 14's fix round, standards M5): a refusal's words, the one home: an error's own message (duck-typed, so a DOMException never shows its name first), else the value as text; Review, each deck's progress, progress left behind and Settings use it
// download.ts, built (Task 14): the one download helper (council Y11); Phase 3's exports import it
export function downloadBlob(name: string, blob: Blob): void;   // a blob: URL, a temporary <a download> clicked and taken off the page, the URL revoked after 40 s, so iOS Safari's "Download?" prompt has time to read it (final review, spec F2)
// progress/words.ts, built (Task 14): what the app says about progress, the same everywhere (start council goal 1), and the one home of how it names a log's or a file's unreadable lines (N5)
export function reviews(n: number): string;                     // "1 review", "2 reviews"
export function progressWords(p: DeckProgressState): string;    // "In the repo's log." or "N reviews kept on this device; export to save them to the repo." (a repo ticked mine); "N reviews kept on this device only; export to keep a copy." (any other); never "saved" before Phase 7
export const SPREADSHEET_NOTE: string;                          // said beside every export: how a formula sign is written (start council security 13)
export function lineList(problems: Issue[]): string;            // "line 3", "lines 3, 7", past MAX_LOG_PROBLEMS "…, and more from line N" (Task 9's re-review, N5)
export function unreadableNote(name: string, problems: LogNote[]): string;  // Review's "Left out of Review" sentence for a deck's repo log (moved from useReview.ts); a log over 10 MB (its 'too-large' note) in its own words
export function repoLogNote(problems: LogNote[]): string;         // the Library's sentence for the same, never "line 0"
export function importNote(imported: string, problems: LogNote[]): string; // an import's message: what it imported, how many lines it couldn't read (its 'unreadable' notes, lineList; past 100, "more than 100"), then each other note in its own words, by kind
// progress/reads.ts, built (the final review's fix wave; standards M1): a deck's line read once per Library load and shared by every row that shows the deck (an entry and its folder's
// entry can both list it): readInfo is progressWithEvents (one read of the device) and unmatchedHistory (one pass over the history, no FSRS replay); LibraryPage provides one
// ProgressReads each time it opens, keyed by deck object, so each reload of the decks (new objects) reads afresh; outside the Library (no provider) each line reads its own
export interface Info extends DeckProgressState { unmatched: number }
export function readInfo(deck: LoadedDeck): Promise<Info>;
export type ProgressReads = WeakMap<LoadedDeck, Promise<Info>>;      // by deck object: one load's rows share it
export const ProgressReadsContext: React.Context<ProgressReads | null>;
export function sharedRead(reads: ProgressReads, deck: LoadedDeck): Promise<Info>; // the first row that asks makes the read; the deck's other rows share it
// progress/DeckProgress.tsx, built (Task 14): in each DeckList row, once the deck is read (sharedRead, or its own readInfo after an Export or Import in the row; nothing while the store fails),
// a <details> named "Progress: <deck>". With no history on this device, its summary is "No progress on this device yet." and it holds Import alone, so a second device takes the
// deck's log there (since the Phase 2 end; the end council's goal fit 3); one <details> either way, so an import that gives the deck history leaves it open. With history, its summary is progressWords,
// with the repo log's unreadable lines (repoLogNote), a shared log (logCollisions, council R7), history no longer matching (unmatchedHistory), and where the export goes:
// for a repo ticked mine, by progressOf's reason (LogStale, kept on the device by refreshLogs): "This device hasn't read the repo's latest log…"; or when it last read a copy that has
// changed since ('changed'); or when it last checked it (readTime of checkedAt) and that it couldn't reach GitHub to check it since ('unreached'); and the file to commit in place of it
// only while progressOf's current, with when it was last checked (R20; Task 14's review, standards I1, and re-review N1 and N3; the Phase 2 end council's simplicity 1), and to use exactly
// that name, since a browser may save a second download as "words.reviews (1).tsv" (the end council's goal fit 4): a reload of the decks or of the app keeps the reason until refreshLogs checks the log.
// Export progress reads a ticked repo's logs first (refreshLogs, best effort), passes its unchecked answer to exportLog, and, for that deck object, says on the
// line that the log wasn't checked, so a store that can't keep the mark still warns; the commit sentence needs progressOf's current too (the wave 4a standards review's I1 and M4);
// downloads <deck>.reviews.tsv and shows exportLog's warning (never read, changed since, or "Couldn't reach GitHub to check <log> (last checked <time>)…") or LogFormatError's
// sentence; Import progress reads no file over MAX_FILE_BYTES, by its size (R19)
export function DeckProgress(props: { deck: LoadedDeck }): JSX.Element | null;
export function progressFileName(deckPath: string): string;    // its log's name: "words.reviews.tsv"
// progress/OrphanedProgress.tsx, built (Task 14): the Library's "Progress for decks no longer here" (orphanedProgress), each id with its review count and "Export progress for <id>" (council R8);
// read once the device's decks are (AppData's ready), so no deck counts as gone before they are, nor has its history read for nothing (final review, standards M1);
// at MAX_LEFT_BEHIND entries it says at most that many are listed, and that Settings' Export progress saves every deck's (the Phase 2 end council's security F1)
export function OrphanedProgress(): JSX.Element | null;
export function StudyPage(): JSX.Element;      // StudyPage.tsx
export type StudyChoices = Omit<PracticeChoices, 'deckIds'> & { deckIds: string[] };   // PracticeSettings.tsx: the kept choices with the ticked decks named
export function PracticeSettings(props: { mode?: 'practice' | 'review'; decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }): JSX.Element;  // in Review, the start side, sides in play and order are hidden
export interface GradeButton { grade: Grade; label: string }   // CardView.tsx, with PRACTICE_GRADES (Again, Got it) and REVIEW_GRADES (Again, Hard, Good, Easy; keys 1 to 4)
export const REVIEW_GRADES: GradeButton[];
export function CardView(props: CardViewProps): JSX.Element;   // { item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, onOnlineVoices?(allow), again, grades, onReveal(all), onGrade(grade, typed?) }; built (Task 13): it binds the keys, for both modes (Space or Enter shows the next side; 1, 2, … grade in its buttons' order, with the typed answers), in a layout effect so a key pressed as a card shows is never lost
// SessionShell.tsx, built (Task 13): Practice's and Review's one frame (start council goal 10): the progress line ("Card N · M left") and meter, the card, autoplay waiting for the first tap or key, the done panel; Review adds what it leaves out above, a grade's refusal (an alert), and its Progress region below
export function SessionShell(props: SessionShellProps): JSX.Element;  // { decks, choices, item, index, length, revealed, tally, again, grades, autoplay, allowOnlineVoices, onOnlineVoices?, onReveal, onGrade(grade, typed, shown), above?, problem?, status?, done, below? }
export interface ShownCard { index: number; item: StudyItem }        // the card a grade was given for, as drawn: Review drops a grade for a card it has moved past (Task 13's review, standards I1)
// useReview.ts, built (Task 13): a Review session, no token. The queue comes from the device at once (loadReviewLogs, each deck replayed once and its states handed to buildReview; goal 6;
// final review, standards M1); then refreshLogs runs in the background and, only when it reports a deck changed or logRewrites moved since the first build, the queue is rebuilt only while nothing is graded (with a grade kept, the
// rebuild isn't made at all), and shown only if it changed (goal 2; the Phase 2 end council's reliability 1: a start that finds nothing new replays each deck once). Each grade is kept with addUnsaved at the time it counted (ScheduleState.lastReview) before the card moves on, then only the graded deck's progress is
// read again (progressOf) and the other decks' counts kept (standards M1);
// refused, the card stays and the reason shows (council R5); a store held by an older tab waits. The busy flag is let go in a finally (reliability 8). askPersistentStorage as it starts (R22).
// A grade whose shown card is no longer the current one (a key read after the last grade was kept, before the next card drew) is dropped, never given to the next card;
// a key pressed while the card's grade is still being kept is let go, and said ("Still keeping your grade on this device…", ReviewState.waiting) until it is kept or refused
// The device's logs are read once as Review opens (Task 13's review, standards M4): StudyPage's Review reads them beside its kept choices (its decks come from
// reviewDeckIds, which reads no log, since the Phase 2 end) and offers that read, once, through takeLogs, to its first session's queue; a later session (new ticks, a restart) reads its own, with the grades kept since. The read is kept with logRewrites as it began, and
// offered only while that count hasn't moved; the session keeps the count as its first build reads, and after its refreshLogs rebuilds when that refresh changed a deck
// or the count moved, so a change another writer (a Library refresh, an Export, an earlier session's refresh) made meanwhile isn't missed (the wave 4b standards review's I1)
export function useReview(decks: LoadedDeck[], settings: Settings, takeLogs?: () => Map<string, LogEvent[]> | null): { review: ReviewState; kept: KeptState; item: StudyItem | undefined; grade(g: Grade, typed?: Record<string, string>, shown?: ShownCard): void; reveal(all: boolean): void };
export interface ReviewState { loading: boolean; queue: StudyItem[]; index: number; revealed: number; graded: number; problem: string | null; waiting: boolean; failed: string | null }  // graded: this session's; problem: why the last grade wasn't kept (the card stays); waiting: a key pressed while it was being kept; failed: the device's progress couldn't be read. Phase 7's Task 10 reads loading, queue, index and graded
export interface KeptState { kept: number; mine: boolean; others: boolean; inRepo: boolean; unreadable: string[] }  // from progressOf: reviews kept on this device only; whether some are a repo ticked mine's (export saves them to the repo) or others' (export keeps a copy); none kept and the history in the repo's log; a sentence per deck whose repo log has lines the app can't read (reliability 3), a log over 10 MB in its own words, past 100 lines "and more from line N"
// ReviewSession.tsx, built (Task 13): the screen: "Left out of Review" (reviewable's notes, and the unreadable lines), the session in SessionShell with REVIEW_GRADES, "Review done" or "Nothing to review today",
// and the Progress region: "N reviews kept on this device." with what Export does, "In the repo's log.", or "Nothing from these decks is kept on this device yet.", never "saved" (start council goal 1), and the counts are Review's decks', never the device's. Phase 7 adds Save and auto save there
export function ReviewSession(props: { decks: LoadedDeck[]; all: DeckPlace[]; choices: Pick<StudyChoices, 'reveal' | 'typed'>; settings: Settings; takeLogs?(): Map<string, LogEvent[]> | null; onOnlineVoices?(allow: boolean): void }): JSX.Element;
```

### `src/progress` (Phase 2: the log's layout, reading, writing and merging built in `log.ts`, Task 6; replay through FSRS built in `replay.ts`, Task 7; whose log counts built in `mine.ts`, Task 9; export and import built in `transfer.ts`, Task 9a; Phase 7 commits)

```ts
// types.ts and log.ts, built (Task 6): the layout is docs/deck-format.md's "Review logs".
export type LogEvent =
  | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
  | { time: string; key: string; event: 'rename'; newKey: string }
  | { time: string; key: '';    event: 'rename-side'; from: string; to: string };
export type ReviewEvent = Extract<LogEvent, { event: 'review' }>;
// Since the Phase 2 end (the end council's simplicity 3): every note about a log or an import carries its kind, so no reader tells them apart by line 0 or by its words.
export type NoteKind = 'unreadable' | 'too-large' | 'deck-too-large' | 'not-a-deck-id' | 'too-many-decks' | 'other-decks' | 'nothing-for-deck' | 'not-a-progress-file';
export interface LogNote { kind: NoteKind; line: number; message: string } // line 0 when it isn't at a line, as src/format's Issue; the import messages show every kind but 'unreadable' as given
// A direction's history is tied to (card key, prompt side, first revealed side): later reveals may change freely
// (council G9, revising builder-check B2). Replay keeps an old→new alias after a rename (council R9), until a
// rename gives the old name to another card; an old side name's, until a rename-side onto it (start council reliability 5).
// A rename from an old name moves no history: the old name then means the rename's new name (docs/deck-format.md).
export function logPath(deckPath: string): string;                     // "a/b.txt" → "a/b.reviews.tsv"
export function readLog(text: string): { events: LogEvent[]; problems: LogNote[] }; // one scan: the readable lines (times as toISOString()), and each line it can't read, an 'unreadable' note, 1-based; a BOM dropped, CRLF and CR read as LF; a time that doesn't exist named, never moved; the first 100 problems named, then one issue counting the rest, each quoting at most 40 characters of a field (Task 9's review, standards I3)
export const MAX_LOG_PROBLEMS = 100;                                   // the most unreadable lines named one by one: problemTally's cap, and where LogFormatError's sentence and src/ui/progress/words.ts' lineList stop naming lines (the barrel exports it for words.ts; Tasks 13 and 14)
// The next four are log.ts's only, for transfer.ts: the barrel (src/progress/index.ts) doesn't export them.
export function readLogLine(line: string): LogEvent | string;          // one line: its event, or why it can't be read; readLog and the progress file's import read each line with it (Task 9a)
export function problemTally(): { add(problem: LogNote): void; issues(): LogNote[] }; // the cap's one home: problems added in line order, the first MAX_LOG_PROBLEMS named, then one 'unreadable' note at the first line not named counting the rest; readLog keeps one per log, the progress file's import one for the whole file (Task 9's re-review, N5)
export function escapeField(value: string): string;                    // a field as writeLog writes it (escapes, and the backslash before a formula sign); a progress file's #deck id is written with it (Task 9a's review, standards I5)
export function unescapeField(value: string): string;                  // a field as read back: the formula backslash dropped at its start only, then the escapes undone
export function parseLog(text: string): LogEvent[];                    // readLog's events
export function logProblems(text: string): LogNote[];                  // readLog's problems
export function eventLine(e: LogEvent): string;                        // one event's line, no line break: the identity mergeLogs and import dedupe by
export function writeLog(events: LogEvent[]): string;                  // in the order given, a line break after each; \t, \n, \r and \ escaped; a field whose first character other than white space is =, +, -, @ or " gets a backslash; readers drop it at a field's start only (start council security 13)
export function mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[];   // union, exact duplicates dropped, by time, then line text: either device's merge is the same file
// replay.ts, built (Task 7): each direction's schedule through ts-fsrs 6.0.0 (FSRS-7, no fuzz).
// Scheduler: the type of ts-fsrs's scheduler as defineScheduler({ model: FSRS7Model, chrono: dateChrono }), with
// DefaultScheduler's seven middlewares, creates it: DefaultScheduler's preset, built synchronously so replay() stays
// synchronous. replay.ts exports it, and the barrel doesn't: a caller of schedulerFor names it as ReturnType<typeof schedulerFor>.
export type FsrsCard = ReturnType<Scheduler['newCard']>;               // dueAt, lastReviewAt, state, stability, difficulty, reps, lapses, …
export interface ScheduleState { cardKey: string; direction: string; due: Date; card: FsrsCard; firstReview: string; lastReview: string } // direction: its directionId; times as ISO strings; lastReview: the time the last review counted at
export function schedulerFor(retention: number): Scheduler;           // the scheduler for a target retention (0.9 = 90%), made again only when the retention changes: one is kept; a test holds it to DefaultScheduler(): its config, model and every hook, card for card
export function applyReview(prev: ScheduleState | undefined, key: string, direction: string, grade: Grade, time: string, retention: number): ScheduleState; // one graded review (prev undefined: the first); a time at or before prev.lastReview, from a clock set back, counts as 1 ms after it, so it never throws; Review logs the review at the returned lastReview, so a reload replays it where the session graded it
export function stateKey(cardKey: string, direction: string): string;  // replay()'s key: `${cardKey}␟${direction}` (U+241F)
export function directionId(d: Direction): string;                     // prompt and first revealed side: "English>Hanzi"
export function directionIdOf(logged: string): string;                 // the same, as the log writes it: "Hanzi>English,Pinyin" → "Hanzi>English"
export function replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>; // keyed by stateKey; events dated after now wait; a rename onto a name with history merges the two, never overwrites
export function unmatchedHistory(deck: Deck, events: LogEvent[]): number; // the Library's "history no longer matches" count: cards whose key, or a direction's prompt or first revealed side, changed outside the editor; from the histories alone, never an FSRS replay (final review, standards M1)
export function keysWithHistory(events: LogEvent[]): Set<string>;      // the keys with history, every rename applied, and the old keys a rename still sends to another: Phase 5's editor refuses a rename or a new card onto one
// mine.ts, built (Task 9): whose log counts, without a token. Until Phase 7 it is the learner's answer: a repo they
// ticked "This repo's progress is mine" in the Library (isMine, by repoKey), never this app's own, never a deck on this
// device only; no until ticked (S55; the Phase 2 Q&A's ruling, decided without Dan). Phase 7 confirms the answer with
// the signed-in owner's write access (canCommitLog), and never gives or replaces it.
export type DeckPlace = Pick<LoadedDeck, 'id' | 'repo' | 'path'>;     // where a deck is: every function below takes one
export function logIsMine(deck: DeckPlace): Promise<boolean>;          // the repo is ticked mine and isn't APP_REPO; reads the device only
export function logRewrites(): number;                                 // since the Phase 2 end (the wave 4b standards review's I1): how many deck copies any refreshLogs on this page has changed (events or notes); a reader keeps it beside its read to know a later change came from another writer; other tabs aren't counted
export function refreshLogs(decks: DeckPlace[]): Promise<{ unchecked: string[]; changed: string[] }>;  // unchecked: the ids of the decks it couldn't check: a repo whose tree it couldn't list (offline, a 403 or 429 limit, a 404, a 5xx), or whose cache the store refused partway; every id given when the store refused the "mine" answers (Task 14's review, standards I1). changed (since the Phase 2 end; its council's reliability 1): the ids of the decks whose cached events or notes it rewrote, what Review replays and names; a stale mark or a check time alone isn't a change. Best effort, no token (listTree, readText): the committed logs of decks whose log is mine, one tree per repo and branch, a log read only when its sha changed; cached with its unreadable lines named (reliability 3); a log a full tree doesn't list is cached as read with nothing in it, so never read can be told from no log (R20); a log over 10 MB by the tree's size is never read: the copy read before stays, with a 'too-large' note (Phase 2 Q&A R17). The one writer of the record's reason (LogStale; the Phase 2 end council's simplicity 1): a copy the tree shows unchanged, or a log read now, has none and is checked now, an unchanged copy keeping its read time (Task 14's re-review, N3), and its check time written only once it moves by an hour or more, or is ahead of the clock (CHECK_WRITE_GAP_MS; Phase 2 Q&A R32; wave 4b's probe: rewriting a year-long record costs 6 ms a deck, 23 ms at a phone's speed), by confirmLog, only over the copy it read (the wave 4a standards review's M1); 'changed' while the tree shows a newer log it didn't read (over 10 MB, or the read failed, a 404 included), until a read; once a read fails otherwise (offline, refused, out of requests), the repo's later changed logs aren't read but marked 'changed', and the loop's other rules still settle the rest: an unchanged log is checked, one a full tree no longer lists is cached as read with nothing in it (Task 9a's re-review, P12 and P13; Task 14's review, standards M1 and M2); 'unreached' for each deck it couldn't check that has a copy, best effort, never over 'changed', so the Library and the Export say so after any reload until a check succeeds (R20; the final fix-wave re-review's N1 after an app reload); unchecked names every such deck whether or not its mark was written, so an Export warns from the answer, not the record alone (the wave 4a standards review's I1); never rejects, the store refusing included: it then reads nothing, marks nothing, and names every deck as not checked (Task 9's review, standards M1)
// The learner's events for a deck, one rule for every reader, from the device only (works offline): while its repo
// is ticked mine, the cached committed log merged with its unsaved events; otherwise its unsaved events alone, so a
// log cached while the repo was ticked never counts once it isn't (and unticking forgets it, setMine). Since the
// Phase 2 end (the end council's simplicity 2), the rule is decided once: every reader below makes one read of the
// device (readCounted: the "mine" answer, the cache only when it can count, the unsaved events), and one pure function
// (counted) says which committed log counts; eventsOf and progressFrom, both pure, derive the events and the progress
// from it. None of these is exported.
export function loadReviewLogs(decks: DeckPlace[]): Promise<Map<string, LogEvent[]>>;  // Review and reminders
export function loadReviewLog(deckId: string): Promise<LogEvent[]>;    // the same rule for a deck id, its deck on the device or not, the repo read from the id (deckRepoOf): export, progress left behind
export interface DeckProgressState { mine: boolean; inRepo: number; kept: number; problems: LogNote[]; readAt: string | null; checkedAt: string | null; stale: LogStale; current: boolean } // inRepo: reviews in the cached log (0 unless mine); kept: unsaved reviews not already in it; problems: the cached log's notes, unreadable lines or too large (none unless mine); readAt: when it was read (null: never, or not mine); checkedAt: when a refresh last found it the repo's (N3); stale: the record's reason (false unless mine); current: read, and no reason, so the deck's export is the file to commit in its place (R20; false unless mine)
export function progressOf(deck: DeckPlace): Promise<DeckProgressState>;
export function progressWithEvents(deck: DeckPlace): Promise<{ progress: DeckProgressState; events: LogEvent[] }>; // progressOf and the learner's events (loadReviewLogs' rule) from one read of the device: the Library's line (final review, standards M1)
export function logCollisions(decks: DeckPlace[]): Map<string, string[]>;      // by deck id, the paths of the other decks whose log is the same file (fileKey: repo and path in any case), so ch3.txt and ch3.md collide; this app's decks and local ones never (council R7)
export function orphanedProgress(decks: DeckPlace[]): Promise<{ deckId: string; reviews: number }[]>; // progress left behind: for deck ids the device holds progress for (progressDeckIds) and not given, the reviews kept on this device only (progressOf's kept); a committed log isn't counted, and a deck with none kept isn't listed (council R8; Task 9's review, standards I1); the first MAX_LEFT_BEHIND by id, no deck read past the last of them (the Phase 2 end council's security F1)
export const MAX_LEFT_BEHIND = 1_000;                                  // the most entries orphanedProgress gives
// transfer.ts, built (Task 9a): export and import by hand, no token (S25). The progress file holds every deck's log,
// each after a `#deck<TAB><deck id>` line, the id written and read as a field is (escapeField, unescapeField), and read
// only when isDeckId takes it (docs/deck-format.md, "A progress file"; Task 9a's review, standards I5).
// Writes go through writeLog and escapeField, so a field or id starting with a formula sign carries its backslash (security 13).
// Import only adds: an event the deck already has (by eventLine, against loadReviewLog) is skipped, and nothing is replaced or deleted.
// Each deck is read once and written once (addUnsavedEvents), however many sections name it; none of a deck's events is kept
// when they would make its log over 10 MB (R17's limit), and no progress file over 50 MB is read (Phase 2 Q&A R19).
export interface LogExport { text: string; readAt: string | null; warning: string | null } // readAt: progressOf's; warning: for a repo ticked mine whose log isn't current (never read; 'changed', with when it was read; 'unreached', "Couldn't reach GitHub to check <log> (last checked <time>)…"), why the file isn't yet the one to commit in its place (R20)
export function readTime(iso: string): string;                         // when a log was read, in the device's date and time ("Nov 30, 2026, 12:00 PM"): exportLog's warning and the Library's line (Task 14's review, standards I1)
export function exportLog(deckId: string, check?: { unchecked?: boolean }): Promise<LogExport>; // check.unchecked: the caller's refresh named the deck as not checked, so it warns as 'unreached' even when the store couldn't keep that mark (the wave 4a standards review's I1); loadReviewLog as a .reviews.tsv, in time order and each line once (mergeLogs; standards M2); refused with LogFormatError while progressOf names problems (a repo ticked mine whose cached log has lines it can't read, or is over 10 MB), so a copy cached for a repo not ticked refuses nothing (reliability 3; Task 9's re-review, N5)
export function importProgress(deck: DeckPlace, text: string): Promise<{ added: number; problems: LogNote[] }>; // readLog, then the events the deck lacks kept in one write; a log over 10 MB isn't read (R17, R19); given a progress file (a #deck line), only this deck's sections, by deckKey, the other decks' named as Settings' to import (standards I2)
export function exportAllProgress(): Promise<string>;                  // every id in progressDeckIds with events (loadReviewLog), in id order, each log in time order and each line once (standards M2): a backup, not a file to commit, so a deck whose log has unreadable lines gives its readable ones
export function importAllProgress(text: string): Promise<{ added: number; decks: number; problems: LogNote[] }>; // one pass, one problemTally for the whole file, each problem by its line in the file (a line before the first #deck line too, and a #deck line naming no deck id, its section skipped and said so at its line); a BOM dropped, CRLF and CR read as LF; a file with no #deck line is refused, naming a deck's own log; each id lands on the deck this device has by deckKey (a stored deck's id, else the id its progress is kept under), else the file's first spelling (standards I4); each deck's sections gathered, then merged once; at most MAX_NEW_DECKS decks the device has neither a deck nor progress for, the sections of any more skipped as they are read (the Phase 2 end council's security F1); after the tally's issues, a 'too-many-decks' note at the first skipped one's #deck line, then each deck its events would take over 10 MB, named at its first #deck line; a file over 50 MB not read (R19); decks: the distinct decks it keeps
export const MAX_NEW_DECKS = 1_000;                                    // the most decks one import of a progress file adds that the device doesn't have (the Phase 2 end council's security F1)
export class LogFormatError extends Error { problems: LogNote[] }        // (path, problems): an export refused over lines the app can't read, naming the first 100 and where the rest start, or a log over 10 MB (its 'too-large' note) in its own sentence; Phase 7's saving reuses it
export const MAX_PROGRESS_FILE_BYTES = 50_000_000;                     // the most a progress file holds that the app reads (R19); exported for Settings' Import, which checks a file's size before reading it (Task 14)
// isImportNote went at the Phase 2 end (the end council's simplicity 3): an import's notes carry their kind (LogNote), 'too-large' for a file over its limit, 'deck-too-large' at a deck's
// #deck line, 'too-many-decks' for the decks past MAX_NEW_DECKS, 'other-decks' and 'nothing-for-deck' for another deck's sections left for Settings, 'not-a-progress-file', 'not-a-deck-id' (its section skipped, said at its line; Task 14's
// review, spec I3); the import messages show each as given, and count only the 'unreadable' ones as lines
// Phase 7 (moved from Phase 2): one read-merge-commit-retry path for every write that touches logs (council Y9),
// which Phase 7's save of the editor's decks uses too; saving, and auto save
export function commitWithLogs(plan: unknown, opts?: unknown): Promise<unknown>; // exact types in Phase 7's plan, Task 8
export function saveProgress(deck: DeckPlace): Promise<'saved' | 'nothing' | 'local-only' | 'ask'>; // 'ask': a public repo with no choice yet
```

### `src/convert` (Phase 3 and 4)

```ts
// Phase 3
export function readSpreadsheet(file: File): Promise<ParseResult>;      // .csv, .tsv, .xlsx, plain header-row sheets
export function writeCsv(deck: Deck, separator: ',' | '\t'): string;    // starts with U+FEFF
export function writeXlsx(deck: Deck): Promise<Blob>;                   // sheet 1 cards, sheet 2 "settings"
export function readAnkiText(text: string, fileName: string): ParseResult;
export function writeAnkiText(deck: Deck): string;
// Phase 4
export interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string }
export function readApkg(bytes: Uint8Array): Promise<ImportedDeck[]>;
export function writeApkg(decks: { deck: Deck; media: Map<string, Uint8Array> }[]): Promise<Uint8Array>;
export function htmlToMarkdown(html: string): string;
export function markdownToHtml(md: string): string;
export function ankiGuid(deckName: string, key: string): string;        // stable across exports
```

### Shared by several phases, defined in Phase 2

`ScheduleState` (built, Task 7, in `src/progress/replay.ts`) is `{ cardKey, direction, due, card, firstReview, lastReview }`, where `direction` is a direction's id (`directionId`). `src/ui/download.ts` exports `downloadBlob(name: string, blob: Blob)`, used by Phases 2, 3 and 5. The exact signatures of Phase 2's names are in Phase 2's plan; `commitWithLogs` and the rest of saving to GitHub are in Phase 7's plan (`docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`), moved there with the token work (phase 2 Q&A item 3).
