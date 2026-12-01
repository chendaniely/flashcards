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
    UI["src/ui: React screens<br/>(Phase 1: shell, Settings, About, Study,<br/>Library, Guide)"]
    FMT["src/format: read and write decks<br/>(Phase 1, built)"]
    REN["src/render: cleaned Markdown, KaTeX,<br/>code, SMILES, Hanzi grid, speech<br/>(Phase 1, built)"]
    STU["src/study: practice and typed answers<br/>(Phase 1, built); FSRS review (Phase 2)"]
    PRO["src/progress: review log<br/>(Phase 2)"]:::planned
    CON["src/convert: CSV, xlsx, Anki text,<br/>.apkg via sql.js WASM (Phase 3–4)"]:::planned
    GH["src/github: the only network code<br/>(Phase 1 public reads, built;<br/>Phase 2 token and commits)"]
    ST[("src/store: IndexedDB<br/>decks, media, unsaved reviews<br/>(Phase 1; unsaved reviews Phase 2)")]
    SW["service worker: offline shell<br/>(Phase 1, built)<br/>caches app files and cross-site images once shown<br/>(CacheFirst, flashcards-media, 100 entries,<br/>emptied when storage is full, no age limit);<br/>never an API response"]
  end

  PAGES["GitHub Pages<br/>chendaniely.github.io/flashcards"]:::planned
  API["api.github.com<br/>deck repos: decks, media,<br/>*.reviews.tsv logs"]
  MEDIA["any https host<br/>images and audio by URL"]

  PAGES -. "app files" .-> SW
  MEDIA -- "images, once shown" --> SW
  SW -- "new version waits; the banner's Reload applies it (app-owned)" --> UI
  UI --> FMT & REN & STU
  UI -.-> CON
  STU -.-> PRO
  UI --> ST
  UI --> GH
  APPJS["decks/ folder, bundled into<br/>the app's JavaScript at build"] -- "builtinDecks: parsed once in memory,<br/>never stored, no network" --> UI
  GH -- "list, read (Phase 1); commit<br/>(Phase 2, token only here)" --> API
  REN -- "img (a full https address)" --> SW
  REN -- "audio (online only)" --> MEDIA
  REN -- "a deck's own media, first show (readBytes),<br/>one fetch per file while it's on the way" --> GH
  REN -- "keeps and reads media" --> ST
```

## Studying and saving progress

```mermaid
sequenceDiagram
  autonumber
  participant L as Library (src/ui)
  participant G as src/github
  participant S as src/store
  participant R as Review (src/study)
  participant P as src/progress
  Note over L,G: built, Phase 1 (refreshRepo). Review and saving below are planned, Phase 2.
  L->>G: listTree(repo): the whole branch, one request
  G-->>L: files and shas (truncated: nothing is deleted)
  L->>G: readText(path), only for deck files whose sha changed
  G-->>L: deck text, sha (the hourly limit stops here: what was read is kept, and when it resets is shown)
  L->>S: putDeck(parsed deck, media shas); a file that does not read is remembered by sha (getSkipped, saveSkipped)
  Note over L,S: media is not fetched at refresh: SideValue (src/render) reads it through src/github on its first show and keeps it with putMedia
  R->>S: getDeck(id), unsaved events
  R->>P: replay(log + unsaved) → due items
  R->>S: addUnsaved(review event)
  P->>G: commit log (expected sha)
  alt the log changed on GitHub
    G-->>P: ConflictError
    P->>G: readFile(log), mergeLogs, commit again
  end
  G-->>S: saved: clear unsaved events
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
export function studySides(deck: Deck): string[];                      // settings.sides without the tags side
export function cardKey(deck: Deck, card: Card): string;               // the key sides' values joined with " · "
// One table reader (council Y1): spreadsheets and Anki text build decks from cells through these.
export function readRows(text: string, separator: string): { cells: string[][]; lines: number[] };
export function deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string): ReadResult;
// Blocks: a value line that would read as a declared side name plus colon, or as `---`, is written with a
// leading backslash and unescaped on read (council R6, Y2). writeDeck never emits text that reads back differently.
```

### `src/render` (Phase 1)

```ts
export type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown';
export function classifyValue(value: string): ValueKind;
export function resolveUrl(url: string, deckUrl: string): string;      // resolve first, then only https: (or the app's own origin for bundled decks); else ''
export function renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string; // marked + highlight.js, then DOMPurify to a DOM (no style, URLs resolved, ids prefixed), then KaTeX (trust: false, maxSize 10) into text nodes; never throws: a side over 20,000 characters (MAX_SIDE_CHARACTERS) or nested over 50 deep (MAX_SIDE_DEPTH), or one that fails to draw, comes back as its text with a note
export function drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string>; // smiles-drawer, loaded on first use; first word only; cleaned SVG that scales with its box; rejects what isn't SMILES, or is over 400 characters or 20 ring-closure digits (in a reaction: per molecule, and 60 in all)
export function speak(text: string, lang: string, allowOnline: boolean): 'spoken' | 'no-voice' | 'unsupported'; // on-device voices only unless allowOnline, and then on-device first; never a Cantonese voice for Mandarin
export function loadVoices(timeoutMs?: number): Promise<SpeechSynthesisVoice[]>; // the voice list, waiting up to 1.5 s for a browser that lists it after the page loads
export function whenVoicesReady(then: () => void): void; // at once when voices are listed, else after loadVoices: Play and autoplay speak through it, so Chrome's late list isn't "no voice"
export function onlineVoiceSpeaks(lang: string): boolean; // a voice speaks lang once online voices are allowed
// React: <SideValue value={string} deck={LoadedDeck} autoplay? allowOnlineVoices?={boolean | null} onOnlineVoices?={(allow) => void} /> draws any value by its kind; inside an ErrorBoundary, so a value that throws shows as its text.
//   A tts: side's Play, with allowOnlineVoices null and only an online voice for the language, asks once and hands the answer to onOnlineVoices (phase Q&A item 1)
// React: <ErrorBoundary resetKey fallback> keeps a part that throws while drawing from blanking the app: one per side value (SideValue), one per page (App)
```

### `src/github` (Phase 1 public reads; Phase 2 the token and commits)

```ts
export interface RepoRef { owner: string; repo: string; branch?: string; folder?: string }
export interface RepoFile { path: string; sha: string; size: number }  // size is Infinity when the tree does not say
export class RateLimitError extends Error { resetAt: Date }              // its message gives resetAt in local time
export class NotFoundError extends Error {}
export class StatusError extends Error { status: number }             // any other refusal: its status and path, never a header or body
export class RequestTimeoutError extends Error {}                      // nothing from GitHub for REQUEST_TIMEOUT_MS
export class FileTooLargeError extends Error { bytes: number }         // over MAX_FILE_BYTES
export class AuthRequiredError extends Error {}                        // Phase 2
export class ConflictError extends Error { path?: string }             // Phase 2: path of the file that conflicted
export class HostRefusedError extends Error {}                         // Phase 2

export const API_ORIGIN: string;                                       // https://api.github.com: the only origin
export const REQUEST_TIMEOUT_MS: number;                               // 30_000, an idle deadline: for the headers, then between parts of the body
export const MAX_FILE_BYTES: number;                                   // 10_000_000
export const APP_REPO: RepoRef;                                        // chendaniely/flashcards, decks/
// Every request goes through request(): it refuses, before sending, a path with another host, a // start,
// a backslash, a . or .. segment, or any control character or space; sends no cookies and no referrer;
// maps 404 to NotFoundError, a rate-limit 403/429 to RateLimitError (no requests left: at the reset time,
// or within the hour when GitHub gives none; or a retry-after), anything else to StatusError.
export function request(path: string, init?: RequestInit): Promise<Response>;
export function requestJson<T>(path: string, init?: RequestInit): Promise<T>;   // a body that isn't JSON: a fixed sentence, never a quote
export function defaultBranch(ref: RepoRef): Promise<string>;          // asked once per repo per session
export function listTree(ref: RepoRef): Promise<{ files: RepoFile[]; truncated: boolean }>;  // one trees request; a missing or non-numeric size is Infinity; truncated = GitHub's list is partial; an empty repo has no files
export function listFiles(ref: RepoRef): Promise<RepoFile[]>;          // listTree's files, dropping truncated: never decide a deletion from it
export function readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }>;
export function readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }>;  // contents API, blobs API over 1 MB; a file with no size or over MAX_FILE_BYTES is refused
// raw.ts: names only, never fetched
export function rawPrefix(ref: RepoRef & { branch: string }): string;
export function rawUrl(ref: RepoRef & { branch: string }, path: string): string;
export function repoPathFromRawUrl(url: string, ref: RepoRef & { branch: string }): string | null;  // null outside the branch, for a climbing path, or a malformed %
// Phase 2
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

### `src/store` (Phase 1; Phase 2 adds unsaved reviews)

```ts
export interface LoadedDeck {
  id: string;                   // `${owner}/${repo}@${branch}:${path}`, or `local:${name}`
  repo: RepoRef | null;         // null for a deck imported to this device only
  path: string;
  url: string;                  // base for relative URLs
  sha: string | null;
  media?: Record<string, string>; // the deck's own media (relative, or a raw link in its branch): repo path → blob sha, from the last refresh
  deck: Deck;
  flagged?: Issue[];            // parseDeck's flags when read, each "Line N: …", for the Library; absent: the Library re-checks, without lines
  fetchedAt: string;            // ISO 8601
}
// db.ts: one IndexedDB database; each version's stores are created under `if (oldVersion < N)`, so Phase 2 adds version 2 below version 1
export const DB_NAME: string;                                         // 'flashcards'
export const DB_VERSION: number;                                      // 1 (Phase 2: 2)
export function openDb(): Promise<IDBPDatabase<FlashcardsDB>>;        // opened once and shared; a refused open is reported as 'failed', and the next call tries again; after 'blocking' every call rejects with SupersededError and reports 'blocking' again
export class SupersededError extends Error {}                          // a newer version in another tab has the database: reload this tab
export function putDeck(d: LoadedDeck): Promise<void>;
export function getDeck(id: string): Promise<LoadedDeck | undefined>;
export function listDecks(): Promise<LoadedDeck[]>;
export function removeDeck(id: string): Promise<void>;
// Media is keyed by where it came from, not by URL alone (council S3): `${owner}/${repo}@${branch}:${path}#${blobSha}`,
// or `local:${deckId}:${path}` for imported decks; each part is percent-encoded. Only allowlisted types are stored,
// checked by content (S5): one list, MEDIA_TYPES, and sniffMediaType reads a file's type from its bytes.
export function mediaKey(repo: RepoRef | null, path: string, sha: string | null, deckId?: string): string;
export const MEDIA_TYPES: readonly ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'];
export function sniffMediaType(bytes: Uint8Array): (typeof MEDIA_TYPES)[number] | null;
export class MediaTypeError extends Error {}            // putMedia throws it for anything off the list
export function putMedia(key: string, blob: Blob): Promise<void>;
export function getMedia(key: string): Promise<Blob | undefined>;
export function hasMedia(key: string): Promise<boolean>;
export function forgetMedia(repo: RepoRef): Promise<void>;              // deletes a repo's media by key range: the ref's branch, or every branch when it names none
// What a refresh remembers about files that did not read as decks, by blob sha (meta store key `skipped:${owner}/${repo}@${branch}:`; no DB version bump).
export type SkippedMemos = Record<string, { sha: string; reason: string }>;
export function getSkipped(prefix: string): Promise<SkippedMemos>;       // prefix: "owner/repo@branch:"
export function saveSkipped(prefix: string, memos: SkippedMemos): Promise<void>;
export function forgetSkipped(owner: string, repo: string): Promise<void>;  // every branch of the repo
export function listRepos(): Promise<RepoRef[]>;
export function saveRepos(repos: RepoRef[]): Promise<void>;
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
// Phase 2
export function addUnsaved(deckId: string, e: LogEvent): Promise<void>;
export function listUnsaved(deckId: string): Promise<LogEvent[]>;
export function listUnsavedRecords(deckId: string): Promise<{ id: number; event: LogEvent }[]>;
export function deleteUnsaved(ids: number[]): Promise<void>;              // exactly the records a save committed, in one transaction (council R3)
export function getRepoChoice(ref: RepoRef): Promise<'commit' | 'device' | undefined>; // asked once per public repo (council G3)
export function setRepoChoice(ref: RepoRef, choice: 'commit' | 'device'): Promise<void>;
export function putLog(deckId: string, events: LogEvent[], sha: string | null): Promise<void>; // the committed log, cached for offline use
export function getLog(deckId: string): Promise<{ events: LogEvent[]; sha: string | null } | undefined>;
```

### `src/ui/library` (Phase 1: the Library page, refresh and bundled decks)

```ts
// location.ts: one id and URL for a repo deck however it was opened (Phase 5's editor uses it so its ids match)
export function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }>;  // id `${owner}/${repo}@${branch}:${path}`, url its raw URL
export function repoPrefix(ref: RepoRef, branch: string): string;        // "owner/repo@branch:"
export function inFolder(ref: RepoRef, path: string): boolean;           // inside the ref's folder, or it names none
export function covers(ref: RepoRef, deck: LoadedDeck): boolean;        // the entry's repo, its branch (any when it names none), inside its folder: the Library's decks of an entry, and what forgetRepo removes
// refresh.ts
export interface SkippedFile { path: string; reason: string; kept?: boolean }   // kept: an earlier readable copy stays on the device (council R8)
export interface RefreshReport { decks: LoadedDeck[]; skipped: SkippedFile[]; fetched: number; limited?: { resetAt: Date; unread: number }; truncated: boolean }
export const MAX_DECK_BYTES: number;                                     // 2_000_000: a larger deck, or one with no size, is skipped with the reason (S16)
export function isDeckCandidate(path: string): boolean;                  // a deck extension, not *.reviews.tsv
export function mediaShas(deck: Deck, deckUrl: string, ref: RepoRef & { branch: string }, shas: Map<string, string>): Record<string, string>; // repo path → sha, for relative and full raw links inside the deck's own repo and branch (S3)
export function refreshRepo(ref: RepoRef, signal?: AbortSignal): Promise<RefreshReport>;  // decks only, never media (G8); a deck that stops reading is kept (R8); a truncated list deletes nothing (R19); a file GitHub won't give, or whose reading throws, is skipped with the reason and read again next time, while offline, a timeout or the hourly limit stops it (R13); once signal aborts (Remove), it rejects before its next read or write
export function forgetRepo(ref: RepoRef, remaining?: RepoRef[]): Promise<void>;  // its decks, except those a remaining entry covers; its media (forgetMedia) and skipped memos, unless a remaining entry names the repo
// builtin.ts: this repo's decks/ folder, bundled into the app's JavaScript by import.meta.glob at build; kept in memory, never in the store
export function builtinDecks(): { decks: LoadedDeck[]; skipped: SkippedFile[] };   // parsed on the first call, the same objects after
export function builtinFile(path: string): string | undefined;
export function builtinId(path: string): string;
export function isBuiltin(deck: LoadedDeck): boolean;
export function withBuiltinDecks(stored: LoadedDeck[]): LoadedDeck[];  // the bundled decks plus the stored ones, by id; a stored copy of a bundled deck (an earlier build's) is ignored
// LibraryPage.tsx: #/library, in this order: an add form (Repo, Branch, Folder), this app's own decks/, "Paste a deck", "On this device", then one article per added repo
export function parseRepoInput(text: string): { owner: string; repo: string; branch?: string; folder?: string } | null;  // owner/repo, or a github.com address with /tree/<branch>/<folder>; refuses ".", "..", empty segments and backslashes anywhere (S17)
export function fencedDeck(text: string): string | null;   // the text inside the one ``` block the text holds, among sentences or not; null for none, two, an open one, or a deck that starts before it (goal F1)
export function LibraryPage(): JSX.Element;   // Add refuses this app's own repo (F4) and a typed branch or folder with ".", ".." or a backslash; Paste a deck reads an answer's one code block and says so (S63, goal F1; the box then shows the deck), stores `local:<file name>` on this device only (G6), the file named as typed, else after the deck's own name, else pasted-N, and numbered when taken, so a second paste never replaces the first (goal F8); a flag shows on its deck, in the repo lists and "On this device", with its line ("Line N: …", from LoadedDeck.flagged): "Review leaves the card out", or "leaves out the clashing directions" when it has no card (G12, S05, S57); skipped files and the refresh report live in page state, not the store; Remove stops a refresh of that entry and waits for it, then calls forgetRepo with the entries left (R5)
// messages.ts
export function errorMessage(error: unknown): string;                    // a sentence for RateLimitError (local time), NotFoundError, a network TypeError, else error.message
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
// Phase 2
export function buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings): StudyItem[];
```

### `src/ui` (Phase 1: shell, Settings, About, Study, Library, Guide)

Start-up (`src/main.tsx` calls `startApp(root)` in `start.tsx`): `watchForTrouble()` first, before anything opens the database; then `<App />` renders at once, with the bundled decks from memory (AppData merges the device's decks in when the store answers; with storage refused, or a store that answers late, the bundled decks still list and study); then `askPersistentStorage()`, not awaited, asks the browser to keep the storage (council R22, reliability 4). Alongside, `watchAppUpdates(registerSW)` registers the service worker.

```ts
// router.ts: hash routes, #/path?query
export function parseRoute(hash: string): Route;   // default /study
export function useRoute(): Route;  export function href(path: string): string;  export function navigate(path: string): void;
// notices.ts: banners that offer a reload (council R4, R18)
export type Notice = 'update-ready' | 'close-other-tabs' | 'storage-failed' | 'stale-app' | 'app-update';  // 'update-ready': a newer database in another tab; 'app-update': a new app version waiting in the service worker
export const NOTICE_TEXT: Record<Notice, string>;
export function notify(notice: Notice | null): void;  export function useNotice(): Notice | null;  export function watchForTrouble(): () => void;  // 'storage-failed' never replaces 'update-ready', 'stale-app' or 'app-update'
export function announceAppUpdate(apply: () => void): void;   // shows 'app-update'; its Reload runs `apply`
export function reloadForNotice(notice: Notice): void;        // the banner's Reload: apply a waiting app update, else reload the page
// appUpdate.ts: the service worker's updates (ruling F2): nothing reloads by itself
export function watchAppUpdates(register: typeof registerSW): void;   // a waiting version shows 'app-update'; the pressing tab reloads when the new worker takes control (at once if none is left waiting); every other tab shows 'stale-app'
// AppData.tsx: the decks and settings every page shares
export function useAppData(): { decks: LoadedDeck[]; settings: Settings; ready: boolean; reloadDecks(): Promise<void>; setSettings(s: Settings): Promise<void> };  // reloadDecks keeps the decks it has on SupersededError
// guide/: the Guide at #/guide: four recipes (each Study this, which opens #/study?deck=<id>), the CC BY 4.0 note, and the photo prompt with a copy button
export const RECIPES: { path: string; title: string; what: string }[];   // GuidePage.tsx
export function GuidePage(): JSX.Element;
export const PHOTO_PROMPT: string;   // photoPrompt.ts: the HSK recipe's #key and #directions, as a table-deck header
// study/: Practice at #/study (#/study?deck=<id> starts afresh with only that deck ticked); memory only, never the store
export interface PracticeState { queue: StudyItem[]; index: number; revealed: number; cards: number; firstTry: number; agains: number; againIds: string[] }
export function startPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): PracticeState;   // usePractice.ts
export function revealSides(state: PracticeState, all: boolean): PracticeState;
export function answerItem(state: PracticeState, grade: Grade): PracticeState;   // Again requeues three cards later; other grades move on
export function usePractice(decks: LoadedDeck[], opts: PracticeOptions, rand?: () => number): { state; item; reveal(all: boolean): void; answer(grade: Grade): void; restart(): void };
export interface GradeButton { grade: Grade; label: string }                     // CardView.tsx
export const PRACTICE_GRADES: GradeButton[];   // Again, Got it (keys 1, 2; council G15)
export const REVIEW_GRADES: GradeButton[];     // Again, Hard, Good, Easy (keys 1 to 4; Phase 2)
export function CardView(props: CardViewProps): JSX.Element;   // { item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, onOnlineVoices(allow), again, grades, onReveal(all), onGrade(grade, typed?) }
export interface StudyChoices extends PracticeOptions { deckIds: string[]; reveal: 'one' | 'all'; typed: string[] }   // PracticeSettings.tsx
export function unionSides(decks: LoadedDeck[]): string[];
export function PracticeSettings(props: { decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }): JSX.Element;
export function StudyPage(): JSX.Element;      // StudyPage.tsx; with no deck in the address, opens on the last Practice choices, a deck no longer here dropped; each change is saved (goal F2)
// pages.tsx: one entry per page
export const PAGES: { path: string; label: string; nav: boolean; Component: ComponentType }[];
```

### `src/progress` (Phase 2)

```ts
export type LogEvent =
  | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
  | { time: string; key: string; event: 'rename'; newKey: string }
  | { time: string; key: '';    event: 'rename-side'; from: string; to: string };
// A direction's history is tied to (card key, prompt side, first revealed side): later reveals may change freely
// (council G9, revising builder-check B2). Replay keeps an old→new alias after a rename (council R9).
export function logPath(deckPath: string): string;                     // "a/b.txt" → "a/b.reviews.tsv"
export function logIsMine(deck: LoadedDeck): Promise<boolean>;         // signed in, can write, and not this app's own repo
export function parseLog(text: string): LogEvent[];
export function writeLog(events: LogEvent[]): string;
export function mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[];   // union, duplicates dropped, by time
export function directionId(d: Direction): string;                     // prompt and first revealed side: "English>Hanzi"
export function replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>; // key `${cardKey}␟${directionId}`
export function saveProgress(deck: LoadedDeck): Promise<'saved' | 'nothing' | 'local-only' | 'ask'>; // 'ask': a public repo with no choice yet
// One read-merge-commit-retry path for every write that touches logs (council Y9); Phase 5's editor uses it too.
export function commitWithLogs(plan: unknown, opts?: unknown): Promise<unknown>; // exact types in Phase 2's plan, Task 10
export function logCollisions(decks: LoadedDeck[]): Map<string, string[]>;      // decks whose logs would share a path (council R7)
export function keysWithHistory(events: LogEvent[]): Set<string>;
// Each deck's events for Review and reminders, from the device only (works offline and signed out):
// the cached committed log, if one exists, merged with unsaved events; otherwise the unsaved events.
// A committed log is cached (putLog) only when fetched while logIsMine(deck) was true, so its
// presence on the device is the record that the log is the user's own.
export function loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>;
export function refreshLogs(decks: LoadedDeck[]): Promise<void>;       // best effort: fetch and cache committed logs that are mine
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

`ScheduleState` is `{ cardKey, direction, due, card, firstReview, lastReview }`, where `direction` is a direction's id (`directionId`). `src/ui/download.ts` exports `downloadBlob(name: string, blob: Blob)`, used by Phases 2, 3 and 5. The exact signatures of `commitWithLogs` and the rest are in Phase 2's plan.
