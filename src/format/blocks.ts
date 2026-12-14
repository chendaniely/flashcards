// The block format: YAML front matter, then cards of "Side: value" lines, each card ended by a
// line of --- (docs/deck-format.md, "The block format").
import { Document, parse as parseYaml, YAMLParseError } from 'yaml';
import {
  defaultDirections,
  formatDirection,
  hasDefaultDirections,
  nameFromFile,
  normalValue,
  parseDirections,
  parseKey,
  repeatedKeyWarning,
  longName,
  sideNames,
  tooManySides,
} from './settings';
import type { Card, Deck, Issue, ReadLimits, ReadResult, SettingName } from './types';
import { readWork } from './work';

const KNOWN_SETTINGS = new Set(['deck', 'sides', 'key', 'tts', 'directions', 'tags']);
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const CARD_END = /^---\s*$/;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The line that starts a side: a declared side name, a colon, then a space, a tab or the line's end. */
function sideStartPattern(sides: string[]): RegExp {
  return new RegExp(`^(${sides.filter(Boolean).map(escapeRegExp).join('|')}):(?:[ \\t]|$)`);
}

/**
 * A value line that would read as a side's start or a card's end, possibly already escaped: the
 * writer puts one more backslash in front, the reader takes one away (council R6, Y2).
 */
function escapable(line: string, sideStart: RegExp): boolean {
  const bare = line.replace(/^\\+/, '');
  return sideStart.test(bare) || CARD_END.test(bare);
}

/** Tracks fenced code blocks line by line, as the reader does: nothing inside one is escaped. */
function fenceAfter(line: string, fence: string | null): string | null {
  const match = FENCE.exec(line);
  if (!match) return fence;
  if (fence === null) return match[1];
  return match[1][0] === fence[0] && match[1].length >= fence.length ? null : fence;
}

/** Reads a block deck (.md) into a Deck, before validateDeck; `limits` are Import's, checked before any card is built. */
export function readBlocks(input: string, fileName: string, limits: ReadLimits = {}): ReadResult {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const fail = (line: number, message: string): ReadResult => ({ ok: false, errors: [{ line, message }] });

  if (!CARD_END.test(lines[0] ?? '')) {
    return fail(1, 'No front matter: a block deck starts with a line of ---, its settings, then another ---.');
  }
  const close = lines.findIndex((line, index) => index > 0 && CARD_END.test(line));
  if (close < 0) return fail(1, 'The front matter never ends: add a line of --- after the settings.');

  let raw: unknown;
  try {
    raw = parseYaml(lines.slice(1, close).join('\n'));
  } catch (error) {
    const line = error instanceof YAMLParseError && error.linePos ? error.linePos[0].line + 1 : 1;
    return fail(line, `Line ${line}: the front matter isn't valid YAML.`);
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return fail(1, 'The front matter must be settings, one "name: value" per line.');
  }
  const front = raw as Record<string, unknown>;
  const warnings: Issue[] = [];
  const settingLines: Partial<Record<SettingName, number>> = {};
  const lineOf = (name: string): number => {
    const index = lines.slice(1, close).findIndex((line) => line.startsWith(`${name}:`));
    return index < 0 ? 1 : index + 2;
  };
  for (const name of Object.keys(front)) {
    if (!KNOWN_SETTINGS.has(name)) {
      const line = lineOf(name);
      warnings.push({ line, message: `Line ${line}: ${name} isn't a setting this app reads; it is left out when the deck is saved.` });
    }
  }

  const asText = (value: unknown): string | undefined =>
    typeof value === 'string' || typeof value === 'number' ? String(value).trim() : undefined;

  const sidesValue = front.sides;
  const sides = Array.isArray(sidesValue) ? sidesValue.map((side) => asText(side) ?? '') : [];
  if (sides.length === 0) {
    return fail(lineOf('sides'), 'No side names: add sides: [Side, Side] to the front matter.');
  }
  // Import's side cap, before any card is built: filling and checking cards costs cards × sides.
  const tooWide = tooManySides(asText(front.deck) || nameFromFile(fileName), sides.length, limits);
  if (tooWide) return { ok: false, errors: [tooWide] };
  // Import's name cap too: every card keeps its side names.
  const tooLong = longName([{ what: "The deck's name", name: asText(front.deck) }, ...sideNames(sides)], limits.maxNameChars);
  if (tooLong) return { ok: false, errors: [tooLong] };
  settingLines.sides = lineOf('sides');

  const tags = asText(front.tags);
  if (tags !== undefined) settingLines.tags = lineOf('tags');
  const studied = sides.filter((side) => side !== tags);
  const keyInput = Array.isArray(front.key) ? front.key.map((side) => asText(side) ?? '') : asText(front.key);
  const parsedKey = keyInput === undefined ? { key: [], repeated: [] } : parseKey(keyInput);
  const key = parsedKey.key.length > 0 ? parsedKey.key : studied.length > 0 ? [studied[0]] : [];
  if (front.key !== undefined) settingLines.key = lineOf('key');
  if (parsedKey.repeated.length > 0) warnings.push(repeatedKeyWarning(parsedKey.repeated, lineOf('key')));
  if (front.deck !== undefined) settingLines.deck = lineOf('deck');

  let directions = defaultDirections({ sides, tags });
  if (front.directions !== undefined) {
    const line = lineOf('directions');
    settingLines.directions = line;
    const input = Array.isArray(front.directions) ? front.directions.map((item) => asText(item) ?? '') : asText(front.directions);
    if (input === undefined) return fail(line, `Line ${line}: directions must be a list of Prompt>Side,Side.`);
    const parsed = parseDirections(input);
    if ('bad' in parsed) return fail(line, `Line ${line}: "${parsed.bad}" isn't a direction; write Prompt>Side,Side.`);
    directions = parsed.directions;
  }

  // The cards: a side starts at "Name:" for a declared side name, outside a fenced code block.
  const sideStart = sideStartPattern(sides);
  const cards: Card[] = [];
  const cardLines: number[] = [];
  let current: { line: number; values: Map<string, string[]> } | null = null;
  let side: string | null = null;
  let fence: string | null = null;
  let fenceLine = 0;
  const track = (text: string, lineNumber: number): void => {
    const next = fenceAfter(text, fence);
    if (fence === null && next !== null) fenceLine = lineNumber;
    fence = next;
  };

  const finishCard = (): void => {
    if (current && current.values.size > 0) {
      const values: Record<string, string> = {};
      let cardTags: string[] = [];
      for (const name of sides) {
        const value = (current.values.get(name) ?? []).join('\n').trim();
        if (name === tags) cardTags = value.split(/\s+/).filter(Boolean);
        else values[name] = value;
      }
      cards.push({ values, tags: cardTags });
      readWork.cards += 1;
      cardLines.push(current.line);
    }
    current = null;
    side = null;
  };

  for (let index = close + 1; index < lines.length; index += 1) {
    const line = lines[index];
    const lineNumber = index + 1;
    if (fence === null && CARD_END.test(line)) {
      finishCard();
      continue;
    }
    const wasInFence = fence !== null;
    if (fence === null) {
      const match = sideStart.exec(line);
      if (match) {
        current ??= { line: lineNumber, values: new Map() };
        if (current.values.has(match[1])) {
          return fail(lineNumber, `Line ${lineNumber}: ${match[1]} appears twice in one card; end the card with --- first.`);
        }
        side = match[1];
        current.values.set(side, [line.slice(match[0].length)]);
        track(line.slice(match[0].length), lineNumber);
        continue;
      }
    }
    track(line, lineNumber);
    if (side === null || current === null) {
      if (line.trim()) {
        return fail(lineNumber, `Line ${lineNumber} is outside any side; start a side with one of: ${sides.join(', ')}.`);
      }
      continue;
    }
    // An escaped line (\Steps: or \---) loses one backslash.
    current.values.get(side)?.push(!wasInFence && escapable(line, sideStart) ? line.slice(1) : line);
  }
  if (fence !== null) return fail(fenceLine, `A code fence opened on line ${fenceLine} never closes.`);
  finishCard();
  if (cards.length === 0) warnings.push({ line: settingLines.sides ?? 1, message: 'The deck has no cards yet.' });

  const deckName = asText(front.deck);
  const tts = asText(front.tts);
  const deck: Deck = {
    format: 'blocks',
    settings: {
      deck: deckName || nameFromFile(fileName),
      sides,
      key,
      ...(tts ? { tts } : {}),
      directions,
      ...(tags !== undefined ? { tags } : {}),
    },
    cards,
  };
  return { ok: true, deck, warnings, lines: { cards: cardLines, settings: settingLines } };
}

/** A multi-line value as written: each line that would start a side or end the card gains a backslash. */
function escapeValue(value: string, sideStart: RegExp): string {
  let fence: string | null = null;
  return value
    .split('\n')
    .map((line) => {
      const written = fence === null && escapable(line, sideStart) ? `\\${line}` : line;
      fence = fenceAfter(line, fence);
      return written;
    })
    .join('\n');
}

/**
 * Writes a deck in the block format, in the one standard layout: front matter (deck, sides, key,
 * then tts, tags and directions when set), then each card's non-empty sides in side order, a
 * blank line between sides, and a blank line and --- after each card. A value line that would read
 * as a side's start or a card's end is written with a leading backslash.
 */
export function writeBlocks(deck: Deck): string {
  const { settings } = deck;
  const front: Record<string, unknown> = {
    deck: settings.deck,
    sides: settings.sides,
    key: settings.key.length === 1 ? settings.key[0] : settings.key,
  };
  if (settings.tts !== undefined) front.tts = settings.tts;
  if (settings.tags !== undefined) front.tags = settings.tags;
  if (!hasDefaultDirections(deck)) front.directions = settings.directions.map(formatDirection);
  const doc = new Document(front);
  for (const name of ['sides', 'key']) {
    const node = doc.get(name, true) as { flow?: boolean } | undefined;
    if (node && typeof node === 'object' && 'items' in node) node.flow = true;
  }

  const sideStart = sideStartPattern(settings.sides);
  const out: string[] = ['---', doc.toString({ lineWidth: 0, flowCollectionPadding: false }).trimEnd(), '---'];
  for (const card of deck.cards) {
    const parts: string[] = [];
    for (const name of settings.sides) {
      const value = normalValue(name === settings.tags ? card.tags.join(' ') : (card.values[name] ?? ''));
      if (!value) continue;
      parts.push(value.includes('\n') ? `${name}:\n${escapeValue(value, sideStart)}` : `${name}: ${value}`);
    }
    out.push(parts.join('\n\n'), '', '---');
  }
  return out.join('\n') + '\n';
}
