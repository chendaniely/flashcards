// Deck text to cleaned HTML: Markdown (marked) with code (highlight.js), then DOMPurify, then the
// formulas (KaTeX, trust off), which go in after the cleaning so deck HTML can't carry the style
// attributes KaTeX needs. Nothing a deck writes reaches the page any other way (Tier 1).
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import r from 'highlight.js/lib/languages/r';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import yaml from 'highlight.js/lib/languages/yaml';
import katex from 'katex';
import { Marked, type TokenizerAndRendererExtension } from 'marked';
import { markedHighlight } from 'marked-highlight';
import { resolveUrl } from '../format';

const LANGUAGES = { bash, javascript, json, plaintext, python, r, sql, typescript, yaml };
for (const [name, language] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, language);

/**
 * KaTeX with trust off (\href, \url, \includegraphics and \html… render as plain text) and its
 * sizes capped at 10em, so a formula can't cover the page.
 */
function renderMath(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex, { displayMode, throwOnError: false, trust: false, strict: 'ignore', maxSize: 10, output: 'htmlAndMathml' });
}

/**
 * How many formulas one side draws with KaTeX; the rest show as their TeX. KaTeX is most of a long
 * side's drawing time: about 3,300 short `$$a$$` formulas fit under the character cap.
 */
export const MAX_SIDE_FORMULAS = 500;

/** The formulas of a render: each one's KaTeX HTML (null past MAX_SIDE_FORMULAS: shown as its TeX) and its TeX. */
interface Formulas {
  nonce: string;
  html: (string | null)[];
  tex: string[];
}

/**
 * The formulas of the render in progress. Each becomes a placeholder word the cleaning leaves
 * alone; the word carries a random nonce, so deck text can't name a slot.
 */
let slots: Formulas | null = null;

function slot(tex: string, displayMode: boolean): string {
  if (!slots) return '';
  slots.html.push(slots.html.length < MAX_SIDE_FORMULAS ? renderMath(tex, displayMode) : null);
  slots.tex.push(tex);
  return `MATHSLOT${slots.nonce}N${slots.html.length - 1}X`;
}

/**
 * The display formula at the start of `src`: $$, something, then $$ ending a line (spaces after it
 * allowed). It reads line by line and gives up at a later line that starts with $$ without closing
 * the formula, so a side of many $$ lines is read once, not searched to its end from each of them
 * (council security F1).
 */
export function blockMathAt(src: string): { raw: string; text: string } | undefined {
  if (!src.startsWith('$$')) return undefined;
  for (let lineStart = 0; ; ) {
    const newline = src.indexOf('\n', lineStart);
    const line = src.slice(lineStart, newline < 0 ? src.length : newline).trimEnd();
    // On the opening line, the closing $$ needs one character between it and the opening one.
    if (line.endsWith('$$') && line.length >= (lineStart === 0 ? 5 : 2)) {
      return { raw: src.slice(0, newline < 0 ? src.length : newline + 1), text: src.slice(2, lineStart + line.length - 2).trim() };
    }
    if ((lineStart > 0 && line.startsWith('$$')) || newline < 0) return undefined;
    lineStart = newline + 1;
  }
}

/** How far past a $$ line nextBlockMath looks for the formula's closing $$. */
const CUT_LOOKAHEAD = 2_000;

/**
 * Where marked should cut the paragraph it is reading, so a display formula on the next line starts
 * its own block: the paragraph's first line that starts with $$, when blockMathAt reads a formula
 * closing within CUT_LOOKAHEAD from it. After a cut marked starts its own tokenizers again, some of
 * which read to the end of the side, so a $$ line that opens nothing must not cut it (council
 * security F1: one cut per line of "$$a" made the side quadratic). The search stops at a blank line,
 * where the paragraph ends anyway. A formula that starts a block needs no cut, and has no length limit.
 */
export function nextBlockMath(src: string): number | undefined {
  const found = /^(?:\$\$| *$)/m.exec(src);
  if (!found || found[0] !== '$$') return undefined;
  return blockMathAt(src.slice(found.index, found.index + CUT_LOOKAHEAD)) ? found.index : undefined;
}

const blockMath: TokenizerAndRendererExtension = {
  name: 'blockMath',
  level: 'block',
  start: nextBlockMath,
  tokenizer(src) {
    const found = blockMathAt(src);
    return found ? { type: 'blockMath', ...found } : undefined;
  },
  renderer: (token) => `<div class="math-display">${slot(token.text as string, true)}</div>\n`,
};

const inlineMath: TokenizerAndRendererExtension = {
  name: 'inlineMath',
  level: 'inline',
  start: (src) => {
    const index = src.indexOf('$');
    return index < 0 ? undefined : index;
  },
  tokenizer(src) {
    const display = /^\$\$([^$]+?)\$\$/.exec(src);
    if (display) return { type: 'inlineMath', raw: display[0], text: display[1].trim(), display: true };
    // $…$ with no space just inside either $, and no digit right after the closing one ("$5 and $6").
    const inline = /^\$(?!\s)((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/.exec(src);
    return inline ? { type: 'inlineMath', raw: inline[0], text: inline[1], display: false } : undefined;
  },
  renderer: (token) => slot(token.text as string, token.display as boolean),
};

const marked = new Marked(
  markedHighlight({
    emptyLangClass: 'hljs',
    langPrefix: 'hljs language-',
    highlight(code, lang) {
      const language = hljs.getLanguage(lang) ? lang : 'plaintext';
      return hljs.highlight(code, { language }).value;
    },
  }),
  { gfm: true, breaks: true, extensions: [blockMath, inlineMath] },
);

/** Tags removed outright (their text stays as plain text, except for style, iframe and the like): forms, frames, embeds, styles, dialogs, output (an implicit live region), image maps, SVG references and MathML's mpadded. */
const FORBID_TAGS = [
  'style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link',
  'meta', 'base', 'use', 'image', 'feImage', 'foreignObject', 'dialog', 'map', 'area', 'mpadded', 'output',
];
/**
 * Attributes removed everywhere: style (fake prompts), SVG's overflow (paints outside its box),
 * autoplay (a deck's sound plays only as Settings' autoplay says), and popover with its invokers (a
 * layer over the app; council security F6), and the live-region attributes (a deck can't speak as an
 * app notice; see KEPT_ROLE). And so deck HTML can't pose as the app's controls (the Phase 2 end
 * council's security F4): the legacy colours, fonts, sizes and backgrounds that draw one (border
 * goes too, but on a table: deckOnly), MathML's own colours and size, and the attributes that name
 * other elements by id, which could point into the app's page (the app has id="suggested-grade" and
 * id="start-side"): the ARIA references, aria-actions included, a label's for (the wave 4a
 * reviews: standards I2, spec M4), aria-labeledby, a misspelling Chromium follows as
 * aria-labelledby, a cell's headers and commandfor (wave 4a's re-review, N2). A deck has nothing of
 * its own to label: inputs and buttons are forbidden tags.
 */
const FORBID_ATTR = [
  'style', 'overflow', 'autoplay', 'popover', 'popovertarget', 'popovertargetaction',
  'aria-live', 'aria-atomic', 'aria-relevant', 'aria-busy', 'aria-roledescription',
  'color', 'bgcolor', 'face', 'size', 'background', 'mathcolor', 'mathbackground', 'mathsize',
  'aria-describedby', 'aria-labelledby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'aria-details', 'aria-errormessage', 'aria-flowto',
  'aria-actions', 'for', 'aria-labeledby', 'headers', 'commandfor',
];
/**
 * The only roles deck HTML keeps, as the whole value: none is a control, a landmark, a notice or a
 * dialog, so a deck can neither be announced as a button nor speak as an app notice (the app's own
 * notices use alert; <output>, an implicit live region, is in FORBID_TAGS; council security F5, by
 * ear; the Phase 2 end council's security F4, in Chromium).
 */
const KEPT_ROLE = /^\s*(img|math|presentation|none)\s*$/i;
/** Attributes that hold a URL: each one goes through resolveUrl, and is dropped when that refuses it. */
const URL_ATTRIBUTES = new Set(['src', 'href', 'xlink:href', 'poster', 'cite', 'action', 'formaction', 'data', 'longdesc', 'ping']);

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const SVG_NS = 'http://www.w3.org/2000/svg';
const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';

const purify = DOMPurify(window);
let deckUrlForHook = '';
/** For the render in progress: which resolved URLs are the deck's own media (held back, not loaded). */
let holdForHook: ((url: string) => { key: string; path: string } | null) | null = null;
const MEDIA_ELEMENTS = new Set(['img', 'audio', 'source', 'video']);

// A formula named in an attribute (an image's alt) becomes its TeX source as plain text. This runs
// before DOMPurify checks the value, so the TeX is checked like any value a deck writes (N5).
purify.addHook('uponSanitizeAttribute', (_node, event) => {
  if (!slots || !event.attrValue.includes('MATHSLOT')) return;
  const { nonce: current, tex } = slots;
  event.attrValue = event.attrValue.replace(new RegExp(`MATHSLOT${current}N(\\d+)X`, 'g'), (_, index: string) => tex[Number(index)] ?? '');
});

// A class survives only as a name the app's own drawing gives: the highlighter's hljs, hljs-… and a
// sub-scope's trailing-underscore name (class_, inherited__), a code block's language-…, and a
// display formula's math-display. A deck's own class could dress its HTML as the app's buttons or
// notices inside a card (council security F5).
export const RENDERER_CLASS = /^(hljs(-[\w-]+)?|[a-z]+_+|language-[\w+#.-]+|math-display)$/;
// Only while a deck's HTML is cleaned (slots is set): cleanSvg's SMILES drawing keeps its own classes.
// A role only from KEPT_ROLE; tabindex only as -1, so a deck takes no Tab stop ahead of the app's; and
// border only on a table, where it rules the cells (the Phase 2 end council's security F4).
purify.addHook('uponSanitizeAttribute', (node, event) => {
  if (!slots) return;
  if (event.attrName === 'role' && !KEPT_ROLE.test(event.attrValue)) event.keepAttr = false;
  if (event.attrName === 'tabindex' && event.attrValue.trim() !== '-1') event.keepAttr = false;
  if (event.attrName === 'border' && node.localName !== 'table') event.keepAttr = false;
  if (event.attrName !== 'class') return;
  const kept = event.attrValue.split(/\s+/).filter((name) => RENDERER_CLASS.test(name));
  if (kept.length === 0) event.keepAttr = false;
  else event.attrValue = kept.join(' ');
});

// After DOMPurify has removed every dangerous attribute: resolve each URL attribute against the
// deck file (dropping it when it isn't https), and open links in a new tab without a referrer.
purify.addHook('afterSanitizeAttributes', (node) => {
  if (!(node instanceof Element)) return;
  node.removeAttribute('srcset');
  // Links only on links: an href anywhere else is dropped (WebKit follows one on any MathML element,
  // in the app's own tab; council security F2). So is a #fragment link, which would resolve to the
  // deck file, and can't name a place in the card since ids are prefixed (Task 10's Minor).
  const link = node.localName === 'a' && (node.namespaceURI === HTML_NS || node.namespaceURI === SVG_NS);
  for (const name of ['href', 'xlink:href']) {
    if (!link || (node.getAttribute(name) ?? '').trim().startsWith('#')) node.removeAttribute(name);
  }
  for (const name of node.getAttributeNames()) {
    if (!URL_ATTRIBUTES.has(name.toLowerCase())) continue;
    const resolved = resolveUrl(node.getAttribute(name) ?? '', deckUrlForHook);
    if (resolved) node.setAttribute(name, resolved);
    else node.removeAttribute(name);
  }
  if (node.hasAttribute('src')) node.setAttribute('referrerpolicy', 'no-referrer');
  // The deck's own media never loads from its URL: SideValue puts the device's copy in its place.
  const src = node.getAttribute('src');
  const held = src && holdForHook && MEDIA_ELEMENTS.has(node.localName) ? holdForHook(src) : null;
  if (held) {
    node.removeAttribute('src');
    node.setAttribute('data-media-key', held.key);
    node.setAttribute('data-media-path', held.path);
  }
  if (node.localName === 'a' && (node.hasAttribute('href') || node.hasAttribute('xlink:href'))) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

function nonce(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** What a side that couldn't be drawn says above its text. */
export const UNDRAWN = "This side couldn't be drawn, so it shows as plain text.";

/**
 * A side's budget: longer than this, or nested deeper, it is shown as plain text and never drawn as
 * Markdown. Drawing time grows faster than the length for some shapes (100 KB of `*a` took 1 s in
 * Chromium), and each level of nesting is a recursion in marked or KaTeX (council reliability 1, 2).
 */
export const MAX_SIDE_CHARACTERS = 20_000;
export const MAX_SIDE_DEPTH = 50;

/** A list marker at `at`: -, + or *, or up to nine digits then . or ); followed by a space, a tab or the line's end. Its length, or 0. */
function listMarker(line: string, at: number): number {
  let end = at;
  if ('-+*'.includes(line[at])) end = at + 1;
  else {
    while (end < line.length && end - at < 9 && line[end] >= '0' && line[end] <= '9') end += 1;
    end = end > at && (line[end] === '.' || line[end] === ')') ? end + 1 : at;
  }
  return end > at && (end === line.length || line[end] === ' ' || line[end] === '\t') ? end - at : 0;
}

/** How deep a line nests: its indent at two columns a level, then each quote marker (>) and list marker before its text. */
function lineDepth(line: string): number {
  let at = 0;
  let columns = 0;
  for (; line[at] === ' ' || line[at] === '\t'; at += 1) columns += line[at] === '\t' ? 4 : 1;
  if (at === line.length) return 0; // a blank line
  let depth = Math.floor(columns / 2);
  for (;;) {
    while (line[at] === ' ' || line[at] === '\t') at += 1;
    const marker = line[at] === '>' ? 1 : listMarker(line, at);
    if (marker === 0) return depth;
    depth += 1;
    at += marker;
  }
}

/** How deep {…} groups nest; an escaped brace (\{) is a character, not a group. */
function braceDepth(md: string): number {
  let depth = 0;
  let deepest = 0;
  for (let at = 0; at < md.length; at += 1) {
    const char = md[at];
    if (char === '\\') at += 1;
    else if (char === '{') deepest = Math.max(deepest, (depth += 1));
    else if (char === '}' && depth > 0) depth -= 1;
  }
  return deepest;
}

/** Why a side is over its budget, as the note above its text, or null when it is within it. */
function overBudget(md: string): string | null {
  if (md.length > MAX_SIDE_CHARACTERS) return `This side is over ${MAX_SIDE_CHARACTERS.toLocaleString('en')} characters, so it shows as plain text.`;
  let deepest = braceDepth(md);
  for (const line of md.split('\n')) deepest = Math.max(deepest, lineDepth(line));
  return deepest > MAX_SIDE_DEPTH ? `This side nests more than ${MAX_SIDE_DEPTH} levels deep, so it shows as plain text.` : null;
}

/** The side's own text under a note: set as text, never parsed, so it is escaped when serialised. */
function plainText(md: string, note: string): string {
  const said = document.createElement('p');
  said.className = 'note';
  said.textContent = note;
  const text = document.createElement('p');
  text.className = 'plain';
  text.textContent = md;
  const box = document.createElement('template');
  box.content.append(said, text);
  return box.innerHTML;
}

/**
 * A side's Markdown as HTML that is safe to insert: rendered, cleaned (no style attribute, no
 * script, every URL resolved, ids and names prefixed so they can't clash with the app's), and then
 * the formulas put back in their placeholders. `holdMedia` names the deck's own media: those
 * elements lose their src and carry data-media-key and data-media-path instead. Never throws: a side
 * over its budget (MAX_SIDE_CHARACTERS, MAX_SIDE_DEPTH), or one that marked, the cleaning or a
 * formula fails on (a hostile one overflows the stack at about 2,000 nested quotes), comes back as
 * its own text with a note saying why, as a SMILES drawing does (council reliability 1, 2).
 */
export function renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string {
  const over = overBudget(md);
  if (over) return plainText(md, over);
  try {
    return draw(md, deckUrl, holdMedia);
  } catch {
    return plainText(md, UNDRAWN);
  }
}

function draw(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string {
  slots = { nonce: nonce(), html: [], tex: [] };
  holdForHook = holdMedia ?? null;
  const current = slots;
  try {
    const html = marked.parse(md, { async: false });
    deckUrlForHook = deckUrl;
    const clean = purify.sanitize(html, { FORBID_TAGS, FORBID_ATTR, ALLOW_DATA_ATTR: false, SANITIZE_NAMED_PROPS: true, RETURN_DOM_FRAGMENT: true });
    unfold(clean);
    putFormulasIn(clean, current);
    // A template's content belongs to an inert document, so no image here is requested before the
    // page shows the HTML (a div would adopt the nodes into the live document, which loads them: N2).
    const box = document.createElement('template');
    if (current.html.length > MAX_SIDE_FORMULAS) {
      const said = document.createElement('p');
      said.className = 'note';
      said.textContent = `This side has more than ${MAX_SIDE_FORMULAS} formulas, so those after the ${MAX_SIDE_FORMULAS}th show as their TeX.`;
      box.content.append(said);
    }
    box.content.append(clean);
    return box.innerHTML;
  } finally {
    slots = null;
    deckUrlForHook = '';
    holdForHook = null;
  }
}

/**
 * A deck's folds as plain blocks: each <details> a <div>, each <summary> a <p>, their contents kept in
 * order and their attributes dropped. A summary is a native control and a Tab stop that a screen reader
 * may call a button, so a deck could pose as the app's controls with one (the wave 4a reviews:
 * standards I2, spec M4); shown whole, nothing is folded away from a keyboard either. The new elements
 * belong to the fragment's own document, so moving a fold's images into them adopts none into another,
 * and requests none early (N2).
 */
function unfold(fragment: DocumentFragment): void {
  for (const element of fragment.querySelectorAll('details, summary')) {
    if (element.namespaceURI !== HTML_NS) continue;
    const block = element.ownerDocument.createElement(element.localName === 'summary' ? 'p' : 'div');
    block.append(...element.childNodes);
    element.replaceWith(block);
  }
}

/** HTML elements whose content is text, not markup, when the HTML is parsed again. */
const RAW_TEXT_PARENTS = new Set(['title', 'textarea', 'style', 'script', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'plaintext']);
/** MathML's text elements, inside which HTML is parsed as HTML. */
const MATHML_TEXT = new Set(['mi', 'mo', 'mn', 'ms', 'mtext']);

/**
 * True where KaTeX's markup stays markup, in the same place, when the cleaned HTML is parsed again:
 * an ordinary HTML element, MathML's text elements, or the top of the render (which goes into a
 * div). Inside raw text (an inline <title>) it would become text, and inside SVG its HTML would
 * break out of the <svg> (N1).
 */
function formulaFits(parent: Node | null): boolean {
  if (!parent) return false;
  if (parent.nodeType === Node.DOCUMENT_FRAGMENT_NODE) return true;
  if (parent.nodeType !== Node.ELEMENT_NODE) return false;
  const element = parent as Element;
  if (element.namespaceURI === HTML_NS) return !RAW_TEXT_PARENTS.has(element.localName);
  return element.namespaceURI === MATHML_NS && MATHML_TEXT.has(element.localName);
}

/**
 * Formulas go only into text nodes: each placeholder in a text node is replaced by KaTeX's nodes,
 * wrapped in an app-made span.math, where that markup fits (formulaFits); anywhere else, or past
 * MAX_SIDE_FORMULAS, by its TeX as plain text. A placeholder with no formula behind it becomes nothing.
 */
function putFormulasIn(fragment: DocumentFragment, current: Formulas): void {
  const pattern = new RegExp(`MATHSLOT${current.nonce}N(\\d+)X`, 'g');
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
  for (const text of texts) {
    const value = text.data;
    if (!value.includes('MATHSLOT')) continue;
    const markupFits = formulaFits(text.parentNode);
    const parts: (string | Node)[] = [];
    let last = 0;
    for (const match of value.matchAll(pattern)) {
      parts.push(value.slice(last, match.index));
      const html = current.html[Number(match[1])];
      if (html === null || (html !== undefined && !markupFits)) {
        parts.push(current.tex[Number(match[1])] ?? '');
      } else if (html !== undefined) {
        const wrapper = document.createElement('span');
        wrapper.className = 'math';
        const template = document.createElement('template');
        template.innerHTML = html;
        wrapper.append(template.content);
        parts.push(wrapper);
      }
      last = (match.index ?? 0) + match[0].length;
    }
    parts.push(value.slice(last));
    text.replaceWith(...parts);
  }
}

/**
 * Cleans an SVG the app drew from deck text (a SMILES drawing): SVG only, no scripts, event
 * attributes or <style> elements (the drawing's fonts are in the app's own CSS).
 * Only for SVG that smiles-drawer built: deck text reaches it as text nodes only, so this keeps the
 * style, ids and url(#...) references the drawing needs. Never pass it SVG a deck wrote itself.
 */
export function cleanSvg(svg: Element): string {
  return purify.sanitize(svg.outerHTML, { USE_PROFILES: { svg: true }, FORBID_TAGS });
}
