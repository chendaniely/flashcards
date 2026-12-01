// S12, G5, G8: the app loaded once, then the network cut. It opens and studies the cached decks;
// a picture beside a deck that was shown while online is there offline, and one never shown isn't.
// The service worker stays on here (it is what makes offline work).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fakeGitHub } from './fake-github';

const svg = (fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="${fill}"/></svg>`;
const DECK = '#deck:Shapes\n#columns:Picture|English\n#key:English\n![a red block](media/red.svg)|red block\n![a blue block](media/blue.svg)|blue block\n';

/**
 * Practice in deck order, starting each card from its first side, the picture. Study opens on a deck
 * id the device doesn't have, so nothing is ticked and no card shows until the options are set: under
 * the default random start and shuffle, a first card could show the blue block online.
 */
async function studyPictures(page: Page) {
  await page.goto('#/study?deck=none');
  await expect(page.getByRole('heading', { name: 'No cards to study' })).toBeVisible();
  await page.getByRole('radio', { name: 'Deck order' }).check();
  await page.getByLabel('Start each card from').selectOption('first');
  await page.getByRole('checkbox', { name: /^Shapes/ }).check();
}

test('S12: loaded once, then offline: the app opens and studies cached decks, with the media it has shown', async ({ page, context }) => {
  const github = await fakeGitHub(page, [
    {
      owner: 'learner',
      repo: 'pictures',
      branch: 'main',
      files: [
        { path: 'shapes.txt', text: DECK },
        { path: 'media/red.svg', text: svg('#cf4a42') },
        { path: 'media/blue.svg', text: svg('#1e4f8f') },
      ],
    },
  ]);
  await page.goto('#/library');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.getByLabel('Repo').fill('learner/pictures');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('link', { name: 'Shapes' })).toBeVisible();
  // G8: the refresh read the deck, not its pictures.
  expect(github.requests.filter((path) => path.includes('/media/'))).toEqual([]);

  // Online, the first card shows the red block: fetched once, kept on the device.
  await studyPictures(page);
  await expect(page.getByRole('img', { name: 'a red block' })).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
  expect(github.requests.filter((path) => path.includes('/media/'))).toEqual(['/repos/learner/pictures/contents/media/red.svg?ref=main']);

  await context.setOffline(true);
  await page.reload();
  await studyPictures(page);
  const red = page.getByRole('img', { name: 'a red block' });
  await expect(red).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
  expect(await red.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40);

  // G5: the blue block was never shown online, so offline it isn't there, and the card says so.
  await page.getByRole('button', { name: /Got it/ }).click();
  const blue = page.getByRole('img', { name: 'a blue block' });
  await expect(blue).toHaveClass(/media-missing/);
  await expect(blue).not.toHaveAttribute('src', /./);

  // A recipe deck studies offline too, with its Hanzi grid.
  await page.goto(`#/study?deck=${encodeURIComponent('chendaniely/flashcards@main:decks/chinese/hsk1-first-words.txt')}`);
  await expect(page.getByRole('article', { name: 'Card from HSK 1 · first words' })).toBeVisible();
});

test('the manifest offers an installable app with icons', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(new URL(href ?? '', page.url()).href)).json();
  expect(manifest).toMatchObject({ name: 'Flashcards', display: 'standalone', start_url: '/flashcards/', scope: '/flashcards/' });
  for (const icon of manifest.icons as { src: string; type: string }[]) {
    const response = await request.get(new URL(icon.src, new URL(href ?? '', page.url())).href);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toBe('image/png');
  }
});

// Council security F4, reliability 6: Chromium charges each opaque copy about 7 MB of the quota the
// origin's Pages sites share, whatever its size. The built worker (make e2e builds it first) keeps
// at most 100 cross-site images, and empties the cache rather than failing when storage is full.
test('F4: the cross-site image cache keeps at most 100 images, and is emptied when storage is full', () => {
  const worker = readFileSync('dist/sw.js', 'utf8');
  const options = /cacheName:"flashcards-media"[^]*?ExpirationPlugin\(\{([^}]*)\}\)/.exec(worker)?.[1] ?? '';
  expect(options.split(',').sort()).toEqual(['maxEntries:100', 'purgeOnQuotaError:!0']);
});
