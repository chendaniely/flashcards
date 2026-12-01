// Typed answers: which sides can be typed, and how close a typed answer is (Q&A 8).
import { classifyValue } from '../render/classify';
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

/**
 * Checks a typed answer: exact (ignoring case, spaces and punctuation) suggests Good; a wrong tone
 * or a one-letter slip, Hard; anything else, Again. Tone numbers are read as pinyin when that
 * scores at least as well, and `shown` is the answer as it was read ("cha2" → "chá").
 */
export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string } {
  const converted = pinyinFromNumbers(typed);
  const asPinyin = suggest(converted, expected);
  const asTyped = suggest(typed, expected);
  return RANK[asPinyin] >= RANK[asTyped] ? { suggestion: asPinyin, shown: converted.trim() } : { suggestion: asTyped, shown: typed.trim() };
}
