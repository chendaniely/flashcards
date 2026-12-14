// Import (S32): a file previews, then studies on this device only (saving to a repo is Phase 7's).
import { expect, test, type Page } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';
import { writeLog } from '../src/progress/log';
import { fakeGitHub } from './fake-github';

test.use({ serviceWorkers: 'block' });

const CSV = '\uFEFF#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';

/** Opens Import / Export from the nav and picks a file. */
async function choose(page: Page, name: string, body: string | Buffer, mimeType: string) {
  await page.getByRole('link', { name: 'Import / Export' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(body) ? body : Buffer.from(body) });
}

test('a CSV previews, then studies on this device only (S32)', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  const preview = page.getByRole('article', { name: 'Preview of HSK sample' });
  await expect(preview).toContainText('3 cards · sides: English, Hanzi, Pinyin · key: Hanzi');
  await expect(preview.getByRole('cell', { name: '谢谢' })).toBeVisible();
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('link', { name: 'Study it' }).click();
  await expect(page).toHaveURL(/#\/study\?deck=local%3Ahsk-sample\.txt$/);
  await expect(page.getByRole('checkbox', { name: /HSK sample/ })).toBeChecked();
});

test('an .xlsx with a repeated key previews, flagged at its row', async ({ page }) => {
  const blob = await writeXlsxFile([{ sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello'], ['谢谢', 'thanks'], ['你好', 'hi']] }]).toBlob();
  await page.goto('#/study');
  await choose(page, 'dup.xlsx', Buffer.from(await blob.arrayBuffer()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await expect(page.getByRole('list', { name: 'Import warnings' })).toContainText('Row 4: Card 3 repeats the key "你好" of card 1.');
});

test('a file studied here once asks before Replace, then keeps one copy (R21)', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'hsk-sample.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV.replace('tea,茶,chá', 'tea,茶,chá\nmilk,奶,nǎi')) });
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByRole('list', { name: 'Replacing' })).toContainText('HSK sample (this device).');
  await page.getByRole('button', { name: 'Replace on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('link', { name: 'Library' }).click();
  await expect(page.getByText(/· 4 cards · hsk-sample\.txt/)).toHaveCount(1);
});

test("the page's code loads only when the page opens (Y4)", async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('#/study');
  await page.waitForLoadState('networkidle');
  expect(scripts.some((url) => /ImportExportPanels-[\w-]+\.js$/.test(url))).toBe(false);
  await page.getByRole('link', { name: 'Import / Export' }).click();
  await expect(page.getByLabel('Choose a file')).toBeVisible();
  expect(scripts.some((url) => /ImportExportPanels-[\w-]+\.js$/.test(url))).toBe(true);
});

test('a file that is not a deck says why, in "Import errors"', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'bad.txt', '#deck:Bad\n#columns:A|B\n#key:Nope\nx|y\n', 'text/plain');
  await expect(page.getByText("bad.txt can't be imported:")).toBeVisible();
  await expect(page.getByRole('list', { name: 'Import errors' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Study on this device' })).toHaveCount(0);
});

test("Replace says what it does to a card's progress before the learner agrees (S32, reliability 6)", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();

  // A review of 茶 on this device; the next file drops that card.
  const log = writeLog([{ time: new Date(2026, 10, 30, 9).toISOString(), key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]);
  await page.goto('#/library');
  const line = page.getByRole('group', { name: 'Progress: HSK sample' });
  await line.getByText('No progress on this device yet.').click();
  await line.getByLabel('Import progress').setInputFiles({ name: 'hsk-sample.reviews.tsv', mimeType: 'text/tab-separated-values', buffer: Buffer.from(log) });
  await expect(line.getByText('Imported 1 event.')).toBeVisible();

  await choose(page, 'hsk-sample.csv', CSV.replace('tea,茶,chá\n', ''), 'text/csv');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByRole('list', { name: 'Replacing' })).toContainText('the progress of 1 card ("茶") matches no card or direction in the new file, and stays on this device unused');
  await page.getByRole('button', { name: 'Replace on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
});

test('a deck exported from a repo asks first, naming the repo and its file, then keeps the repo deck in place', async ({ page }) => {
  await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/hsk-sample.txt', text: '#deck:HSK sample\n#columns:English|Hanzi|Pinyin\n#key:Hanzi\ntea|茶|chá\n' }] }]);
  await page.goto('#/library');
  await page.getByLabel('Repo').fill('deck-owner/decks');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('article', { name: 'deck-owner/decks decks' }).getByRole('link', { name: 'HSK sample', exact: true })).toBeVisible();

  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByRole('list', { name: 'Replacing' })).toContainText('HSK sample (deck-owner/decks, hsk/hsk-sample.txt).');
  await expect(page.getByRole('list', { name: 'Replacing' })).toContainText("The Library reads it from its repo again at its next refresh: commit the edited file there first.");
  await page.getByRole('button', { name: 'Replace on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
});
