// What Import does with the decks a file held (S32): keeps them on this device, all or none.
// Committing them to a deck repo is Phase 7's (Task 11). Nothing is replaced unasked: a deck already
// here at the same path, or the repo deck this file was exported from, waits for Replace, which keeps
// its progress, matched card by card on the key, and says what won't match (the Phase 3 start
// council's reliability 4 to 6, security F6). Replace writes over exactly the decks it showed, as it
// showed them, and the write checks so in its own transaction (Task 7a's review, S-I2).
import type { ImportedDeck } from '../../convert';
import { fileBase } from '../../convert/paths';
import { count, nameFromFile, type Deck, type Issue } from '../../format';
import { deckPathOf, isLocalName, localDeckId, MAX_LOCAL_NAME, repoName } from '../../github';
import { detachedKeys, loadReviewLog } from '../../progress';
import { localDeckUrl } from '../../render/deckMedia';
import { getDeck, listDeckIds, localMediaKey, putImport, sniffMediaType, type ImportedMedia, type LoadedDeck } from '../../store';
import { reasonOf } from '../reason';

/** A deck on this device that Replace would replace, and what happens to its progress. */
export interface Replacing {
  /** The deck as the question read it: Replace writes over this record, unchanged, or over nothing. */
  held: LoadedDeck;
  name: string;
  /** Where the deck on this device came from: "this device", or the repo and path. */
  from: string;
  /** What Replace changes about its progress: none when every card with progress keeps it. */
  notes: string[];
}

export type StudyOutcome =
  | { kind: 'studied'; decks: LoadedDeck[]; warnings: Issue[] }
  | { kind: 'exists'; replacing: Replacing[] }
  | { kind: 'refused'; errors: Issue[] }
  | { kind: 'failed'; message: string };

const join = (...parts: string[]) =>
  parts
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter((p) => p !== '')
    .join('/');
const dirname = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
const skipped = (name: string): Issue => ({ line: 0, message: `${name} isn't a picture or sound this app keeps (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV), so it was left out.` });
/** Why a deck can't be kept on this device under its path: localDeckId's rule, as the Library's paste says it. */
export const badName = (imported: ImportedDeck): Issue => ({
  line: 0,
  message: `${imported.deck.settings.deck}: its file name, made from its name, breaks the rule for a deck kept on this device: at most ${MAX_LOCAL_NAME.toLocaleString('en')} characters, with no \\, control character or mark that turns the text's direction, and no empty, "." or ".." folder. Shorten its name in the file, then import it again.`,
});

/** A deck imported to this device only: id `local:<path>`, its url Phase 1's localDeckUrl, and its
 * flags the import's flagged issues (an empty or repeated key), for the Library to show. A path
 * isLocalName refuses throws a RangeError, so no caller makes such an id (Phase 2's rule; Task 7a's
 * review, S-M6); studyHere refuses those paths, with a sentence, before it calls this. */
export function localDeck(imported: ImportedDeck, now: Date): LoadedDeck {
  const path = imported.suggestedPath;
  if (!isLocalName(path)) throw new RangeError("A deck kept on this device needs a file name localDeckId's rule takes (isLocalName).");
  const id = localDeckId(path);
  return {
    id,
    repo: null,
    path,
    url: localDeckUrl(id, path),
    sha: null,
    deck: imported.deck,
    flagged: imported.warnings.filter((issue) => issue.flag === true),
    fetchedAt: now.toISOString(),
  };
}

/**
 * A file name's stem as Import names a file, folded by fileBase: "hsk1/HSK1.txt" → "hsk1";
 * "Chapter 3.txt" and "chapter_3.txt" → "chapter-3"; a name in NFD → its NFC form.
 */
const stemOf = (path: string) => fileBase(nameFromFile(path.slice(path.lastIndexOf('/') + 1)));

/** A deck's name, composed, so one a Mac wrote in NFD meets its import's (Task 7a's review, P-I2). */
const nameOf = (deck: Deck) => deck.settings.deck.normalize('NFC');

/**
 * The repo deck an imported file was exported from: one whose file has the import's stem and whose
 * deck has its name, as Export keeps both, and "Download for your repo" keeps the file's own name
 * and format when it finds this deck (the Phase 3 start council's goal fit 6 and 7; Task 8a's review, S-I1). Both stems are folded as Import folds a file name, so a repo file's capitals,
 * spaces, underscores or NFD don't hide it (Task 7a's review, P-I2). Only one such deck counts; a
 * deck with media of its own is kept apart.
 */
export async function exportedFrom(imported: ImportedDeck): Promise<LoadedDeck | undefined> {
  if (imported.media.size > 0) return undefined;
  const stem = stemOf(imported.suggestedPath);
  const found: LoadedDeck[] = [];
  for (const id of await listDeckIds()) {
    if (id.startsWith('local:') || stemOf(deckPathOf(id)) !== stem) continue;
    const loaded = await getDeck(id);
    if (loaded?.repo && nameOf(loaded.deck) === nameOf(imported.deck)) found.push(loaded);
  }
  return found.length === 1 ? found[0] : undefined;
}

/** How many cards' keys a note names before it counts the rest. */
const NAMED = 10;

/** Keys as a note names them: "你好", "谢谢" and 3 more. */
const named = (keys: string[]) => `${keys.slice(0, NAMED).map((k) => `"${k}"`).join(', ')}${keys.length > NAMED ? ` and ${keys.length - NAMED} more` : ''}`;

/**
 * What Replace does to an old deck's progress: a changed key, and each card whose progress matched
 * the old deck and matches no card or direction of the new one (reliability 6; Task 7a's review, I1).
 */
async function progressNotes(old: LoadedDeck, deck: Deck): Promise<string[]> {
  const events = await loadReviewLog(old.id);
  if (events.length === 0) return [];
  const notes: string[] = [];
  const key = (d: Deck) => d.settings.key.join(', ');
  if (key(old.deck) !== key(deck)) notes.push(`its key changes from ${key(old.deck)} to ${key(deck)}, so each card's progress is matched on the new key`);
  const lost = [...detachedKeys(old.deck, deck, events)];
  if (lost.length > 0) notes.push(`the progress of ${count(lost.length, 'card')} (${named(lost)}) matches no card or direction in the new file, and stays on this device unused`);
  return notes;
}

/** The answer when the decks here changed between the import's reads and its write, or since the question. */
const CHANGED: StudyOutcome = {
  kind: 'failed',
  message: 'Nothing was kept on this device: its decks changed after this import looked at them. Try again to see what it would replace now.',
};

/** The same decks, by id, in any order. */
const sameIds = (a: readonly LoadedDeck[], b: readonly LoadedDeck[]) => {
  const ids = (decks: readonly LoadedDeck[]) => JSON.stringify(decks.map((d) => d.id).sort());
  return ids(a) === ids(b);
};

/**
 * Keeps the decks, and their allowlisted media, on this device, in one write: all of them, or, if
 * the device refuses, none (`failed`, in the browser's words). A deck already here at the same path,
 * or the repo deck the file was exported from, is first asked about (`exists`); it is replaced only
 * when `replace` is that answer's list, under its own id, so its progress stays with it, and only
 * while every deck the import would write over is the one that list shows, as it showed it: any
 * other change keeps the whole import out (`failed`; Task 7a's review, S-I2). A replaced repo deck is
 * read from its repo again at the Library's next refresh. Any refusal, a read's before the write
 * included, is `failed`, never a rejection (Task 7a's review, S-M4).
 */
export async function studyHere(decks: ImportedDeck[], now: Date, replace?: readonly Replacing[]): Promise<StudyOutcome> {
  try {
    return await keepImport(decks, now, replace);
  } catch (error) {
    return { kind: 'failed', message: `Nothing was kept on this device: ${reasonOf(error)}` };
  }
}

/** studyHere's work; a refusal rejects, and studyHere words it. */
async function keepImport(decks: ImportedDeck[], now: Date, replace: readonly Replacing[] | undefined): Promise<StudyOutcome> {
  // Only a path localDeckId's rule takes, so a progress file can carry the deck's reviews back
  // (Phase 2 Q&A R27; the Phase 2 end council's security F1). Checked before anything is kept.
  const refused = decks.filter((d) => !isLocalName(d.suggestedPath));
  if (refused.length > 0) return { kind: 'refused', errors: refused.map(badName) };
  const paths = decks.map((d) => d.suggestedPath);
  const twice = paths.find((path, i) => paths.indexOf(path) !== i);
  if (twice !== undefined) return { kind: 'refused', errors: [{ line: 0, message: `Two decks would both be kept as ${twice}; neither was kept.` }] };

  // Each imported deck, and the deck on this device it would replace, if any.
  const found: { imported: ImportedDeck; fresh: LoadedDeck; old: LoadedDeck | undefined }[] = [];
  for (const imported of decks) {
    const fresh = localDeck(imported, now);
    found.push({ imported, fresh, old: (await getDeck(fresh.id)) ?? (await exportedFrom(imported)) });
  }
  const olds = found.flatMap(({ old }) => (old ? [old] : []));
  if (replace === undefined && olds.length > 0) {
    const replacing: Replacing[] = [];
    for (const { imported, old } of found) {
      if (!old) continue;
      replacing.push({ held: old, name: old.deck.settings.deck, from: old.repo ? `${repoName(old.repo)}, ${old.path}` : 'this device', notes: await progressNotes(old, imported.deck) });
    }
    return { kind: 'exists', replacing };
  }
  const shown = (replace ?? []).map((r) => r.held);
  // Replace agreed to these decks, not to others found since.
  if (!sameIds(olds, shown)) return CHANGED;

  const held = new Map(shown.map((deck) => [deck.id, deck]));
  const warnings: Issue[] = [];
  const media: ImportedMedia[] = [];
  const kept = found.map(({ imported, fresh, old }) => {
    const was = old && held.get(old.id);
    // Under the old deck's id, so its progress stays; a repo deck keeps its place, its sha cleared,
    // so the next refresh reads the repo's file again.
    const deck = was?.repo ? { ...was, deck: imported.deck, flagged: fresh.flagged, sha: null, fetchedAt: fresh.fetchedAt } : fresh;
    for (const [rel, bytes] of imported.media) {
      const type = sniffMediaType(bytes);
      // Keyed by the path from the deck's root, as a repo path would be: "media/x.mp3" beside
      // "languages/chinese.txt" is "languages/media/x.mp3".
      if (type === null) warnings.push(skipped(rel));
      else media.push({ key: localMediaKey(deck.id, join(dirname(deck.path), rel)), type, bytes: bytes.slice() });
    }
    return deck;
  });
  if ((await putImport(kept, media, shown)) === 'changed') return CHANGED;
  return { kind: 'studied', decks: kept, warnings };
}
