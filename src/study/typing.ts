// Typed answers: which sides can be typed, and how close a typed answer is (Q&A 8).
import { classifyValue } from '../format';
import { pinyinFromNumbers } from './pinyin';
import type { Suggestion } from './types';

/** A short text side: one line, no media, code or formula, at most 60 characters. */
export function typeable(value: string): boolean {
  const kind = classifyValue(value);
  if (kind !== 'markdown' && kind !== 'hanzi') return false;
  const text = value.trim();
  return text.length > 0 && text.length <= 60 && !/[\n$`<]|!\[|\[sound:/.test(text);
}

/** Spaces, punctuation and Markdown emphasis don't count, nor does case. */
const IGNORED = /[\s.,!?;:'"`*_~()[\]{}\-–—’‘“”。，！？、；：（）《》·]/g;
const compact = (text: string): string => text.normalize('NFC').toLowerCase().replace(IGNORED, '');
const toneless = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');

function distance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let previous = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= y.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    previous = row;
  }
  return previous[y.length];
}

const RANK: Record<Suggestion, number> = { again: 0, hard: 1, good: 2 };

function suggest(answer: string, expected: string): Suggestion {
  const a = compact(answer);
  const b = compact(expected);
  if (!a) return 'again';
  if (a === b) return 'good';
  if (toneless(a) === toneless(b)) return 'hard';
  if ([...b].length >= 3 && distance(a, b) <= 1) return 'hard';
  return 'again';
}

/** A leading "to", optional in a gloss and in a typed answer. */
const LEADING_TO = /^\s*to\s+/i;

/**
 * The forms a side's value accepts as exact (goal F6): the whole value, and each `;`-separated part,
 * with and without its words in parentheses, and with and without a leading "to" ("to eat" → "eat").
 */
function accepted(expected: string): string[] {
  const forms = new Set([expected]);
  for (const part of expected.split(';')) {
    const whole = part.trim();
    const bare = whole.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    for (const form of [whole, bare, whole.replace(LEADING_TO, ''), bare.replace(LEADING_TO, '')]) if (form !== '') forms.add(form);
  }
  return [...forms];
}

/** The best suggestion for an answer, as typed or without a leading "to", against any accepted form. */
function bestSuggestion(answer: string, forms: string[]): Suggestion {
  let best: Suggestion = 'again';
  for (const typed of new Set([answer, answer.replace(LEADING_TO, '')])) {
    for (const form of forms) {
      const suggestion = suggest(typed, form);
      if (RANK[suggestion] > RANK[best]) best = suggestion;
    }
  }
  return best;
}

/**
 * Checks a typed answer: exact (ignoring case, spaces and punctuation) against any form the side
 * accepts suggests Good; a wrong tone or a one-letter slip, Hard; anything else, Again. Tone
 * numbers are read as pinyin when that scores at least as well, and `shown` is the answer as it
 * was read ("cha2" → "chá").
 */
export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string } {
  const converted = pinyinFromNumbers(typed);
  const forms = accepted(expected);
  const asPinyin = bestSuggestion(converted, forms);
  const asTyped = bestSuggestion(typed, forms);
  return RANK[asPinyin] >= RANK[asTyped] ? { suggestion: asPinyin, shown: converted.trim() } : { suggestion: asTyped, shown: typed.trim() };
}
