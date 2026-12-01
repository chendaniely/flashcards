// Deck content can't paint outside its card. CSS containment on .value and .math is the defence
// against deck SVG and MathML (and KaTeX's \kern and \rule) drawing over the app's own controls;
// jsdom has no layout, so this runs in Chromium. No page renders decks yet, so the card is put into
// the live app's DOM here: the real stylesheet applies, and the content is the worst case the
// sanitiser could let through (raw, unsanitised), plus real KaTeX output for the formula.
import { expect, test } from '@playwright/test';
import katex from 'katex';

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

test('deck SVG, MathML and formulas paint nothing outside their card', async ({ page }) => {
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
