// S11: adding a public repo with a folder lists its decks, shows non-deck files as skipped, and
// keeps this repo's decks/ listed. GitHub is faked; the service worker is off so routing sees
// every request.
import { expect, test } from '@playwright/test';
import { fakeGitHub } from './fake-github';

test.use({ serviceWorkers: 'block' });

const CHAPTER = '#deck:HSK 1 · chapter 1\n#columns:English|Hanzi|Pinyin\n#key:Hanzi\nhello|你好|nǐ hǎo\ntea|茶|chá\n';
const HOMOGRAPHS = '#deck:Homographs\n#columns:English|Hanzi\n#key:Hanzi\nOK|行\nrow|行\n';

test('S11: a public repo with a folder: its decks listed, other files skipped, decks/ always there', async ({ page }) => {
  const github = await fakeGitHub(page, [
    {
      owner: 'learner',
      repo: 'chinese-decks',
      branch: 'main',
      files: [
        { path: 'hsk1/chapter-1.txt', text: CHAPTER },
        { path: 'hsk1/homographs.txt', text: HOMOGRAPHS },
        { path: 'hsk1/README.md', text: '# HSK 1\n\nNotes about these decks.\n' },
        { path: 'other/deck.txt', text: '#columns:A|B\nx|y\n' },
      ],
    },
  ]);
  const hosts = new Set<string>();
  page.on('request', (request) => hosts.add(new URL(request.url()).host));

  await page.goto('#/library');
  await expect(page.getByRole('heading', { name: 'chendaniely/flashcards · decks/' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'chendaniely/flashcards decks' }).getByRole('link').first()).toBeVisible();

  await page.getByLabel('Repo').fill('learner/chinese-decks');
  await page.getByLabel('Folder').fill('hsk1');
  await page.getByRole('button', { name: 'Add' }).click();

  const repo = page.getByRole('article', { name: 'learner/chinese-decks · hsk1/ decks' });
  await expect(repo.getByRole('link', { name: 'HSK 1 · chapter 1' })).toBeVisible();
  await repo.getByText('1 file skipped').click();
  await expect(repo.getByText('hsk1/README.md')).toBeVisible();
  await expect(repo.getByText('No front matter: a block deck starts with a line of ---, its settings, then another ---.')).toBeVisible();
  await expect(repo.getByText('other/deck.txt')).toHaveCount(0);
  // G12: a deck whose cards repeat a key is listed, flagged, and still studied in Practice.
  await expect(repo.getByRole('link', { name: 'Homographs' })).toBeVisible();
  await expect(repo.getByText('Flagged: Line 5: Card 2 repeats the key "行" of card 1. Practice still studies the deck; Review leaves the card out.')).toBeVisible();

  // Kept on the device: after a reload the deck is listed with no new request.
  const before = github.requests.length;
  await page.reload();
  await expect(page.getByRole('article', { name: 'learner/chinese-decks · hsk1/ decks' }).getByRole('link', { name: 'HSK 1 · chapter 1' })).toBeVisible();
  expect(github.requests.length).toBe(before);

  // The app talked to nothing but itself and api.github.com.
  expect([...hosts].filter((host) => host !== 'localhost:4173')).toEqual(['api.github.com']);
});

test('a repo GitHub does not have says so, in a sentence', async ({ page }) => {
  await fakeGitHub(page, []);
  await page.goto('#/library');
  await page.getByLabel('Repo').fill('learner/no-such-repo');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.",
  );
});
