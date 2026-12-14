// What Import does with the decks a file held (S32): keeps them on this device, all or none.
// Committing them to a deck repo is Phase 7's (Task 11). Nothing is replaced unasked: the deck this
// file was exported from, on this device or from a repo, waits for Replace, which keeps its progress,
// matched card by card on the key, and says what won't match (the Phase 3 start council's reliability
// 4 to 6, security F6; the final review's P-I3). Replace writes over exactly the decks it showed, as
// it showed them, and the write checks so in its own transaction (Task 7a's review, S-I2).
import type { ImportedDeck } from '../../convert';
import { fileBase } from '../../convert/paths';
import { clip, count, nameFromFile, type Deck, type Issue } from '../../format';
import { isLocalName, localDeckId, MAX_LOCAL_NAME, repoName } from '../../github';
import { detachedKeys, loadReviewLog } from '../../progress';
import { localDeckUrl } from '../../render/deckMedia';
import { listDecks, localMediaKey, putImport, sniffMediaType, type ImportedMedia, type LoadedDeck } from '../../store';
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
  /** Found through a copy's number (R13's third step), so the question says so (numberedNote). */
  numbered?: true;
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

/** A deck's name, composed and trimmed, so one a Mac wrote in NFD meets its import's (Task 7a's review, P-I2). */
const nameOf = (deck: Deck) => deck.settings.deck.normalize('NFC').trim();

/** Where a stored deck is, as a sentence names it: the repo and path, or "this device" and its path. */
const placeOf = (deck: LoadedDeck) => (deck.repo ? `${repoName(deck.repo)}, ${deck.path}` : `this device, ${deck.path}`);

/** The stored deck an imported deck is the edit of, or, when two or more tie, those (none chosen). */
interface Match {
  deck?: LoadedDeck;
  tied: LoadedDeck[];
  /** The deck was found through a copy's number, R13's third step. */
  numbered?: true;
}

/**
 * A folded stem without the number Export ("lesson-01-2") or a browser ("lesson-01 (1)", folded
 * "lesson-01-1") gives a copy: one trailing "-N" removed, N a copy's number (1 up, no leading zero, so
 * "lesson-01" stays its own name). null when it ends in none.
 */
const unnumbered = (stem: string) => (/-[1-9]\d*$/.test(stem) ? stem.replace(/-[1-9]\d*$/, '') : null);

/**
 * The deck among `stored` an imported file was exported from, when none is at its own path: the one
 * whose file has the import's stem and whose deck has its name, as Export keeps both; else, when none
 * has both, the one with its deck name whose stem is the import's without its copy's number
 * ("lesson-01-2.xlsx", "lesson-01 (1).xlsx" find lesson-01's deck; the final review's P-I3, the end
 * council's goal fit 1 and reliability 4; ruling R13). A deck name alone never matches: decks made from
 * one template share it (the wave's review, S-I2, S-I3). Two or more at a step tie, and none is chosen.
 * Both stems are folded as Import folds a file name, so capitals, spaces, underscores, NFD or another
 * extension (a blocks deck's ".md" comes back ".txt") don't hide it (Task 7a's review, P-I2). A deck
 * with media of its own is kept apart.
 */
function matchOf(imported: ImportedDeck, stored: readonly LoadedDeck[]): Match {
  if (imported.media.size > 0) return { tied: [] };
  const stem = stemOf(imported.suggestedPath);
  const copyOf = unnumbered(stem);
  const byName = stored.filter((d) => nameOf(d.deck) === nameOf(imported.deck));
  const byStem = byName.filter((d) => stemOf(d.path) === stem);
  if (byStem.length > 0 || copyOf === null) return byStem.length === 1 ? { deck: byStem[0], tied: [] } : { tied: byStem };
  const byCopy = byName.filter((d) => stemOf(d.path) === copyOf);
  return byCopy.length === 1 ? { deck: byCopy[0], tied: [], numbered: true } : { tied: byCopy };
}

/**
 * What a match through a copy's number says, on the question and in the download's note: a different
 * deck made from one template, kept under its deck name and saved under a numbered copy's file name, is
 * found the same way (R13's third step; wave 4a's re-review, N1).
 */
export const numberedNote = (deck: LoadedDeck) =>
  `It was found as a numbered copy of ${deck.path.slice(deck.path.lastIndexOf('/') + 1)}, with the same deck name: if this file is a different deck, give it its own deck name in the file, then import it again.`;

/** How many cards' keys, or decks, a sentence names before it counts the rest. */
const NAMED = 10;

/** Keys as a note names them, each cut as an issue quotes it: "你好", "谢谢" and 3 more. */
const named = (keys: string[]) => `${keys.slice(0, NAMED).map((k) => `"${clip(k)}"`).join(', ')}${keys.length > NAMED ? ` and ${keys.length - NAMED} more` : ''}`;

/** Decks that tie, as a sentence lists them: "A (place) and B (place)", or "…, J (place) and 3 more". */
function tiedList(tied: readonly LoadedDeck[]): string {
  const places = tied.slice(0, NAMED).map((d) => `${d.deck.settings.deck} (${placeOf(d)})`);
  return tied.length > NAMED ? `${places.join(', ')} and ${tied.length - NAMED} more` : `${places.slice(0, -1).join(', ')} and ${places.at(-1) ?? ''}`;
}

/**
 * What breaks a tie. The tied decks share their folded stem and their deck name (matchOf), so no new
 * file name tells them apart, and renaming them all leaves the file's name matching none: only the
 * others' deck names can change (the wave's review, S-I1).
 */
const UNTIE = 'To replace the one this file came from, give each of the others its own deck name (a #deck: line in its file, then Refresh its repo)';

/** Why an imported deck was kept new: the decks here that tie for it, and what breaks the tie. */
function tiedNote(imported: ImportedDeck, tied: readonly LoadedDeck[]): Issue {
  return {
    line: 0,
    message: `${imported.deck.settings.deck} was kept as a new deck, replacing none: ${count(tied.length, 'deck')} on this device match it, ${tiedList(tied)}, so none was chosen. ${UNTIE}, remove this new copy in the Library, then import the file again.`,
  };
}

/** The repo deck an imported deck's download is named after, or, on a tie, the sentence that says so. */
export interface RepoMatch {
  deck?: LoadedDeck;
  tie?: Issue;
  /** When a copy's number found the deck, the note that says so (numberedNote). */
  copy?: Issue;
}

/**
 * The repo deck each imported deck was exported from (matchOf, among the repo decks only), which
 * "Download for your repo" names its file after, keeping that file's own name and format (the Phase 3
 * start council's goal fit 6 and 7; Task 8a's review, S-I1). On a tie it names none, and says why, as
 * Study does (the wave's review, P-F5). The device's decks are read once.
 */
export async function exportedFrom(decks: readonly ImportedDeck[]): Promise<RepoMatch[]> {
  const repos = (await listDecks()).filter((d) => d.repo !== null);
  return decks.map((imported) => {
    const { deck, tied, numbered } = matchOf(imported, repos);
    if (deck && numbered) return { deck, copy: { line: 0, message: `${imported.deck.settings.deck}: ${numberedNote(deck)}` } };
    if (tied.length === 0) return { deck };
    const message = `${imported.deck.settings.deck} matches ${count(tied.length, 'deck')} from your repos, ${tiedList(tied)}, so it is named as a new deck: committed, it is one more. ${UNTIE}, then open this file here again and download it.`;
    return { tie: { line: 0, message } };
  });
}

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
 * the device refuses, none (`failed`, in the browser's words). The deck the file was exported from,
 * the one here at the same path, else matchOf's, is first asked about (`exists`); it is replaced only
 * when `replace` is that answer's list, under its own id, so its progress stays with it, and only
 * while every deck the import would write over is the one that list shows, as it showed it: any
 * other change keeps the whole import out (`failed`; Task 7a's review, S-I2). Decks that tie are
 * named in a warning, and the import is kept new; two imported decks bound for one deck are refused.
 * A replaced repo deck is read from its repo again at the Library's next refresh. Any refusal, a
 * read's before the write included, is `failed`, never a rejection (Task 7a's review, S-M4).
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

  // Each imported deck, and the deck on this device it would replace, if any: the one at its path,
  // else matchOf's, from one read of the device's decks.
  const stored = await listDecks();
  const found: { imported: ImportedDeck; fresh: LoadedDeck; old: LoadedDeck | undefined; numbered?: true }[] = [];
  const warnings: Issue[] = [];
  for (const imported of decks) {
    const fresh = localDeck(imported, now);
    const atPath = stored.find((d) => d.id === fresh.id);
    const match: Match = atPath ? { deck: atPath, tied: [] } : matchOf(imported, stored);
    if (match.tied.length > 0) warnings.push(tiedNote(imported, match.tied));
    found.push({ imported, fresh, old: match.deck, ...(match.numbered ? { numbered: true } : {}) });
  }
  const olds = found.flatMap(({ old }) => (old ? [old] : []));
  // One deck replaced twice would keep only the second: refused, as two decks on one path are.
  const twiceReplaced = olds.find((old, i) => olds.findIndex((d) => d.id === old.id) !== i);
  if (twiceReplaced) return { kind: 'refused', errors: [{ line: 0, message: `Two decks would both replace ${twiceReplaced.deck.settings.deck} (${placeOf(twiceReplaced)}); neither was kept.` }] };
  if (replace === undefined && olds.length > 0) {
    const replacing: Replacing[] = [];
    for (const { imported, old, numbered } of found) {
      if (!old) continue;
      const from = old.repo === null && old.path === imported.suggestedPath ? 'this device' : placeOf(old);
      replacing.push({ held: old, name: old.deck.settings.deck, from, notes: await progressNotes(old, imported.deck), ...(numbered ? { numbered } : {}) });
    }
    return { kind: 'exists', replacing };
  }
  const shown = (replace ?? []).map((r) => r.held);
  // Replace agreed to these decks, not to others found since.
  if (!sameIds(olds, shown)) return CHANGED;

  const held = new Map(shown.map((deck) => [deck.id, deck]));
  const media: ImportedMedia[] = [];
  const kept = found.map(({ imported, fresh, old }) => {
    const was = old && held.get(old.id);
    // Under the old deck's id, path and url, so its progress stays: a deck kept here as blocks
    // ("named-reactions.md") stays that deck when its spreadsheet comes back as a table; a repo deck
    // keeps its place, its sha cleared, so the next refresh reads the repo's file again.
    const deck = was ? { ...was, deck: imported.deck, flagged: fresh.flagged, sha: null, fetchedAt: fresh.fetchedAt } : fresh;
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
