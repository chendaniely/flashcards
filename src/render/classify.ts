// What kind of value a side holds, and where its URLs point. Pure: no DOM, React or DOMPurify, so
// src/convert may import it too.

export type ValueKind = 'tts' | 'sound' | 'smiles' | 'hanzi' | 'markdown';

const TTS = /^tts:/i;
const SOUND = /^\[sound:([^\]]+)\]$/;
const SMILES = /^smiles:/i;
const HANZI = /^\p{Script=Han}{1,6}$/u;

/** The kind of a side's value (docs/deck-format.md, "Side values"). */
export function classifyValue(value: string): ValueKind {
  const text = value.trim();
  if (TTS.test(text)) return 'tts';
  if (SOUND.test(text)) return 'sound';
  if (SMILES.test(text)) return 'smiles';
  if (HANZI.test(text)) return 'hanzi';
  return 'markdown';
}

/** The text after a `tts:` or `smiles:` prefix, or the URL inside `[sound:…]`. */
export function valueBody(value: string): string {
  const text = value.trim();
  const sound = SOUND.exec(text);
  if (sound) return sound[1].trim();
  if (TTS.test(text)) return text.slice(4).trim();
  if (SMILES.test(text)) return text.slice(7).trim();
  return text;
}

/**
 * A URL a deck names, made absolute: resolved against the deck file's URL first, then kept only if
 * it is https, or on the app's own site for a bundled deck (whose site is http on a test server).
 * Anything else (http:, javascript:, data:, whatever control characters hid) gives "".
 */
export function resolveUrl(url: string, deckUrl: string): string {
  const text = url.trim();
  if (!text) return '';
  let resolved: URL;
  let base: URL;
  try {
    base = new URL(deckUrl);
    resolved = new URL(text, base);
  } catch {
    return '';
  }
  if (resolved.protocol === 'https:') return resolved.href;
  const app = globalThis.location?.origin;
  return app && resolved.protocol === 'http:' && base.origin === app && resolved.origin === app ? resolved.href : '';
}

const MARKDOWN_IMAGE = /!\[[^[\]\n]*\]\(\s*(?:<([^<>\n]+)>|([^()\s<][^()\s]*))(?:\s+"[^"\n]*")?\s*\)/g;
const HTML_SRC = /<(?:img|audio|source|video)\b[^<>]*?\bsrc\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'|([^\s<>]+))/gi;

/** The image and audio URLs a value names, as written (unresolved), each once, in order. */
export function mediaRefs(value: string): string[] {
  const found: string[] = [];
  const sound = SOUND.exec(value.trim());
  if (sound) found.push(sound[1].trim());
  for (const match of value.matchAll(MARKDOWN_IMAGE)) found.push(match[1] ?? match[2]);
  for (const match of value.matchAll(HTML_SRC)) found.push(match[1] ?? match[2] ?? match[3]);
  return [...new Set(found.filter(Boolean))];
}
