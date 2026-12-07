// The key of a deck that came from Anki (council G2), shared by Anki-text import (Phase 3) and
// .apkg import (Phase 4): a deck with homographs (行 xíng, 行 háng) imports, never refused.
import type { Issue } from '../format';

export const ANKI_ID_SIDE = 'Anki ID';

export interface AnkiKeyChoice {
  key: string[];
  /** A side the caller appends to the deck, with each note's value, when no field can be the key. */
  added?: { side: string; values: string[] };
  warning?: Issue;
}

const isKey = (values: string[]) => values.every((v) => v.trim() !== '') && new Set(values.map((v) => v.trim())).size === values.length;

/**
 * The note type's sort field if every note fills it in differently, else the first field that
 * does, else a new side, `Anki ID`, holding each note's GUID (or its number in the file).
 */
export function chooseAnkiKey(fields: string[], notes: Record<string, string>[], sortField: number, guids: readonly string[]): AnkiKeyChoice {
  const sort = fields[sortField];
  const candidates = sort === undefined ? fields : [sort, ...fields];
  const found = candidates.find((field) => isKey(notes.map((n) => n[field] ?? '')));
  if (found !== undefined) return { key: [found] };
  let side = ANKI_ID_SIDE;
  for (let n = 2; fields.includes(side); n += 1) side = `${ANKI_ID_SIDE} ${n}`;
  const fromGuids = guids.length >= notes.length;
  const what = fromGuids ? "each note's Anki ID" : "each note's number in the file";
  return {
    key: [side],
    added: { side, values: notes.map((_, i) => (fromGuids ? (guids[i] ?? '') : String(i + 1))) },
    warning: { line: 0, message: `No field is filled in and different on every note, so the key is a new side, ${side}, holding ${what}.` },
  };
}
