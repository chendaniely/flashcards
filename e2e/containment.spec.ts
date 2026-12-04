// Deck content can't paint outside its card. CSS containment on .value and .math is the defence
// against deck SVG and MathML (and KaTeX's \kern and \rule) drawing over the app's own controls;
// jsdom has no layout, so this runs in Chromium. The first test is the real thing: a deck seeded in
// IndexedDB, opened in Study, so the card is drawn by the app, the deck text goes through the real
// sanitiser and KaTeX, and KaTeX's CSS is loaded. The second keeps the stylesheet proved against
// content the sanitiser missed, put raw into the card's DOM.
import { expect, test, type Page } from '@playwright/test';
import katex from 'katex';
import { parseDeck } from '../src/format';

const SVG = `
  <svg width="10" height="10" overflow="visible">
    <defs><filter id="blur" x="-1000%" y="-1000%" width="2000%" height="2000%"><feGaussianBlur stdDeviation="1"/></filter></defs>
    <g transform="translate(-2000 -2000)" filter="url(#blur)">
      <rect width="4000" height="4000" fill="red" overflow="visible"/>
    </g>
  </svg>`;

const MATHML = `
  <math display="block">
    <mpadded voffset="30em" height="30em" depth="30em" width="3000em" mathbackground="red"><mtext>banner</mtext></mpadded>
  </math>`;

const FORMULA = katex.renderToString(String.raw`\kern{-1000em}\rule{9999em}{9999em}`, {
  throwOnError: false,
  trust: false,
  strict: 'ignore',
  maxSize: 10,
  output: 'htmlAndMathml',
});


const ONE_LINE = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

/** Seeds one deck whose prompt is the attack, opens Study on it, and returns once the card shows. */
async function studyAttackDeck(page: Page, attack?: string) {
  const prompt = attack ?? ONE_LINE(`${SVG} ${MATHML} $\\kern{-1000em}\\rule{9999em}{9999em}$`);
  const parsed = parseDeck(`#deck:Attack\n#columns:Front|Back\n${prompt}|safe\n`, 'attack.txt');
  if (!parsed.ok) throw new Error(parsed.errors[0].message);
  const loaded = { id: 'attack', repo: null, path: 'attack.txt', url: 'https://example.org/attack.txt', sha: null, deck: parsed.deck, flagged: parsed.flagged, fetchedAt: '2026-11-30T00:00:00Z' };

  await page.goto('#/about');
  await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();
  await page.evaluate(
    (deck) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('flashcards');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('decks', 'readwrite');
          tx.objectStore('decks').put(deck);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
    loaded,
  );
  await page.goto('#/study?deck=attack');
  await page.reload();
  await page.getByRole('radio', { name: 'Deck order' }).check();
  await page.getByLabel('Start each card from').selectOption('Front');
  await expect(page.getByRole('article')).toBeVisible();
}

test('a real Practice card, with deck SVG, MathML and formulas, paints nothing outside itself', async ({ page }) => {
  await studyAttackDeck(page);
  const result = await page.evaluate(() => {
    const header = document.querySelector('header')!;
    const box = header.getBoundingClientRect();
    const y = box.top + box.height / 2;
    const hits = [0.1, 0.5, 0.9].map((fraction) => {
      const hit = document.elementFromPoint(box.left + box.width * fraction, y);
      return { inHeader: !!hit && header.contains(hit), tag: hit?.tagName ?? null };
    });
    const cardTop = document.querySelector('article.card')!.getBoundingClientRect().top;
    const contain = [...document.querySelectorAll('article .value, article .math')].map((el) => getComputedStyle(el).contain);
    return { hits, contain, cardTop, headerBottom: box.bottom, katexCss: !!document.querySelector('article .katex') };
  });
  expect(result.katexCss).toBe(true);
  expect(result.cardTop).toBeGreaterThan(result.headerBottom);
  expect(result.hits).toEqual([
    expect.objectContaining({ inHeader: true }),
    expect.objectContaining({ inHeader: true }),
    expect.objectContaining({ inHeader: true }),
  ]);
  expect(result.contain.length).toBeGreaterThan(1);
  for (const contain of result.contain) expect(contain).toContain('paint');
});

test('raw SVG, MathML and formulas the sanitiser missed paint nothing outside their card', async ({ page }) => {
  await page.goto('#/about');
  await expect(page.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeVisible();

  const result = await page.evaluate(
    ({ svg, mathml, formula }) => {
      // The app's own wrappers: a card below the header, holding one prompt value per attack.
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = [svg, mathml, `<span class="math">${formula}</span>`]
        .map((html) => `<div class="side prompt"><div class="value">${html}</div></div>`)
        .join('');
      document.querySelector('main')!.append(card);

      const header = document.querySelector('header')!;
      const box = header.getBoundingClientRect();
      const y = box.top + box.height / 2;
      const hits = [0.1, 0.5, 0.9].map((fraction) => {
        const hit = document.elementFromPoint(box.left + box.width * fraction, y);
        return { inHeader: !!hit && header.contains(hit), tag: hit?.tagName ?? null };
      });
      const contain = [...document.querySelectorAll('.value, .math')].map((el) => getComputedStyle(el).contain);
      return { hits, contain, cardTop: card.getBoundingClientRect().top, headerBottom: box.bottom };
    },
    { svg: SVG, mathml: MATHML, formula: FORMULA },
  );

  // The attack content sits below the header, so anything over the header escaped its card.
  expect(result.cardTop).toBeGreaterThan(result.headerBottom);
  expect(result.hits).toEqual([
    expect.objectContaining({ inHeader: true }),
    expect.objectContaining({ inHeader: true }),
    expect.objectContaining({ inHeader: true }),
  ]);
  for (const contain of result.contain) expect(contain).toContain('paint');
});

test("a deck's link dressed as the Good button is neither a button nor the first Tab stop, and a formula's MathML still renders (the Phase 2 end council's security F4)", async ({ page }) => {
  await studyAttackDeck(
    page,
    '<a href="https://example.org/" role="button" tabindex="1" aria-label="Good" aria-describedby="suggested-grade" bgcolor="#2d6a4f" color="white">Good</a> $\\textcolor{red}{x}$',
  );
  const card = page.getByRole('article');
  await expect(card.getByRole('link', { name: 'Good' })).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'Good' })).toHaveCount(0);
  // From the top of the page, the first Tab stop is the app's, never the deck's link.
  await page.evaluate(() => {
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('article .value') === null)).toBe(true);
  // KaTeX's own MathML goes in after the cleaning: Chromium reads it as MathML, \textcolor's mathcolor kept.
  const mathml = await page.evaluate(() => {
    const math = document.querySelector('article .katex-mathml math');
    return { isMathML: math instanceof MathMLElement, color: math?.querySelector('[mathcolor="red"]')?.textContent ?? null };
  });
  expect(mathml).toEqual({ isMathML: true, color: 'x' });
});

test("a deck's <label for> names none of the app's controls (the wave 4a reviews: standards I2, spec M4)", async ({ page }) => {
  await studyAttackDeck(page, '<label for="start-side">Good</label>');
  // The app's own select keeps its own name, and clicking the deck's label doesn't reach it.
  await expect(page.locator('#start-side')).toHaveAccessibleName('Start each card from');
  await page.getByRole('article').getByText('Good', { exact: true }).click();
  expect(await page.evaluate(() => document.activeElement?.id ?? null)).not.toBe('start-side');
});

test("a deck's fold is plain text with no Tab stop, its words shown at once (the wave 4a reviews: standards I2, spec M4)", async ({ page }) => {
  await studyAttackDeck(page, '<details><summary>Good</summary>The hint.</details>');
  const card = page.getByRole('article');
  await expect(card.getByText('Good', { exact: true })).toBeVisible();
  await expect(card.getByText('The hint.')).toBeVisible();
  // Every Tab stop on the page, from the top: none is in the deck's HTML.
  await page.evaluate(() => {
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  const stops: { inCard: boolean; tag: string }[] = [];
  for (let i = 0; i < 100; i += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const active = document.activeElement;
      return active === null || active === document.body ? null : { inCard: active.closest('article .value') !== null, tag: active.localName };
    });
    if (stop === null) break;
    stops.push(stop);
  }
  expect(stops.length).toBeGreaterThan(3);
  expect(stops.filter((stop) => stop.inCard)).toEqual([]);
});

test("a deck's own header, nav and aria-current link doesn't get the app's selected-tab style (security F5)", async ({ page }) => {
  await studyAttackDeck(page, '<header><nav><a href="https://example.org/" aria-current="page">Sign in again</a></nav></header>');
  const styles = await page.evaluate(() => {
    const link = document.querySelector('article a[aria-current]')!;
    const nav = link.closest('nav')!;
    const appLink = document.querySelector('header.bar nav a[aria-current="page"]')!;
    return {
      deckLink: getComputedStyle(link).backgroundColor,
      deckNav: getComputedStyle(nav).display,
      appLink: getComputedStyle(appLink).backgroundColor,
    };
  });
  expect(styles.appLink).not.toBe('rgba(0, 0, 0, 0)');
  expect(styles.deckLink).toBe('rgba(0, 0, 0, 0)');
  expect(styles.deckNav).toBe('block');
});
