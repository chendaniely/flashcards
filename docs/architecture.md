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
    UI["src/ui: React screens<br/>Practice, Library, Settings, Guide (Phase 1), Review (Phase 2)<br/>Import / Export, Editor (Phases 3–5), sign-in (Phase 7)"]
    FMT["src/format: read and write decks,<br/>what kind a value is (Phase 1)"]
    REN["src/render: Markdown, KaTeX, code,<br/>SMILES, Hanzi grid, speech (Phase 1)"]
    STU["src/study: practice, typed answers (Phase 1),<br/>Review's FSRS queue (Phase 2)"]
    PRO["src/progress: the review log, replay,<br/>whose log counts, export, import (Phase 2),<br/>committing it (Phase 7)"]
    CON["src/convert: table ⇄ blocks, CSV, TSV, xlsx,<br/>Anki text (Phase 3); .apkg (Phase 4)"]
    GH["src/github: the only network code<br/>public reads, ids and paths (Phases 1–2),<br/>the token and commits (Phase 7)"]
    ST[("src/store: IndexedDB<br/>decks, media, settings (Phase 1),<br/>reviews kept here, cached logs (Phase 2)")]
    SW["service worker: offline shell (Phase 1)<br/>app files, and images once shown,<br/>never an API response"]
  end

  PAGES["GitHub Pages<br/>chendaniely.github.io/flashcards<br/>(Phase 1: CI deploys main)"]
  API["api.github.com<br/>deck repos: decks, media,<br/>*.reviews.tsv logs"]
  MEDIA["any https host<br/>images and audio by URL"]
  FILES["the learner's files: a deck's log,<br/>the progress file (Phase 2), decks in and out (Phase 3),<br/>committed by hand until Phase 7"]

  PAGES -- "app files" --> SW
  MEDIA -- "images, once shown" --> SW
  SW -- "a new version waits for Reload" --> UI
  UI --> FMT & REN & STU
  REN --> FMT
  STU --> FMT
  UI -- "Import, Export, the paste's file name" --> CON
  CON -- "reads and writes decks" --> FMT
  STU -- "Review's queue: replay, applyReview" --> PRO
  UI -- "refresh, export and import logs" --> PRO
  PRO -- "logs of repos marked mine" --> GH
  PRO -- "mine answers, logs, unsaved reviews" --> ST
  UI --> ST
  UI --> GH
  APPJS["decks/ folder, bundled into<br/>the app's JavaScript at build"] -- "parsed in memory, never stored" --> UI
  GH -- "list and read, no token" --> API
  GH -. "commit, sign-in (Phase 7):<br/>the token goes only here" .-> API
  UI -- "export and import progress" --> FILES
  UI -- "decks out: Export, Download for your repo (Phase 3)" --> FILES
  FILES -- "Import: a deck file, .xlsx or Anki text" --> UI
  REN -- "img: a full https address" --> SW
  REN -- "audio, online only" --> MEDIA
  REN -- "a deck's own media, first show" --> GH
  REN -- "keeps and reads media" --> ST
  ST -- "media keys, names only" --> GH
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
  Note over L,G: Built in Phases 1 and 2, except the Phase 7 branch at the end, committing, which is planned.
  L->>G: listTree(repo): the whole branch, one request
  G-->>L: files, sizes and shas (truncated: nothing is deleted)
  Note over L,G: A whole repo with over 10 MB of deck files still to read reads none until the learner picks a folder or "Read them all".
  L->>G: readText(path), only for deck files whose sha changed
  G-->>L: deck text, sha (the hourly limit stops here, and what was read is kept)
  L->>S: putDeck(deck, media shas), and a file that isn't a deck is remembered by sha (saveSkipped)
  L->>S: after a full refresh that wrote or deleted a deck: pruneMedia(repo, the keys its decks name)
  Note over L,S: Media isn't fetched at refresh: SideValue reads it through src/github on its first show and keeps it with putMedia.
  opt the repo is ticked "This repo's progress is mine" (when ticked, and after each refresh of it)
    L->>P: refreshLogs(placesOf(entry)), and a repo not ticked, or this app's own, is never read
    P->>G: listTree per repo and branch, then readText(the .reviews.tsv) only for a changed sha, no token
    P->>S: putLog(deck, events, sha, notes, times): a log over 10 MB isn't read, and why a copy may be stale is kept
  end
  R->>P: loadReviewLogs(every deck on the device): cached logs of repos marked mine, merged with unsaved events
  R->>P: buildReview: replay(log + unsaved) once a deck, the due directions, then new ones in turn across the decks
  R->>P: refreshLogs(Review's decks) in the background, the queue rebuilt only if a deck changed and nothing is graded
  R->>S: addUnsaved(review event) before the card moves on, and if refused, the card stays and Review says why
  Note over R,P: The Progress region counts the reviews kept on this device (progressOf), or says they are in the repo's log.
  alt Phase 2: no token
    L->>P: Export: a deck's log (cached + unsaved) with a warning while it isn't current, or every deck's from Settings
    L->>P: Import: a deck's log (10 MB at most) or a progress file (50 MB at most), the events it lacks added in one write
    Note over L,P: The learner commits a deck's log by hand beside the deck, and the next refresh reads it back.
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

Built, Phase 2. Remove and the start-up that finishes it decide from deck ids alone: no deck is
loaded to remove it.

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
  Note over L,S: The app closed after markRemoval leaves the mark in the saved list.
  A->>R: finishRemovals(), before the first listDecks
  R->>S: listRemovals and listRepos, then for each mark forgetRepo(mark, listed) as above, then clearRemoval
  Note over A,S: A repo deck no mark names stays (S43), and a record holding an entry the app can't read finishes nothing.
```

## Module interfaces

A map of the code that later plans build on: each line is a name, its type and at most one clause,
in 160 characters or fewer, and every export of a built module's barrel has a line. The code's own
comments, the spec and `docs/deck-format.md` hold the rest; `src/architecture.test.ts` keeps the
page so. A phase may add to a module; it changes an existing signature only with a forward rewrite
of every later plan that uses it (AGENTS.md, *Each task's loop*, step 4).

### `src/format` (Phases 1 to 3)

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
  flag?: true;            // flags the deck instead of refusing it (an empty or repeated key, two directions with one start)
}
export type ParseResult =
  | { ok: true; deck: Deck; warnings: Issue[]; flagged: Issue[] }   // flagged: still read, and studied in Practice
  | { ok: false; errors: Issue[] };
export interface SourceLines { cards: number[]; settings: Partial<Record<SettingName, number>> }  // each card's first line, each setting's
export type ReadResult =                                                 // readDeck's: the deck before validateDeck, with its source lines
  | { ok: true; deck: Deck; warnings: Issue[]; lines: SourceLines }
  | { ok: false; errors: Issue[] };

export function parseDeck(text: string, fileName: string, limits?: ReadLimits): ParseResult; // checkRead(readDeck(text, fileName, limits))
export function readDeck(text: string, fileName: string, limits?: ReadLimits): ReadResult;   // either format, by extension, without the checks
// types.ts: ReadLimits { maxSides?: number; maxNameChars?: number }, Import's caps: a reader given one refuses past them before it builds any card
// work.ts: readWork.cards, the cards the readers built, for tests that count work (never time)
export function checkRead(read: ReadResult): ParseResult;               // validateDeck's issues on their lines ("Line N: …"); flags kept, the rest refuse
export function formatOf(fileName: string): DeckFormat | null;          // the format an extension means; null when it can't hold a deck
export function nameFromFile(fileName: string): string;                 // the deck name a file that names none gets: its base name
export function writeDeck(deck: Deck, format?: DeckFormat): string;   // stable: write(read(write(d))) === write(d)
// what differs once written and read back under fileName (the file's name); [] when the same: every save calls it
export function readsBack(deck: Deck, format?: DeckFormat, fileName?: string): Issue[];
// readsBack's comparison: the first difference, or []; the .xlsx and Anki writers reuse it
export function differences(deck: Deck, back: Deck): Issue[];
export function separatorFromHeader(value: string): string | null;      // the separator a #separator value names ("Pipe" → "|"); null when it names none
export function count(n: number, noun: string, nouns?: string): string; // "1 card", "3 cards": the one plural helper
export function newTableLayout(fileName: string): TableLayout;          // tabs for .tsv, commas for .csv, else pipes; header lines on
export function formatDirection(direction: Direction): string;         // "Hanzi>English,Pinyin"
export function validateDeck(deck: Deck): Issue[];                     // empty or duplicate keys; unknown sides; two directions with one start
export function studySides(deck: { settings }): string[];              // settings.sides without the tags side
export function cardKey(deck: Deck, card: Card): string;               // the key sides' values joined with " · "
export function clip(text: string): string;                            // a deck's text as an issue quotes it: 40 characters, never mid-character
export function longName(names: { what: string; name?: string }[], max?: number): Issue | null;  // Import's name cap: the first name past max
// One table reader: spreadsheets and Anki text build decks from cells through these.
export function readRows(text: string, separator: string): { cells: string[][]; lines: number[] };
export function deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string, limits?: ReadLimits): ReadResult;
export function isHeaderLine(line: string): boolean;                   // a `#name:value` line the table format reads as a setting
// writeDeck escapes, with a leading backslash, a blocks value line that would read as a side name and colon, or as `---`
// values.ts: what kind a value is, and where its URLs point; pure, so code without a DOM uses it
export type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown';
export function classifyValue(value: string): ValueKind;
export function valueBody(value: string): string;                      // the value without its kind's prefix
export function mediaRefs(value: string): string[];                    // the image and sound URLs a value names
export function resolveUrl(url: string, deckUrl: string): string;      // resolved, then only https: (or the app's own origin for its decks); else ''
```

### `src/render` (Phase 1)

```ts
export function renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string;
// renderMarkdown: marked and highlight.js, cleaned by DOMPurify (its allowlist in markdown.ts), URLs resolved, then KaTeX (trust: false)
// renderMarkdown never throws: a side too long, too deep or that fails to draw comes back as its text, with a note
export type SpeakResult = 'spoken' | 'no-voice' | 'unsupported';
export function speak(text: string, lang: string, allowOnline: boolean): SpeakResult;  // on-device voices only unless allowOnline; never Cantonese for Mandarin
export interface DeckMediaRef { key: string; path: string }                // the media key and path of one of a deck's own files
export function getDeckMedia(deck: LoadedDeck, ref: string): Promise<Blob | undefined>;  // a kept file, from a link as the side writes it
export function localDeckUrl(deckId: string, path: string): string;        // the URL a device-only deck's relative links resolve against
export interface SideValueProps {
  value: string; deck: LoadedDeck; autoplay?: boolean;
  allowOnlineVoices?: boolean | null;     // null until the learner answers the first Play's question
  onOnlineVoices?(allow: boolean): void;  // keeps that answer; absent, Play doesn't ask
}
export function SideValue(props: SideValueProps): JSX.Element;            // any value by its kind, inside an ErrorBoundary: one that throws shows as text
export class ErrorBoundary extends Component<{ children; fallback; resetKey: string }> {}  // a part that throws doesn't blank the app: one a value, one a page
```

### `src/github` (Phases 1 and 2; Phase 7 the token and commits)

```ts
export interface RepoRef { owner: string; repo: string; branch?: string; folder?: string }
export interface RepoFile { path: string; sha: string; size: number }  // size is Infinity when the tree does not say
export class RateLimitError extends Error { resetAt: Date }              // its message gives resetAt in local time
export class NotFoundError extends Error {}
export class StatusError extends Error { status: number }             // any other refusal: its status and path, never a header or body
export class RequestTimeoutError extends Error {}                      // nothing from GitHub for REQUEST_TIMEOUT_MS
export class FileTooLargeError extends Error { bytes: number }         // over MAX_FILE_BYTES
export const API_ORIGIN: string;                                       // https://api.github.com: the only origin
export const REQUEST_TIMEOUT_MS: number;                               // 30_000, an idle deadline: for the headers, then between parts of the body
export const MAX_FILE_BYTES: number;                                   // 10_000_000
export const APP_REPO: RepoRef;                                        // chendaniely/flashcards, decks/
// request() refuses, before sending, a path with another host, a // start, a backslash, a . or .. segment, or a control character or space
// request() sends no cookies and no referrer, and never takes the browser's cached answer without asking GitHub (cache: 'no-cache')
export function request(path: string, init?: RequestInit): Promise<Response>;   // 404: NotFoundError; a rate-limit 403 or 429: RateLimitError; else StatusError
export function requestJson<T>(path: string, init?: RequestInit): Promise<T>;   // a body that isn't JSON: a fixed sentence, never a quote
export function defaultBranch(ref: RepoRef): Promise<string>;          // GitHub's answer for the repo, asked once per repo per session
export function forkOf(ref: RepoRef): Promise<Pick<RepoRef, 'owner' | 'repo'> | null>;  // the repo a fork was made from; null when it isn't a fork
export function listTree(ref: RepoRef): Promise<{ files: RepoFile[]; truncated: boolean }>;  // one request; truncated: GitHub's list is partial
export function listFiles(ref: RepoRef): Promise<RepoFile[]>;          // listTree's files, dropping truncated: never decide a deletion from it
export function readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }>;
export function readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }>;  // blobs API over 1 MB; none over MAX_FILE_BYTES
// raw.ts: names only, never fetched
export function rawUrl(ref: RepoRef & { branch: string }, path: string): string;
export function repoPathFromRawUrl(url: string, ref: RepoRef & { branch: string }): string | null;  // null outside the branch, or where decodePath refuses
// ref.ts: the one home for repo ids, deck ids, entry keys, media keys and path encoding; pure, no requests
// Ids keep owner and repo as written; repoKey, sameRepo and entryKey read them in any case, as GitHub does.
export function repoName(ref: Pick<RepoRef, 'owner' | 'repo'>): string;       // "owner/repo" as written: a label, and the head of ids
export function repoKey(ref: Pick<RepoRef, 'owner' | 'repo'>): string;        // "owner/repo" in lower case: the key for answers kept per repo
export function sameRepo(a: RepoRef, b: RepoRef): boolean;                     // one repo, in any case
export function repoApiPath(ref: Pick<RepoRef, 'owner' | 'repo'>): string;    // "/repos/owner/repo", each name percent-encoded
export function repoPrefix(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string): string;              // "owner/repo@branch:"
export function deckId(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string, path: string): string;    // "owner/repo@branch:hsk1/ch3.txt"
export function localDeckId(fileName: string): string;                         // a deck on this device only: "local:words.txt"
export function deckPathOf(id: string): string;                                // an id's path: everything after its first ":"
export function entryKey(ref: RepoRef): string;                                // a Library entry: its repo in lower case, branch and folder as typed
export function encodePath(path: string): string;                              // each segment percent-encoded, its slashes kept
export function decodePath(encoded: string): string | null;                    // ?query and #fragment cut off; null for a bad % escape or unsafe path
export function safeSegments(path: string): boolean;                           // no empty, . or .. segment, and no backslash or control character
export function safeBranch(branch: string): boolean;                           // safeSegments and no ":" (ids use it as a separator)
export function mediaKey(repo: RepoRef, path: string, sha: string | null): string;  // `owner/repo@branch:path#sha`, each part percent-encoded
export function localMediaKey(deckId: string, path: string): string;           // a file beside a device-only deck: `local:<deck id>:<path>`, path encoded
export function mediaPrefixes(repo: RepoRef): string[];                        // a repo's media key ranges: its branch, or every branch when it names none
export function isRepoMedia(key: string, repo: RepoRef): boolean;              // a media key in mediaPrefixes' ranges, the repo in any case
export function inRepo(id: string, ref: Pick<RepoRef, 'owner' | 'repo'>): { branch: string; path: string } | null;  // null: "local:…" or another repo
export function deckRepoOf(id: string): { owner: string; repo: string; branch: string } | null;  // a repo deck id's repo and branch; null for "local:…"
export function deckKey(id: string): string;                                   // a deck's identity: the repo in any case, the branch and path as written
export function isDeckId(id: string): boolean;                                  // an id this app could have made: a progress file's #deck lines use it
export const MAX_LOCAL_NAME = 1_000;                                            // the most characters a local deck's name holds
export function isLocalName(name: string): boolean;                             // localDeckId's rule: a safe path, no control character or direction mark
export function fileKey(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string, path: string): string;  // `repoKey@branch:path`, the path in lower case
// Phase 7: the token, private repos and commits
export class AuthRequiredError extends Error {}
export class ConflictError extends Error { path?: string }             // path of the file that conflicted
export class HostRefusedError extends Error {}
export function signIn(login: string, token: string): Promise<{ login: string; classic: boolean }>;  // checks GET /user; kept in memory by owner
// signIn's classic: GitHub's answer carried X-OAuth-Scopes, so the token is a classic one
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

### `src/store` (Phases 1 to 3; Phase 7 deletes what it commits)

```ts
export interface LoadedDeck {
  id: string;                   // `${owner}/${repo}@${branch}:${path}`, or `local:${name}`
  repo: RepoRef | null;         // null for a deck imported to this device only
  path: string;
  url: string;                  // base for relative URLs
  sha: string | null;
  media?: Record<string, string>; // the deck's own media: repo path → blob sha, from the last refresh
  deck: Deck;
  flagged: Issue[];             // parseDeck's flags when read, each "Line N: …"; empty when none
  fetchedAt: string;            // ISO 8601
}
// db.ts: one IndexedDB database; each version's stores are created under `if (oldVersion < N)`
export const DB_NAME: string;                                         // 'flashcards'
export const DB_VERSION: number;                                      // 2 (Phase 1's was 1)
export function openDb(): Promise<IDBPDatabase<FlashcardsDB>>;        // opened once and shared; after a refused open, the next call tries again
export function resetDb(): Promise<void>;                             // closes and deletes the database: for tests, so each starts empty
export class SupersededError extends Error {}                          // a newer version in another tab has the database: reload this tab
export type DbTrouble = 'blocking' | 'blocked' | 'failed';           // a newer tab took it; an older tab won't give way; the open was refused
export function onDbTrouble(listener: (trouble: DbTrouble) => void): () => void;
export function askPersistentStorage(): Promise<boolean>;
export function putDeck(d: LoadedDeck): Promise<void>;
export function getDeck(id: string): Promise<LoadedDeck | undefined>;
export function listDecks(): Promise<LoadedDeck[]>;
export function listDeckIds(prefix?: string): Promise<string[]>;          // every deck id, or those starting with prefix; reads no deck
export interface ImportedMedia { key: string; type: MediaType; bytes: Uint8Array }  // a file an import brings, typed by its bytes
export type MediaType = (typeof MEDIA_TYPES)[number];                                // one of MEDIA_TYPES
export function putImport(decks: LoadedDeck[], media: ImportedMedia[], replacing?: readonly LoadedDeck[]): Promise<'kept' | 'changed'>;
// putImport: one transaction, every deck and file or none; 'changed', writing none, when an id holds other than replacing's record (or isn't absent)
export function removeDeck(id: string): Promise<void>;
// Media keys: `owner/repo@branch:path#sha`, or `local:<deck id>:<path>`, each part percent-encoded (src/github's ref.ts builds them)
export { localMediaKey, mediaKey } from '../github';
export const MEDIA_TYPES: readonly ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml',
  'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'];                // only these are kept, checked by content
export function sniffMediaType(bytes: Uint8Array): (typeof MEDIA_TYPES)[number] | null;  // a file's type from its bytes
export class MediaTypeError extends Error {}            // putMedia throws it for anything off the list
export function putMedia(key: string, blob: Blob): Promise<Blob>;       // gives the file back typed by its bytes
export function getMedia(key: string): Promise<Blob | undefined>;       // undefined: not kept
export function forgetMedia(repo: RepoRef): Promise<void>;              // a repo's media, the repo in any case: its branch, or every branch
export function pruneMedia(repo: RepoRef, keep: Set<string>): Promise<number>; // a repo's media, every branch, but keep's and those under no sha
export type SkippedMemos = Record<string, { sha: string; reason: string }>;    // files that did not read as decks, by blob sha
export function getSkipped(prefix: string): Promise<SkippedMemos>;       // prefix: "owner/repo@branch:"
export function saveSkipped(prefix: string, memos: SkippedMemos): Promise<void>;
export function forgetSkipped(ref: Pick<RepoRef, 'owner' | 'repo'>): Promise<void>;  // every branch of the repo, in any case
// meta 'repos' holds SavedRepo[]: a Remove's mark stays in it until the entry's decks, media and memos are gone
export interface SavedRepo extends RepoRef { removing?: true }
export function listRepos(): Promise<RepoRef[]>;                          // the Library's entries: a marked one, or one it can't read, left out
export function saveRepos(repos: RepoRef[]): Promise<void>;               // marked entries, and elements it can't read, stay in the record
export function markRemoval(ref: RepoRef): Promise<void>;                 // Remove's first write: the entry off the list and marked
export function clearRemoval(ref: RepoRef): Promise<void>;                // Remove's last write: the mark goes
export function listRemovals(): Promise<RepoRef[]>;                       // the marked entries; none while any element can't be read
export interface Settings {
  newPerDay: number; retention: number; autoplay: boolean;
  allowOnlineVoices: boolean | null;          // null: not asked yet
  theme: 'system' | 'light' | 'dark';
  autoSave: boolean;
}
export function getSettings(): Promise<Settings>;
export function saveSettings(s: Settings): Promise<void>;
export const DEFAULT_SETTINGS: Settings;
export interface PracticeChoices extends PracticeOptions { deckIds: string[] | null; reveal: 'one' | 'all'; typed: string[] }  // deckIds null: every deck
export function getPracticeChoices(): Promise<PracticeChoices | null>;  // Practice's last choices (meta 'practice'), null before any
export function savePracticeChoices(choices: PracticeChoices): Promise<void>;
// reviews.ts: version 2's stores `unsaved` (an auto-increment id, indexed by deckId) and `logs` (by deckId); meta 'mine', repoKeys
// Until Phase 7 commits, nothing deletes an unsaved event.
export function addUnsaved(deckId: string, e: LogEvent): Promise<void>;     // each grade, before the card moves on
export function addUnsavedEvents(deckId: string, events: LogEvent[]): Promise<void>; // an import's events for one deck, in one write
export function listUnsaved(deckId: string): Promise<LogEvent[]>;           // in the order added
export type LogStale = false | 'changed' | 'unreached';               // why a cached log may not be the repo's: a newer log unread, GitHub unreached
export interface CachedLog { events: LogEvent[]; sha: string | null; problems: LogNote[]; readAt: string | null; checkedAt: string | null; stale: LogStale }
export function putLog(deckId: string, events: LogEvent[], sha: string | null, problems?: LogNote[],
  read?: { readAt?: string | null; checkedAt?: string | null; stale?: LogStale }): Promise<void>;  // refreshLogs' only: the committed log
export function getLog(deckId: string): Promise<CachedLog | undefined>;
export function confirmLog(deckId: string, seen: { sha: string | null; readAt: string | null }, checkedAt: string): Promise<boolean>;
// confirmLog: refreshLogs' check of an unchanged copy, written only while the record is still the copy seen; true when it wrote
export function progressDeckIds(): Promise<string[]>;                      // every deck id with unsaved events or a cached log
export function isMine(ref: RepoRef): Promise<boolean>;                    // "This repo's progress is mine", by repoKey; no until answered
export function setMine(ref: RepoRef, mine: boolean): Promise<void>;     // no also forgets the repo's cached logs; unsaved reviews stay
// settings.ts: Review's own decks, kept apart from Practice's, and Study's last mode
export interface ReviewChoices { leftOut: string[]; added: string[] }      // meta 'review': decks unticked, and decks not dealt unasked ticked in
export function getReviewChoices(): Promise<ReviewChoices | null>;         // null before any choice, and for a record of neither shape
export function saveReviewChoices(choices: ReviewChoices): Promise<void>;
export type StudyMode = 'review' | 'practice';                             // meta 'mode'
export function getStudyMode(): Promise<StudyMode | null>;                 // null before any mode was chosen
export function saveStudyMode(mode: StudyMode): Promise<void>;
// Phase 7 (moved from Phase 2): deleting what a save committed, and the public-repo answer
export function listUnsavedRecords(deckId: string): Promise<{ id: number; event: LogEvent }[]>;
export function deleteUnsaved(ids: number[]): Promise<void>;              // exactly the records a save committed, in one transaction
export function getRepoChoice(ref: RepoRef): Promise<'commit' | 'device' | undefined>; // asked once per public repo
export function setRepoChoice(ref: RepoRef, choice: 'commit' | 'device'): Promise<void>;
```

### `src/ui/library` (Phases 1 to 3)

UI modules get a line each; the names listed are the ones a later phase uses.

```ts
// location.ts: one id and URL for a repo deck however it was opened, and which Library entry covers a deck
export function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }>;  // id: deckId's; url: its raw URL
export function covers(ref: RepoRef, loaded: Pick<LoadedDeck, 'repo' | 'path'>): boolean;  // the same repo in any case, its branch, inside its folder
// refresh.ts: a repo's deck files into the store, only those whose sha changed, never media; a file that fails is skipped with its reason
// Refresh, Remove and finishing a Remove decide from deck ids (listDeckIds, inRepo), never listDecks
export function refreshRepo(ref: RepoRef, signal?: AbortSignal, opts?: RefreshOptions): Promise<RefreshReport>;  // the files skipped and why, how many read
export interface RefreshOptions { all?: boolean }   // all: read a large repo whole (the Library's "Read them all")
export const WORKBOOK_SKIPPED: string;   // refresh.ts: a repo's .xlsx is listed as skipped, unread, with what to do instead
export const SPREADSHEET_SKIPPED: string;   // refresh.ts: the same for .xls, .xlsm, .ods and .numbers, which Import can't read
export const LARGE_REPO_BYTES: number;              // 10_000_000: a whole repo with more new deck bytes than this to read reads none
export function placesOf(ref: RepoRef): Promise<Pick<LoadedDeck, 'id' | 'repo' | 'path'>[]>;  // the stored decks an entry covers, from their ids
export function forgetRepo(ref: RepoRef, remaining?: RepoRef[]): Promise<void>;  // the entry's decks no remaining entry covers, its media and memos
export function finishRemovals(): Promise<number>;  // each Remove the app closed during, before the decks are listed ("Removing a repo", above)
// refreshes.ts: each entry's refresh, kept outside the page: one per entry, and Remove (stopRefresh) aborts it and waits
// builtin.ts: this repo's decks/ folder, bundled into the app's JavaScript at build, parsed once in memory and never stored
// LibraryPage.tsx: #/library: add a repo, this app's decks/, On this device, then each repo entry with its decks, flags and skipped files
// LibraryPage.tsx's Paste a deck: its file name from src/convert's fileBase, held to isLocalName, refused with a sentence otherwise
// LibraryPage.tsx's "This repo's progress is mine": a box on each repo entry (isMine, setMine); ticking it reads the logs (refreshLogs)
// LibraryPage.tsx's Remove asks first when the entry's decks hold reviews kept on this device only, which then stay
export function LibraryPage(): JSX.Element;
// messages.ts: GitHub's errors as sentences
export function errorMessage(error: unknown): string;
```

### `src/study` (Phase 1 practice and typing; Phase 2 review)

```ts
export interface StudyItem { deckId: string; cardIndex: number; key: string; prompt: string; reveal: string[] }  // cardIndex: its index in its deck
export type StartSide = { kind: 'random' } | { kind: 'first' } | { kind: 'side'; side: string };
export interface PracticeOptions { start: StartSide; hidden: string[]; order: 'shuffle' | 'deck' }
export function buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[];
export function requeueAgain(queue: StudyItem[], index: number): StudyItem[];   // re-inserts at index + 4
export function decksMissingSide(decks: LoadedDeck[], side: string): LoadedDeck[]; // ticked decks with no side of this name
export function pinyinFromNumbers(input: string): string;                       // "cha2" → "chá"
export type Suggestion = 'again' | 'hard' | 'good';
export type Grade = 'again' | 'hard' | 'good' | 'easy';
export function typeable(value: string): boolean;                              // one short text line: Markdown or Hanzi
export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string };
// review.ts: Review's queue and what it leaves out; "today" is the device's local day, and the log's times are UTC
export function buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings,
  states?: Map<string, Map<string, ScheduleState>>): StudyItem[];  // states: the caller's replay of the same logs, so each deck replays once
// buildReview: what is due before the next local midnight, soonest first, then up to s.newPerDay new directions in turn across the decks
export function reviewable(ticked: LoadedDeck[], all: DeckPlace[]): { decks: LoadedDeck[]; notes: string[] };  // Review's decks, and why any are out
export function clashingKeys(deck: Deck): Set<string>;          // keys empty or held by more than one card: those cards are left out of Review
export function clashingDirections(deck: Deck): Set<string>;    // directionIds two or more directions share: those are left out of Review
export function reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent;  // typed: "Side: answer; …"
export function afterGrade(queue: StudyItem[], index: number, prev: ScheduleState | undefined, e: ReviewEvent, retention: number):
  { state: ScheduleState; queue: StudyItem[] };  // an item due again before the next local midnight comes back three cards later
export function startOfDay(now: Date): Date;      // local midnight at the start of now's day
export function startOfNextDay(now: Date): Date;  // the next local midnight: 23 or 25 hours on a day the clocks change
export function reviewDeckIds(decks: DeckPlace[], choices: ReviewChoices | null): string[];  // the decks dealt unasked and those added, less those left out
// reviewDeckIds deals every repo or pasted deck unasked, and this app's recipe decks only while no other deck is on the device
export function reviewChoicesFor(ids: string[], present: DeckPlace[]): ReviewChoices;  // what to keep when Review's ticks change
```

### `src/ui` (Phases 1 to 3)

UI modules get a line each; the names listed are the ones a later phase uses.

```ts
// start.tsx: start-up: watches for storage trouble, draws the app at once, asks to keep the storage, registers the service worker
// router.ts: hash routes, #/path?query, defaulting to /study
export function parseRoute(hash: string): Route;
export function useRoute(): Route;
export function href(path: string): string;
export function navigate(path: string): void;
// App.tsx: the shell: the header, the notice banner, and the route's page inside an error boundary and <Suspense>
export function Header(): JSX.Element;   // Header.tsx: the app name and the page nav
// notices.ts, appUpdate.ts: banners that offer a reload (a newer database, storage refused, a new version); nothing reloads by itself
// AppData.tsx: the decks and settings every page shares; it runs finishRemovals before its first listDecks
export function AppDataProvider(props: { children: ReactNode }): JSX.Element;
export function useAppData(): { decks: LoadedDeck[]; settings: Settings; ready: boolean;
  reloadDecks(): Promise<void>; setSettings(s: Settings): Promise<void> };
// pages.tsx: one entry per page
export const PAGES: { path: string; label: string; nav: boolean; Component: ComponentType }[];
export function SettingsPage(): JSX.Element;   // #/settings: each change saved at once: Review's settings, storage use, progress out and in
export function AboutPage(): JSX.Element;      // #/about: what leaves the device and what stays
export function GuidePage(): JSX.Element;      // #/guide: how decks work, Review, both ways to keep progress until Phase 7, the recipes
export function ImportExportPage(): JSX.Element;  // #/import-export: its panels load when it opens, precached; importActions.ts keeps imports on the device
// import-export/importActions.ts (Phase 3): what Import keeps on this device, all or none, asking first; Phase 4's .apkg import uses it
export function studyHere(decks: ImportedDeck[], now: Date, replace?: readonly Replacing[]): Promise<StudyOutcome>;  // replace: the question's list
export type StudyOutcome = { kind: 'studied'; decks; warnings } | { kind: 'exists'; replacing } | { kind: 'refused'; errors } | { kind: 'failed'; message };
export interface Replacing { held: LoadedDeck; name: string; from: string; notes: string[]; numbered?: true }  // a deck Replace would write over
// import-export/exportFormats.ts: the export formats, which Phase 4 extends; Task 8a's download reuses them; a deck file past MAX_DECK_BYTES says so
export const EXPORT_OPTIONS: ExportOption[];                    // table, blocks, csv, tsv, xlsx, anki-text: build(decks) makes one file per deck
export interface ExportOption { id: string; label: string; hint?: string; build(decks: LoadedDeck[]): Promise<ExportFile[]> }
export interface ExportFile { name: string; blob: Blob; warnings?: Issue[] }  // warnings: the file's notes, shown after the download
export class ExportError extends Error { issues: Issue[] }      // why an export made no file, each issue naming its deck
export function issuesOf(error: unknown): Issue[];              // an ExportError's issues, else the error's own words
export function exportNames(decks: LoadedDeck[], extension: string): string[];  // each deck's file stem, a repeat numbered, case ignored
export function formulaWarnings(text: string, separator: ',' | '\t'): Issue[];  // cells a spreadsheet may read as formulas; never throws
export function skippedInRepo(file: { name: string; blob: Blob }): boolean;  // a deck file a refresh skips for its size (isDeckCandidate, MAX_DECK_BYTES)
// import-export/ImportPanel.tsx: Import's "Download for your repo" saves a deck file through Export's builders
// study/: Practice at #/study?mode=practice, Review at #/study?mode=review; #/study opens the mode used last; ?deck=<id> opens Practice
export function StudyPage(): JSX.Element;      // StudyPage.tsx
export function PracticeSettings(props: { mode?; decks; choices: StudyChoices; onChange(next); onRestart() }): JSX.Element;  // Review hides start and order
export function CardView(props: CardViewProps): JSX.Element;   // a card, its Play and grade buttons, and the keys: Space or Enter shows, 1, 2, … grade
export function SessionShell(props: SessionShellProps): JSX.Element;  // Practice's and Review's one frame: the progress line, the card, the done panel
// useReview.ts: a Review session, no token: each grade kept with addUnsaved before the card moves on; refused, the card stays
export function useReview(decks: LoadedDeck[], settings: Settings, takeLogs?: () => Map<string, LogEvent[]> | null):
  { review: ReviewState; kept: KeptState; item: StudyItem | undefined; grade(g: Grade, typed?, shown?): void; reveal(all: boolean): void };
export interface ReviewState {  // Phase 7 reads loading, queue, index and graded
  loading: boolean; queue: StudyItem[]; index: number; revealed: number; graded: number;
  problem: string | null; waiting: boolean; failed: string | null;  // problem: why the last grade wasn't kept; failed: progress unread
}
export function ReviewSession(props: { decks; all: DeckPlace[]; choices; settings: Settings; takeLogs?(); onOnlineVoices?(allow) }): JSX.Element;
// ReviewSession.tsx: the Review screen and its Progress region, which never says "saved"; Phase 7 adds Save and auto save there
export function reasonOf(error: unknown): string;               // reason.ts: a refusal's words: an error's own message, else the value as text
export function downloadBlob(name: string, blob: Blob): void;   // download.ts: the one download helper; Phase 3's exports import it
export function textBlob(text: string, type: string): Blob;     // download.ts: a text file as a Blob, for downloadBlob
// progress/words.ts: what the app says about progress, the same everywhere, and how it names a log's unreadable lines
export function reviews(n: number): string;                     // "1 review", "2 reviews"
export function progressWords(p: DeckProgressState): string;    // a deck's progress in words; never "saved" before Phase 7
export const SPREADSHEET_NOTE: string;                          // said beside every progress export: how a formula sign is written
export function importNote(imported: string, problems: LogNote[]): string; // an import's message: what it imported, then each note
// progress/reads.ts: a deck's progress read once per Library load and shared by every row that shows the deck
// progress/DeckProgress.tsx: each deck's progress in the Library, with Export and Import of its log (no file over MAX_FILE_BYTES read)
export function DeckProgress(props: { deck: LoadedDeck }): JSX.Element | null;
// progress/OrphanedProgress.tsx: the Library's "Progress for decks no longer here", each with its Export
export function OrphanedProgress(): JSX.Element | null;
```

### `src/progress` (Phase 2; Phase 7 commits)

```ts
// The log's layout is docs/deck-format.md's "Review logs".
export type LogEvent =
  | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
  | { time: string; key: string; event: 'rename'; newKey: string }
  | { time: string; key: '';    event: 'rename-side'; from: string; to: string };
export type ReviewEvent = Extract<LogEvent, { event: 'review' }>;
export type NoteKind = 'unreadable' | 'too-large' | 'deck-too-large' | 'not-a-deck-id' | 'too-many-decks'
  | 'other-decks' | 'nothing-for-deck' | 'not-a-progress-file';
export interface LogNote { kind: NoteKind; line: number; message: string } // line 0 when it isn't at a line; every note has its kind
// A direction's history is tied to (card key, prompt side, first revealed side): later reveals may change freely.
// Replay keeps an old→new alias after a rename until a rename gives the old name to another card; an old side's, until a rename-side onto it.
// A rename from an old name moves no history: the old name then means the rename's new name (docs/deck-format.md).
export function logPath(deckPath: string): string;                     // "a/b.txt" → "a/b.reviews.tsv"
export function readLog(text: string): { events: LogEvent[]; problems: LogNote[] }; // the readable lines, and each it can't read, 1-based
export const MAX_LOG_PROBLEMS = 100;                                   // the most unreadable lines named one by one
export function parseLog(text: string): LogEvent[];                    // readLog's events
export function logProblems(text: string): LogNote[];                  // readLog's problems
export function eventLine(e: LogEvent): string;                        // one event's line, no line break: what merges and imports dedupe by
export const FORMULA_START: RegExp;                            // a value a spreadsheet would read as a formula: writeLog escapes it, exports warn
export function writeLog(events: LogEvent[]): string;                  // in the order given, a line break after each; \t, \n, \r and \ escaped
// writeLog puts a backslash before a field whose first character other than white space is =, +, -, @ or "; readers drop it at a field's start
export function mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[];   // union, exact duplicates dropped, by time, then line text
// replay.ts: each direction's schedule through ts-fsrs 6.0.0 (FSRS-7, no fuzz); Scheduler is its type, not the barrel's
export type FsrsCard = ReturnType<Scheduler['newCard']>;               // dueAt, lastReviewAt, state, stability, difficulty, reps, lapses, …
export interface ScheduleState { cardKey: string; direction: string; due: Date; card: FsrsCard; firstReview: string; lastReview: string }
// ScheduleState.direction is a directionId; its times are ISO strings, lastReview the time the last review counted at
export function schedulerFor(retention: number): Scheduler;           // the scheduler for a target retention (0.9 = 90%); one is kept
export function applyReview(prev: ScheduleState | undefined, key: string, direction: string, grade: Grade, time: string, retention: number): ScheduleState;
// applyReview counts a time at or before prev.lastReview as 1 ms after it; Review logs the review at the returned lastReview
export function stateKey(cardKey: string, direction: string): string;  // replay()'s key: `${cardKey}␟${direction}` (U+241F)
export function directionId(d: Direction): string;                     // prompt and first revealed side: "English>Hanzi"
export function directionIdOf(logged: string): string;                 // the same, as the log writes it: "Hanzi>English,Pinyin" → "Hanzi>English"
export function replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>; // by stateKey; events after now wait
// replay: a rename onto a name with history merges the two histories, never overwrites one
export function unmatchedHistory(deck: Deck, events: LogEvent[]): number; // cards with history whose key or direction changed outside the editor
export function detachedKeys(from: Deck, to: Deck, events: LogEvent[]): Set<string>; // keys whose history matches from's cards and none of to's: Replace's
export function keysWithHistory(events: LogEvent[]): Set<string>;      // renames applied, and old keys a rename still sends on
// keysWithHistory: Phase 5's editor refuses a rename or a new card onto one of its keys
// mine.ts: whose log counts: until Phase 7, the learner's answer, a repo ticked "mine"; never APP_REPO, never a device-only deck
// Phase 7 confirms that answer with the signed-in owner's write access (canCommitLog), and never gives or replaces it
// A deck's events, from the device only: the cached committed log while its repo is ticked mine, merged with its unsaved events
export type DeckPlace = Pick<LoadedDeck, 'id' | 'repo' | 'path'>;     // where a deck is: every function below takes one
export function logIsMine(deck: DeckPlace): Promise<boolean>;          // the repo is ticked mine and isn't APP_REPO; reads the device only
export function logRewrites(): number;                                 // how many deck copies this page's refreshLogs has changed
export function refreshLogs(decks: DeckPlace[]): Promise<{ unchecked: string[]; changed: string[] }>;  // never rejects; unchecked: ids not checked
// refreshLogs: best effort, no token; reads a log only when its sha changed, never one over 10 MB, and is the one writer of LogStale
export function loadReviewLogs(decks: DeckPlace[]): Promise<Map<string, LogEvent[]>>;  // Review and reminders
export function loadReviewLog(deckId: string): Promise<LogEvent[]>;    // the same rule for a deck id, its deck on the device or not
export interface DeckProgressState {
  mine: boolean; inRepo: number; kept: number; problems: LogNote[];  // inRepo: reviews in the cached log; kept: unsaved ones not in it
  readAt: string | null; checkedAt: string | null; stale: LogStale;
  current: boolean;                                                  // read, and no reason: the deck's export is the file to commit
}
export function progressOf(deck: DeckPlace): Promise<DeckProgressState>;
export function progressWithEvents(deck: DeckPlace): Promise<{ progress: DeckProgressState; events: LogEvent[] }>; // one read of the device
export function logCollisions(decks: DeckPlace[]): Map<string, string[]>;      // by deck id, the other decks whose log is the same file (fileKey)
export function orphanedProgress(decks: DeckPlace[]): Promise<{ deckId: string; reviews: number }[]>; // reviews kept here for decks not given
export const MAX_LEFT_BEHIND = 1_000;                                  // the most entries orphanedProgress gives
// transfer.ts: export and import by hand, no token; a progress file holds each deck's log after a `#deck<TAB><deck id>` line
// The progress file's layout is docs/deck-format.md's "A progress file"; its ids are read only when isDeckId takes them.
// Import only adds: an event the deck already has (eventLine) is skipped, and nothing is replaced or deleted.
export interface LogExport { text: string; readAt: string | null; warning: string | null } // warning: why it isn't yet the file to commit
export function readTime(iso: string): string;                         // in the device's date and time: "Nov 30, 2026, 12:00 PM"
export function exportLog(deckId: string, check?: { unchecked?: boolean }): Promise<LogExport>; // a .reviews.tsv; LogFormatError over problems
export function importProgress(deck: DeckPlace, text: string): Promise<{ added: number; problems: LogNote[] }>; // a deck's log, none over 10 MB
export function exportAllProgress(): Promise<string>;                  // every deck's log in one progress file: a backup, not a file to commit
export function importAllProgress(text: string): Promise<{ added: number; decks: number; problems: LogNote[] }>; // none over 50 MB
// importAllProgress keeps none of a deck's events that would make its log over 10 MB, and adds at most MAX_NEW_DECKS new decks
export const MAX_NEW_DECKS = 1_000;                                    // the most decks one progress file adds that the device doesn't have
export class LogFormatError extends Error { problems: LogNote[] }        // an export refused over lines the app can't read; Phase 7's saving reuses it
export const MAX_PROGRESS_FILE_BYTES = 50_000_000;                     // the most a progress file holds that the app reads
// Phase 7 (moved from Phase 2): one read-merge-commit-retry path for every write that touches logs (council Y9),
// which Phase 7's save of the editor's decks uses too; saving, and auto save
export function commitWithLogs(plan: unknown, opts?: unknown): Promise<unknown>; // exact types in Phase 7's plan, Task 8
export function saveProgress(deck: DeckPlace): Promise<'saved' | 'nothing' | 'local-only' | 'ask'>; // 'ask': a public repo with no choice yet
```

### `src/convert` (Phases 3 and 4)

```ts
// Phase 3
export function writeCsv(deck: Deck, separator: ',' | '\t', fileName?: string): ConvertResult;  // text starts with U+FEFF (BOM)
export function writeXlsx(deck: Deck): Promise<{ blob: Blob; warnings: Issue[] }>;  // sheet 1 cards, sheet 2 "settings"; read back first
export function readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult>; // caps first; the library reads only XML it writes (two sheets)
// limits.ts: MAX_IMPORT_BYTES (10 MB), MAX_XLSX_BYTES (50 MB), MAX_IMPORT_ROWS (50,000), MAX_IMPORT_COLUMNS (64), MAX_IMPORT_CHARACTERS (10 M)
// limits.ts: MAX_NAME_CHARS (200), the longest deck or side name a file Import reads may give
export function convertDeck(deck: Deck, to: DeckFormat, options?: ConvertOptions): ConvertResult; // table <-> blocks; readsBack first
export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };
export interface ConvertOptions { layout?: TableLayout; fileName?: string }  // fileName: a table gets header lines if the name wouldn't give the deck's
export function readAnkiText(text: string, fileName: string): ImportResult; // one deck per Anki deck and note type
export function isAnkiText(text: string): boolean;                          // Anki's headers in Anki's shape: #separator:tab with #html:, or a … column: line
export interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }
export type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] };
export function chooseAnkiKey(fields, notes, sortField, guids): AnkiKeyChoice;  // G2; Phase 4's .apkg reader too
export function fileBase(name: string): string;                             // "HSK 1 · first words" → "hsk-1-first-words"
export function suggestedPath(deckName: string, format?: DeckFormat): string; // and distinctPaths(paths, { extension?, ignoreCase? }): -2
export function writeAnkiText(deck: Deck): { text: string; warnings: Issue[] }; // read back first; a tts setting that isn't a tag left out
export function htmlToMarkdown(html: string): string;
export function markdownToHtml(md: string): string;
export function ttsToAnki(text: string, lang: string): string | null;  // null for a lang LANGUAGE_TAG refuses
export function ttsFromAnki(field: string): { text: string; lang: string } | null;  // a whole-field speech tag, else null
export const LANGUAGE_TAG: RegExp;                                     // a BCP 47 tag, as a deck's tts names one
export const IMPORT_EXTENSIONS: string[];                    // ['.txt', '.md', '.csv', '.tsv', '.xlsx']; Phase 4 adds '.apkg'
export function readImport(file: File): Promise<ImportResult>; // the one entry point; size, lines, sides and a log's name checked before any card is built
export function decodeUtf8(bytes: ArrayBuffer, fileName: string): { ok: true; text: string } | { ok: false; errors: Issue[] };
export const BOM: string;                                    // U+FEFF, the mark CSV and TSV start with
export const SETTINGS_SHEET: string;                         // 'settings': the .xlsx's second sheet
export const ANKI_ID_SIDE: string;                           // 'Anki ID': the side chooseAnkiKey adds when no field can be the key
export function exportTarget(url: string): string | null;    // a target Anki may follow: https, or a media path (Task 4's rule); else null
// Phase 4
export function readApkg(bytes: Uint8Array): Promise<ImportedDeck[]>;
export function writeApkg(decks: { deck: Deck; media: Map<string, Uint8Array> }[]): Promise<Uint8Array>;
export function ankiGuid(deckName: string, key: string): string;        // stable across exports
```
