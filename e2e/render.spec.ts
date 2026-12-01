// N2: renderMarkdown builds a side's HTML in an inert document, so an image a deck names is never
// requested before the page shows it (no early request, no second one). jsdom never fetches images,
// so this runs in Chromium: the real module, bundled for the page, in a blank page.
import { expect, test } from '@playwright/test';
import { build } from 'vite';

type Rendering = { markdown: { renderMarkdown(md: string, deckUrl: string): string } };

let bundle = '';

test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, minify: false, lib: { entry: 'src/render/markdown.ts', name: 'markdown', formats: ['iife'], fileName: 'markdown' } },
  });
  const outputs = Array.isArray(result) ? result : [result];
  const chunk = outputs.flatMap((output) => ('output' in output ? output.output : [])).find((file) => file.type === 'chunk');
  if (!chunk || chunk.type !== 'chunk') throw new Error('the markdown module did not bundle');
  bundle = chunk.code;
});

test('N2: rendering a side requests none of its images; showing it does', async ({ page }) => {
  const requests: string[] = [];
  await page.route('https://pictures.example/**', (route) => {
    requests.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"/>' });
  });
  await page.setContent('<!doctype html><title>render</title><div id="shown"></div>');
  await page.addScriptTag({ content: bundle });

  const html = await page.evaluate(() =>
    (window as unknown as Rendering).markdown.renderMarkdown(
      '![a picture](https://pictures.example/a.svg) <video poster="https://pictures.example/poster.svg"></video>',
      'https://example.org/deck.txt',
    ),
  );
  expect(html).toContain('https://pictures.example/a.svg');
  // An image loads as soon as it belongs to a live document; give it time to start.
  await page.waitForTimeout(500);
  expect(requests).toEqual([]);

  // Once the page shows the HTML, the route sees the image: the empty list above means something.
  await page.evaluate((markup) => {
    const shown = document.getElementById('shown');
    if (shown) shown.innerHTML = markup;
  }, html);
  await expect.poll(() => requests).toContain('https://pictures.example/a.svg');
});

// Council reliability 1: shapes that overflow Chromium's stack (or its regex stack) and blanked the
// app. Each is drawn as its own text, with a note, and nothing is thrown. The emphasis run is short
// and not nested, so only renderMarkdown's catch keeps it from throwing.
test('R1: a side that overflows the stack in Chromium shows as plain text with a note', async ({ page }) => {
  await page.setContent('<!doctype html><title>render</title>');
  await page.addScriptTag({ content: bundle });
  const shapes = ['>'.repeat(2000), `$${'{'.repeat(2000)}$`, `${'*'.repeat(5000)}a${'*'.repeat(5000)}`];
  const drawn = await page.evaluate(
    (values) =>
      values.map((md) => {
        const box = document.createElement('div');
        box.innerHTML = (window as unknown as Rendering).markdown.renderMarkdown(md, 'https://example.org/deck.txt');
        return { note: box.querySelector('p.note')?.textContent ?? null, text: box.querySelector('.plain')?.textContent ?? null };
      }),
    shapes,
  );
  for (const [index, md] of shapes.entries()) {
    expect(drawn[index].note, `shape ${index}`).toMatch(/plain text/);
    expect(drawn[index].text, `shape ${index}`).toBe(md);
  }
});
