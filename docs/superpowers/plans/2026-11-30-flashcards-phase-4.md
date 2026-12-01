# flashcards Phase 4: Anki packages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `.apkg` import in both of Anki's layouts and `.apkg` export with directions, media and tags, all computed in the browser.

**Architecture:** Four layers in `src/convert/`, each with its own tests: the package (`apkg-package.ts`: zip, `meta`, zstd, the media map), the collection (`apkg-collection.ts`: Anki's SQLite through sql.js, both schema 11 and schema 18), the fields (`apkg-fields.ts`: Anki HTML ⇄ side values, card templates ⇄ directions, built on Phase 3's `htmlToMarkdown` and `markdownToHtml`), and the two entry points `readApkg` and `writeApkg`. Tests build their own packages with sql.js, fflate and a test-only WebAssembly zstd encoder; a script running Anki's own code (the `anki` Python package) checks both directions against current Anki. The Import / Export page gains `.apkg` last, after the Content Security Policy allows WebAssembly.

**Tech Stack:** TypeScript, React, Vite, Vitest, Playwright (Phase 1); `sql.js` 1.16.0 (its inline build), `fflate` 0.8.3 (sync API only), `fzstd` 0.1.1; test-only `@hpcc-js/wasm-zstd` 1.17.0 and `@types/sql.js` 1.4.11; the `anki` 26.9.4 Python package, run by `uv` in `scripts/anki_check.py`, for the checks against Anki.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Check Anki's package formats with Anki's own code, open.

***

## Global Constraints

Every task's requirements include these. Quotes are the spec's words.

- **Browser only:** "All computing in the browser (D6). Anything plain JavaScript can't do uses a WebAssembly build (`sql.js` for SQLite), never a server, in every phase including Android." The Python script and the zstd encoder are test tools; nothing the app ships calls them.
- **Import:** "From an `.apkg`: each Anki deck and note type becomes one deck file; fields become sides; card types become `directions`; HTML becomes Markdown (`\(…\)` maths becomes `$…$`); media goes into a `media/` folder beside the deck; tags are kept. A preview comes first."
- **Both layouts:** "`.apkg` in both the older layout (`collection.anki2` or `collection.anki21`, a JSON `media` map) and the newer compressed one (`collection.anki21b`, zstd, a protobuf media map)."
- **Export:** "`.apkg`: one note type with every side as a field, a card type per direction (front: the prompt side; back: the sides chosen), CSS for the Hanzi grid, the media and the tags. Each note's Anki ID is derived from the deck name and the key, so exporting again updates notes in Anki rather than duplicating them. The `.apkg` is written in the older layout, which current Anki imports."
- **Known limits (D5):** "a deck from Anki duplicates once when sent back to the same collection; cloze kept as text". Anki's review history is not imported (S50 is on the Later list).
- **No raw deck HTML:** "Values are never inserted as raw HTML: Markdown is rendered, then cleaned (D3)." Anki HTML becomes Markdown before it is stored; Markdown sent to Anki goes through `markdownToHtml`, which escapes raw HTML.
- **One network module:** "`src/github/` is the only module that makes requests." `src/convert/` makes none; `sql.js` loads from a bundled chunk, never a CDN ("every library is bundled at a pinned version, with no runtime CDN").
- **The token** lives in memory only: never in a fixture, a test, a log or an error message.
- **Keys and directions:** "Keys must be non-empty and unique within a deck, and no two directions may share a prompt side; a deck that breaks either is flagged, not studied."
- **Tier 1** covers the Content Security Policy (Task 7).
- **Pinned versions** (published on or before 2026-11-16): `sql.js` 1.16.0, `fflate` 0.8.3, `fzstd` 0.1.1, `@types/sql.js` 1.4.11 (dev), `@hpcc-js/wasm-zstd` 1.17.0 (dev), Python `anki` 26.9.4 (in the script's PEP 723 block). Phase 1 pins `marked` 18.2.1, Vite 8.3.8, Vitest 5.1.0; Phase 3 pins `turndown`.
- **fflate's sync API only** (`unzipSync`, `zipSync`): its async API starts blob workers, which the policy refuses.
- **Commands** go through `make`. `make test ARGS=<file>` runs one test file.

## Review Focus

The five inputs most likely to bite a person that the scenario rows don't name, each pinned by a test in the task that owns the code:

1. **A file that isn't the `.apkg` the app expects:** not a zip, a zip with no collection, or a package from a newer Anki (`meta` version 4). Expected: a sentence saying what's wrong and what to do, never a stack trace. Test: Task 2, `apkg-package.test.ts`, "refuses …" cases.
2. **Media names Anki allows but URLs and Markdown don't:** spaces, parentheses, CJK, and two names that clean to the same one. Expected: every file kept under a safe name, references rewritten, no file overwriting another. Test: Task 5, `apkg-read.test.ts`, "renames media …".
3. **A vocabulary deck whose first field repeats** (行 xíng and 行 háng) or is empty. Expected: the deck still imports, keyed on another unique field, or on a new `Anki ID` side, with a warning; never refused. Test: Task 5, "keys a deck whose first field repeats".
4. **Hostile HTML in someone else's Anki deck** (`<script>`, `onerror`, `javascript:` links), and raw HTML in a deck exported to Anki. Expected: imported values hold no HTML and render clean; exported fields hold the HTML escaped. Test: Task 4, `apkg-fields.test.ts`, "hostile HTML …" cases.
5. **Exporting a deck whose media isn't on the device** (a repo deck studied before its media was cached). Expected: the `.apkg` is still made, and the page lists the missing files. Test: Task 9, `apkgExport.test.ts`, its `collectMedia` case.

## Checked while planning

Facts the listings rely on, checked on 2026-11-30 against Anki's source (ankitects/anki at `7ae6c3d`) and against real exports made with Anki's own code (`anki` 26.9.4):

- **Layouts** (`rslib/src/import_export/package/meta.rs`): a `meta` file holds protobuf `PackageMetadata { version = 1 }`: 1 is `collection.anki2`, 2 `collection.anki21`, 3 `collection.anki21b`; with no `meta`, `collection.anki21` means 2, else 1. Version 3 zstd-compresses the collection, the media map and every media file; versions 1 and 2 compress none of them. Every export also holds a stub `collection.anki2` that says "please update" (`colpkg/export.rs`, `write_dummy_collection`), so the reader must follow `meta`, never the stub.
- **Media** (`package/media.rs`, `proto/anki/import_export.proto`): files are stored under their index, `"0"`, `"1"`, …; the older map is JSON `{"0": "name.jpg"}`; the newer is `MediaEntries { repeated MediaEntry entries = 1 }`, `MediaEntry { string name = 1; uint32 size = 2; bytes sha1 = 3; optional uint32 legacy_zip_filename = 255 }`, the zip name being `legacy_zip_filename` when set, else the entry's index. A real map from Anki 26.9.4 is the test vector in Task 1.
- **Schema 11** (`rslib/src/storage/schema11.sql`): tables `col`, `notes`, `cards`, `revlog`, `graves`; `col.models`, `col.decks`, `col.dconf` and `col.conf` are JSON; fields are joined by `\x1f`; tags are space-separated with a space at each end. The JSON keys Anki requires are those without `#[serde(default)]` in `notetype/schema11.rs`, `decks/schema11.rs` and `deckconfig/schema11.rs`.
- **Schema 18** (`storage/upgrades/schema14_upgrade.sql`, `schema15_upgrade.sql`): note types, fields, templates and decks move to tables; `notetypes.config` is protobuf `Notetype.Config` (`kind = 1`, 1 for cloze; `sort_field_idx = 2`; `css = 3`), `templates.config` is `Template.Config` (`q_format = 1`, `a_format = 2`); deck names use `\x1f` between levels where schema 11 uses `::`. The `col` JSON columns are empty. A real newer export holds every note type in the collection, used or not.
- **The `unicase` collation:** schema 18 declares `name text NOT NULL COLLATE unicase` on `notetypes`, `fields`, `templates`, `decks`, `deck_config` and `tags`. sql.js can't register a collation, and with it unregistered `SELECT * FROM fields` fails with "no query solution". Rewriting `sqlite_master` with `PRAGMA writable_schema` to drop the collation, then reopening, reads every table; a sql.js database can't create a `COLLATE unicase` column either, so fixtures create `COLLATE NOCASE` and rewrite it to `unicase` the same way. Checked with sql.js 1.16.0.
- **Import matching** (`apkg/import/notes.rs`): an incoming note with a known GUID updates the existing note only if both use the same note type id and the incoming `mod` is newer (`UpdateCondition::IfNewer`, the default); a note type with a changed set of fields or templates is added as a copy, and its notes are skipped as "conflicting" unless the import ticks "Merge note types". Note and card ids must not be later than tomorrow (`dbcheck.rs`, `maybe_fix_invalid_ids`). Anki recomputes `sfld` and `csum` when it adds or updates a note (`notes/mod.rs`, `prepare_for_update`).
- **A writer prototype** with the schema-11 JSON in Task 6 was imported twice by `anki` 26.9.4: 2 notes new, then 2 updated, 0 duplicated, 4 cards both times, media and tags kept. Adding a direction between the two exports made Anki skip both notes as conflicting unless "Merge note types" was ticked, which then updated them.
- **Speech in Anki** (`rslib/src/card_rendering/parser.rs`, `template_filters.rs`): `[anki:tts lang=zh_CN]你好[/anki:tts]` in a field is spoken; `[sound:name]` plays a media file.
- **The listings, run:** every listing of Tasks 1 to 6, and Tasks 8 and 9's unit tests, as printed here, type-checked under `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax` with TypeScript 6.0.3, and passed on Vitest 5.1.0 with jsdom 31.0.1 (64 tests, plus 4 on Anki's own exports and the sample writer), against Phase 3's own listings of `src/convert/html.ts`, `paths.ts` and `types.ts`, and stand-ins for the other modules they consume (Phase 1's `src/format`, `src/render/classify.ts`, `src/render/markdown.ts` and `src/store`; Phase 3's `import.ts` and `exportFormats.ts`, shaped as its plan gives them); the e2e specs type-checked against `@playwright/test` 1.65.1. `make anki-formats`' and `make anki-roundtrip`'s chains passed with `anki` 26.9.4. All of it runs again, for real, at Phase 4's start.
- **A jsdom pitfall:** in Vitest's jsdom environment `TextEncoder` (and so fflate's `strToU8`) returns a `Uint8Array` from another realm: `instanceof Uint8Array` is false, and `toEqual` fails against fflate's or sql.js's arrays with the same bytes. The tests compare bytes as text or plain arrays, and the code tests a blob with `typeof value === 'object'`.
- **Libraries:** sql.js's `dist/sql-wasm-inline.js` (965 KB) embeds the WebAssembly, runs in Vitest's jsdom and node environments and in a Vite 8.3.8 build (which warns that `node:fs` and `node:crypto` are externalized; those paths never run in a browser). In Chromium, compiling it under `script-src 'self'` fails ("Compiling or instantiating WebAssembly module violates … script-src 'self'") and works with `'wasm-unsafe-eval'` added. fzstd decompresses frames with and without a content size (Anki's streaming encoder writes none). `@hpcc-js/wasm-zstd`'s `compressChunk`/`compressEnd` writes frames without a content size, as Anki does.

## Calls this plan makes

Agent's calls, each a design choice the spec leaves open; a reviewer may question any of them.

- **Which deck a note joins:** the deck of its card with the lowest `ord`; notes with no cards and note types no note uses are left out.
- **Names and paths:** an Anki deck with one note type keeps its name (`Languages::Chinese`); with several, each deck file is named `<deck> · <note type>`. The path follows the levels: `languages/chinese.txt`, built with Phase 3's `fileBase` and `suggestedPath`; a taken path gets `-2`.
- **The key:** the note type's sort field if every note fills it differently, else the first field that does, else a new side `Anki ID` holding each note's GUID, with a warning, so a vocabulary deck with homographs still imports.
- **Tags:** a `Tags` side (`Tags 2` if a field already has that name), last, only when some note has tags.
- **Format:** blocks (`.md`) when any value holds a line break, else a table (`.txt`, tab-separated).
- **Media:** renamed to letters, digits, `.`, `_` and `-` (others become `_`), `-2` on a clash; only files a deck names go with it; a file named but missing is a warning.
- **Card types:** two that start from the same field keep the first (no two directions may share a prompt); a front showing no field is left out; both with a warning. A back showing no other field reveals every other side.
- **Export:** a note type `flashcards: <deck>` with a card type `From <prompt>` per direction (the back lists each revealed side under its name, hidden when empty); note type and Anki deck ids derived from the deck name; every note's `mod` the export time, which is what makes Anki update rather than skip; no card for an empty prompt; `tts:` as Anki's `[anki:tts lang=…]` tag when the deck has a `tts` language, `smiles:` as text, 1 to 6 Hanzi as grid cells the note type's CSS draws.
- **"Directions chosen at export"** (Goals; Q&A 9a): the deck's `directions` setting is that choice ("the choice is saved as a header line in the deck file"), so the Export page adds no picker; its hint says each direction becomes a card type.
- **sql.js's inline build**, loaded on first use as its own chunk, and `'wasm-unsafe-eval'` in the policy's `script-src` (Task 7, Tier 1).
- **Anki's own code as a test tool:** `scripts/anki_check.py` runs the `anki` package under `uv` to export check decks and to import this app's exports. It never ships, and `make check` doesn't run it (it downloads Anki's wheel); Tasks 1 and 6 and the phase end do.

***

### Task 1: Check Anki's package formats with Anki's own code

**Tier:** 2 · **Scenarios:** S33, S34 (the layouts' facts)

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, on 2026-11-30, this task's listings ran green against real exports from `anki` 26.9.4 (see *Checked while planning*).

This is the spec's open item "The newer `.apkg` layout (zstd, protobuf media map) is checked against a real export from current Anki at Phase 4's start". The export comes from Anki's own code (the `anki` package is Anki's Rust core with its Python layer), so no binary file is committed and no [Dan] step is needed.

**Files:**
- Modify: `package.json`, `package-lock.json` (the five pins)
- Create: `src/convert/protobuf.ts`, `src/convert/sqlite.ts`, `src/convert/sql-wasm-inline.d.ts`
- Create: `scripts/anki_check.py` (the `export` command)
- Modify: `Makefile` (`anki-formats`), `AGENTS.md` (*Commands*), the spec (*Open items*)
- Test: `src/convert/protobuf.test.ts`, `src/convert/apkg-real.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Makefile` (its `node_modules` target; `make test ARGS=<file>` is `npx vitest run $(ARGS)`), Vitest's jsdom environment.
- Produces:
  - `src/convert/protobuf.ts`: `interface ProtoField { field: number; wire: 0 | 1 | 2 | 5; value: bigint | Uint8Array }`, `class ProtoError extends Error`, `readProto(bytes: Uint8Array): ProtoField[]`, `protoHas(fields: ProtoField[], field: number): boolean`, `protoUint(fields, field): number`, `protoBytes(fields, field): Uint8Array`, `protoString(fields, field): string`, `protoMessages(fields, field): ProtoField[][]`.
  - `src/convert/sqlite.ts`: `loadSqlJs(): Promise<SqlJsStatic>`, `openDatabase(bytes?: Uint8Array): Promise<Database>` (types from `sql.js`).
  - `make anki-formats [DIR=<folder>]`: exports `latest.apkg` and `legacy.apkg` with Anki's own code into `DIR` (a temporary folder when unset) and runs `src/convert/apkg-real.test.ts` on them.
  - `scripts/anki_check.py export DIR`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/protobuf.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  ProtoError,
  protoBytes,
  protoHas,
  protoMessages,
  protoString,
  protoUint,
  readProto,
} from './protobuf';

const hex = (text: string): Uint8Array =>
  new Uint8Array((text.match(/../g) ?? []).map((byte) => parseInt(byte, 16)));

// The media map of a real export from Anki 26.9.4, unzstd-ed: two MediaEntry messages.
const MEDIA_MAP = hex(
  '0a240a0a6e692068616f2e6d703310081a1426d310fee93093b2f8b7857ac2a0192f30f76b69' +
    '0a250a0b706963206f6e652e706e6710091a1471dd83d49dcc003832f5799d5b6f19c04fd82677',
);

describe('readProto', () => {
  it("reads Anki's PackageMetadata { version: 3 }", () => {
    expect(protoUint(readProto(hex('0803')), 1)).toBe(3);
  });

  it("reads a real MediaEntries map: each entry's name, size and 20-byte sha1", () => {
    const entries = protoMessages(readProto(MEDIA_MAP), 1);
    expect(entries.map((e) => [protoString(e, 1), protoUint(e, 2), protoBytes(e, 3).length])).toEqual([
      ['ni hao.mp3', 8, 20],
      ['pic one.png', 9, 20],
    ]);
    expect(entries.map((e) => protoHas(e, 255))).toEqual([false, false]);
  });

  it('reads a multi-byte varint such as a 13-digit Anki id', () => {
    expect(protoUint(readProto(hex('08d9d4f1f8a234')), 1)).toBe(1796086721113);
  });

  it('reads field 255, where MediaEntry keeps legacy_zip_filename', () => {
    const fields = readProto(hex('f80f07'));
    expect(protoHas(fields, 255)).toBe(true);
    expect(protoUint(fields, 255)).toBe(7);
  });

  it('decodes strings as UTF-8, and the last occurrence of a field wins', () => {
    expect(protoString(readProto(hex('1206e4bda0e5a5bd')), 2)).toBe('你好');
    expect(protoUint(readProto(hex('08010802')), 1)).toBe(2);
  });

  it('gives proto3 defaults for absent fields', () => {
    expect(protoUint([], 1)).toBe(0);
    expect(protoString([], 1)).toBe('');
    expect(protoBytes([], 1).length).toBe(0);
    expect(protoHas([], 1)).toBe(false);
  });

  it('refuses a truncated field, a group wire type and field number 0', () => {
    expect(() => readProto(hex('0a0561'))).toThrow(ProtoError);
    expect(() => readProto(hex('0b'))).toThrow(ProtoError);
    expect(() => readProto(hex('0001'))).toThrow(ProtoError);
  });
});
```

`src/convert/apkg-real.test.ts`, skipped unless `make anki-formats` runs it:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { decompress } from 'fzstd';
import { describe, expect, it } from 'vitest';
import { protoMessages, protoString, protoUint, readProto } from './protobuf';
import { openDatabase } from './sqlite';

// `make anki-formats` exports latest.apkg and legacy.apkg with Anki's own code
// (scripts/anki_check.py) and sets APKG_REAL to their folder. Every other run skips this file.
const dir = process.env.APKG_REAL ?? '';
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

function unzip(name: string): Record<string, Uint8Array> {
  return unzipSync(new Uint8Array(readFileSync(join(dir, name))));
}

function entry(files: Record<string, Uint8Array>, name: string): Uint8Array {
  const bytes = files[name];
  if (!bytes) throw new Error(`the package holds no ${name}`);
  return bytes;
}

const isZstd = (bytes: Uint8Array): boolean => ZSTD_MAGIC.every((byte, i) => bytes[i] === byte);

describe.runIf(dir !== '')('an export from current Anki', () => {
  it('latest.apkg: meta 3, a zstd collection.anki21b of schema 18 with unicase names, a zstd protobuf media map, zstd media files', async () => {
    const files = unzip('latest.apkg');
    expect(protoUint(readProto(entry(files, 'meta')), 1)).toBe(3);
    expect(Object.keys(files).sort()).toEqual(['0', '1', 'collection.anki2', 'collection.anki21b', 'media', 'meta']);
    expect(isZstd(entry(files, 'collection.anki21b'))).toBe(true);
    expect(isZstd(entry(files, 'media'))).toBe(true);
    const entries = protoMessages(readProto(decompress(entry(files, 'media'))), 1);
    expect(entries.map((e) => protoString(e, 1)).sort()).toEqual(['ni hao.wav', 'pic one.png']);
    expect([isZstd(entry(files, '0')), isZstd(entry(files, '1'))]).toEqual([true, true]);
    const db = await openDatabase(decompress(entry(files, 'collection.anki21b')));
    expect(db.exec('SELECT ver FROM col')[0]?.values).toEqual([[18]]);
    const unicase = db.exec("SELECT name FROM sqlite_master WHERE sql LIKE '%COLLATE unicase%'")[0]?.values.flat();
    expect(unicase).toEqual(expect.arrayContaining(['notetypes', 'fields', 'templates', 'decks']));
    db.close();
  });

  it('legacy.apkg: meta 2, collection.anki21 of schema 11 with JSON note types, a JSON media map, plain media files', async () => {
    const files = unzip('legacy.apkg');
    expect(protoUint(readProto(entry(files, 'meta')), 1)).toBe(2);
    const map = JSON.parse(new TextDecoder().decode(entry(files, 'media'))) as Record<string, string>;
    expect(Object.values(map).sort()).toEqual(['ni hao.wav', 'pic one.png']);
    expect([isZstd(entry(files, '0')), isZstd(entry(files, '1'))]).toEqual([false, false]);
    const db = await openDatabase(entry(files, 'collection.anki21'));
    expect(db.exec('SELECT ver FROM col')[0]?.values).toEqual([[11]]);
    const models = JSON.parse(String(db.exec('SELECT models FROM col')[0]?.values[0]?.[0])) as Record<
      string,
      { name: string; type: number }
    >;
    expect(Object.values(models).map((m) => [m.name, m.type]).sort()).toEqual([
      ['Basic (and reversed card)', 0],
      ['Cloze', 1],
    ]);
    db.close();
  });

});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/protobuf.test.ts`. Expected: FAIL, `Failed to resolve import "./protobuf" from "src/convert/protobuf.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The pins:

```bash
npm install --save-exact sql.js@1.16.0 fflate@0.8.3 fzstd@0.1.1
npm install --save-exact --save-dev @types/sql.js@1.4.11 @hpcc-js/wasm-zstd@1.17.0
```

(If Phase 3 already pins `fflate` at another version, keep Phase 3's.) `src/convert/protobuf.ts`:

```ts
// A minimal protobuf reader for the messages inside Anki packages: `meta` (PackageMetadata) and
// the media map (MediaEntries), from proto/anki/import_export.proto, and the note type and card
// template configs of the newer collection, from proto/anki/notetypes.proto.

export interface ProtoField {
  field: number;
  wire: 0 | 1 | 2 | 5;
  value: bigint | Uint8Array; // a bigint for a varint (wire 0); bytes for wires 1, 2 and 5
}

export class ProtoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProtoError';
  }
}

export function readProto(bytes: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = [];
  let at = 0;
  const varint = (): bigint => {
    let result = 0n;
    for (let shift = 0n; shift < 70n; shift += 7n) {
      const byte = bytes[at++];
      if (byte === undefined) throw new ProtoError('A protobuf varint is cut short.');
      result |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return result;
    }
    throw new ProtoError('A protobuf varint runs longer than 10 bytes.');
  };
  const take = (length: number): Uint8Array => {
    if (at + length > bytes.length) throw new ProtoError('A protobuf field is cut short.');
    const value = bytes.subarray(at, at + length);
    at += length;
    return value;
  };
  while (at < bytes.length) {
    const key = Number(varint());
    const field = Math.floor(key / 8);
    const wire = key % 8;
    if (field === 0) throw new ProtoError('A protobuf field is numbered 0.');
    if (wire === 0) fields.push({ field, wire, value: varint() });
    else if (wire === 1) fields.push({ field, wire, value: take(8) });
    else if (wire === 2) fields.push({ field, wire, value: take(Number(varint())) });
    else if (wire === 5) fields.push({ field, wire, value: take(4) });
    else throw new ProtoError(`Protobuf wire type ${wire} is not read here.`);
  }
  return fields;
}

// proto3: a field that is absent holds its default, and the last occurrence wins.
function last(fields: ProtoField[], field: number): ProtoField | undefined {
  for (let i = fields.length - 1; i >= 0; i--) {
    const f = fields[i];
    if (f?.field === field) return f;
  }
  return undefined;
}

export function protoHas(fields: ProtoField[], field: number): boolean {
  return last(fields, field) !== undefined;
}

export function protoUint(fields: ProtoField[], field: number): number {
  const value = last(fields, field)?.value;
  return typeof value === 'bigint' ? Number(value) : 0;
}

export function protoBytes(fields: ProtoField[], field: number): Uint8Array {
  const value = last(fields, field)?.value;
  return value === undefined || typeof value === 'bigint' ? new Uint8Array(0) : value;
}

export function protoString(fields: ProtoField[], field: number): string {
  return new TextDecoder().decode(protoBytes(fields, field));
}

// Every occurrence of a repeated message field, each decoded.
export function protoMessages(fields: ProtoField[], field: number): ProtoField[][] {
  return fields.flatMap((f) =>
    f.field === field && typeof f.value !== 'bigint' ? [readProto(f.value)] : [],
  );
}
```

`src/convert/sqlite.ts`:

```ts
import type { Database, SqlJsStatic } from 'sql.js';

// sql.js's inline build embeds its WebAssembly in the JavaScript, so the same file runs in Vitest
// and in the browser with no .wasm asset to locate, and vite-plugin-pwa precaches it with the
// other chunks for offline use. The dynamic import makes it its own chunk, loaded on first use.
// Compiling it needs 'wasm-unsafe-eval' in the policy's script-src (src/csp.ts).
let loading: Promise<SqlJsStatic> | null = null;

export function loadSqlJs(): Promise<SqlJsStatic> {
  loading ??= import('sql.js/dist/sql-wasm-inline.js')
    .then((module) => module.default())
    .catch((error: unknown) => {
      loading = null; // let a later call try again
      throw error;
    });
  return loading;
}

export async function openDatabase(bytes?: Uint8Array): Promise<Database> {
  const SQL = await loadSqlJs();
  return new SQL.Database(bytes);
}
```

`src/convert/sql-wasm-inline.d.ts`:

```ts
// sql.js ships one set of types (@types/sql.js, for the package's main entry); its inline build
// exports the same initSqlJs function.
declare module 'sql.js/dist/sql-wasm-inline.js' {
  import type { InitSqlJsStatic } from 'sql.js';

  const initSqlJs: InitSqlJsStatic;
  export default initSqlJs;
}
```

`scripts/anki_check.py`:

```python
# /// script
# requires-python = ">=3.10"
# dependencies = ["anki==26.9.4"]
# ///
"""Check flashcards' .apkg code against Anki's own code: the `anki` package is Anki's Rust core.

  export DIR            make a small collection (two decks, two note types, a picture, a sound,
                        tags, a cloze) and export it as DIR/latest.apkg (the newer layout) and
                        DIR/legacy.apkg ("Support older Anki versions")

Run it through the Makefile: `make anki-formats`.
"""

import io
import math
import os
import struct
import sys
import tempfile
import wave
import zlib

from anki.collection import Collection, ExportAnkiPackageOptions


def red_square_png() -> bytes:
    """A 16 by 16 red PNG, so the picture is visible when checked by eye in Anki."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(kind + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)

    header = struct.pack(">IIBBBBB", 16, 16, 8, 2, 0, 0, 0)
    rows = b"".join(b"\x00" + b"\xc0\x39\x2b" * 16 for _ in range(16))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(rows))
        + chunk(b"IEND", b"")
    )


def tone_wav() -> bytes:
    """A 0.3 second 440 Hz tone, so the sound is audible when checked by ear in Anki."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(8000)
        out.writeframes(
            b"".join(
                struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / 8000)))
                for i in range(2400)
            )
        )
    return buffer.getvalue()


def export(out_dir: str) -> int:
    os.makedirs(out_dir, exist_ok=True)
    col = Collection(os.path.join(tempfile.mkdtemp(), "check.anki2"))
    try:
        note = col.new_note(col.models.by_name("Basic (and reversed card)"))
        note["Front"] = 'hello <img src="pic one.png">'
        note["Back"] = "你好 [sound:ni hao.wav]"
        note.tags = ["greeting", "hsk1"]
        col.add_note(note, col.decks.id("Check::Sub"))
        note = col.new_note(col.models.by_name("Cloze"))
        note["Text"] = "{{c1::Paris}} is the capital of {{c2::France}}"
        note["Back Extra"] = "geography"
        col.add_note(note, col.decks.id("Check"))
        with open(os.path.join(col.media.dir(), "pic one.png"), "wb") as f:
            f.write(red_square_png())
        with open(os.path.join(col.media.dir(), "ni hao.wav"), "wb") as f:
            f.write(tone_wav())
        for legacy, name in ((False, "latest.apkg"), (True, "legacy.apkg")):
            col.export_anki_package(
                out_path=os.path.join(out_dir, name),
                options=ExportAnkiPackageOptions(
                    with_scheduling=False,
                    with_deck_configs=False,
                    with_media=True,
                    legacy=legacy,
                ),
                limit=None,
            )
    finally:
        col.close()
    print(f"exported latest.apkg and legacy.apkg to {out_dir}")
    return 0


def main(argv: list[str]) -> int:
    if len(argv) == 2 and argv[0] == "export":
        return export(argv[1])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
```

`Makefile`: add `anki-formats` to the `.PHONY` line, and after the `leaks` target:

```make
anki-formats: node_modules ## Export a check deck in both .apkg layouts with Anki's own code (into DIR, or a temporary folder) and test this app's reader on it
	@dir="$(DIR)"; [ -n "$$dir" ] || dir=$$(mktemp -d); \
	uv run --quiet --script scripts/anki_check.py export "$$dir" && \
	APKG_REAL="$$dir" npx vitest run src/convert/apkg-real.test.ts
```

`AGENTS.md`, at the end of the *Commands* paragraph, add: "Phase 4 adds `make anki-formats`, which checks the `.apkg` reader against exports from Anki's own code (the `anki` Python package, run by `uv`)."

- [ ] **Step 4: Run the tests, then the check against Anki.** `make test ARGS=src/convert/protobuf.test.ts`: 7 passed. `make anki-formats`: Expected: `exported latest.apkg and legacy.apkg to <folder>`, then `Tests  2 passed (2)`. If Anki's output no longer matches (a test fails), this is the open item's finding: record it, and rewrite Tasks 2 to 6's listings to what Anki now writes before going on (*Forward*). Then record the result in the spec, replacing the open item's line "**The newer `.apkg` layout** (zstd, protobuf media map) is checked against a real export from current Anki at Phase 4's start." with:

```markdown
- **The newer `.apkg` layout** was checked on <date> against exports from Anki's own code (`anki`
  26.9.4) by `make anki-formats`: `meta` version 3; a zstd `collection.anki21b` at schema 18, its
  name columns `COLLATE unicase`; a zstd protobuf media map; zstd media files; and a stub
  `collection.anki2` beside them. The older layout: `meta` version 2, `collection.anki21` at schema
  11, a JSON media map. `make anki-formats` repeats the check whenever Anki changes.
```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read protobuf and check Anki's package formats with Anki's own code

Adds a protobuf reader for the messages inside Anki packages, sql.js's
inline build behind openDatabase, and scripts/anki_check.py, which exports a
small deck in both .apkg layouts with Anki's own code (the anki package,
26.9.4). make anki-formats runs it and checks what the reader will rely on:
meta 3, a zstd collection.anki21b at schema 18 with unicase name columns, a
zstd protobuf media map and zstd media files; meta 2, collection.anki21 at
schema 11 and a JSON media map for the older layout. The spec's open item
records the result.

The new test failed first with: Failed to resolve import "./protobuf" from
"src/convert/protobuf.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/protobuf.ts src/convert/protobuf.test.ts \
  src/convert/sqlite.ts src/convert/sql-wasm-inline.d.ts src/convert/apkg-real.test.ts \
  scripts/anki_check.py Makefile AGENTS.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 1`.

- [ ] **Step 7: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34 and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Tasks 2 to 6 consume `readProto`, `openDatabase` and the facts `make anki-formats` checked; if Step 4 found Anki writing something else, their listings are rewritten now and named under `Forward:`.
  - **Docs:** the spec's open item (Step 4); AGENTS.md's *Commands*.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 2: Read the package layer of an .apkg, open.` Message:

```text
docs(plan): 🤖 close Task 1: Check Anki's package formats with Anki's own code

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 1: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 2: Read the package layer of an .apkg

**Tier:** 2 · **Scenarios:** S33, S34

Listing run: at Phase 4's start (consumes code from Phases 1–3).

**Files:**
- Create: `src/convert/apkg-package.ts`
- Create: `src/convert/fixtures/apkg-builder.ts` (test-only: packages)
- Test: `src/convert/apkg-package.test.ts`

**Interfaces:**
- Consumes: Task 1's `readProto`, `protoHas`, `protoUint`, `protoString`, `protoMessages`; fflate's `unzipSync`; fzstd's `decompress`.
- Produces:
  - `src/convert/apkg-package.ts`: `type ApkgLayout = 'legacy1' | 'legacy2' | 'latest'`, `interface ApkgMedia { name: string; bytes: Uint8Array }`, `interface ApkgPackage { layout: ApkgLayout; collection: Uint8Array; media: ApkgMedia[]; warnings: string[] }`, `class ApkgError extends Error`, `openPackage(bytes: Uint8Array): ApkgPackage`.
  - `src/convert/fixtures/apkg-builder.ts` (tests only): `type FixtureLayout`, `interface FixtureMedia { name: string; bytes: Uint8Array }`, `interface PackageOptions { meta?: number | null; stub?: boolean; mediaMap?: boolean; zipNamesFrom?: number; dropFiles?: string[] }`, `type ProtoInput`, `writeProto(fields: ProtoInput[]): Uint8Array`, `zstdCompress(data: Uint8Array): Promise<Uint8Array>`, `STUB_TEXT`, `buildPackage(collection: Uint8Array, media: FixtureMedia[], layout: FixtureLayout, options?: PackageOptions): Promise<Uint8Array>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test.** The builder first, `src/convert/fixtures/apkg-builder.ts`:

```ts
// Test-only: builds Anki packages the way Anki writes them, so the tests need no binary fixtures.
// Nothing the app ships imports this file.
import { Zstd } from '@hpcc-js/wasm-zstd';
import { strToU8, zipSync, type Zippable } from 'fflate';

export type FixtureLayout = 'legacy1' | 'legacy2' | 'latest';
export interface FixtureMedia {
  name: string;
  bytes: Uint8Array;
}
export interface PackageOptions {
  meta?: number | null; // the version written to `meta`; null writes none (default: legacy1 none, else the layout's)
  stub?: boolean; // the "please update" collection.anki2 Anki adds beside a newer collection (default true)
  mediaMap?: boolean; // write the `media` list (default true)
  zipNamesFrom?: number; // latest only: store files from this index on and record it in legacy_zip_filename
  dropFiles?: string[]; // zip entries to leave out, to test a package that lists a file it lacks
}

export type ProtoInput = [field: number, value: number | bigint | string | Uint8Array];

export function writeProto(fields: ProtoInput[]): Uint8Array {
  const out: number[] = [];
  const varint = (value: bigint) => {
    let n = value;
    do {
      let byte = Number(n & 0x7fn);
      n >>= 7n;
      if (n > 0n) byte |= 0x80;
      out.push(byte);
    } while (n > 0n);
  };
  for (const [field, value] of fields) {
    if (typeof value === 'number' || typeof value === 'bigint') {
      varint(BigInt(field * 8));
      varint(BigInt(value));
    } else {
      const bytes = typeof value === 'string' ? strToU8(value) : value;
      varint(BigInt(field * 8 + 2));
      varint(BigInt(bytes.length));
      for (const byte of bytes) out.push(byte);
    }
  }
  return new Uint8Array(out);
}

let zstd: Promise<Zstd> | null = null;

// Streamed, as Anki's encoder writes: the frame header carries no content size.
export async function zstdCompress(data: Uint8Array): Promise<Uint8Array> {
  const codec = await (zstd ??= Zstd.load());
  codec.resetCompression(0);
  const head = codec.compressChunk(data);
  const tail = codec.compressEnd();
  const out = new Uint8Array(head.length + tail.length);
  out.set(head, 0);
  out.set(tail, head.length);
  return out;
}

export const STUB_TEXT = 'Please update to the latest Anki version, then import the .colpkg/.apkg file again.';

const COLLECTION: Record<FixtureLayout, string> = {
  legacy1: 'collection.anki2',
  legacy2: 'collection.anki21',
  latest: 'collection.anki21b',
};
const VERSION: Record<FixtureLayout, number> = { legacy1: 1, legacy2: 2, latest: 3 };

export async function buildPackage(
  collection: Uint8Array,
  media: FixtureMedia[],
  layout: FixtureLayout,
  options: PackageOptions = {},
): Promise<Uint8Array> {
  const latest = layout === 'latest';
  const files: Zippable = {};
  const dropped = new Set(options.dropFiles ?? []);
  const put = (name: string, bytes: Uint8Array) => {
    if (!dropped.has(name)) files[name] = [bytes, { level: name.startsWith('collection.anki21') && !latest ? 6 : 0 }];
  };
  const meta = options.meta === undefined ? (layout === 'legacy1' ? null : VERSION[layout]) : options.meta;
  if (meta !== null) put('meta', writeProto([[1, meta]]));
  put(COLLECTION[layout], latest ? await zstdCompress(collection) : collection);
  if (layout !== 'legacy1' && options.stub !== false) put('collection.anki2', strToU8(STUB_TEXT));
  const offset = latest ? (options.zipNamesFrom ?? 0) : 0;
  for (const [i, m] of media.entries()) {
    put(String(i + offset), latest ? await zstdCompress(m.bytes) : m.bytes);
  }
  if (options.mediaMap !== false) {
    if (latest) {
      const entries = media.map((m, i) =>
        writeProto([
          [1, m.name],
          [2, m.bytes.length],
          [3, new Uint8Array(20)],
          ...(offset > 0 ? [[255, i + offset] as ProtoInput] : []),
        ]),
      );
      put('media', await zstdCompress(writeProto(entries.map((e): ProtoInput => [1, e]))));
    } else {
      put('media', strToU8(JSON.stringify(Object.fromEntries(media.map((m, i) => [String(i), m.name])))));
    }
  }
  return zipSync(files);
}
```

`src/convert/apkg-package.test.ts` (Review Focus 1 is its "refuses …" cases):

```ts
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ApkgError, openPackage } from './apkg-package';
import { buildPackage, STUB_TEXT, type FixtureMedia } from './fixtures/apkg-builder';

// The package layer never parses the collection, so any bytes stand in for one here.
const COLLECTION = strToU8('the collection database');
const MEDIA: FixtureMedia[] = [
  { name: 'ni hao.mp3', bytes: strToU8('ID3 ni hao') },
  { name: 'pic one.png', bytes: strToU8('PNG pic') },
];
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('openPackage', () => {
  it('reads the oldest layout: collection.anki2, no meta, a JSON media map', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy1'));
    expect(pkg.layout).toBe('legacy1');
    expect(text(pkg.collection)).toBe('the collection database');
    expect(pkg.media.map((m) => [m.name, text(m.bytes)])).toEqual([
      ['ni hao.mp3', 'ID3 ni hao'],
      ['pic one.png', 'PNG pic'],
    ]);
    expect(pkg.warnings).toEqual([]);
  });

  it('reads collection.anki21 with meta 2, never the "please update" stub beside it', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy2'));
    expect(pkg.layout).toBe('legacy2');
    expect(text(pkg.collection)).not.toBe(STUB_TEXT);
    expect(text(pkg.collection)).toBe('the collection database');
  });

  it('reads collection.anki21 when there is no meta', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy2', { meta: null, stub: false }));
    expect(pkg.layout).toBe('legacy2');
  });

  it('reads the newer layout (S34): meta 3, zstd collection.anki21b, zstd protobuf media map, zstd media', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'latest'));
    expect(pkg.layout).toBe('latest');
    expect(text(pkg.collection)).toBe('the collection database');
    expect(pkg.media.map((m) => [m.name, text(m.bytes)])).toEqual([
      ['ni hao.mp3', 'ID3 ni hao'],
      ['pic one.png', 'PNG pic'],
    ]);
  });

  it("finds newer-layout media by legacy_zip_filename when it's set", async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'latest', { zipNamesFrom: 5 }));
    expect(pkg.media.map((m) => text(m.bytes))).toEqual(['ID3 ni hao', 'PNG pic']);
  });

  it('reads a package with no media map as one with no media', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy2', { mediaMap: false }));
    expect(pkg.media).toEqual([]);
  });

  it('warns about a listed media file the zip lacks, and skips a name with a path in it', async () => {
    const unsafe = [...MEDIA, { name: '../escape.sh', bytes: strToU8('#!/bin/sh') }];
    const pkg = openPackage(await buildPackage(COLLECTION, unsafe, 'legacy2', { dropFiles: ['1'] }));
    expect(pkg.media.map((m) => m.name)).toEqual(['ni hao.mp3']);
    expect(pkg.warnings).toEqual([
      'The package lists the media file "pic one.png" but does not hold it.',
      'Skipped the media file "../escape.sh": its name is not a plain file name.',
    ]);
  });

  it('refuses a package from a newer Anki, saying what to do', async () => {
    const bytes = await buildPackage(COLLECTION, MEDIA, 'latest', { meta: 4 });
    expect(() => openPackage(bytes)).toThrow(
      new ApkgError(
        'This package was made by a newer Anki than this app reads. In Anki, export it again with "Support older Anki versions" ticked.',
      ),
    );
  });

  it('refuses a file that is not a zip, and a zip with no collection', () => {
    expect(() => openPackage(strToU8('hello'))).toThrow('This file is not an Anki package: it is not a zip archive.');
    expect(() => openPackage(zipSync({ 'notes.txt': strToU8('hi') }))).toThrow('This file holds no Anki collection.');
  });

  it('refuses a damaged media list', () => {
    const bytes = zipSync({ 'collection.anki2': COLLECTION, media: strToU8('{not json') });
    expect(() => openPackage(bytes)).toThrow('The list of media files inside this package is damaged.');
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-package.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-package" from "src/convert/apkg-package.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-package.ts`:

```ts
import { unzipSync } from 'fflate';
import { decompress } from 'fzstd';
import { protoHas, protoMessages, protoString, protoUint, readProto } from './protobuf';

// The package layer of an .apkg, read as Anki's rslib/src/import_export/package/ reads it. `meta`
// (protobuf PackageMetadata) names the layout; with no `meta`, collection.anki21 means legacy 2
// and collection.anki2 legacy 1. The latest layout zstd-compresses the collection, the media map
// (protobuf MediaEntries) and each media file; the legacy ones compress none and keep a JSON map,
// {"0": "name.jpg"}. Media files are stored under their index: "0", "1", ….

export type ApkgLayout = 'legacy1' | 'legacy2' | 'latest';
export interface ApkgMedia {
  name: string; // the file name Anki's fields use
  bytes: Uint8Array;
}
export interface ApkgPackage {
  layout: ApkgLayout;
  collection: Uint8Array; // an SQLite database
  media: ApkgMedia[];
  warnings: string[];
}

export class ApkgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApkgError';
  }
}

const COLLECTION: Record<ApkgLayout, string> = {
  legacy1: 'collection.anki2',
  legacy2: 'collection.anki21',
  latest: 'collection.anki21b',
};

export function openPackage(bytes: Uint8Array): ApkgPackage {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new ApkgError('This file is not an Anki package: it is not a zip archive.');
  }
  const layout = detectLayout(files);
  const zstd = layout === 'latest';
  const stored = files[COLLECTION[layout]];
  if (!stored) throw new ApkgError('This file holds no Anki collection.');
  const collection = zstd ? unzstd(stored, 'the collection') : stored;
  const media: ApkgMedia[] = [];
  const warnings: string[] = [];
  for (const { name, zipName } of mediaList(files, zstd)) {
    if (!isPlainFileName(name)) {
      warnings.push(`Skipped the media file "${name}": its name is not a plain file name.`);
      continue;
    }
    const data = files[zipName];
    if (!data) {
      warnings.push(`The package lists the media file "${name}" but does not hold it.`);
      continue;
    }
    media.push({ name, bytes: zstd ? unzstd(data, `the media file "${name}"`) : data });
  }
  return { layout, collection, media, warnings };
}

function detectLayout(files: Record<string, Uint8Array>): ApkgLayout {
  const meta = files.meta;
  if (meta) {
    let version = 0;
    try {
      version = protoUint(readProto(meta), 1);
    } catch {
      // an unreadable meta is treated as an unknown version
    }
    if (version === 1) return 'legacy1';
    if (version === 2) return 'legacy2';
    if (version === 3) return 'latest';
    throw new ApkgError(
      'This package was made by a newer Anki than this app reads. In Anki, export it again with "Support older Anki versions" ticked.',
    );
  }
  if (files['collection.anki21']) return 'legacy2';
  if (files['collection.anki2']) return 'legacy1';
  throw new ApkgError('This file holds no Anki collection.');
}

function mediaList(files: Record<string, Uint8Array>, zstd: boolean): { name: string; zipName: string }[] {
  const raw = files.media;
  if (!raw) return []; // older AnkiDroid packages have no media map (Anki's get_media_list_data)
  try {
    if (zstd) {
      return protoMessages(readProto(unzstd(raw, 'the media list')), 1).map((entry, index) => ({
        name: protoString(entry, 1),
        zipName: String(protoHas(entry, 255) ? protoUint(entry, 255) : index),
      }));
    }
    const map: unknown = JSON.parse(new TextDecoder().decode(raw));
    if (map === null || typeof map !== 'object') throw new Error('not an object');
    return Object.entries(map)
      .filter((pair): pair is [string, string] => typeof pair[1] === 'string')
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([zipName, name]) => ({ name, zipName }));
  } catch (error) {
    if (error instanceof ApkgError) throw error;
    throw new ApkgError('The list of media files inside this package is damaged.');
  }
}

function unzstd(data: Uint8Array, what: string): Uint8Array {
  try {
    return decompress(data);
  } catch {
    throw new ApkgError(`Could not decompress ${what} inside this package.`);
  }
}

// Anki's filename_is_safe: one path segment, never "." or "..".
function isPlainFileName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !/[/\\]/.test(name) && !name.includes('\u0000');
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-package.test.ts` (10 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read an .apkg's package layer in all three layouts

openPackage follows `meta` as Anki does (legacy 1 collection.anki2, legacy 2
collection.anki21, latest collection.anki21b), never the stub collection.anki2
a newer export carries; unzstds the newer layout's collection, protobuf media
map and media files; reads the older JSON media map; and turns a package
from a newer Anki, a non-zip or a zip without a collection into a sentence
saying what to do. A test-only builder makes the packages, zstd frames
included, so no binary fixture is committed.

The new test failed first with: Failed to resolve import "./apkg-package"
from "src/convert/apkg-package.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-package.ts src/convert/apkg-package.test.ts src/convert/fixtures/apkg-builder.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 2`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34 and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 5 consumes `openPackage` and `ApkgError`; Tasks 3, 5 and 8 extend or use the builder.
  - **Docs:** none (an internal module).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 3: Read Anki's collection in both schemas, open.` Message:

```text
docs(plan): 🤖 close Task 2: Read the package layer of an .apkg

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, `git commit -F`, check the trailers; then the ledger line `Task 2: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 3: Read Anki's collection in both schemas

**Tier:** 2 · **Scenarios:** S33, S34

Listing run: at Phase 4's start (consumes code from Phases 1–3).

**Files:**
- Create: `src/convert/anki-schema.ts`, `src/convert/apkg-collection.ts`
- Modify: `src/convert/fixtures/apkg-builder.ts` (collections at schema 11 and 18)
- Test: `src/convert/apkg-collection.test.ts`

**Interfaces:**
- Consumes: Task 1's `openDatabase`, `readProto`, `protoString`, `protoUint`; Task 2's `ApkgError`, `writeProto`.
- Produces:
  - `src/convert/anki-schema.ts`: `SCHEMA_11: string` (Anki's `schema11.sql`, without its INSERT).
  - `src/convert/apkg-collection.ts`: `interface AnkiTemplate { name: string; qfmt: string; afmt: string }`, `interface AnkiNotetype { id: number; name: string; cloze: boolean; sortField: number; fields: string[]; templates: AnkiTemplate[] }`, `interface AnkiDeck { id: number; name: string }` (levels joined by `::`), `interface AnkiNote { id: number; guid: string; notetypeId: number; tags: string[]; fields: string[] }`, `interface AnkiCard { noteId: number; deckId: number; ord: number }`, `interface AnkiCollection { notetypes: AnkiNotetype[]; decks: AnkiDeck[]; notes: AnkiNote[]; cards: AnkiCard[] }`, `readCollection(bytes: Uint8Array): Promise<AnkiCollection>`.
  - The builder adds: `interface FixtureNotetype`, `FixtureDeck`, `FixtureNote`, `FixtureCollection` (below), `buildCollection(c: FixtureCollection, schema: 11 | 18): Promise<Uint8Array>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test.** `src/convert/anki-schema.ts`, which the builder and Task 6's writer share:

```ts
// The tables of an Anki collection at schema 11: Anki's rslib/src/storage/schema11.sql, without
// its INSERT. Older-layout packages hold a collection of this schema.
export const SCHEMA_11 = `
CREATE TABLE col (id integer PRIMARY KEY, crt integer NOT NULL, mod integer NOT NULL, scm integer NOT NULL, ver integer NOT NULL, dty integer NOT NULL, usn integer NOT NULL, ls integer NOT NULL, conf text NOT NULL, models text NOT NULL, decks text NOT NULL, dconf text NOT NULL, tags text NOT NULL);
CREATE TABLE notes (id integer PRIMARY KEY, guid text NOT NULL, mid integer NOT NULL, mod integer NOT NULL, usn integer NOT NULL, tags text NOT NULL, flds text NOT NULL, sfld integer NOT NULL, csum integer NOT NULL, flags integer NOT NULL, data text NOT NULL);
CREATE TABLE cards (id integer PRIMARY KEY, nid integer NOT NULL, did integer NOT NULL, ord integer NOT NULL, mod integer NOT NULL, usn integer NOT NULL, type integer NOT NULL, queue integer NOT NULL, due integer NOT NULL, ivl integer NOT NULL, factor integer NOT NULL, reps integer NOT NULL, lapses integer NOT NULL, left integer NOT NULL, odue integer NOT NULL, odid integer NOT NULL, flags integer NOT NULL, data text NOT NULL);
CREATE TABLE revlog (id integer PRIMARY KEY, cid integer NOT NULL, usn integer NOT NULL, ease integer NOT NULL, ivl integer NOT NULL, lastIvl integer NOT NULL, factor integer NOT NULL, time integer NOT NULL, type integer NOT NULL);
CREATE TABLE graves (usn integer NOT NULL, oid integer NOT NULL, type integer NOT NULL);
CREATE INDEX ix_notes_usn ON notes (usn);
CREATE INDEX ix_cards_usn ON cards (usn);
CREATE INDEX ix_revlog_usn ON revlog (usn);
CREATE INDEX ix_cards_nid ON cards (nid);
CREATE INDEX ix_cards_sched ON cards (did, queue, due);
CREATE INDEX ix_revlog_cid ON revlog (cid);
CREATE INDEX ix_notes_csum ON notes (csum);
`;
```

In `src/convert/fixtures/apkg-builder.ts`, add two imports after the fflate import:

```ts
import { SCHEMA_11 } from '../anki-schema';
import { openDatabase } from '../sqlite';
```

and append:

```ts
// ---- Collections ----

export interface FixtureNotetype {
  id: number;
  name: string;
  cloze?: boolean;
  sortField?: number;
  fields: string[];
  templates: { name: string; qfmt: string; afmt: string }[];
}
export interface FixtureDeck {
  id: number;
  name: string; // levels joined by '::', as Anki shows them
}
export interface FixtureNote {
  id: number;
  guid: string;
  notetypeId: number;
  deckId: number;
  tags: string[];
  fields: string[];
  cardOrds?: number[]; // default: one card per template (a cloze note type: one card)
  filteredDeckId?: number; // its cards sit in this filtered deck, with deckId as their home deck
}
export interface FixtureCollection {
  notetypes: FixtureNotetype[];
  decks: FixtureDeck[];
  notes: FixtureNote[];
}

// The tables Anki's schema 14 and 15 upgrades add (rslib/src/storage/upgrades/). Anki declares the
// name columns COLLATE unicase, which sql.js can't create, so they are made COLLATE NOCASE and
// rewritten to unicase in sqlite_master afterwards, leaving the file as Anki writes it.
const SCHEMA_18_TABLES = `
CREATE TABLE deck_config (id integer PRIMARY KEY NOT NULL, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, config blob NOT NULL);
CREATE TABLE config (KEY text NOT NULL PRIMARY KEY, usn integer NOT NULL, mtime_secs integer NOT NULL, val blob NOT NULL) without rowid;
CREATE TABLE tags (tag text NOT NULL PRIMARY KEY COLLATE NOCASE, usn integer NOT NULL) without rowid;
CREATE TABLE fields (ntid integer NOT NULL, ord integer NOT NULL, name text NOT NULL COLLATE NOCASE, config blob NOT NULL, PRIMARY KEY (ntid, ord)) without rowid;
CREATE UNIQUE INDEX idx_fields_name_ntid ON fields (name, ntid);
CREATE TABLE templates (ntid integer NOT NULL, ord integer NOT NULL, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, config blob NOT NULL, PRIMARY KEY (ntid, ord)) without rowid;
CREATE UNIQUE INDEX idx_templates_name_ntid ON templates (name, ntid);
CREATE TABLE notetypes (id integer NOT NULL PRIMARY KEY, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, config blob NOT NULL);
CREATE UNIQUE INDEX idx_notetypes_name ON notetypes (name);
CREATE TABLE decks (id integer PRIMARY KEY NOT NULL, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, common blob NOT NULL, kind blob NOT NULL);
CREATE UNIQUE INDEX idx_decks_name ON decks (name);
`;

const CRT = 1796036400; // a collection's creation time, in seconds

export async function buildCollection(c: FixtureCollection, schema: 11 | 18): Promise<Uint8Array> {
  const db = await openDatabase();
  db.run(SCHEMA_11);
  if (schema === 11) {
    const models = Object.fromEntries(
      c.notetypes.map((nt) => [
        String(nt.id),
        {
          id: nt.id,
          name: nt.name,
          type: nt.cloze ? 1 : 0,
          mod: CRT,
          usn: 0,
          sortf: nt.sortField ?? 0,
          did: null,
          tmpls: nt.templates.map((t, ord) => ({ name: t.name, ord, qfmt: t.qfmt, afmt: t.afmt, bqfmt: '', bafmt: '', did: null, bfont: '', bsize: 0 })),
          flds: nt.fields.map((name, ord) => ({ name, ord, sticky: false, rtl: false, font: 'Arial', size: 20 })),
          css: '.card { font-size: 20px; }',
          latexPre: '',
          latexPost: '',
          latexsvg: false,
          req: [],
        },
      ]),
    );
    const decks = Object.fromEntries(
      c.decks.map((d) => [
        String(d.id),
        { id: d.id, name: d.name, mod: CRT, usn: 0, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0], collapsed: false, browserCollapsed: false, desc: '', dyn: 0, conf: 1, extendNew: 0, extendRev: 0 },
      ]),
    );
    db.run('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)', [
      CRT, CRT * 1000, CRT * 1000, '{}', JSON.stringify(models), JSON.stringify(decks), '{}', '{}',
    ]);
  } else {
    db.run(SCHEMA_18_TABLES);
    db.run("INSERT INTO col VALUES (1, ?, ?, ?, 18, 0, 0, 0, '', '', '', '', '')", [CRT, CRT * 1000, CRT * 1000]);
    for (const nt of c.notetypes) {
      const config = writeProto([
        ...(nt.cloze ? [[1, 1] as ProtoInput] : []),
        ...(nt.sortField ? [[2, nt.sortField] as ProtoInput] : []),
        [3, '.card { font-size: 20px; }'],
      ]);
      db.run('INSERT INTO notetypes VALUES (?, ?, ?, 0, ?)', [nt.id, nt.name, CRT, config]);
      for (const [ord, name] of nt.fields.entries()) {
        db.run('INSERT INTO fields VALUES (?, ?, ?, ?)', [nt.id, ord, name, writeProto([[3, 'Arial'], [4, 20]])]);
      }
      for (const [ord, t] of nt.templates.entries()) {
        db.run('INSERT INTO templates VALUES (?, ?, ?, 0, 0, ?)', [nt.id, ord, t.name, writeProto([[1, t.qfmt], [2, t.afmt]])]);
      }
    }
    for (const d of c.decks) {
      db.run('INSERT INTO decks VALUES (?, ?, ?, 0, ?, ?)', [d.id, d.name.split('::').join('\u001f'), CRT, new Uint8Array(0), new Uint8Array(0)]);
    }
  }
  for (const [position, note] of c.notes.entries()) {
    const nt = c.notetypes.find((n) => n.id === note.notetypeId);
    db.run("INSERT INTO notes VALUES (?, ?, ?, ?, 0, ?, ?, ?, 0, 0, '')", [
      note.id, note.guid, note.notetypeId, CRT, note.tags.length > 0 ? ` ${note.tags.join(' ')} ` : '', note.fields.join('\u001f'), note.fields[0] ?? '',
    ]);
    const ords = note.cardOrds ?? (nt?.cloze ? [0] : (nt?.templates ?? []).map((_, ord) => ord));
    for (const ord of ords) {
      const home = note.filteredDeckId === undefined ? 0 : note.deckId;
      db.run("INSERT INTO cards VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 0, 0, 0, 0, 0, 0, ?, 0, '')", [
        note.id * 100 + ord, note.id, note.filteredDeckId ?? note.deckId, ord, CRT, position + 1, home,
      ]);
    }
  }
  if (schema === 18) {
    db.run('PRAGMA writable_schema = ON');
    db.run("UPDATE sqlite_master SET sql = replace(sql, 'COLLATE NOCASE', 'COLLATE unicase') WHERE sql LIKE '%COLLATE NOCASE%'");
    db.run('PRAGMA writable_schema = OFF');
  }
  const bytes = db.export();
  db.close();
  return bytes;
}
```

`src/convert/apkg-collection.test.ts`:

```ts
import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readCollection, type AnkiCollection } from './apkg-collection';
import { ApkgError } from './apkg-package';
import { buildCollection, type FixtureCollection } from './fixtures/apkg-builder';
import { openDatabase } from './sqlite';

const COLLECTION: FixtureCollection = {
  notetypes: [
    {
      id: 1001,
      name: 'Basic (and reversed card)',
      fields: ['Front', 'Back'],
      templates: [
        { name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
        { name: 'Card 2', qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
      ],
    },
    {
      id: 1003,
      name: 'Cloze',
      cloze: true,
      sortField: 1,
      fields: ['Text', 'Back Extra'],
      templates: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
    },
  ],
  decks: [
    { id: 1, name: 'Default' },
    { id: 2001, name: 'Languages::Chinese' },
    { id: 2009, name: 'Filtered' },
  ],
  notes: [
    { id: 3001, guid: 'g1', notetypeId: 1001, deckId: 2001, tags: ['hsk1', 'greeting'], fields: ['你好', 'hello'] },
    { id: 3002, guid: 'g2', notetypeId: 1003, deckId: 1, tags: [], fields: ['{{c1::Paris}}', 'Europe'], filteredDeckId: 2009 },
  ],
};

const EXPECTED: AnkiCollection = {
  notetypes: [
    {
      id: 1001,
      name: 'Basic (and reversed card)',
      cloze: false,
      sortField: 0,
      fields: ['Front', 'Back'],
      templates: [
        { name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
        { name: 'Card 2', qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
      ],
    },
    {
      id: 1003,
      name: 'Cloze',
      cloze: true,
      sortField: 1,
      fields: ['Text', 'Back Extra'],
      templates: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
    },
  ],
  decks: [
    { id: 1, name: 'Default' },
    { id: 2001, name: 'Languages::Chinese' },
    { id: 2009, name: 'Filtered' },
  ],
  notes: [
    { id: 3001, guid: 'g1', notetypeId: 1001, tags: ['hsk1', 'greeting'], fields: ['你好', 'hello'] },
    { id: 3002, guid: 'g2', notetypeId: 1003, tags: [], fields: ['{{c1::Paris}}', 'Europe'] },
  ],
  cards: [
    { noteId: 3001, deckId: 2001, ord: 0 },
    { noteId: 3001, deckId: 2001, ord: 1 },
    { noteId: 3002, deckId: 1, ord: 0 }, // in the filtered deck, reported in its home deck
  ],
};

const byId = <T extends { id: number }>(list: T[]) => [...list].sort((a, b) => a.id - b.id);
const sorted = (c: AnkiCollection) => ({ ...c, notetypes: byId(c.notetypes), decks: byId(c.decks) });

describe('readCollection', () => {
  it('reads schema 11: note types and decks from the JSON in col', async () => {
    expect(sorted(await readCollection(await buildCollection(COLLECTION, 11)))).toEqual(EXPECTED);
  });

  it('reads schema 18 (S34): note types, fields, templates and decks from their tables, as schema 11', async () => {
    expect(sorted(await readCollection(await buildCollection(COLLECTION, 18)))).toEqual(EXPECTED);
  });

  it("reads schema 18 tables declared COLLATE unicase, which sql.js alone can't", async () => {
    const bytes = await buildCollection(COLLECTION, 18);
    const db = await openDatabase(bytes);
    expect(() => db.exec('SELECT ntid, ord, name FROM fields')).toThrow(); // as Anki writes it
    db.close();
    expect((await readCollection(bytes)).notetypes).toHaveLength(2);
  });

  it('refuses bytes that are not a database', async () => {
    await expect(readCollection(strToU8('not sqlite at all, just text'))).rejects.toThrow(
      new ApkgError('The collection inside this package is not a database this app can read.'),
    );
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-collection.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-collection" from "src/convert/apkg-collection.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-collection.ts`:

```ts
import type { Database, SqlValue } from 'sql.js';
import { ApkgError } from './apkg-package';
import { protoString, protoUint, readProto } from './protobuf';
import { openDatabase } from './sqlite';

// The collection inside a package: Anki's SQLite database. Schema 11 (the older layout) keeps
// note types and decks as JSON in the `col` row; schema 18 (the newer layout) keeps them in tables
// whose configs are protobuf (proto/anki/notetypes.proto). Notes and cards are alike in both.

export interface AnkiTemplate {
  name: string;
  qfmt: string; // the front template
  afmt: string; // the back template
}
export interface AnkiNotetype {
  id: number;
  name: string;
  cloze: boolean;
  sortField: number;
  fields: string[]; // in order
  templates: AnkiTemplate[]; // in order: a card's `ord` indexes this list
}
export interface AnkiDeck {
  id: number;
  name: string; // levels joined by '::'
}
export interface AnkiNote {
  id: number;
  guid: string;
  notetypeId: number;
  tags: string[];
  fields: string[]; // HTML
}
export interface AnkiCard {
  noteId: number;
  deckId: number; // the home deck, for a card in a filtered deck
  ord: number;
}
export interface AnkiCollection {
  notetypes: AnkiNotetype[];
  decks: AnkiDeck[];
  notes: AnkiNote[];
  cards: AnkiCard[];
}

export async function readCollection(bytes: Uint8Array): Promise<AnkiCollection> {
  const db = await openCollection(bytes);
  try {
    const newer = rows(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notetypes'").length > 0;
    const { notetypes, decks } = newer ? readTables(db) : readJson(db);
    return { notetypes, decks, notes: readNotes(db), cards: readCards(db) };
  } catch (error) {
    if (error instanceof ApkgError) throw error;
    throw new ApkgError('The collection inside this package could not be read.');
  } finally {
    db.close();
  }
}

// Anki declares its name columns COLLATE unicase, a collation only Anki registers. Without it
// SQLite won't read those tables ("no query solution", "no such collation sequence"), and sql.js
// can't register one. This code only reads, so it drops the collation from the schema of its own
// in-memory copy and reopens that copy.
async function openCollection(bytes: Uint8Array): Promise<Database> {
  const db = await openDatabase(bytes);
  let unicase: number;
  try {
    unicase = rows(db, "SELECT name FROM sqlite_master WHERE sql LIKE '%COLLATE unicase%'").length;
  } catch {
    db.close();
    throw new ApkgError('The collection inside this package is not a database this app can read.');
  }
  if (unicase === 0) return db;
  db.run('PRAGMA writable_schema = ON');
  db.run("UPDATE sqlite_master SET sql = replace(sql, 'COLLATE unicase', '') WHERE sql LIKE '%COLLATE unicase%'");
  db.run('PRAGMA writable_schema = OFF');
  const plain = db.export();
  db.close();
  return openDatabase(plain);
}

function rows(db: Database, sql: string): SqlValue[][] {
  return db.exec(sql)[0]?.values ?? [];
}

const text = (value: SqlValue | undefined): string => (value === null || value === undefined ? '' : String(value));
// A blob, the one SqlValue that is an object.
const blob = (value: SqlValue | undefined): Uint8Array =>
  typeof value === 'object' && value !== null ? value : new Uint8Array(0);

interface JsonNotetype {
  id: number | string;
  name: string;
  type?: number;
  sortf?: number;
  flds: { name: string; ord: number }[];
  tmpls: { name: string; ord: number; qfmt: string; afmt?: string }[];
}
interface JsonDeck {
  id: number | string;
  name: string;
}

function readJson(db: Database): Pick<AnkiCollection, 'notetypes' | 'decks'> {
  const [row] = rows(db, 'SELECT models, decks FROM col');
  const models = JSON.parse(text(row?.[0])) as Record<string, JsonNotetype>;
  const decks = JSON.parse(text(row?.[1])) as Record<string, JsonDeck>;
  return {
    notetypes: Object.values(models).map((m) => ({
      id: Number(m.id),
      name: m.name,
      cloze: m.type === 1,
      sortField: m.sortf ?? 0,
      fields: [...m.flds].sort((a, b) => a.ord - b.ord).map((f) => f.name),
      templates: [...m.tmpls]
        .sort((a, b) => a.ord - b.ord)
        .map((t) => ({ name: t.name, qfmt: t.qfmt, afmt: t.afmt ?? '' })),
    })),
    decks: Object.values(decks).map((d) => ({ id: Number(d.id), name: d.name })),
  };
}

function readTables(db: Database): Pick<AnkiCollection, 'notetypes' | 'decks'> {
  const fields = new Map<number, string[]>();
  for (const [ntid, , name] of rows(db, 'SELECT ntid, ord, name FROM fields ORDER BY ntid, ord')) {
    const list = fields.get(Number(ntid)) ?? [];
    list.push(text(name));
    fields.set(Number(ntid), list);
  }
  const templates = new Map<number, AnkiTemplate[]>();
  for (const [ntid, , name, config] of rows(db, 'SELECT ntid, ord, name, config FROM templates ORDER BY ntid, ord')) {
    const c = readProto(blob(config)); // Notetype.Template.Config: q_format = 1, a_format = 2
    const list = templates.get(Number(ntid)) ?? [];
    list.push({ name: text(name), qfmt: protoString(c, 1), afmt: protoString(c, 2) });
    templates.set(Number(ntid), list);
  }
  return {
    notetypes: rows(db, 'SELECT id, name, config FROM notetypes').map(([id, name, config]) => {
      const c = readProto(blob(config)); // Notetype.Config: kind = 1 (1 is cloze), sort_field_idx = 2
      return {
        id: Number(id),
        name: text(name),
        cloze: protoUint(c, 1) === 1,
        sortField: protoUint(c, 2),
        fields: fields.get(Number(id)) ?? [],
        templates: templates.get(Number(id)) ?? [],
      };
    }),
    // Schema 18 separates deck levels with \x1f where Anki shows '::'.
    decks: rows(db, 'SELECT id, name FROM decks').map(([id, name]) => ({
      id: Number(id),
      name: text(name).split('\u001f').join('::'),
    })),
  };
}

function readNotes(db: Database): AnkiNote[] {
  return rows(db, 'SELECT id, guid, mid, tags, flds FROM notes ORDER BY id').map(([id, guid, mid, tags, flds]) => ({
    id: Number(id),
    guid: text(guid),
    notetypeId: Number(mid),
    tags: text(tags).split(/\s+/).filter((tag) => tag !== ''),
    fields: text(flds).split('\u001f'),
  }));
}

function readCards(db: Database): AnkiCard[] {
  const sql = 'SELECT nid, CASE WHEN odid != 0 THEN odid ELSE did END, ord FROM cards ORDER BY nid, ord';
  return rows(db, sql).map(([nid, did, ord]) => ({ noteId: Number(nid), deckId: Number(did), ord: Number(ord) }));
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-collection.test.ts` (4 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read Anki's collection at schema 11 and schema 18

readCollection reads note types and decks from the col row's JSON (schema
11) or from their tables with protobuf configs (schema 18, deck levels split
by \x1f), and notes and cards alike from both; a card in a filtered deck
counts in its home deck. Schema 18 declares its name columns COLLATE unicase,
which sql.js can't register and without which SQLite refuses the tables ("no
query solution"), so the reader drops the collation from its own copy's
schema and reopens it. The builder writes both schemas, unicase included.

The new test failed first with: Failed to resolve import "./apkg-collection"
from "src/convert/apkg-collection.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/anki-schema.ts src/convert/apkg-collection.ts src/convert/apkg-collection.test.ts \
  src/convert/fixtures/apkg-builder.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 3`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34 and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 5 consumes `readCollection` and the `Anki*` types; Task 6 consumes `SCHEMA_11`.
  - **Docs:** none (an internal module).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 4: Convert Anki fields and card types, open.` Message:

```text
docs(plan): 🤖 close Task 3: Read Anki's collection in both schemas

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, `git commit -F`, check the trailers; then the ledger line `Task 3: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 4: Convert Anki fields and card types

**Tier:** 2 · **Scenarios:** S33, S36, S37

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, its tests passed against Phase 3's own listing of `src/convert/html.ts`; the expected Markdown (`**thank** you`, `![](media/…)`, `$x^2$`) is what that listing gives. If Phase 3 is built differently, the expectations follow its output (drift, not a change of meaning).

**Files:**
- Create: `src/convert/apkg-fields.ts`
- Test: `src/convert/apkg-fields.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Direction` (`src/format`), `classifyValue(value: string): ValueKind` (`src/render/classify.ts`, which imports nothing from the DOM), `renderMarkdown(md: string, deckUrl: string): string` (`src/render/markdown.ts`, in the test only); Phase 3's `htmlToMarkdown(html: string): string`, `markdownToHtml(md: string): string`, `decodeEntities(text: string): string` and `escapeHtml(text: string): string` (`src/convert/html.ts`: turndown and marked; `\(…\)` ⇄ `$…$`; `[sound:x]` passed through; raw HTML in Markdown escaped).
- Produces, in `src/convert/apkg-fields.ts`: `stripHtml(html: string): string`, `rewriteMedia(html: string, rename: (name: string) => string | undefined): string`, `interface FieldValue { value: string; ttsLang: string | null; media: string[]; missing: string[] }`, `fieldToValue(html: string, mediaPaths: ReadonlyMap<string, string>): FieldValue`, `interface FieldContext { tts: string | undefined; mediaNames: ReadonlyMap<string, string> }`, `hanziGrid(text: string): string`, `valueToField(value: string, ctx: FieldContext): string`, `templateSides(qfmt: string, afmt: string, fields: readonly string[]): Direction | null`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/apkg-fields.test.ts` (Review Focus 4 is its two "hostile HTML" cases):

```ts
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../render/markdown';
import { fieldToValue, rewriteMedia, templateSides, valueToField } from './apkg-fields';

const PATHS = new Map([
  ['pic one.png', 'media/pic_one.png'],
  ['ni hao.mp3', 'media/ni_hao.mp3'],
  ['a&b.png', 'media/a_b.png'],
]);
const NAMES = new Map([
  ['media/pic.png', 'pic.png'],
  ['media/xie.mp3', 'xie.mp3'],
  ['media/你好.png', '你好.png'],
]);
const ctx = (tts?: string) => ({ tts, mediaNames: NAMES });

describe('fieldToValue', () => {
  it('turns HTML into Markdown', () => {
    expect(fieldToValue('<b>thank</b> you', PATHS).value).toBe('**thank** you');
  });

  it('points images and sounds at the media folder, by their decoded Anki names', () => {
    const r = fieldToValue('hello <img src="pic one.png"> [sound:ni hao.mp3] <img src="a&amp;b.png">', PATHS);
    expect(r.value).toBe('hello ![](media/pic_one.png) [sound:media/ni_hao.mp3] ![](media/a_b.png)');
    expect(r.media).toEqual(['pic one.png', 'a&b.png', 'ni hao.mp3']);
    expect(r.missing).toEqual([]);
  });

  it("rewrites only the src, in single-quoted and unquoted forms too", () => {
    expect(rewriteMedia(`<img alt="pic one.png" src='pic one.png'>`, (n) => PATHS.get(n))).toBe(
      `<img alt="pic one.png" src='media/pic_one.png'>`,
    );
    expect(rewriteMedia('<img src=a&amp;b.png>', (n) => PATHS.get(n))).toBe('<img src=media/a_b.png>');
  });

  it('reports a file the package lacks and leaves full addresses alone', () => {
    const r = fieldToValue('<img src="gone.png"><img src="https://example.org/x.png">', PATHS);
    expect(r.missing).toEqual(['gone.png']);
    expect(r.value).toBe('![](gone.png)![](https://example.org/x.png)');
  });

  it("reads Anki's tts tag as a tts: value and its language", () => {
    expect(fieldToValue('[anki:tts lang=zh_CN]你好[/anki:tts]', PATHS)).toEqual({
      value: 'tts:你好',
      ttsLang: 'zh-CN',
      media: [],
      missing: [],
    });
  });

  it('keeps smiles: values exactly, brackets and all', () => {
    expect(fieldToValue('smiles:CC(=O)O.OCC&gt;&gt;CC(=O)OCC.O', PATHS).value).toBe('smiles:CC(=O)O.OCC>>CC(=O)OCC.O');
    expect(fieldToValue('smiles:[NH4+].[Cl-]', PATHS).value).toBe('smiles:[NH4+].[Cl-]');
  });

  it('keeps cloze markup as text (S36) and turns \\(…\\) into $…$', () => {
    expect(fieldToValue('{{c1::Paris}} is the capital of {{c2::France}}', PATHS).value).toBe(
      '{{c1::Paris}} is the capital of {{c2::France}}',
    );
    expect(fieldToValue('\\(x^2\\) at x = 3', PATHS).value).toBe('$x^2$ at x = 3');
  });

  it('hostile HTML: the value holds no HTML and renders clean', () => {
    const r = fieldToValue(
      '<img src="pic one.png" onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">x</a>',
      PATHS,
    );
    expect(r.value).not.toMatch(/<[a-z]/i);
    expect(renderMarkdown(r.value, 'https://example.org/deck.txt')).not.toMatch(/javascript:|onerror|<script/i);
  });
});

describe('valueToField', () => {
  it("speaks tts: values with Anki's tts tag in the deck's language, or keeps the text without one", () => {
    expect(valueToField('tts:你好', ctx('zh-CN'))).toBe('[anki:tts lang=zh_CN]你好[/anki:tts]');
    expect(valueToField('tts:你好', ctx())).toBe('tts:你好');
  });

  it('escapes smiles: values', () => {
    expect(valueToField('smiles:CC(=O)O.OCC>>CC(=O)OCC.O', ctx())).toBe('smiles:CC(=O)O.OCC&gt;&gt;CC(=O)OCC.O');
  });

  it('draws 1 to 6 Hanzi on the grid the note type CSS styles', () => {
    expect(valueToField('你好', ctx())).toBe(
      '<span class="hanzi-grid"><span class="hanzi-cell">你</span><span class="hanzi-cell">好</span></span>',
    );
  });

  it('renders Markdown, naming media by their Anki names', () => {
    expect(valueToField('a ![wave](media/pic.png)', ctx())).toContain('src="pic.png"');
    expect(valueToField('[sound:media/xie.mp3]', ctx())).toBe('[sound:xie.mp3]');
    expect(valueToField('see ![](media/你好.png)', ctx())).toContain('src="你好.png"');
    expect(valueToField('$x^2$', ctx())).toContain('\\(x^2\\)');
  });

  it('hostile HTML: raw HTML in a value reaches Anki escaped', () => {
    const html = valueToField('<script>alert(1)</script><img src=x onerror=alert(2)>', ctx());
    expect(html).not.toMatch(/<script|<img/i);
    expect(html).toContain('&lt;script&gt;');
  });

  it('round-trips through fieldToValue for each kind of value', () => {
    const paths = new Map([['pic.png', 'media/pic.png'], ['xie.mp3', 'media/xie.mp3']]);
    for (const value of ['tts:你好', 'smiles:CC(=O)O', '你好', '[sound:media/xie.mp3]', '![](media/pic.png)', 'plain words']) {
      expect(fieldToValue(valueToField(value, ctx('zh-CN')), paths).value).toBe(value);
    }
  });
});

describe('templateSides', () => {
  const basic = ['Front', 'Back'];
  it('reads a card type as a direction: the front field is the prompt', () => {
    expect(templateSides('{{Front}}', '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}', basic)).toEqual({ prompt: 'Front', reveal: ['Back'] });
    expect(templateSides('{{Back}}', '{{FrontSide}}<hr id=answer>{{Front}}', basic)).toEqual({ prompt: 'Back', reveal: ['Front'] });
  });

  it('reads cloze, type-in, tts and optional-reverse templates', () => {
    expect(templateSides('{{cloze:Text}}', '{{cloze:Text}}<br>\n{{Back Extra}}', ['Text', 'Back Extra'])).toEqual({ prompt: 'Text', reveal: ['Back Extra'] });
    expect(templateSides('{{Front}}\n\n{{type:Back}}', '{{Front}}<hr id=answer>{{type:Back}}', basic)).toEqual({ prompt: 'Front', reveal: ['Back'] });
    expect(templateSides('{{tts zh_CN:Hanzi}}', '{{FrontSide}}{{English}}', ['Hanzi', 'English'])).toEqual({ prompt: 'Hanzi', reveal: ['English'] });
    expect(templateSides('{{#Add Reverse}}{{Back}}{{/Add Reverse}}', '{{FrontSide}}{{Front}}', ['Front', 'Back', 'Add Reverse'])).toEqual({ prompt: 'Back', reveal: ['Front'] });
  });

  it('reveals every other field when the back names none, and finds no direction in a front with no field', () => {
    expect(templateSides('{{Front}}', '{{FrontSide}}', ['Front', 'Back', 'Extra'])).toEqual({ prompt: 'Front', reveal: ['Back', 'Extra'] });
    expect(templateSides('<b>{{Deck}}</b>', '{{Back}}', basic)).toBeNull();
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-fields.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-fields" from "src/convert/apkg-fields.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-fields.ts`:

```ts
import type { Direction } from '../format';
import { classifyValue } from '../render/classify';
import { decodeEntities, escapeHtml, htmlToMarkdown, markdownToHtml } from './html';

// Between Anki's fields (HTML) and this app's side values (Markdown plus tts:, [sound:], smiles:
// and Hanzi), and between Anki's card templates and directions. Media references are rewritten
// on the way: Anki names flat files ("pic.png"); a deck names them relative to its file
// ("media/pic.png").

// Anki's strip_html (rslib/src/text.rs): comments, style and script blocks, then every tag.
export function stripHtml(html: string): string {
  return html.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>/gi, '');
}

// Anki's HTML_MEDIA_TAGS and AV_TAGS (rslib/src/text.rs), with the part before the file name
// captured so only the name is replaced.
const MEDIA_TAG =
  /(<\b(?:img|audio|video|object|source)\b(?:[^>]|"[^"]+?"|'[^']+?')+?\b(?:src|data)\b=)(?:"([^"]+?)"([^>]*>)|'([^']+?)'([^>]*>)|([^ >]+?)( [^>]*>|>))/gis;
const SOUND_TAG = /\[sound:([^\]]+?)\]/g;

// Calls `rename` with each media reference's decoded name; a string it returns replaces the name.
export function rewriteMedia(html: string, rename: (name: string) => string | undefined): string {
  const swap = (raw: string): string => {
    const next = rename(decodeEntities(raw));
    return next === undefined ? raw : escapeHtml(next);
  };
  return html
    .replace(MEDIA_TAG, (_whole, before: string, dq?: string, dqRest?: string, sq?: string, sqRest?: string, bare?: string, bareRest?: string) => {
      if (dq !== undefined) return `${before}"${swap(dq)}"${dqRest ?? ''}`;
      if (sq !== undefined) return `${before}'${swap(sq)}'${sqRest ?? ''}`;
      return `${before}${swap(bare ?? '')}${bareRest ?? ''}`;
    })
    .replace(SOUND_TAG, (whole, name: string) => {
      const next = rename(decodeEntities(name));
      return next === undefined ? whole : `[sound:${next}]`;
    });
}

const SCHEME = /^[a-z][a-z0-9+.-]*:|^\/\//i; // a full address, not a file in the package

export interface FieldValue {
  value: string;
  ttsLang: string | null; // from [anki:tts lang=zh_CN], as a BCP 47 tag: "zh-CN"
  media: string[]; // Anki file names the value now names by their media/ path
  missing: string[]; // Anki file names the field names that the package doesn't hold
}

const TTS_TAG = /^\[anki:tts([^\]]*)\]([\s\S]*?)\[\/anki:tts\]$/;

// One Anki field to one side value. `mediaPaths` maps every Anki file name in the package to its
// path beside the deck file.
export function fieldToValue(html: string, mediaPaths: ReadonlyMap<string, string>): FieldValue {
  const trimmed = html.trim();
  const tts = TTS_TAG.exec(trimmed);
  if (tts) {
    const lang = /\blang=([^\s\]]+)/.exec(tts[1] ?? '')?.[1];
    return {
      value: `tts:${decodeEntities(stripHtml(tts[2] ?? '')).trim()}`,
      ttsLang: lang ? lang.replace(/_/g, '-') : null,
      media: [],
      missing: [],
    };
  }
  // smiles: and tts: values are kept as written, away from Markdown escaping.
  const plain = decodeEntities(stripHtml(trimmed)).trim();
  if (/^(smiles|tts):/.test(plain)) return { value: plain, ttsLang: null, media: [], missing: [] };
  const media: string[] = [];
  const missing: string[] = [];
  const rewritten = rewriteMedia(trimmed, (name) => {
    if (SCHEME.test(name)) return undefined;
    const path = mediaPaths.get(name);
    if (path === undefined) missing.push(name);
    else media.push(name);
    return path;
  });
  return { value: htmlToMarkdown(rewritten).trim(), ttsLang: null, media, missing };
}

export interface FieldContext {
  tts: string | undefined; // the deck's tts language
  mediaNames: ReadonlyMap<string, string>; // a URL as the deck writes it → its Anki file name
}

export function hanziGrid(text: string): string {
  const cells = [...text].map((c) => `<span class="hanzi-cell">${escapeHtml(c)}</span>`).join('');
  return `<span class="hanzi-grid">${cells}</span>`;
}

function decodeUri(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

// One side value to one Anki field.
export function valueToField(value: string, ctx: FieldContext): string {
  const trimmed = value.trim();
  switch (classifyValue(trimmed)) {
    case 'tts': {
      if (!ctx.tts) return escapeHtml(trimmed);
      const lang = ctx.tts.replace(/-/g, '_');
      return `[anki:tts lang=${lang}]${escapeHtml(trimmed.slice('tts:'.length).trim())}[/anki:tts]`;
    }
    case 'smiles':
      return escapeHtml(trimmed); // Anki can't draw SMILES; the text survives a round trip
    case 'hanzi':
      return hanziGrid(trimmed);
    default:
      return rewriteMedia(markdownToHtml(value), (url) => ctx.mediaNames.get(url) ?? ctx.mediaNames.get(decodeUri(url)));
  }
}

// Template references: {{Field}}, {{filter:Field}}, {{tts zh_CN:Field}}; not sections ({{#Field}},
// {{^Field}}, {{/Field}}) or comments ({{!…}}), and not special fields (FrontSide, Tags, …),
// which aren't in `fields`.
function fieldRefs(template: string, fields: readonly string[]): string[] {
  const found: string[] = [];
  for (const match of template.matchAll(/\{\{([^{}]+)\}\}/g)) {
    const inner = (match[1] ?? '').trim();
    if (/^[#^/!]/.test(inner)) continue;
    const name = inner.slice(inner.lastIndexOf(':') + 1).trim();
    if (fields.includes(name) && !found.includes(name)) found.push(name);
  }
  return found;
}

// A card type as a direction: the first field its front shows is the prompt; the other fields
// either side shows, in order, are revealed. A back that shows no other field reveals them all.
export function templateSides(qfmt: string, afmt: string, fields: readonly string[]): Direction | null {
  const front = fieldRefs(qfmt, fields);
  const prompt = front[0];
  if (prompt === undefined) return null;
  const shown = [...front.slice(1), ...fieldRefs(afmt, fields)].filter(
    (name, i, all) => name !== prompt && all.indexOf(name) === i,
  );
  return { prompt, reveal: shown.length > 0 ? shown : fields.filter((name) => name !== prompt) };
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-fields.test.ts` (17 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 convert between Anki fields and side values, card types and directions

fieldToValue turns a field's HTML into Markdown with Phase 3's htmlToMarkdown,
pointing each img src and [sound:] at media/ by its entity-decoded Anki name
(Anki's own media regexes), reading [anki:tts lang=…] as a tts: value and its
language, and keeping smiles: text out of Markdown escaping; cloze markup
stays as text. valueToField goes back: tts: as Anki's tts tag, smiles: as
escaped text, 1 to 6 Hanzi as grid cells, Markdown through markdownToHtml,
which escapes raw HTML. templateSides reads a card type as a direction: the
first field on the front is the prompt.

The new test failed first with: Failed to resolve import "./apkg-fields"
from "src/convert/apkg-fields.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-fields.ts src/convert/apkg-fields.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 4`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S36, S37 and the spec (its D3 rule: values never inserted as raw HTML); fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 5 consumes `fieldToValue` and `templateSides`; Task 6 `valueToField` and `stripHtml`.
  - **Docs:** none (an internal module).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 5: readApkg: a deck per Anki deck and note type, open.` Message:

```text
docs(plan): 🤖 close Task 4: Convert Anki fields and card types

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, `git commit -F`, check the trailers; then the ledger line `Task 4: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 5: readApkg: a deck per Anki deck and note type

**Tier:** 2 · **Scenarios:** S33, S34, S36

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, the added real-export test ran green on `anki` 26.9.4's exports.

**Files:**
- Create: `src/convert/apkg-read.ts`
- Modify: `src/convert/fixtures/apkg-builder.ts` (whole packages; S33's sample)
- Modify: `src/convert/apkg-real.test.ts` (`readApkg` on Anki's own exports)
- Modify: `docs/architecture.md` (the `src/convert` block's Phase 4 lines)
- Test: `src/convert/apkg-read.test.ts`

**Interfaces:**
- Consumes: Phase 1's `validateDeck`, `Card`, `Deck`, `DeckFormat`, `DeckSettings`, `Direction`, `Issue` (`{ line: number; message: string; card?: number }`); Phase 3's `ImportedDeck` (`{ deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }`) and `ImportResult` (`{ ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] }`) from `src/convert/types.ts`, `fileBase(name: string): string` and `suggestedPath(deckName: string, format?: DeckFormat): string` from `src/convert/paths.ts`; Task 2's `openPackage`, `ApkgError`; Task 3's `readCollection`; Task 4's `fieldToValue`, `templateSides`.
- Produces, in `src/convert/apkg-read.ts`: `readApkg(bytes: Uint8Array): Promise<ImportedDeck[]>`, `readApkgImport(file: File): Promise<ImportResult>` (new; Task 8's `readImport` case), `safeMediaName(name: string): string`. The builder adds `buildApkg(c: FixtureCollection, media: FixtureMedia[], layout: FixtureLayout, options?: PackageOptions): Promise<Uint8Array>`, `SAMPLE`, `SAMPLE_MEDIA`, `UNUSED_NOTETYPES`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** Append to `src/convert/fixtures/apkg-builder.ts`:

```ts
// ---- Whole packages ----

export async function buildApkg(
  c: FixtureCollection,
  media: FixtureMedia[],
  layout: FixtureLayout,
  options: PackageOptions = {},
): Promise<Uint8Array> {
  return buildPackage(await buildCollection(c, layout === 'latest' ? 18 : 11), media, layout, options);
}

const BASIC_REVERSED: FixtureNotetype = {
  id: 1001,
  name: 'Basic (and reversed card)',
  fields: ['Front', 'Back'],
  templates: [
    { name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
    { name: 'Card 2', qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
  ],
};

// S33's package: two decks, three note types (one of them cloze, for S36), media and tags.
export const SAMPLE: FixtureCollection = {
  notetypes: [
    BASIC_REVERSED,
    {
      id: 1002,
      name: 'Chinese',
      fields: ['Hanzi', 'Pinyin', 'English', 'Audio'],
      templates: [
        { name: 'Read', qfmt: '{{Hanzi}}', afmt: '{{FrontSide}}<hr id=answer>{{Pinyin}}<br>{{English}}<br>{{Audio}}' },
        { name: 'Say', qfmt: '{{English}}', afmt: '{{FrontSide}}<hr id=answer>{{Hanzi}}<br>{{Pinyin}}' },
      ],
    },
    {
      id: 1003,
      name: 'Cloze',
      cloze: true,
      fields: ['Text', 'Back Extra'],
      templates: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
    },
  ],
  decks: [
    { id: 1, name: 'Default' },
    { id: 2001, name: 'Languages::Chinese' },
    { id: 2002, name: 'Geography' },
  ],
  notes: [
    { id: 3001, guid: 'g3001', notetypeId: 1002, deckId: 2001, tags: ['hsk1', 'greeting'], fields: ['你好', 'nǐ hǎo', 'hello', '[sound:ni hao.mp3]'] },
    { id: 3002, guid: 'g3002', notetypeId: 1002, deckId: 2001, tags: ['hsk1'], fields: ['谢谢', 'xiè xie', '<b>thank</b> you', ''] },
    { id: 3003, guid: 'g3003', notetypeId: 1001, deckId: 2001, tags: [], fields: ['tea <img src="tea cup.png">', '茶'] },
    { id: 3004, guid: 'g3004', notetypeId: 1003, deckId: 2002, tags: ['capitals'], fields: ['{{c1::Paris}} is the capital of {{c2::France}}', 'Europe'] },
    { id: 3005, guid: 'g3005', notetypeId: 1001, deckId: 2002, tags: [], fields: ['\\(x^2\\) at x = 3', '9'] },
  ],
};

export const SAMPLE_MEDIA: FixtureMedia[] = [
  { name: 'ni hao.mp3', bytes: strToU8('ID3 ni hao') },
  { name: 'tea cup.png', bytes: strToU8('PNG tea cup') },
  { name: 'unused.jpg', bytes: strToU8('JPG unused') },
];

// Note types a real newer export carries whether or not a note uses them.
export const UNUSED_NOTETYPES: FixtureNotetype[] = [
  { ...BASIC_REVERSED, id: 1009, name: 'Basic (type in the answer)', templates: [{ name: 'Card 1', qfmt: '{{Front}}\n\n{{type:Back}}', afmt: '{{Front}}<hr id=answer>{{type:Back}}' }] },
];
```

`src/convert/apkg-read.test.ts` (Review Focus 2 and 3 are its "renames media …" and "keys a deck …" cases):

```ts
import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readApkg, readApkgImport } from './apkg-read';
import {
  buildApkg,
  SAMPLE,
  SAMPLE_MEDIA,
  UNUSED_NOTETYPES,
  type FixtureCollection,
  type FixtureMedia,
  type FixtureNotetype,
} from './fixtures/apkg-builder';

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);
const table = { separator: '\t', html: false, headerLines: true };

// A one-deck collection for the edge cases.
function single(notetype: FixtureNotetype, notes: { fields: string[]; tags?: string[] }[]): FixtureCollection {
  return {
    notetypes: [notetype],
    decks: [{ id: 1, name: 'Default' }, { id: 2, name: 'Edge' }],
    notes: notes.map((n, i) => ({ id: 100 + i, guid: `guid-${i}`, notetypeId: notetype.id, deckId: 2, tags: n.tags ?? [], fields: n.fields })),
  };
}
const FRONT_BACK: FixtureNotetype = {
  id: 7,
  name: 'Basic',
  fields: ['Front', 'Back'],
  templates: [{ name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}<hr id=answer>{{Back}}' }],
};

describe('readApkg, the older layout (S33)', () => {
  it('makes one deck per Anki deck and note type, named and placed by both', async () => {
    const decks = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([
      ['Languages::Chinese · Chinese', 'languages/chinese-chinese.txt'],
      ['Languages::Chinese · Basic (and reversed card)', 'languages/chinese-basic-and-reversed-card.txt'],
      ['Geography · Cloze', 'geography-cloze.txt'],
      ['Geography · Basic (and reversed card)', 'geography-basic-and-reversed-card.txt'],
    ]);
  });

  it('turns fields into sides, card types into directions and tags into a Tags side', async () => {
    const [chinese] = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(chinese?.deck).toEqual({
      format: 'table',
      table,
      settings: {
        deck: 'Languages::Chinese · Chinese',
        sides: ['Hanzi', 'Pinyin', 'English', 'Audio', 'Tags'],
        key: 'Hanzi',
        tags: 'Tags',
        directions: [
          { prompt: 'Hanzi', reveal: ['Pinyin', 'English', 'Audio'] },
          { prompt: 'English', reveal: ['Hanzi', 'Pinyin'] },
        ],
      },
      cards: [
        { values: { Hanzi: '你好', Pinyin: 'nǐ hǎo', English: 'hello', Audio: '[sound:media/ni_hao.mp3]' }, tags: ['hsk1', 'greeting'] },
        { values: { Hanzi: '谢谢', Pinyin: 'xiè xie', English: '**thank** you', Audio: '' }, tags: ['hsk1'] },
      ],
    });
    expect(chinese?.warnings).toEqual([]);
  });

  it('turns HTML into Markdown and puts the media each deck names in media/ beside it, and no others', async () => {
    const decks = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(decks[1]?.deck.cards[0]?.values).toEqual({ Front: 'tea ![](media/tea_cup.png)', Back: '茶' });
    expect(decks.map((d) => [...d.media.keys()])).toEqual([['media/ni_hao.mp3'], ['media/tea_cup.png'], [], []]);
    expect(text(decks[1]?.media.get('media/tea_cup.png'))).toBe('PNG tea cup');
    expect(decks[3]?.deck.cards[0]?.values.Front).toBe('$x^2$ at x = 3');
  });

  it('keeps cloze notes as text with their cloze markup, and says so (S36)', async () => {
    const cloze = (await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2')))[2];
    expect(cloze?.deck.settings.directions).toEqual([{ prompt: 'Text', reveal: ['Back Extra'] }]);
    expect(cloze?.deck.cards).toEqual([
      { values: { Text: '{{c1::Paris}} is the capital of {{c2::France}}', 'Back Extra': 'Europe' }, tags: ['capitals'] },
    ]);
    expect(cloze?.warnings).toEqual([
      { line: 0, message: '"Cloze" is a cloze note type: its cloze markup, such as {{c1::…}}, is kept as text.' },
    ]);
  });

  it('reads the oldest layout, collection.anki2, the same', async () => {
    const legacy2 = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy1'))).toEqual(legacy2);
  });
});

describe('readApkg, the newer layout (S34)', () => {
  it('gives the same decks as the older layout, ignoring unused note types and the stub collection', async () => {
    const older = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    const withUnused = { ...SAMPLE, notetypes: [...SAMPLE.notetypes, ...UNUSED_NOTETYPES] };
    expect(await readApkg(await buildApkg(withUnused, SAMPLE_MEDIA, 'latest'))).toEqual(older);
  });
});

describe('readApkg, awkward input', () => {
  it("renames media whose names URLs and Markdown can't hold, without two files colliding", async () => {
    const media: FixtureMedia[] = [
      { name: 'a b.png', bytes: strToU8('first') },
      { name: 'a_b.png', bytes: strToU8('second') },
      { name: '你好 (1).mp3', bytes: strToU8('third') },
    ];
    const c = single(FRONT_BACK, [{ fields: ['x', '<img src="a b.png"><img src="a_b.png">[sound:你好 (1).mp3]'] }]);
    const [deck] = await readApkg(await buildApkg(c, media, 'legacy2'));
    expect(deck?.deck.cards[0]?.values.Back).toBe('![](media/a_b.png)![](media/a_b-2.png)[sound:media/你好__1_.mp3]');
    expect([...(deck?.media ?? [])].map(([path, bytes]) => [path, text(bytes)])).toEqual([
      ['media/a_b.png', 'first'],
      ['media/a_b-2.png', 'second'],
      ['media/你好__1_.mp3', 'third'],
    ]);
  });

  it('keys a deck whose first field repeats on a later unique field, else on a new Anki ID side', async () => {
    const homographs = single(FRONT_BACK, [{ fields: ['行', 'xíng'] }, { fields: ['行', 'háng'] }]);
    const [keyed] = await readApkg(await buildApkg(homographs, [], 'legacy2'));
    expect(keyed?.deck.settings.key).toBe('Back');
    expect(keyed?.warnings).toEqual([]);

    const twins = single(FRONT_BACK, [{ fields: ['行', 'x'] }, { fields: ['行', 'x'] }]);
    const [anki] = await readApkg(await buildApkg(twins, [], 'legacy2'));
    expect(anki?.deck.settings.sides).toEqual(['Front', 'Back', 'Anki ID']);
    expect(anki?.deck.settings.key).toBe('Anki ID');
    expect(anki?.deck.cards.map((c) => c.values['Anki ID'])).toEqual(['guid-0', 'guid-1']);
    expect(anki?.warnings).toEqual([
      { line: 0, message: "No field is filled in and different on every note, so the key is a new side, Anki ID, holding each note's Anki ID." },
    ]);
  });

  it('keeps the first card type from each side, and the tts language of Anki tts tags', async () => {
    const twice: FixtureNotetype = {
      ...FRONT_BACK,
      templates: [...FRONT_BACK.templates, { name: 'Card 2', qfmt: '<b>{{Front}}</b>', afmt: '{{Back}}' }],
    };
    const [deck] = await readApkg(await buildApkg(single(twice, [{ fields: ['[anki:tts lang=zh_CN]你好[/anki:tts]', 'hello'] }]), [], 'legacy2'));
    expect(deck?.deck.settings.directions).toEqual([{ prompt: 'Front', reveal: ['Back'] }]);
    expect(deck?.deck.settings.tts).toBe('zh-CN');
    expect(deck?.deck.cards[0]?.values.Front).toBe('tts:你好');
    expect(deck?.warnings).toEqual([
      { line: 0, message: 'The card type "Card 2" also starts from Front; only the first card type from each side is kept.' },
    ]);
  });
});

describe('readApkgImport', () => {
  it("gives the Import page the decks, or the file's problem as an error", async () => {
    const good = new File([(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'latest')).slice()], 'sample.apkg');
    const result = await readApkgImport(good);
    expect(result.ok && result.decks.length).toBe(4);
    expect(await readApkgImport(new File([strToU8('not a zip')], 'broken.apkg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'broken.apkg: This file is not an Anki package: it is not a zip archive.' }],
    });
  });
});
```

In `src/convert/apkg-real.test.ts`, add `import { readApkg } from './apkg-read';` after the vitest import, and a third test at the end of the `describe` block:

```ts
  it('readApkg reads both alike: Check::Sub from the reversed note type, Check from the cloze one', async () => {
    const latest = await readApkg(new Uint8Array(readFileSync(join(dir, 'latest.apkg'))));
    expect(await readApkg(new Uint8Array(readFileSync(join(dir, 'legacy.apkg'))))).toEqual(latest);
    expect(latest.map((d) => [d.deck.settings.deck, d.suggestedPath, [...d.media.keys()]])).toEqual([
      ['Check::Sub', 'check/sub.txt', ['media/pic_one.png', 'media/ni_hao.wav']],
      ['Check', 'check.txt', []],
    ]);
    expect(latest[0]?.deck.cards).toEqual([
      { values: { Front: 'hello ![](media/pic_one.png)', Back: '你好 [sound:media/ni_hao.wav]' }, tags: ['greeting', 'hsk1'] },
    ]);
    expect(latest[1]?.deck.cards[0]?.values.Text).toBe('{{c1::Paris}} is the capital of {{c2::France}}');
  });
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-read.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-read" from "src/convert/apkg-read.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-read.ts`:

```ts
import { validateDeck, type Card, type Deck, type DeckFormat, type DeckSettings, type Direction, type Issue } from '../format';
import { readCollection, type AnkiCollection, type AnkiNote, type AnkiNotetype } from './apkg-collection';
import { fieldToValue, templateSides } from './apkg-fields';
import { ApkgError, openPackage } from './apkg-package';
import { fileBase, suggestedPath } from './paths';
import type { ImportedDeck, ImportResult } from './types';

// An .apkg as decks: one deck per Anki deck and note type, fields as sides, card types as
// directions, HTML as Markdown, media under media/ beside the deck, tags in a Tags side.

export async function readApkg(bytes: Uint8Array): Promise<ImportedDeck[]> {
  const pkg = openPackage(bytes);
  const col = await readCollection(pkg.collection);
  const files = new Map(pkg.media.map((m) => [m.name, m.bytes]));
  const paths = mediaPaths(pkg.media.map((m) => m.name));
  const groups = groupNotes(col);
  const perDeck = new Map<string, number>();
  for (const g of groups) perDeck.set(g.deckName, (perDeck.get(g.deckName) ?? 0) + 1);
  const usedPaths = new Set<string>();
  const decks = groups.map((g) => toDeck(g, (perDeck.get(g.deckName) ?? 0) > 1, files, paths, usedPaths));
  decks[0]?.warnings.unshift(...pkg.warnings.map(issue));
  return decks;
}

// The Import page's entry point (readImport's '.apkg' case).
export async function readApkgImport(file: File): Promise<ImportResult> {
  try {
    const decks = await readApkg(new Uint8Array(await file.arrayBuffer()));
    if (decks.length === 0) return { ok: false, errors: [issue(`${file.name} holds no notes.`)] };
    return { ok: true, decks };
  } catch (error) {
    if (error instanceof ApkgError) return { ok: false, errors: [issue(`${file.name}: ${error.message}`)] };
    throw error;
  }
}

const issue = (message: string): Issue => ({ line: 0, message });

// A media file's name as a URL path segment and Markdown link both accept: letters, digits, '.',
// '_' and '-' kept, anything else '_', no leading dot; a second file cleaned to the same name
// gets -2, -3, … before its extension.
export function safeMediaName(name: string): string {
  return name.normalize('NFC').replace(/[^\p{L}\p{N}._-]/gu, '_').replace(/^\./, '_');
}

function mediaPaths(names: string[]): Map<string, string> {
  const taken = new Set<string>();
  const paths = new Map<string, string>();
  for (const name of names) {
    let safe = safeMediaName(name);
    const dot = safe.lastIndexOf('.');
    const stem = dot > 0 ? safe.slice(0, dot) : safe;
    const ext = dot > 0 ? safe.slice(dot) : '';
    for (let n = 2; taken.has(safe); n++) safe = `${stem}-${n}${ext}`;
    taken.add(safe);
    paths.set(name, `media/${safe}`);
  }
  return paths;
}

interface Group {
  deckName: string;
  notetype: AnkiNotetype;
  notes: AnkiNote[];
}

// A note belongs to the deck of its card with the lowest ord; notes with no cards are left out,
// as are note types no note uses (a newer export holds every note type in the collection).
function groupNotes(col: AnkiCollection): Group[] {
  const deckOf = new Map<number, number>();
  for (const card of col.cards) if (!deckOf.has(card.noteId)) deckOf.set(card.noteId, card.deckId);
  const deckNames = new Map(col.decks.map((d) => [d.id, d.name]));
  const notetypes = new Map(col.notetypes.map((n) => [n.id, n]));
  const groups = new Map<string, Group>();
  for (const note of col.notes) {
    const deckId = deckOf.get(note.id);
    const notetype = notetypes.get(note.notetypeId);
    if (deckId === undefined || notetype === undefined) continue;
    const deckName = deckNames.get(deckId) ?? 'Default';
    const k = `${deckName}\u001f${notetype.id}`;
    const group = groups.get(k) ?? { deckName, notetype, notes: [] };
    group.notes.push(note);
    groups.set(k, group);
  }
  return [...groups.values()];
}

function uniqueName(base: string, taken: readonly string[]): string {
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base} ${n}`;
  return name;
}

const isKey = (values: string[]): boolean =>
  values.every((v) => v.trim() !== '') && new Set(values).size === values.length;

function toDeck(
  g: Group,
  manyTypes: boolean,
  files: ReadonlyMap<string, Uint8Array>,
  paths: ReadonlyMap<string, string>,
  usedPaths: Set<string>,
): ImportedDeck {
  const nt = g.notetype;
  const warnings: Issue[] = [];
  const sides = [...nt.fields];
  const media = new Map<string, Uint8Array>();
  const missing = new Set<string>();
  let tts: string | undefined;
  const cards: Card[] = g.notes.map((note) => {
    const values: Record<string, string> = {};
    for (const [i, side] of nt.fields.entries()) {
      const field = fieldToValue(note.fields[i] ?? '', paths);
      values[side] = field.value;
      tts ??= field.ttsLang ?? undefined;
      for (const name of field.media) {
        const path = paths.get(name);
        const bytes = files.get(name);
        if (path !== undefined && bytes !== undefined) media.set(path, bytes);
      }
      for (const name of field.missing) missing.add(name);
    }
    return { values, tags: [...note.tags] };
  });

  // The key: the sort field if every note fills it differently, else the first field that does,
  // else a new side holding each note's Anki ID.
  const candidates = [nt.fields[nt.sortField], ...nt.fields].filter((s): s is string => s !== undefined);
  let key = candidates.find((side) => isKey(cards.map((c) => c.values[side] ?? '')));
  if (key === undefined) {
    key = uniqueName('Anki ID', sides);
    sides.push(key);
    for (const [j, card] of cards.entries()) card.values[key] = g.notes[j]?.guid ?? '';
    warnings.push(
      issue(`No field is filled in and different on every note, so the key is a new side, ${key}, holding each note's Anki ID.`),
    );
  }

  const directions: Direction[] = [];
  for (const t of nt.templates) {
    const d = templateSides(t.qfmt, t.afmt, nt.fields);
    if (d === null) warnings.push(issue(`The card type "${t.name}" shows no field on its front, so it was left out.`));
    else if (directions.some((x) => x.prompt === d.prompt))
      warnings.push(issue(`The card type "${t.name}" also starts from ${d.prompt}; only the first card type from each side is kept.`));
    else directions.push(d);
  }
  if (directions.length === 0) directions.push({ prompt: nt.fields[0] ?? key, reveal: nt.fields.slice(1) });
  if (nt.cloze) warnings.push(issue(`"${nt.name}" is a cloze note type: its cloze markup, such as {{c1::…}}, is kept as text.`));
  for (const name of missing) warnings.push(issue(`The media file "${name}" is named on a card but is not in the package.`));

  const tagsSide = cards.some((c) => c.tags.length > 0) ? uniqueName('Tags', sides) : undefined;
  const name = manyTypes ? `${g.deckName} · ${nt.name}` : g.deckName;
  const settings: DeckSettings = {
    deck: name,
    sides: tagsSide === undefined ? sides : [...sides, tagsSide],
    key,
    directions,
    ...(tts === undefined ? {} : { tts }),
    ...(tagsSide === undefined ? {} : { tags: tagsSide }),
  };
  const format: DeckFormat = cards.some((c) => Object.values(c.values).some((v) => v.includes('\n'))) ? 'blocks' : 'table';
  const deck: Deck = {
    format,
    settings,
    cards,
    ...(format === 'table' ? { table: { separator: '\t', html: false, headerLines: true } } : {}),
  };
  for (const problem of validateDeck(deck)) warnings.push(issue(problem.message));
  return { deck, media, suggestedPath: deckPath(g.deckName, manyTypes ? nt.name : null, format, usedPaths), warnings };
}

// "Languages::Chinese" → languages/chinese.txt; with its note type when the deck has several:
// languages/chinese-basic.txt; a path already taken gets -2, -3, ….
function deckPath(deckName: string, notetypeName: string | null, format: DeckFormat, used: Set<string>): string {
  const levels = deckName.split('::');
  const last = levels.pop() ?? deckName;
  const file = suggestedPath(notetypeName === null ? last : `${last} ${notetypeName}`, format);
  const folders = levels.map((level) => `${fileBase(level)}/`).join('');
  const dot = file.lastIndexOf('.');
  let path = `${folders}${file}`;
  for (let n = 2; used.has(path); n++) path = `${folders}${file.slice(0, dot)}-${n}${file.slice(dot)}`;
  used.add(path);
  return path;
}
```

`docs/architecture.md`: in the `src/convert` block, replace the lines under its `// Phase 4` comment (whatever Phase 3 left there) with:

```ts
// Phase 4 (ImportedDeck and ImportResult are Phase 3's, in src/convert/types.ts)
export function readApkg(bytes: Uint8Array): Promise<ImportedDeck[]>;   // both layouts; one deck per Anki deck and note type
export function readApkgImport(file: File): Promise<ImportResult>;      // readImport's '.apkg' case
export interface ApkgExport { deck: Deck; media: Map<string, Uint8Array> }   // media keyed by the URL the deck's values write
export function writeApkg(decks: ApkgExport[]): Promise<Uint8Array>;    // the older layout: collection.anki21, schema 11
export function ankiGuid(deckName: string, key: string): string;        // stable across exports
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-read.test.ts` (10 passed); `make anki-formats` (`Tests  3 passed (3)`); then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read .apkg packages as decks, one per Anki deck and note type

readApkg opens the package and its collection, groups notes by deck (their
lowest-ord card's) and note type, and makes a deck of each: fields become
sides, card types directions (the first from each side kept), HTML Markdown,
tags a Tags side; media go under media/ with safe names, only those a deck
names. The key is the sort field, else the first field every note fills
differently, else a new Anki ID side. Cloze note types keep their markup as
text, with a note. Both layouts give the same decks, and so do Anki's own
exports (make anki-formats). readApkgImport is the Import page's entry.

The new test failed first with: Failed to resolve import "./apkg-read" from
"src/convert/apkg-read.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-read.ts src/convert/apkg-read.test.ts src/convert/fixtures/apkg-builder.ts \
  src/convert/apkg-real.test.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 5`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34, S36 and the spec's *The editor, import and export*; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 6's round trip and Task 8's import consume `readApkg` and `readApkgImport`; Phase 5's editor opens these decks like any other.
  - **Docs:** `docs/architecture.md` (Step 3); grep the docs for `ImportedDeck` and `readApkg` and fix any line this made untrue.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 6: writeApkg and ankiGuid, checked by Anki's own import, open.`; the spec's S33, S34 and S36 rows `built`. Message:

```text
docs(plan): 🤖 close Task 5: readApkg: a deck per Anki deck and note type

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F`, check the trailers; then the ledger line `Task 5: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 6: writeApkg and ankiGuid, checked by Anki's own import

**Tier:** 2 · **Scenarios:** S35, S37

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, `make anki-roundtrip`'s chain ran green with `anki` 26.9.4: the first import added 4 notes, the second updated 4, 7 cards both times, media and tags kept.

**Files:**
- Create: `src/convert/apkg-write.ts`
- Create: `src/convert/fixtures/sample-decks.ts` (test-only)
- Modify: `scripts/anki_check.py` (the `import` command), `Makefile` (`anki-roundtrip`), `AGENTS.md` (*Commands*)
- Test: `src/convert/apkg-write.test.ts` (S35), `src/convert/apkg-roundtrip.test.ts` (S37), `src/convert/apkg-sample.test.ts` (for `make anki-roundtrip`)

**Interfaces:**
- Consumes: Phase 1's `cardKey(deck, card): string`, `studySides(deck): string[]`, `Deck`, `Direction`, `classifyValue` (S37's test); Phase 3's `markdownToHtml` (S37's test); Task 1's `openDatabase`; Task 3's `SCHEMA_11`; Task 4's `valueToField`, `stripHtml`; Phase 3's `escapeHtml`; Task 5's `readApkg` (S37).
- Produces, in `src/convert/apkg-write.ts`: `interface ApkgExport { deck: Deck; media: Map<string, Uint8Array> }`, `ankiGuid(deckName: string, key: string): string`, `ankiId(seed: string): number`, `ANKI_CSS: string`, `writeApkg(decks: ApkgExport[]): Promise<Uint8Array>`. `src/convert/fixtures/sample-decks.ts`: `HSK`, `HSK_MEDIA`, `REACTIONS`. `make anki-roundtrip`; `scripts/anki_check.py import FIRST SECOND`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/fixtures/sample-decks.ts`:

```ts
// Test-only decks for the .apkg export tests (S35, S37).
import { strToU8 } from 'fflate';
import type { Deck } from '../../format';

export const HSK: Deck = {
  format: 'table',
  table: { separator: '|', html: false, headerLines: true },
  settings: {
    deck: 'HSK 1',
    sides: ['English', 'Hanzi', 'Pinyin', 'Audio', 'Picture', 'Tags'],
    key: 'Hanzi',
    tts: 'zh-CN',
    tags: 'Tags',
    directions: [
      { prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] },
      { prompt: 'English', reveal: ['Hanzi', 'Pinyin', 'Picture'] },
    ],
  },
  cards: [
    { values: { English: 'hello', Hanzi: '你好', Pinyin: 'nǐ hǎo', Audio: 'tts:你好', Picture: '![wave](media/pic.png)' }, tags: ['hsk1', 'greeting'] },
    { values: { English: 'thank you', Hanzi: '谢谢', Pinyin: '**xiè** xie', Audio: '[sound:media/xie.mp3]', Picture: '' }, tags: ['hsk1'] },
    { values: { English: 'squared, as in $x^2$', Hanzi: '平方', Pinyin: 'píng fāng', Audio: '', Picture: '' }, tags: [] },
  ],
};

export const HSK_MEDIA = new Map([
  ['media/pic.png', strToU8('PNG wave')],
  ['media/xie.mp3', strToU8('ID3 xie')],
]);

export const REACTIONS: Deck = {
  format: 'table',
  table: { separator: '|', html: false, headerLines: true },
  settings: {
    deck: 'Named reactions',
    sides: ['Name', 'Reaction'],
    key: 'Name',
    directions: [{ prompt: 'Name', reveal: ['Reaction'] }],
  },
  cards: [{ values: { Name: 'Fischer esterification', Reaction: 'smiles:CC(=O)O.OCC>>CC(=O)OCC.O' }, tags: [] }],
};
```

`src/convert/apkg-write.test.ts` (S35's part that runs without Anki):

```ts
import { strToU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import { ankiGuid, ankiId, writeApkg, type ApkgExport } from './apkg-write';
import { HSK, HSK_MEDIA, REACTIONS } from './fixtures/sample-decks';
import { openDatabase } from './sqlite';

const NOW = new Date('2026-12-01T10:00:00Z');
const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

interface Written {
  files: Record<string, Uint8Array>;
  ver: number;
  models: Record<string, { id: number; name: string; mod: number; sortf: number; css: string; flds: { name: string }[]; tmpls: { name: string; qfmt: string; afmt: string }[] }>;
  decks: Record<string, { name: string }>;
  notes: { id: number; guid: string; mid: number; mod: number; tags: string; flds: string[] }[];
  cards: { nid: number; did: number; ord: number; due: number }[];
}

async function write(decks: ApkgExport[], at = NOW): Promise<Written> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at);
  const files = unzipSync(await writeApkg(decks));
  const collection = files['collection.anki21'];
  if (!collection) throw new Error('no collection.anki21');
  const db = await openDatabase(collection);
  const rows = (sql: string) => db.exec(sql)[0]?.values ?? [];
  const [col] = rows('SELECT ver, models, decks FROM col');
  const written: Written = {
    files,
    ver: Number(col?.[0]),
    models: JSON.parse(String(col?.[1])) as Written['models'],
    decks: JSON.parse(String(col?.[2])) as Written['decks'],
    notes: rows('SELECT id, guid, mid, mod, tags, flds FROM notes ORDER BY id').map(([id, guid, mid, mod, tags, flds]) => ({
      id: Number(id),
      guid: String(guid),
      mid: Number(mid),
      mod: Number(mod),
      tags: String(tags),
      flds: String(flds).split('\u001f'),
    })),
    cards: rows('SELECT nid, did, ord, due FROM cards ORDER BY id').map(([nid, did, ord, due]) => ({
      nid: Number(nid),
      did: Number(did),
      ord: Number(ord),
      due: Number(due),
    })),
  };
  db.close();
  return written;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ankiGuid', () => {
  it('is fixed by the deck name and the key, in Anki’s alphabet', () => {
    expect(ankiGuid('HSK 1', '你好')).toBe('KOCdI4j%(F');
    expect(ankiGuid('HSK 1', '你好')).toBe(ankiGuid('HSK 1', '你好'));
    expect(ankiGuid('HSK 1', '谢谢')).not.toBe(ankiGuid('HSK 1', '你好'));
    expect(ankiGuid('HSK 2', '你好')).not.toBe(ankiGuid('HSK 1', '你好'));
  });
});

describe('writeApkg (S35)', () => {
  it('writes the older layout: collection.anki21 of schema 11, a JSON media map, the media, no meta', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    expect(Object.keys(w.files).sort()).toEqual(['0', '1', 'collection.anki21', 'media']);
    expect(w.ver).toBe(11);
    expect(JSON.parse(text(w.files.media))).toEqual({ 0: 'pic.png', 1: 'xie.mp3' });
    expect([text(w.files['0']), text(w.files['1'])]).toEqual(['PNG wave', 'ID3 xie']);
  });

  it('makes one note type with every side as a field, a card type per direction and the Hanzi grid CSS', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    const nt = w.models[String(ankiId('notetype\u001fHSK 1'))];
    expect(nt?.name).toBe('flashcards: HSK 1');
    expect(nt?.flds.map((f) => f.name)).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio', 'Picture']);
    expect(nt?.sortf).toBe(1);
    expect(nt?.tmpls.map((t) => [t.name, t.qfmt])).toEqual([
      ['From Hanzi', '{{Hanzi}}'],
      ['From English', '{{English}}'],
    ]);
    expect(nt?.tmpls[0]?.afmt).toBe(
      [
        '{{FrontSide}}',
        '',
        '<hr id=answer>',
        '',
        '{{#English}}<div class="side"><div class="side-name">English</div>{{English}}</div>{{/English}}',
        '{{#Pinyin}}<div class="side"><div class="side-name">Pinyin</div>{{Pinyin}}</div>{{/Pinyin}}',
        '{{#Audio}}<div class="side"><div class="side-name">Audio</div>{{Audio}}</div>{{/Audio}}',
      ].join('\n'),
    );
    expect(nt?.css).toContain('.hanzi-cell');
    expect(w.decks[String(ankiId('deck\u001fHSK 1'))]?.name).toBe('HSK 1');
  });

  it('writes a note per card with GUIDs from the deck name and key, its tags, and its media by Anki name', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    expect(w.notes.map((n) => [n.guid, n.tags, n.mod])).toEqual([
      [ankiGuid('HSK 1', '你好'), ' hsk1 greeting ', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '谢谢'), ' hsk1 ', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '平方'), '', NOW.getTime() / 1000],
    ]);
    const [hello, thanks] = w.notes;
    expect(hello?.flds[1]).toContain('class="hanzi-cell"');
    expect(hello?.flds[3]).toBe('[anki:tts lang=zh_CN]你好[/anki:tts]');
    expect(hello?.flds[4]).toContain('src="pic.png"');
    expect(thanks?.flds[3]).toBe('[sound:xie.mp3]');
    expect(w.notes.every((n) => n.id <= NOW.getTime())).toBe(true);
  });

  it('makes a card per note and direction, none for an empty prompt', async () => {
    const noEnglish: Deck = { ...HSK, cards: [{ values: { Hanzi: '好', English: '' }, tags: [] }] };
    const w = await write([{ deck: noEnglish, media: new Map() }]);
    expect(w.cards.map((c) => c.ord)).toEqual([0]);
    expect(w.cards[0]?.did).toBe(ankiId('deck\u001fHSK 1'));
  });

  it('exports again with the same GUIDs and note type and a later mod, so Anki updates the notes', async () => {
    const first = await write([{ deck: HSK, media: HSK_MEDIA }]);
    const later = await write([{ deck: HSK, media: HSK_MEDIA }], new Date(NOW.getTime() + 60_000));
    expect(later.notes.map((n) => [n.guid, n.mid])).toEqual(first.notes.map((n) => [n.guid, n.mid]));
    expect(later.notes.every((n, i) => n.mod > (first.notes[i]?.mod ?? Infinity))).toBe(true);
  });

  it('exports several decks, sharing a media file only when its bytes match', async () => {
    const other: ApkgExport = {
      deck: REACTIONS,
      media: new Map([
        ['img/pic.png', strToU8('PNG another')],
        ['media/xie.mp3', strToU8('ID3 xie')],
      ]),
    };
    const w = await write([{ deck: HSK, media: HSK_MEDIA }, other]);
    expect(JSON.parse(text(w.files.media))).toEqual({ 0: 'pic.png', 1: 'xie.mp3', 2: 'pic-2.png' });
    expect(Object.keys(w.models)).toHaveLength(2);
    expect(w.notes.find((n) => n.guid === ankiGuid('Named reactions', 'Fischer esterification'))?.flds[1]).toBe(
      'smiles:CC(=O)O.OCC&gt;&gt;CC(=O)OCC.O',
    );
  });

  it('refuses two decks with one name', async () => {
    await expect(writeApkg([{ deck: HSK, media: new Map() }, { deck: HSK, media: new Map() }])).rejects.toThrow(
      'Two decks are both named "HSK 1"; rename one to export them together.',
    );
  });
});
```

`src/convert/apkg-roundtrip.test.ts` (S37):

```ts
import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { classifyValue } from '../render/classify';
import { readApkg } from './apkg-read';
import { writeApkg } from './apkg-write';
import { HSK, HSK_MEDIA, REACTIONS } from './fixtures/sample-decks';
import { markdownToHtml } from './html';

const entries = (media: Map<string, Uint8Array> | undefined) =>
  [...(media ?? [])].map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]);

// Markdown may come back spelled differently (`*a*` as `_a_`); it must mean the same.
const same = (value: string) => (classifyValue(value) === 'markdown' ? markdownToHtml(value) : value);

describe('an .apkg exported, then imported here (S37)', () => {
  it('keeps the sides, directions, key, tts, tags and media', async () => {
    const [hsk, reactions] = await readApkg(
      await writeApkg([
        { deck: HSK, media: HSK_MEDIA },
        { deck: REACTIONS, media: new Map() },
      ]),
    );
    expect(hsk?.deck.settings).toEqual(HSK.settings);
    expect(reactions?.deck.settings).toEqual(REACTIONS.settings);
    expect(hsk?.deck.cards.map((c) => c.tags)).toEqual(HSK.cards.map((c) => c.tags));
    for (const [i, card] of HSK.cards.entries()) {
      for (const [side, value] of Object.entries(card.values)) {
        expect(same(hsk?.deck.cards[i]?.values[side] ?? '')).toBe(same(value));
      }
    }
    expect(reactions?.deck.cards[0]?.values.Reaction).toBe('smiles:CC(=O)O.OCC>>CC(=O)OCC.O');
    expect(entries(hsk?.media)).toEqual(entries(HSK_MEDIA));
    expect([hsk?.suggestedPath, reactions?.suggestedPath]).toEqual(['hsk-1.txt', 'named-reactions.txt']);
    expect(hsk?.warnings).toEqual([]);
  });

  it('brings media kept outside media/ back into media/, with the values naming it', async () => {
    const deck = { ...HSK, cards: [{ values: { Hanzi: '谢谢', English: 'thanks', Audio: '[sound:audio/xie.mp3]' }, tags: [] }] };
    const [back] = await readApkg(await writeApkg([{ deck, media: new Map([['audio/xie.mp3', strToU8('ID3 xie')]]) }]));
    expect(back?.deck.cards[0]?.values.Audio).toBe('[sound:media/xie.mp3]');
    expect(entries(back?.media)).toEqual([['media/xie.mp3', 'ID3 xie']]);
  });
});
```

`src/convert/apkg-sample.test.ts`:

```ts
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import { writeApkg } from './apkg-write';
import { HSK, HSK_MEDIA, REACTIONS } from './fixtures/sample-decks';

// `make anki-roundtrip` sets APKG_OUT to a temporary folder: this file writes first.apkg, and a
// minute later second.apkg with one card changed, for scripts/anki_check.py to import into Anki's
// own code. Every other run skips it.
const out = process.env.APKG_OUT ?? '';

afterEach(() => {
  vi.useRealTimers();
});

describe.runIf(out !== '')('two exports for Anki to import', () => {
  it('writes first.apkg and second.apkg', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const decks = (hsk: Deck) => [
      { deck: hsk, media: HSK_MEDIA },
      { deck: REACTIONS, media: new Map<string, Uint8Array>() },
    ];
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    writeFileSync(join(out, 'first.apkg'), await writeApkg(decks(HSK)));
    const changed: Deck = {
      ...HSK,
      cards: HSK.cards.map((c) => (c.values.Hanzi === '你好' ? { ...c, values: { ...c.values, English: 'hello there' } } : c)),
    };
    vi.setSystemTime(new Date('2026-12-01T10:01:00Z'));
    writeFileSync(join(out, 'second.apkg'), await writeApkg(decks(changed)));
    expect(statSync(join(out, 'second.apkg')).size).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-write.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-write" from "src/convert/apkg-write.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-write.ts`:

```ts
import { strToU8, zipSync, type Zippable } from 'fflate';
import { cardKey, studySides, type Deck, type Direction } from '../format';
import { SCHEMA_11 } from './anki-schema';
import { stripHtml, valueToField } from './apkg-fields';
import { escapeHtml } from './html';
import { openDatabase } from './sqlite';

// Decks as an .apkg in the older layout (collection.anki21, schema 11, a JSON media map), which
// current Anki imports: one note type per deck with every side but the tags side as a field, a
// card type per direction, notes tagged from the tags side, GUIDs from the deck name and key.

export interface ApkgExport {
  deck: Deck;
  media: Map<string, Uint8Array>; // URLs as the deck's values write them → bytes
}

const MASK_64 = (1n << 64n) - 1n;

function fnv1a64(text: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of strToU8(text)) hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & MASK_64;
  return hash;
}

// Anki's own GUID alphabet (rslib/src/notes/mod.rs, base91_u64).
const GUID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&()*+,-./:;<=>?@[]^_`{|}~';

// Anki matches an imported note to one it has by GUID (apkg/import/notes.rs), so a GUID made
// from the deck name and the key makes a later export update the notes the first one added.
export function ankiGuid(deckName: string, key: string): string {
  let n = fnv1a64(`${deckName}\u001f${key}`);
  let guid = '';
  while (n > 0n) {
    guid = GUID_ALPHABET.charAt(Number(n % 91n)) + guid;
    n /= 91n;
  }
  return guid === '' ? 'a' : guid;
}

// A stable id for a deck's note type and Anki deck, in the range of Anki's own millisecond ids
// (2001 to 2017), so a later export names the same note type.
export function ankiId(seed: string): number {
  return 1_000_000_000_000 + Number(fnv1a64(seed) % 500_000_000_000n);
}

export const ANKI_CSS = `.card {
  font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 22px;
  text-align: center;
  color: #1d1d1f;
  background-color: #ffffff;
}
.card.nightMode, .night_mode .card { color: #f2f2f2; background-color: #1e1e1e; }
.side { margin: 0.8em 0; }
.side-name { font-size: 0.6em; letter-spacing: 0.05em; text-transform: uppercase; opacity: 0.6; }
.hanzi-grid { display: inline-flex; gap: 0.15em; }
.hanzi-cell {
  display: inline-block;
  width: 1.5em;
  height: 1.5em;
  line-height: 1.5em;
  font-size: 2.4em;
  border: 2px solid #c0392b;
  background-image:
    linear-gradient(to right, transparent calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% + 0.5px), transparent calc(50% + 0.5px)),
    linear-gradient(to bottom, transparent calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% + 0.5px), transparent calc(50% + 0.5px));
}
`;

function answerFormat(reveal: string[]): string {
  const sides = reveal.map(
    (side) => `{{#${side}}}<div class="side"><div class="side-name">${escapeHtml(side)}</div>{{${side}}}</div>{{/${side}}}`,
  );
  return ['{{FrontSide}}', '', '<hr id=answer>', '', ...sides].join('\n');
}

// Anki's default deck options (rslib/src/deckconfig/schema11.rs), with the keys schema 11 requires.
const DECK_CONFIG = {
  id: 1,
  mod: 0,
  name: 'Default',
  usn: 0,
  maxTaken: 60,
  autoplay: true,
  timer: 0,
  replayq: true,
  dyn: false,
  new: { bury: false, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 0], order: 1, perDay: 20 },
  rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 },
  lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 },
};

function deckJson(id: number, name: string, now: number) {
  return {
    id,
    name,
    mod: now,
    usn: -1,
    lrnToday: [0, 0],
    revToday: [0, 0],
    newToday: [0, 0],
    timeToday: [0, 0],
    collapsed: false,
    browserCollapsed: false,
    desc: '',
    dyn: 0,
    conf: 1,
    extendNew: 0,
    extendRev: 0,
  };
}

// Anki keeps media in one flat folder: each file takes its URL's last segment as its name, and a
// different file with a name already taken gets -2, -3, … before its extension.
class MediaFiles {
  readonly files: { name: string; bytes: Uint8Array }[] = [];

  add(media: Map<string, Uint8Array>): Map<string, string> {
    const names = new Map<string, string>();
    for (const [url, bytes] of media) {
      const base = ankiMediaName(url);
      const dot = base.lastIndexOf('.');
      let name = base;
      for (let n = 2; ; n++) {
        const existing = this.files.find((f) => f.name === name);
        if (existing === undefined) {
          this.files.push({ name, bytes });
          break;
        }
        if (sameBytes(existing.bytes, bytes)) break;
        name = dot > 0 ? `${base.slice(0, dot)}-${n}${base.slice(dot)}` : `${base}-${n}`;
      }
      names.set(url, name);
    }
    return names;
  }
}

function ankiMediaName(url: string): string {
  const path = url.split(/[?#]/)[0] ?? url;
  let last = path.slice(path.lastIndexOf('/') + 1);
  try {
    last = decodeURIComponent(last);
  } catch {
    // keep it as written
  }
  return last.replace(/[\\/:*?"<>|[\]^]/g, '_') || 'media';
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

// Notes and cards get ids from about a day before now: Anki rewrites ids later than tomorrow.
const ID_BASE_OFFSET = 100_000_000;

export async function writeApkg(decks: ApkgExport[]): Promise<Uint8Array> {
  if (decks.length === 0) throw new Error('Choose at least one deck to export.');
  const names = decks.map((d) => d.deck.settings.deck);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) throw new Error(`Two decks are both named "${twice}"; rename one to export them together.`);

  const nowMs = Date.now();
  const now = Math.floor(nowMs / 1000);
  const idBase = nowMs - ID_BASE_OFFSET;
  const mediaFiles = new MediaFiles();
  const models: Record<string, unknown> = {};
  const ankiDecks: Record<string, unknown> = { 1: deckJson(1, 'Default', now) };
  const notes: (number | string)[][] = [];
  const cards: (number | string)[][] = [];

  for (const { deck, media } of decks) {
    const name = deck.settings.deck;
    const fields = studySides(deck);
    if (fields.length === 0) throw new Error(`The deck "${name}" has no sides to export.`);
    const ntid = ankiId(`notetype\u001f${name}`);
    const did = ankiId(`deck\u001f${name}`);
    const mediaNames = mediaFiles.add(media);
    const valid = deck.settings.directions.filter((d) => fields.includes(d.prompt));
    const directions: Direction[] = valid.length > 0 ? valid : [{ prompt: fields[0] ?? '', reveal: fields.slice(1) }];
    const sortField = Math.max(0, fields.indexOf(deck.settings.key));
    models[String(ntid)] = {
      id: ntid,
      name: `flashcards: ${name}`,
      type: 0,
      mod: now,
      usn: -1,
      sortf: sortField,
      did,
      tmpls: directions.map((d, ord) => ({
        name: `From ${d.prompt}`,
        ord,
        qfmt: `{{${d.prompt}}}`,
        afmt: answerFormat(d.reveal.filter((side) => side !== d.prompt && fields.includes(side))),
        bqfmt: '',
        bafmt: '',
        did: null,
        bfont: '',
        bsize: 0,
      })),
      flds: fields.map((field, ord) => ({ name: field, ord, sticky: false, rtl: false, font: 'Arial', size: 20 })),
      css: ANKI_CSS,
      latexPre: '',
      latexPost: '',
      latexsvg: false,
      req: directions.map((d, ord) => [ord, 'any', [fields.indexOf(d.prompt)]]),
    };
    ankiDecks[String(did)] = deckJson(did, name, now);

    for (const card of deck.cards) {
      const nid = idBase + notes.length;
      const position = notes.length + 1;
      const html = fields.map((field) => valueToField(card.values[field] ?? '', { tts: deck.settings.tts, mediaNames }));
      const tags = card.tags.filter((tag) => tag !== '');
      // sfld and csum: Anki recomputes both when it adds or updates a note (notes/mod.rs).
      notes.push([nid, ankiGuid(name, cardKey(deck, card)), ntid, now, -1, tags.length > 0 ? ` ${tags.join(' ')} ` : '', html.join('\u001f'), stripHtml(html[sortField] ?? ''), 0, 0, '']);
      for (const [ord, d] of directions.entries()) {
        if ((card.values[d.prompt] ?? '').trim() === '') continue; // Anki makes no card with an empty front
        cards.push([idBase + cards.length, nid, did, ord, now, -1, 0, 0, position, 0, 0, 0, 0, 0, 0, 0, 0, '']);
      }
    }
  }

  const first = decks[0]?.deck.settings.deck ?? '';
  const conf = {
    schedVer: 2,
    nextPos: notes.length + 1,
    curModel: ankiId(`notetype\u001f${first}`),
    curDeck: ankiId(`deck\u001f${first}`),
    activeDecks: [ankiId(`deck\u001f${first}`)],
  };
  const db = await openDatabase();
  try {
    db.run(SCHEMA_11);
    db.run('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)', [
      Math.floor(nowMs / 86_400_000) * 86_400,
      nowMs,
      nowMs,
      JSON.stringify(conf),
      JSON.stringify(models),
      JSON.stringify(ankiDecks),
      JSON.stringify({ 1: DECK_CONFIG }),
      '{}',
    ]);
    const noteRow = db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const row of notes) noteRow.run(row);
    noteRow.free();
    const cardRow = db.prepare('INSERT INTO cards VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const row of cards) cardRow.run(row);
    cardRow.free();
    const zip: Zippable = {
      'collection.anki21': [db.export(), { level: 6 }],
      media: [strToU8(JSON.stringify(Object.fromEntries(mediaFiles.files.map((f, i) => [String(i), f.name])))), { level: 0 }],
    };
    for (const [i, f] of mediaFiles.files.entries()) zip[String(i)] = [f.bytes, { level: 0 }];
    return zipSync(zip);
  } finally {
    db.close();
  }
}
```

`scripts/anki_check.py`, the whole file now (the `import` command added):

```python
# /// script
# requires-python = ">=3.10"
# dependencies = ["anki==26.9.4"]
# ///
"""Check flashcards' .apkg code against Anki's own code: the `anki` package is Anki's Rust core.

  export DIR            make a small collection (two decks, two note types, a picture, a sound,
                        tags, a cloze) and export it as DIR/latest.apkg (the newer layout) and
                        DIR/legacy.apkg ("Support older Anki versions")
  import FIRST SECOND   import two exports of the same decks into a fresh collection, in order,
                        and check the second updates the first's notes instead of adding copies

Run it through the Makefile: `make anki-formats` and `make anki-roundtrip`.
"""

import io
import json
import math
import os
import struct
import sys
import tempfile
import wave
import zipfile
import zlib

from anki.collection import (
    Collection,
    ExportAnkiPackageOptions,
    ImportAnkiPackageOptions,
    ImportAnkiPackageRequest,
)


def red_square_png() -> bytes:
    """A 16 by 16 red PNG, so the picture is visible when checked by eye in Anki."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(kind + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)

    header = struct.pack(">IIBBBBB", 16, 16, 8, 2, 0, 0, 0)
    rows = b"".join(b"\x00" + b"\xc0\x39\x2b" * 16 for _ in range(16))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(rows))
        + chunk(b"IEND", b"")
    )


def tone_wav() -> bytes:
    """A 0.3 second 440 Hz tone, so the sound is audible when checked by ear in Anki."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(8000)
        out.writeframes(
            b"".join(
                struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / 8000)))
                for i in range(2400)
            )
        )
    return buffer.getvalue()


def export(out_dir: str) -> int:
    os.makedirs(out_dir, exist_ok=True)
    col = Collection(os.path.join(tempfile.mkdtemp(), "check.anki2"))
    try:
        note = col.new_note(col.models.by_name("Basic (and reversed card)"))
        note["Front"] = 'hello <img src="pic one.png">'
        note["Back"] = "你好 [sound:ni hao.wav]"
        note.tags = ["greeting", "hsk1"]
        col.add_note(note, col.decks.id("Check::Sub"))
        note = col.new_note(col.models.by_name("Cloze"))
        note["Text"] = "{{c1::Paris}} is the capital of {{c2::France}}"
        note["Back Extra"] = "geography"
        col.add_note(note, col.decks.id("Check"))
        with open(os.path.join(col.media.dir(), "pic one.png"), "wb") as f:
            f.write(red_square_png())
        with open(os.path.join(col.media.dir(), "ni hao.wav"), "wb") as f:
            f.write(tone_wav())
        for legacy, name in ((False, "latest.apkg"), (True, "legacy.apkg")):
            col.export_anki_package(
                out_path=os.path.join(out_dir, name),
                options=ExportAnkiPackageOptions(
                    with_scheduling=False,
                    with_deck_configs=False,
                    with_media=True,
                    legacy=legacy,
                ),
                limit=None,
            )
    finally:
        col.close()
    print(f"exported latest.apkg and legacy.apkg to {out_dir}")
    return 0


def import_twice(first: str, second: str) -> int:
    failures: list[str] = []
    col = Collection(os.path.join(tempfile.mkdtemp(), "check.anki2"))
    try:
        counts = []
        for label, path in (("first", first), ("second", second)):
            log = col.import_anki_package(
                ImportAnkiPackageRequest(
                    package_path=path,
                    options=ImportAnkiPackageOptions(
                        with_scheduling=False, with_deck_configs=False
                    ),
                )
            ).log
            counts.append((col.note_count(), col.card_count()))
            print(
                f"{label} import: found {log.found_notes}, new {len(log.new)}, "
                f"updated {len(log.updated)}, duplicate {len(log.duplicate)}, "
                f"conflicting {len(log.conflicting)}; the collection holds "
                f"{col.note_count()} notes and {col.card_count()} cards"
            )
            if label == "first" and len(log.new) != log.found_notes:
                failures.append("the first import did not add every note")
            if label == "second" and (
                len(log.updated) != log.found_notes
                or len(log.new) > 0
                or len(log.duplicate) > 0
                or len(log.conflicting) > 0
            ):
                failures.append("the second import did not update every note in place")
        if counts[0] != counts[1]:
            failures.append(f"notes and cards went from {counts[0]} to {counts[1]}")
        with zipfile.ZipFile(second) as package:
            names = json.loads(package.read("media"))
        missing = sorted(
            name
            for name in names.values()
            if not os.path.exists(os.path.join(col.media.dir(), name))
        )
        if missing:
            failures.append(f"media missing after the import: {missing}")
        for note_id in col.find_notes(""):
            note = col.get_note(note_id)
            cards = [card.template()["name"] for card in note.cards()]
            print(f"  {note.note_type()['name']}: {dict(note.items())} tags {note.tags} cards {cards}")
    finally:
        col.close()
    for failure in failures:
        print(f"FAIL: {failure}")
    return 1 if failures else 0


def main(argv: list[str]) -> int:
    if len(argv) == 2 and argv[0] == "export":
        return export(argv[1])
    if len(argv) == 3 and argv[0] == "import":
        return import_twice(argv[1], argv[2])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
```

`Makefile`: add `anki-roundtrip` to the `.PHONY` line, and after `anki-formats`:

```make
anki-roundtrip: node_modules ## Export two .apkg files with this app's writer, import both with Anki's own code, and check the second updates the first
	@dir=$$(mktemp -d); \
	APKG_OUT="$$dir" npx vitest run src/convert/apkg-sample.test.ts && \
	uv run --quiet --script scripts/anki_check.py import "$$dir/first.apkg" "$$dir/second.apkg"
```

`AGENTS.md`, *Commands*: the Phase 4 sentence becomes "Phase 4 adds `make anki-formats` and `make anki-roundtrip`, which check the `.apkg` reader and writer against Anki's own code (the `anki` Python package, run by `uv`)."

- [ ] **Step 4: Run the tests, then Anki's import.** `make test ARGS=src/convert/apkg-write.test.ts` (8 passed) and `make test ARGS=src/convert/apkg-roundtrip.test.ts` (2 passed). `make anki-roundtrip`. Expected:

```text
first import: found 4, new 4, updated 0, duplicate 0, conflicting 0; the collection holds 4 notes and 7 cards
second import: found 4, new 0, updated 4, duplicate 0, conflicting 0; the collection holds 4 notes and 7 cards
```

then each note, the first `flashcards: HSK 1` note's English reading `hello there`, and no `FAIL:` line (the command exits 0).

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 write decks as .apkg packages Anki updates in place

writeApkg writes the older layout (collection.anki21 at schema 11, a JSON
media map) with a note type per deck: every side but the tags side a field,
a card type per direction (front the prompt, back each revealed side under
its name), the Hanzi grid in its CSS. Notes carry GUIDs from ankiGuid(deck
name, key), tags from the tags side and the export time as mod, so Anki
updates them on a later import (same GUID, same note type, newer mod). Media
go flat by file name, -2 on a clash. make anki-roundtrip imports two exports
with Anki's own code and checks the second updated every note.

The new test failed first with: Failed to resolve import "./apkg-write" from
"src/convert/apkg-write.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-write.ts src/convert/apkg-write.test.ts src/convert/apkg-roundtrip.test.ts \
  src/convert/apkg-sample.test.ts src/convert/fixtures/sample-decks.ts scripts/anki_check.py \
  Makefile AGENTS.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 6`.

- [ ] **Step 7: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S35, S37 and the spec's *Export* line; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 9 consumes `writeApkg`; Task 10 (Dan's check) relies on `make anki-roundtrip` having passed.
  - **Docs:** AGENTS.md's *Commands* (Step 3).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 7: Let the policy compile WebAssembly, open.`; the spec's S37 row `built`, S35 stays `planned` until Task 9. Message:

```text
docs(plan): 🤖 close Task 6: writeApkg and ankiGuid, checked by Anki's own import

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F`, check the trailers; then the ledger line `Task 6: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 7: Let the policy compile WebAssembly

**Tier:** 1 · **Scenarios:** S33, S35 (their browser path: sql.js is WebAssembly)

Listing run: at Phase 4's start (consumes code from Phases 1–3). The failure this fixes was seen while planning: a Vite 8.3.8 build loading sql.js's inline build under `script-src 'self'`, in Chromium, gave "CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self'"", and loaded with `'wasm-unsafe-eval'` added.

`'wasm-unsafe-eval'` lets the site's own scripts compile WebAssembly. It does not allow `eval` or `new Function`, and scripts still load only from the site: the policy's rule "allows scripts only from the site" stands.

**Files:**
- Modify: `src/csp.ts` (`script-src` only)
- Modify: `src/csp.test.ts` (the `script-src` expectation; one new test)
- Create: `e2e/wasm.spec.ts`
- Modify: the spec (*Deck repos, tokens and security*, the policy's line)

**Interfaces:**
- Consumes: Phase 1's `CONTENT_SECURITY_POLICY` (`src/csp.ts`, a string injected as a `<meta>` at build time only) and `src/csp.test.ts`, which parses it into directives and pins `script-src` to exactly `["'self'"]`; Phase 3's `worker-src 'self' blob:`.
- Produces: `script-src 'self' 'wasm-unsafe-eval'`; every other directive as Phases 1 and 3 left it.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** In `src/csp.test.ts`, change the `script-src` assertion's expected sources from `["'self'"]` to `["'self'", "'wasm-unsafe-eval'"]`, keep the test that no directive holds `'unsafe-eval'`, and add this test (the file already imports `CONTENT_SECURITY_POLICY`, `it` and `expect`):

```ts
it("lets the site's own scripts compile WebAssembly, for sql.js, and nothing evaluate strings", () => {
  const directives = new Map(
    CONTENT_SECURITY_POLICY.split(';')
      .map((part) => part.trim().split(/\s+/))
      .filter((words) => words[0] !== undefined && words[0] !== '')
      .map(([name, ...sources]) => [name ?? '', sources] as const),
  );
  expect(directives.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
  expect([...directives.values()].flat()).not.toContain("'unsafe-eval'");
});
```

`e2e/wasm.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

// sql.js, which reads and writes .apkg files, is WebAssembly, so the built page's policy must let
// the site's own scripts compile it.
test('the built page may compile WebAssembly', async ({ page }) => {
  await page.goto('#/about');
  const outcome = await page.evaluate(async () => {
    // The smallest module there is: the magic number and version 1.
    const module = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    return WebAssembly.compile(module).then(
      () => 'compiled',
      (error: unknown) => String(error),
    );
  });
  expect(outcome).toBe('compiled');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/csp.test.ts`. Expected: FAIL on the `script-src` assertion, `expected [ "'self'" ] to deeply equal [ "'self'", "'wasm-unsafe-eval'" ]`. `make e2e ARGS=e2e/wasm.spec.ts`. Expected: FAIL, `Expected: "compiled"`, `Received: "CompileError: WebAssembly.compile(): … violates the following Content Security policy directive …"`.

- [ ] **Step 3: Write the code.** In `src/csp.ts`, `script-src 'self'` becomes `script-src 'self' 'wasm-unsafe-eval'`; nothing else changes, so with Phase 1's and Phase 3's directives the policy reads:

```text
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline';
img-src 'self' https: data: blob:; media-src 'self' https: blob:; font-src 'self' data:;
connect-src 'self' https://api.github.com; worker-src 'self' blob:; manifest-src 'self';
object-src 'none'; base-uri 'self'; form-action 'none'
```

The spec, *Deck repos, tokens and security*: "the `<meta>` policy allows scripts only from the site and requests only to GitHub" becomes "the `<meta>` policy allows scripts only from the site (which may compile WebAssembly, `'wasm-unsafe-eval'`, for `sql.js`) and requests only to GitHub".

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/csp.test.ts`, `make e2e ARGS=e2e/wasm.spec.ts`, then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(csp): 🤖 let the site's own scripts compile WebAssembly

sql.js, which reads and writes .apkg files in the browser, is WebAssembly,
and under script-src 'self' Chromium refuses to compile it. script-src gains
'wasm-unsafe-eval' and nothing else: scripts still load only from the site,
and eval and new Function stay refused ('unsafe-eval' is in no directive,
which the test keeps checking). An e2e test compiles a module in the built
page. The spec's policy line says so.

The new tests failed first with: expected [ "'self'" ] to deeply equal [
"'self'", "'wasm-unsafe-eval'" ], and Received: "CompileError:
WebAssembly.compile(): … violates the following Content Security policy
directive".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/csp.ts src/csp.test.ts e2e/wasm.spec.ts docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 7`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 1):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task and the spec's D3 section; plus the security checklist, one line each under `Rounds:`: secrets (none touched), permissions (`wasm-unsafe-eval` grants WebAssembly compilation only, to scripts already allowed), network exposure (no source or host added), failing closed (`'unsafe-eval'` still absent, tested), injection (deck text still never reaches a script; the policy still blocks inline and foreign scripts), logging (none). At most one re-review.
  - **Forward:** Tasks 8 and 9 run sql.js in the built page and rely on this.
  - **Docs:** the spec's policy line (Step 3); grep the docs for `script-src` and fix any line it made untrue.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 8: .apkg on the Import page, open.` Message:

```text
docs(plan): 🤖 close Task 7: Let the policy compile WebAssembly

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 1
Rounds: <Matt's code-review, Standards and Spec in two subagents; the security checklist's six lines; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 7: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 8: .apkg on the Import page

**Tier:** 2 · **Scenarios:** S33, S34

Listing run: at Phase 4's start (consumes code from Phases 1–3).

Phase 3's Import page needs no change: it previews whatever `readImport` returns, and its "Study on this device" and "Save to a repo" already store or commit each `ImportedDeck`'s media beside the deck.

**Files:**
- Modify: `src/convert/import.ts` (the `.apkg` case), `src/convert/index.ts` (the barrel)
- Test: `src/convert/import-apkg.test.ts`, `e2e/apkg.spec.ts`

**Interfaces:**
- Consumes: Phase 3's `IMPORT_EXTENSIONS: string[]` and `readImport(file: File): Promise<ImportResult>` (`src/convert/import.ts`: `readImport` lower-cases the extension and calls `readAny`, a switch, inside a try/catch), the barrel `src/convert/index.ts`, and its Import page: the file input labelled "Choose a file", an `article` named `Preview of <deck>` per deck with a `<p>` reading `<n> cards · sides: <sides> · key: <key>`, a `list` named "Import warnings", a table of the first cards, the "Study on this device" button and its status text `On this device now: <names>.`; Phase 1's e2e conventions (`page.goto('#/…')`, `test.use({ serviceWorkers: 'block' })`); Task 5's `readApkgImport`; the builder's `buildApkg`, `SAMPLE`, `SAMPLE_MEDIA`.
- Produces: `.apkg` in `IMPORT_EXTENSIONS`; `readApkg` and `readApkgImport` in the barrel.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/import-apkg.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildApkg, SAMPLE, SAMPLE_MEDIA } from './fixtures/apkg-builder';
import { IMPORT_EXTENSIONS, readImport } from './import';

describe("readImport's .apkg case", () => {
  it('accepts .apkg files, whatever the extension’s case, and reads one deck per Anki deck and note type', async () => {
    expect(IMPORT_EXTENSIONS).toContain('.apkg');
    const file = new File([(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2')).slice()], 'Sample.APKG');
    const result = await readImport(file);
    expect(result.ok && result.decks.map((d) => d.deck.settings.deck)).toEqual([
      'Languages::Chinese · Chinese',
      'Languages::Chinese · Basic (and reversed card)',
      'Geography · Cloze',
      'Geography · Basic (and reversed card)',
    ]);
  });

  it('turns a damaged package into an import error, not a crash', async () => {
    expect(await readImport(new File(['not a zip'], 'broken.apkg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'broken.apkg: This file is not an Anki package: it is not a zip archive.' }],
    });
  });
});
```

`e2e/apkg.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { buildApkg, SAMPLE, SAMPLE_MEDIA } from '../src/convert/fixtures/apkg-builder';

test.use({ serviceWorkers: 'block' });

// S33's package in the newer layout (S34), built here with sql.js and the test zstd encoder.
async function importSample(page: Page): Promise<void> {
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({
    name: 'sample.apkg',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'latest')),
  });
}

test('an .apkg is previewed deck by deck, then studied on this device (S33, S34)', async ({ page }) => {
  await importSample(page);
  await expect(page.getByRole('article')).toHaveCount(4);
  const chinese = page.getByRole('article', { name: 'Preview of Languages::Chinese · Chinese' });
  await expect(chinese.getByText('2 cards · sides: Hanzi, Pinyin, English, Audio, Tags · key: Hanzi')).toBeVisible();
  await expect(chinese.getByRole('cell', { name: '谢谢' })).toBeVisible();
  const cloze = page.getByRole('article', { name: 'Preview of Geography · Cloze' });
  await expect(cloze.getByRole('list', { name: 'Import warnings' })).toContainText('is kept as text');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText(/^On this device now: Languages::Chinese · Chinese, /)).toBeVisible();
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/convert/import-apkg.test.ts`. Expected: FAIL, `expected [ '.txt', '.md', '.csv', '.tsv', '.xlsx' ] to include '.apkg'`. `make e2e ARGS=e2e/apkg.spec.ts`. Expected: FAIL, the file input refuses nothing but `readImport` answers that `.apkg` isn't a format it reads, so `expect(page.getByRole('article')).toHaveCount(4)` times out with `Received: 0`.

- [ ] **Step 3: Write the code.** In `src/convert/import.ts`, import the reader:

```ts
import { readApkgImport } from './apkg-read';
```

add `'.apkg'` at the end of `IMPORT_EXTENSIONS`:

```ts
export const IMPORT_EXTENSIONS: string[] = ['.txt', '.md', '.csv', '.tsv', '.xlsx', '.apkg'];
```

and a case in `readAny`'s switch (which `readImport` wraps in its try/catch), before its `default`:

```ts
    case '.apkg':
      return readApkgImport(file);
```

In `src/convert/index.ts`, add:

```ts
export { readApkg, readApkgImport } from './apkg-read';
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/import-apkg.test.ts` (2 passed), `make e2e ARGS=e2e/apkg.spec.ts` (1 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(import): 🤖 import .apkg packages on the Import page

readImport reads .apkg files through readApkgImport, so the Import page
previews each Anki deck and note type as its own deck, warnings included,
and studies them on this device or saves them to a repo with their media
beside them, as it does any import. An e2e test imports a newer-layout
package built in the test, checks the four previews, and studies them here.

The new tests failed first with: expected [ '.txt', '.md', '.csv', '.tsv',
'.xlsx' ] to include '.apkg', and the e2e's four previews never appearing
(Received: 0).

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/import.ts src/convert/index.ts src/convert/import-apkg.test.ts e2e/apkg.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 8`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34 and the spec's *Import* line ("A preview comes first"); fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 9 extends `e2e/apkg.spec.ts`; Phase 5's editor opens imported decks like any other.
  - **Docs:** the Guide's or About's list of import formats, if Phase 3 wrote one, gains `.apkg`; grep the docs for `IMPORT_EXTENSIONS` and ".xlsx" lists of import formats.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 9: .apkg on the Export page, open.` Message:

```text
docs(plan): 🤖 close Task 8: .apkg on the Import page

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 8: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 9: .apkg on the Export page

**Tier:** 2 · **Scenarios:** S35, S37

Listing run: at Phase 4's start (consumes code from Phases 1–3).

**Files:**
- Create: `src/ui/import-export/apkgExport.ts`
- Modify: `src/ui/import-export/exportFormats.ts` (the `.apkg` option), `src/convert/index.ts` (the barrel)
- Modify: `e2e/apkg.spec.ts` (the export test)
- Modify: the spec (*Open items*: Anki and changed note types)
- Test: `src/ui/import-export/apkgExport.test.ts`

**Interfaces:**
- Consumes: Phase 1's `LoadedDeck`, `getMedia(url: string): Promise<Blob | undefined>`, `putMedia`, `resetDb` (`src/store`; fake-indexeddb in the test setup), `mediaRefs(value: string): string[]` and `resolveUrl(url: string, deckUrl: string): string` (`src/render/classify.ts`), `Issue`; Phase 3's `ExportFile { name: string; blob: Blob; warnings?: Issue[] }`, `ExportOption { id: string; label: string; hint?: string; build(decks: LoadedDeck[]): Promise<ExportFile[]> }` and `EXPORT_OPTIONS` (`src/ui/import-export/exportFormats.ts`), `fileBase`, and its Export panel: a checkbox per deck labelled `<deck> (<owner/repo or this device>)`, the select labelled "Format" whose option values are the option ids, `<p id="export-hint">`, the "Export" button, and `downloadBlob` saving each file under its name; Task 6's `writeApkg`, `ankiGuid`, `ApkgExport`; Task 6's `HSK` sample deck.
- Produces, in `src/ui/import-export/apkgExport.ts`: `APKG_HINT: string`, `collectMedia(loaded: LoadedDeck): Promise<{ media: Map<string, Uint8Array>; missing: string[] }>`, `apkgExportFiles(decks: LoadedDeck[]): Promise<ExportFile[]>`; the option `{ id: 'apkg', label: 'Anki package (.apkg)', hint: APKG_HINT, build: apkgExportFiles }`, last in `EXPORT_OPTIONS`; `ankiGuid`, `writeApkg` and `ApkgExport` in the barrel.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/ui/import-export/apkgExport.test.ts` (Review Focus 5 is its `collectMedia` case):

```ts
import { unzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { HSK } from '../../convert/fixtures/sample-decks';
import { putMedia, type LoadedDeck } from '../../store';
import { resetDb } from '../../store/db';
import { apkgExportFiles, collectMedia } from './apkgExport';
import { EXPORT_OPTIONS } from './exportFormats';

const LOADED: LoadedDeck = {
  id: 'local:hsk-1.txt',
  repo: null,
  path: 'hsk-1.txt',
  url: 'https://example.org/flashcards/local/hsk-1.txt',
  sha: null,
  deck: HSK,
  fetchedAt: '2026-12-01T10:00:00.000Z',
};
const PIC = 'https://example.org/flashcards/local/media/pic.png';

beforeEach(async () => {
  await resetDb();
});

describe('collectMedia', () => {
  it('gathers the relative media a deck names from this device and lists what is missing', async () => {
    await putMedia(PIC, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
    const { media, missing } = await collectMedia(LOADED);
    expect([...media].map(([ref, bytes]) => [ref, [...bytes]])).toEqual([['media/pic.png', [1, 2, 3]]]);
    expect(missing).toEqual(['media/xie.mp3']);
  });
});

describe('the .apkg export option', () => {
  it('is offered last, with its hint', () => {
    expect(EXPORT_OPTIONS.at(-1)).toMatchObject({ id: 'apkg', label: 'Anki package (.apkg)' });
    expect(EXPORT_OPTIONS.at(-1)?.hint).toContain('Merge note types');
  });

  it('exports one package named after the deck, noting media not on this device', async () => {
    await putMedia(PIC, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
    const [file] = await apkgExportFiles([LOADED]);
    expect(file?.name).toBe('hsk-1.apkg');
    expect(file?.warnings).toEqual([
      { line: 0, message: 'media/xie.mp3, named in HSK 1, is not on this device, so the package leaves it out.' },
    ]);
    const zip = unzipSync(new Uint8Array(await (file?.blob ?? new Blob()).arrayBuffer()));
    expect(JSON.parse(new TextDecoder().decode(zip.media))).toEqual({ 0: 'pic.png' });
  });

  it('names a package of several decks flashcards.apkg', async () => {
    const other = { ...LOADED, id: 'local:other.txt', deck: { ...HSK, settings: { ...HSK.settings, deck: 'Other' } } };
    expect((await apkgExportFiles([LOADED, other]))[0]?.name).toBe('flashcards.apkg');
  });
});
```

In `e2e/apkg.spec.ts`, add three imports, so its head reads:

```ts
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { buildApkg, SAMPLE, SAMPLE_MEDIA } from '../src/convert/fixtures/apkg-builder';
import { openDatabase } from '../src/convert/sqlite';
```

and append:

```ts
test('a deck from an .apkg exports as an .apkg with its directions, media and tags (S35, S37)', async ({ page }) => {
  await importSample(page);
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText(/^On this device now: /)).toBeVisible();
  await page.getByRole('checkbox', { name: /^Languages::Chinese · Chinese/ }).check();
  await page.getByLabel('Format').selectOption('apkg');
  await expect(page.locator('#export-hint')).toContainText('Merge note types');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('languages-chinese-chinese.apkg');
  const files = unzipSync(new Uint8Array(await readFile(await download.path())));
  expect(JSON.parse(new TextDecoder().decode(files.media))).toEqual({ 0: 'ni_hao.mp3' });
  expect(new TextDecoder().decode(files['0'])).toBe('ID3 ni hao');
  expect(files['collection.anki21']).toBeDefined();
  const db = await openDatabase(files['collection.anki21']);
  const rows = (sql: string) => db.exec(sql)[0]?.values ?? [];
  const models = Object.values(
    JSON.parse(String(rows('SELECT models FROM col')[0]?.[0])) as Record<
      string,
      { name: string; flds: { name: string }[]; tmpls: { name: string }[] }
    >,
  );
  expect(models.map((m) => [m.name, m.flds.map((f) => f.name), m.tmpls.map((t) => t.name)])).toEqual([
    ['flashcards: Languages::Chinese · Chinese', ['Hanzi', 'Pinyin', 'English', 'Audio'], ['From Hanzi', 'From English']],
  ]);
  expect(rows('SELECT tags FROM notes ORDER BY id').map((row) => row[0])).toEqual([' hsk1 greeting ', ' hsk1 ']);
  expect(String(rows('SELECT flds FROM notes ORDER BY id')[0]?.[0])).toContain('[sound:ni_hao.mp3]');
  expect(rows('SELECT count(*) FROM cards')[0]?.[0]).toBe(4);
  db.close();
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/import-export/apkgExport.test.ts`. Expected: FAIL, `Failed to resolve import "./apkgExport" from "src/ui/import-export/apkgExport.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** In `src/convert/index.ts`, add:

```ts
export { ankiGuid, writeApkg, type ApkgExport } from './apkg-write';
```

`src/ui/import-export/apkgExport.ts`:

```ts
import { fileBase, writeApkg } from '../../convert';
import type { Issue } from '../../format';
import { mediaRefs, resolveUrl } from '../../render/classify';
import { getMedia, type LoadedDeck } from '../../store';
import type { ExportFile } from './exportFormats';

export const APKG_HINT =
  "Each direction in a deck's settings becomes an Anki card type, and each card a note with every side as a field. " +
  'Exporting the deck again updates those notes in Anki. If you added a side or a direction since the last import, ' +
  'tick "Merge note types" in Anki\'s import options.';

const SCHEME = /^[a-z][a-z0-9+.-]*:|^\/\//i; // a full address: Anki fetches it itself, if at all

// The media files a deck's values name by relative path, from this device's store.
export async function collectMedia(loaded: LoadedDeck): Promise<{ media: Map<string, Uint8Array>; missing: string[] }> {
  const refs = new Set<string>();
  for (const card of loaded.deck.cards) {
    for (const value of Object.values(card.values)) {
      for (const ref of mediaRefs(value)) if (!SCHEME.test(ref)) refs.add(ref);
    }
  }
  const media = new Map<string, Uint8Array>();
  const missing: string[] = [];
  for (const ref of refs) {
    const blob = await getMedia(resolveUrl(ref, loaded.url));
    if (blob === undefined) missing.push(ref);
    else media.set(ref, new Uint8Array(await blob.arrayBuffer()));
  }
  return { media, missing };
}

// The Export panel's .apkg option: every ticked deck in one package.
export async function apkgExportFiles(decks: LoadedDeck[]): Promise<ExportFile[]> {
  const parts = await Promise.all(decks.map(async (loaded) => ({ loaded, ...(await collectMedia(loaded)) })));
  const bytes = await writeApkg(parts.map(({ loaded, media }) => ({ deck: loaded.deck, media })));
  const only = decks.length === 1 ? decks[0] : undefined;
  const warnings: Issue[] = parts.flatMap(({ loaded, missing }) =>
    missing.map((ref) => ({
      line: 0,
      message: `${ref}, named in ${loaded.deck.settings.deck}, is not on this device, so the package leaves it out.`,
    })),
  );
  return [
    {
      name: only === undefined ? 'flashcards.apkg' : `${fileBase(only.deck.settings.deck)}.apkg`,
      blob: new Blob([bytes.slice()], { type: 'application/octet-stream' }),
      warnings,
    },
  ];
}
```

In `src/ui/import-export/exportFormats.ts`, import it:

```ts
import { APKG_HINT, apkgExportFiles } from './apkgExport';
```

and add the option at the end of `EXPORT_OPTIONS`, after `anki-text`:

```ts
  { id: 'apkg', label: 'Anki package (.apkg)', hint: APKG_HINT, build: apkgExportFiles },
```

(`apkgExport.ts` imports `ExportFile` from `exportFormats.ts` as a type only, so the two modules don't load each other at run time.) The spec, *Open items and risks*, after the line on decks that came from Anki, add:

```markdown
- **Changed note types in Anki:** an export after a side or a direction was added or removed has a
  note type Anki sees as different, so Anki skips those notes as "conflicting" unless its import
  ticks "Merge note types" (checked with `anki` 26.9.4). The Export page's hint says so.
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/ui/import-export/apkgExport.test.ts` (4 passed), `make e2e ARGS=e2e/apkg.spec.ts` (2 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(export): 🤖 export decks as Anki packages from the Export page

The Export page gains "Anki package (.apkg)": the ticked decks go into one
package through writeApkg, with each relative media file their values name
taken from this device's store. A file that isn't on the device is left out
and named under the Export button. The option's hint says each direction
becomes an Anki card type, and when to tick Anki's "Merge note types"; the
spec's open items record that limit. An e2e test imports an .apkg, studies
it here, exports it and reads the download.

The new test failed first with: Failed to resolve import "./apkgExport" from
"src/ui/import-export/apkgExport.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/apkgExport.ts src/ui/import-export/apkgExport.test.ts \
  src/ui/import-export/exportFormats.ts src/convert/index.ts e2e/apkg.spec.ts \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 9`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S35, S37 and the spec's *Export* line; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 10 is Dan's check of this export in Anki; Phase 5's editor will change decks Anki later re-imports (the open item above is why its hint matters).
  - **Docs:** the spec's open item (Step 3); the Guide's or About's list of export formats, if Phase 3 wrote one, gains `.apkg`.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 10: [Dan] Check S35 in Anki, open.`; the spec's S35 row `built` (Task 10 makes it `verified`). Message:

```text
docs(plan): 🤖 close Task 9: .apkg on the Export page

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F`, check the trailers; then the ledger line `Task 9: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 10: [Dan] Check S35 in Anki

**Tier:** 3 · **Scenarios:** S35

Listing run: at Phase 4's start (consumes code from Phases 1–3). Nothing to run: this task is a manual check in Anki itself, and its proof is Dan's report. `make anki-roundtrip` (Task 6) has already checked the same thing with Anki's own code; this is the check by eye and ear in the app Dan uses.

Runs on Dan's Mac, with Anki desktop and the app from `make dev`, in a new Anki profile so his own collection is never touched. Ask by AGENTS.md's *Asking Dan*: list Steps 2 to 5 first, then one at a time, showing the list again after each.

**Files:**
- Modify: this plan (a "Checked by Dan" line under this task), the spec (S35's status)

**Interfaces:**
- Consumes: `make anki-formats DIR=<folder>` (Task 1: `latest.apkg` with a red square picture and a short tone); the Import page (Task 8) and the Export page (Task 9).
- Produces: Dan's result, recorded; any gap on the phase-end list.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: (agent, on the Mac) Get the check deck ready.** Run `make anki-formats DIR=<a new folder outside the repo>`, tell Dan the folder, and set **Now** to `waiting on Dan: Task 10, step 2: export from the app and import into Anki`. Commit that as `chore(plan): 🤖 wip Task 10: waiting on Dan for the S35 check in Anki`, by `docs/agents/wip.txt` (Done so far: Tasks 1 to 9 closed; Stopped at: Step 2, Dan's; Tests: green).

- [ ] **Step 2: [Dan, on the Mac] Into the app, and out as an .apkg.** `make dev`, open the address it prints, go to Import / Export. Choose a file: `latest.apkg` from the folder. Two previews appear, `Check::Sub` and `Check`; press "Study on this device". In Export, tick `Check::Sub (this device)`, choose Format "Anki package (.apkg)", press Export: the browser saves `check-sub.apkg`.

- [ ] **Step 3: [Dan, in Anki] The first import.** File → Switch Profile → Add, name it `flashcards check`, open it. File → Import → `check-sub.apkg` → Import. Expected: 1 note added. In Browse: note type `flashcards: Check::Sub` with fields Front and Back; two cards, `From Front` and `From Back`; tags `greeting` and `hsk1`. Study the card: the red square shows, and the tone plays on the back.

- [ ] **Step 4: [Dan] Change it in Anki, export again from the app.** In Anki's Browse, change the note's Back to `changed in Anki` and close the editor. Then, in the app, export `Check::Sub` as an `.apkg` again (it saves as `check-sub (1).apkg` or similar).

- [ ] **Step 5: [Dan, in Anki] The second import.** File → Import → the second file → Import. Expected: Anki reports 1 note updated and none added. Browse: still 1 note and 2 cards; Back reads `你好` and the sound again, not `changed in Anki`. Tell the agent what you saw at each step, and Anki's version (Help → About).

- [ ] **Step 6: (agent) Record and close.** Under this task, a line `**Checked by Dan** (<date>, Anki <version>): S35 <what he saw>.` Each problem he saw becomes a phase-end list row (severity by AGENTS.md *Reviews*). The spec: S35 `verified` if both imports behaved as expected, else left `built` with the row named. **Now** `Phase end, step 1: The final whole-branch review.` Message:

```text
docs(plan): 🤖 close Task 10: [Dan] Check S35 in Anki

Drift: none
Rulings: <each ruling, or "none">
Phase-end: <each gap Dan saw, with its severity and file; or "none">
Forward: none
Tier: 3
Rounds: Dan's check in Anki (S35), recorded under Task 10
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 10
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F`, check the trailers; the ledger line `Task 10: complete (commits <base7>..<close7>, review clean)`.

***

### Task 11: Phase end

**Tier:** each step at the tier of what it touches (the final review covers Task 7's Tier 1 work) · **Scenarios:** S33, S34, S35, S36, S37

Listing run: at Phase 4's start (consumes code from Phases 1–3).

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, whose body says what it did and whose trailer paragraph is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Phase end` then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; it ticks the step's box and sets **Now** to `Phase end, step K+1: <title>.` Fix commits inside a step use *Commits*' build-or-fix format with the same trailer.

- [ ] **1. The final whole-branch review.** superpowers' final review, run as Matt Pocock's two-axis `code-review` from `git merge-base main HEAD`, with the security checklist over `src/csp.ts`, the import path (hostile packages: zip contents, file names, HTML) and `scripts/anki_check.py`; then one fix dispatch and one scoped re-review (`re-review-prompt.md`), each fix its own commit; a ruling on whatever is left. Before it, `make anki-formats` and `make anki-roundtrip` run once more on the branch's head, and their output goes in this step's commit body.

- [ ] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-4/progress.md` holds that no closing commit carries, under its task.

- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch, given the spec and this plan; the security reviewer runs the checklist and re-checks every task's tier. Their report is committed first, as `docs/superpowers/plans/2026-11-30-flashcards-phase-4-end-council.md`; then each claim is checked against the code it cites, and each finding gets a severity and a decision.

- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at the tier of what it touches, or moved to the spec's Later with a reason. Docs: README's *Planned* (Anki `.apkg` import and export built), `docs/architecture.md` (the overview's `src/convert` node solid for its `.apkg` part, its label naming sql.js, fflate and fzstd; the Phase 4 interface block true to the code), the Guide's or About's format lists if they name import and export formats.

- [ ] **5. The forward look** over Phases 5 and 6: their plans rewritten to fit what was built. Phase 5 (the editor) consumes Phase 3's import and save paths, which `.apkg` decks now use; Phase 6 (Android) runs sql.js in Capacitor's WebView, whose policy is the same `<meta>` (it needs `'wasm-unsafe-eval'` too: check Phase 6's CSP expectations).

- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-4-retro.md`: departures (each Built differently note and ruling), items carried forward, metrics per tier from the closing commits (`git log --format='%h %s%n%b' --grep='close Task' "$(git merge-base main HEAD)..HEAD"` and the reopen and escaped-bug greps), and starting over; then the retuning rules, their changes written into Phase 5's plan and the retro.

- [ ] **7. A dated `CHANGELOG.md` entry** (Anki packages: `.apkg` import in both layouts, export with directions, media and tags that Anki updates in place), and the spec's status line set to `Phase 4 PR open (#N)`, the number filled in once step 8 opens it.

- [ ] **8. The PR,** by phase-end.md's *The PR*: title `chore(repo): 🤖 merge Phase 4: Anki packages`; the body summarizes each task, `make anki-formats` and `make anki-roundtrip`'s results, Dan's check, the council's findings and what became of them, and the retro's link, lists every file the leak check couldn't scan (none expected: the fixtures are built in the tests), and ends `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Phase end`. First, in the project's root on `phase-4`:

```bash
git log --format= --numstat origin/main..HEAD |
  awk '$1 == "-" { print "not scanned, check by eye: " $3 }'
```

  then the scans and `gh pr create --base main --head phase-4` exactly as phase-end.md gives them. An unscannable file is a stop: the merge waits for Dan, vibed or not. With none and CI green, the merge with *Commits*' subject `chore(repo): 🤖 merge Phase 4: Anki packages (#N)`, scanned first, by phase-end.md's merge command (`--merge --match-head-commit`, never `--admin`, `--delete-branch`, squash or rebase).

- [ ] **9. After the merge:** the live URL, `https://chendaniely.github.io/flashcards/`, serves the new build: its Import / Export page offers "Anki package (.apkg)" and imports an `.apkg` (the check deck from `make anki-formats`) in the deployed page, under its real policy. The status line's `merged` entry comes with Phase 5's start.

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
