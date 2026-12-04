// Export, then Import, in Chromium under the production Content Security Policy: until Phase 7 the
// only way to save progress (the plan's Global Constraints, Saving until Phase 7). Reviews are kept on
// one device, Settings' progress file and the deck's log download (blob: URLs clicked as
// <a download>), and a fresh browser context, a second device, imports the progress file in Settings
// and the deck's log in the deck's line (final review, standards M14). GitHub is faked; the service
// worker is off so routing sees every request.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { mergeLogs, writeLog } from '../src/progress/log';
import type { LogEvent } from '../src/progress/types';
import { cspViolations } from './csp-violations';
import { fakeGitHub } from './fake-github';

test.use({ serviceWorkers: 'block' });

const DECK = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';
const REPOS = [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/words.txt', text: DECK }] }];
const ID = 'deck-owner/decks@main:hsk/words.txt';

async function addRepo(page: Page) {
  await page.goto('#/library');
  await page.getByLabel('Repo').fill('deck-owner/decks');
  await page.getByRole('button', { name: 'Add' }).click();
  const repo = page.getByRole('article', { name: 'deck-owner/decks decks' });
  await expect(repo.getByRole('link', { name: 'Words', exact: true })).toBeVisible();
  return repo;
}

test("a second device's first import: the deck's log goes straight into a deck with no history there (the Phase 2 end council's goal fit 3)", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
  const violations = cspViolations(page);
  await fakeGitHub(page, REPOS);
  const repo = await addRepo(page);

  // Both cards reviewed Easy yesterday on another device, and exported from that deck there.
  const log = writeLog(['茶', '你好'].map((key): LogEvent => ({ time: new Date(2026, 10, 30, 9).toISOString(), key, event: 'review', direction: 'English>Hanzi', grade: 'easy' })));
  const line = repo.getByRole('group', { name: 'Progress: Words' });
  await line.getByText('No progress on this device yet.').click();
  await line.getByLabel('Import progress').setInputFiles({ name: 'words.reviews.tsv', mimeType: 'text/tab-separated-values', buffer: Buffer.from(log) });
  await expect(line.getByText('Imported 2 events.')).toBeVisible();
  await expect(line.getByText('2 reviews kept on this device only; export to keep a copy.')).toBeVisible();

  // Review schedules by them: neither card is new, and neither is due today.
  await page.goto('#/study?mode=review');
  await expect(page.getByText('Nothing to review today')).toBeVisible();
  expect(violations).toEqual([]);
});

test("reviews exported on one device, Settings' progress file and the deck's log, import on another (final review, standards M14)", async ({ page, browser, baseURL }) => {
  // A fixed clock (council R16): both reviews are made at this time.
  const at = new Date(2026, 11, 1, 9);
  await page.clock.setFixedTime(at);
  const reviewed = (key: string): LogEvent => ({ time: at.toISOString(), key, event: 'review', direction: 'English>Hanzi', grade: 'good' });
  const violations = cspViolations(page);
  await fakeGitHub(page, REPOS);
  const repo = await addRepo(page);

  // One card reviewed Good, then Settings' Export: the progress file holds it.
  await page.goto('#/study?mode=review');
  await expect(page.getByText('Card 1 · 2 left')).toBeVisible();
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  await expect(page.getByText('Card 2 · 1 left')).toBeVisible();
  await page.goto('#/settings');
  const [allFile] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export progress' }).click()]);
  expect(allFile.suggestedFilename()).toMatch(/^flashcards-progress-\d{4}-\d{2}-\d{2}\.tsv$/);
  const progressFile = await readFile(await allFile.path(), 'utf8');
  expect(progressFile).toBe(`#deck\t${ID}\n${writeLog([reviewed('茶')])}`);

  // The other card reviewed Good, then the deck's own Export in the Library: words.reviews.tsv holds both.
  await page.goto('#/study?mode=review');
  await expect(page.getByText('Card 1 · 1 left')).toBeVisible();
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  await expect(page.getByText('Review done')).toBeVisible();
  await page.goto('#/library');
  const line = repo.getByRole('group', { name: 'Progress: Words' });
  await line.getByText('2 reviews kept on this device only; export to keep a copy.').click();
  const [deckFile] = await Promise.all([page.waitForEvent('download'), line.getByRole('button', { name: 'Export progress' }).click()]);
  expect(deckFile.suggestedFilename()).toBe('words.reviews.tsv');
  const deckLog = await readFile(await deckFile.path(), 'utf8');
  expect(deckLog).toBe(writeLog(mergeLogs([reviewed('茶'), reviewed('你好')], [])));
  expect(violations).toEqual([]);

  // A second device: a fresh browser context with the same repo added and nothing reviewed there.
  const other = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    const second = await other.newPage();
    const secondViolations = cspViolations(second);
    await fakeGitHub(second, REPOS);
    const there = await addRepo(second);

    // Settings' Import reads the progress file through the file chooser's input.
    await second.goto('#/settings');
    await second.getByLabel('Import progress').setInputFiles({ name: allFile.suggestedFilename(), mimeType: 'text/tab-separated-values', buffer: Buffer.from(progressFile) });
    await expect(second.getByText('Imported 1 event for 1 deck.')).toBeVisible();

    // The deck's line now counts that review, and its Import adds what the deck's log has that the device doesn't.
    await second.goto('#/library');
    const secondLine = there.getByRole('group', { name: 'Progress: Words' });
    await secondLine.getByText('1 review kept on this device only; export to keep a copy.').click();
    await secondLine.getByLabel('Import progress').setInputFiles({ name: 'words.reviews.tsv', mimeType: 'text/tab-separated-values', buffer: Buffer.from(deckLog) });
    await expect(secondLine.getByText('Imported 1 event.')).toBeVisible();
    await expect(secondLine.getByText('2 reviews kept on this device only; export to keep a copy.')).toBeVisible();
    expect(secondViolations).toEqual([]);
  } finally {
    await other.close();
  }
});
