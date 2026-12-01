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
import { resolveUrl } from './classify';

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
 * The formulas of the render in progress. Each becomes a placeholder word the cleaning leaves
 * alone; the word carries a random nonce, so deck text can't name a slot.
 */
let slots: { nonce: string; html: string[]; tex: string[] } | null = null;

function slot(tex: string, displayMode: boolean): string {
  if (!slots) return '';
  slots.html.push(renderMath(tex, displayMode));
  slots.tex.push(tex);
  return `MATHSLOT${slots.nonce}N${slots.html.length - 1}X`;
}

const blockMath: TokenizerAndRendererExtension = {
  name: 'blockMath',
  level: 'block',
  start: (src) => src.match(/^\$\$/m)?.index,
  tokenizer(src) {
    const match = /^\$\$([\s\S]+?)\$\$[^\S\n]*(?:\n|$)/.exec(src);
    return match ? { type: 'blockMath', raw: match[0], text: match[1].trim() } : undefined;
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

/** Tags removed outright (their text stays as plain text, except for style, iframe and the like): forms, frames, embeds, styles, dialogs, image maps, SVG references and MathML's mpadded. */
const FORBID_TAGS = [
  'style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link',
  'meta', 'base', 'use', 'image', 'feImage', 'foreignObject', 'dialog', 'map', 'area', 'mpadded',
];
/** Attributes removed everywhere: style (fake prompts) and SVG's overflow (paints outside its box). */
const FORBID_ATTR = ['style', 'overflow'];
/** Attributes that hold a URL: each one goes through resolveUrl, and is dropped when that refuses it. */
const URL_ATTRIBUTES = new Set(['src', 'href', 'xlink:href', 'poster', 'background', 'cite', 'action', 'formaction', 'data', 'longdesc', 'ping']);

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

// After DOMPurify has removed every dangerous attribute: resolve each URL attribute against the
// deck file (dropping it when it isn't https), and open links in a new tab without a referrer.
purify.addHook('afterSanitizeAttributes', (node) => {
  if (!(node instanceof Element)) return;
  node.removeAttribute('srcset');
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
 * that marked, the cleaning or a formula fails on (a hostile one overflows the stack at about 2,000
 * nested quotes) comes back as its own text with a note, as a SMILES drawing does (council
 * reliability 1).
 */
export function renderMarkdown(md: string, deckUrl: string, holdMedia?: (url: string) => { key: string; path: string } | null): string {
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
    putFormulasIn(clean, current);
    // A template's content belongs to an inert document, so no image here is requested before the
    // page shows the HTML (a div would adopt the nodes into the live document, which loads them: N2).
    const box = document.createElement('template');
    box.content.append(clean);
    return box.innerHTML;
  } finally {
    slots = null;
    deckUrlForHook = '';
    holdForHook = null;
  }
}

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';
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
 * wrapped in an app-made span.math, where that markup fits (formulaFits); anywhere else by its TeX
 * as plain text. A placeholder with no formula behind it becomes nothing.
 */
function putFormulasIn(fragment: DocumentFragment, current: { nonce: string; html: string[]; tex: string[] }): void {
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
      if (html !== undefined && !markupFits) {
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
