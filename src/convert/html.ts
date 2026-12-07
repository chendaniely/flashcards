// HTML ⇄ Markdown for Anki fields. Anki stores fields as HTML with MathJax maths (\(…\), \[…\])
// and [sound:…] tags; decks here hold Markdown with $…$ and $$…$$. Both directions keep maths and
// sound tags out of the converters' escaping by swapping them for placeholders first. A value the
// app writes comes back as written (the Phase 3 start council's reliability 7): a line break is a
// line break, list markers take one space, a link whose text is its address stays bare, and a
// backslash turndown adds is dropped where the value shows the same without it, as far as a bounded
// number of trials can tell; past them, and in a block too long to judge, it stays.
import { Marked, type Tokens, type TokenizerAndRendererExtension } from 'marked';
import TurndownService from 'turndown';

const OPEN = '\uE000';
const CLOSE = '\uE001';
const PLACEHOLDER = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

/** Decodes the HTML entities Anki writes (named basics and numeric) in a string of text. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity.startsWith('#')) {
      const hex = entity[1] === 'x' || entity[1] === 'X';
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[entity.toLowerCase()] ?? whole;
  });
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const maths: TokenizerAndRendererExtension = {
  name: 'ankiMaths',
  level: 'inline',
  start(src: string) {
    const at = src.indexOf('$');
    return at < 0 ? undefined : at;
  },
  tokenizer(src: string) {
    const match = /^\$\$([\s\S]+?)\$\$|^\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/.exec(src);
    if (!match) return undefined;
    return { type: 'ankiMaths', raw: match[0], display: match[1] !== undefined, text: match[1] ?? match[2] ?? '' };
  },
  renderer(token: Tokens.Generic) {
    const text = escapeHtml(String(token.text));
    return token.display ? `\\[${text}\\]` : `\\(${text}\\)`;
  },
};

/** A link or image target Anki may follow: an https address, or a relative path (a media file).
 * Anything else (javascript:, data:, //host, control characters, backslashes) is dropped (council S15). */
export function exportTarget(url: string): string | null {
  const text = url.trim();
  if (text === '' || text.startsWith('//') || /[\p{Cc}\\]/u.test(text)) return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return /^https:\/\//i.test(text) ? text : null;
  // A relative target is a media file name or a path under the media folder: in Anki it resolves against
  // Anki's own media server, whose /_anki/ paths are not media (this narrows council S15's "relative").
  return isMediaPath(text) ? text : null;
}

/** A relative target as the URL parser will read it: percent-decoded first, so %2e%2e is "..". */
function isMediaPath(text: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(text);
  } catch {
    return false;
  }
  if (/^[/\\?#]/.test(path) || path.includes('\\') || /[\p{Cc}]/u.test(path)) return false;
  const segments = path.split('/');
  return !segments.some((segment) => segment === '.' || segment === '..') && segments[0]?.toLowerCase() !== '_anki';
}

const marked = new Marked({
  gfm: true,
  breaks: true, // a line break typed in a side is a line break in Anki
  async: false,
  extensions: [maths],
  renderer: {
    // Raw HTML in a side is shown as text, never passed into Anki as markup.
    html(token: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(token.text);
    },
    link(token: Tokens.Link) {
      const text = this.parser.parseInline(token.tokens);
      const href = exportTarget(token.href);
      return href === null ? text : `<a href="${escapeHtml(href)}">${text}</a>`;
    },
    image(token: Tokens.Image) {
      const src = exportTarget(token.href);
      return src === null ? escapeHtml(token.text) : `<img src="${escapeHtml(src)}" alt="${escapeHtml(token.text)}">`;
    },
  },
});

/** A side's Markdown → Anki field HTML; one paragraph comes out without its <p>. */
export function markdownToHtml(md: string): string {
  const html = marked.parse(md, { async: false }).trim();
  const single = /^<p>([\s\S]*)<\/p>$/.exec(html);
  return single?.[1] !== undefined && !single[1].includes('<p>') ? single[1] : html;
}

// What a value shows in the app, as far as Markdown decides it: marked as src/render sets it up (GFM,
// a line break a break), with $ maths, and raw HTML left as HTML. Only for comparing two values.
const shown = new Marked({ gfm: true, breaks: true, async: false, extensions: [maths] });

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
  strongDelimiter: '**',
  br: '', // a <br> is a line break, which the app's renderer shows as one (breaks: true)
});
turndown.remove(['script', 'style']);
const escapeMarkdown = turndown.escape.bind(turndown);
// A literal "<" or "$" in a field's text stays text: escaped, it can't open an HTML tag or a pair of
// dollars into maths in the Markdown. (Maths, sound tags and bare addresses are handled where they are kept.)
turndown.escape = (text: string) => escapeMarkdown(text).replace(/</g, '\\<').replace(/\$/g, '\\$');
/** An <ol>'s first number: its start attribute if that is a whole number of at least 0, else 1. */
function listStart(list: Element): number {
  const start = Number.parseInt(list.getAttribute('start') ?? '', 10);
  return Number.isFinite(start) && start >= 0 ? start : 1;
}
// List items as the app writes them, one space after the marker: "1. step", "- item".
turndown.addRule('listItem', {
  filter: 'li',
  replacement(content, node) {
    const parent = node.parentNode as Element | null;
    const ordered = parent?.nodeName === 'OL';
    const prefix = ordered ? `${listStart(parent) + Array.prototype.indexOf.call(parent.children, node)}. ` : '- ';
    const paragraph = /\n$/.test(content);
    const body = `${content.replace(/^\n+|\n+$/g, '')}${paragraph ? '\n' : ''}`.replace(/\n/g, `\n${' '.repeat(prefix.length)}`);
    return prefix + body + (node.nextSibling ? '\n' : '');
  },
});
// A link whose text is its own https address, with no space or angle bracket, is a bare address, as written
// (marked made it a link). Escaping it would put a backslash into the address, so any other link stays a link.
turndown.addRule('bareLink', {
  filter: (node) => {
    const href = node.nodeName === 'A' ? node.getAttribute('href') : null;
    return href !== null && href === node.textContent && /^https:\/\/[^\s<>]+$/i.test(exportTarget(href) ?? '');
  },
  replacement: (_, node) => (node as Element).getAttribute('href') ?? '',
});

/** Turndown's Markdown without the backslashes the value shows the same without, within the bounds: "a\_b" → "a_b", "\<b>" stays. */
function unescape(md: string): string {
  // Each block is judged on its own, so a long value costs a few parses per block, not one per backslash.
  // A fenced code block may hold blank lines, so a value with a fence is judged whole (the Task 4 re-review).
  if (/^ {0,3}(?:`{3,}|~{3,})/m.test(md)) return unescapeBlock(md);
  return md
    .split(/(\n{2,})/)
    .map((part, index) => (index % 2 === 1 ? part : unescapeBlock(part)))
    .join('');
}

/** The most single-backslash trials in one block, after the try of dropping them all. Past it, the escapes stay: the value shows the same. */
const MAX_TRIALS_PER_BLOCK = 16;

/** The longest block judged: marked can take time quadratic in a block's length, so a longer one keeps its escapes. */
const MAX_JUDGED_BLOCK = 4_096;

/** For tests: how many times `unescape` asked the renderer to parse (work, never time). */
export const unescapeWork = { parses: 0 };

function showing(md: string): string {
  unescapeWork.parses += 1;
  return shown.parse(md, { async: false });
}

function unescapeBlock(block: string): string {
  if (!block.includes('\\') || block.length > MAX_JUDGED_BLOCK) return block;
  const want = showing(block);
  const bare = block.replace(/\\/g, '');
  if (showing(bare) === want) return bare;
  let out = block;
  let trials = 0;
  for (let at = out.indexOf('\\'); at >= 0 && trials < MAX_TRIALS_PER_BLOCK; at = out.indexOf('\\', at + 1)) {
    trials += 1;
    const without = out.slice(0, at) + out.slice(at + 1);
    if (showing(without) === want) out = without;
  }
  return out;
}

/** The TeX inside MathJax delimiters as $ maths holds it: a <br> a space, entities decoded, no space just inside the dollars. */
function texOf(raw: string): string {
  return decodeEntities(raw.replace(/<br\s*\/?>/gi, ' ')).replace(/\u00a0/g, ' ').trim();
}

/** Anki field HTML → the Markdown a side holds. */
export function htmlToMarkdown(html: string): string {
  const kept: string[] = [];
  const keep = (text: string) => `${OPEN}${kept.push(text) - 1}${CLOSE}`;
  // The two placeholder characters can't be in the input: a private-use character there would be mistaken for one.
  const safe = html
    .replace(/[\uE000\uE001]/g, '\uFFFD')
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex: string) => keep(`$$${texOf(tex)}$$`))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex: string) => keep(`$${texOf(tex)}$`))
    .replace(/\[sound:[^\]]*\]/g, (sound) => {
      // Kept as written only if it holds no angle bracket once decoded; otherwise turndown sees it as text.
      const decoded = decodeEntities(sound);
      return /[<>]/.test(decoded) ? sound : keep(decoded);
    });
  return unescape(turndown.turndown(safe))
    .replace(PLACEHOLDER, (_, index: string) => kept[Number(index)] ?? '')
    .replace(/\u00a0/g, ' ')
    .trim();
}

/** A BCP 47 language tag, as a deck's `tts` setting names one: "zh-CN", "en", "yue-Hant-HK" (the Phase 3 start council's security F1). */
export const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;

const TTS_TAG = /^\[anki:tts\b([^\]]*)\]([\s\S]*?)\[\/anki:tts\]$/;

/** A `tts:` value's text as Anki's speech tag (council G14): "你好" in zh-CN → [anki:tts lang=zh_CN]你好[/anki:tts].
 * Null when `lang` isn't a language tag: a deck's setting never reaches a field's markup (security F1). */
export function ttsToAnki(text: string, lang: string): string | null {
  if (!LANGUAGE_TAG.test(lang)) return null;
  return `[anki:tts lang=${lang.replace(/-/g, '_')}]${escapeHtml(text.trim())}[/anki:tts]`;
}

/** Anki's speech tag filling a whole field, as its text and BCP 47 language; null for any other field. */
export function ttsFromAnki(field: string): { text: string; lang: string } | null {
  const match = TTS_TAG.exec(field.trim());
  if (!match) return null;
  const lang = /\blang=([\w-]+)/.exec(match[1] ?? '')?.[1]?.replace(/_/g, '-') ?? '';
  return { text: decodeEntities(match[2] ?? '').trim(), lang };
}
