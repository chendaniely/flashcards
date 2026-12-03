// Review in the browser, without a token: Practice first writes nothing (S26); Review grades new
// cards with the keys and keeps one log line per review on the device (S21), saying so (start
// council goal 1); and a repo ticked as the learner's has its committed log read and kept, so Review
// has its schedule with GitHub out of reach (goal 2). GitHub is faked; the service worker is off so
// routing sees every request.
import { expect, test, type Page } from '@playwright/test';
import { writeLog } from '../src/progress/log';
import { fakeGitHub } from './fake-github';

test.use({ serviceWorkers: 'block' });

const DECK = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';

/** The records in one of the device's stores. */
async function kept(page: Page, store: 'unsaved' | 'logs'): Promise<unknown[]> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('flashcards');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error ?? new Error('open failed'));
    });
    const all = await new Promise<unknown[]>((resolve, reject) => {
      const request = db.transaction(name).objectStore(name).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('read failed'));
    });
    db.close();
    return all;
  }, store);
}

async function addRepo(page: Page) {
  await page.goto('#/library');
  await page.getByLabel('Repo').fill('deck-owner/decks');
  await page.getByRole('button', { name: 'Add' }).click();
  const repo = page.getByRole('article', { name: 'deck-owner/decks decks' });
  await expect(repo.getByRole('link', { name: 'Words', exact: true })).toBeVisible();
  return repo;
}

test('S21, S26: Practice writes nothing; Review keeps one line per review on the device, and says so', async ({ page }) => {
  // A fixed clock (council R16): "today" can't move under the test at midnight.
  await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
  const github = await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/words.txt', text: DECK }] }]);
  const repo = await addRepo(page);

  // Practice: every grade, and nothing is written anywhere.
  await repo.getByRole('link', { name: 'Words', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Card from Words' })).toBeVisible();
  for (const key of ['1', '2', '2', '2']) await page.keyboard.press(key);
  expect(await kept(page, 'unsaved')).toEqual([]);

  // Review: two new cards, graded with the keys.
  const requests = github.requests.length;
  await page.getByRole('navigation', { name: 'Study mode' }).getByRole('link', { name: 'Review' }).click();
  await expect(page.getByText('Card 1 · 2 left')).toBeVisible();
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  await expect(page.getByText('Card 2 · 1 left')).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.getByText('Card 3 · 1 left')).toBeVisible();
  await page.keyboard.press('4');
  await expect(page.getByText('Review done')).toBeVisible();
  const progress = page.getByRole('region', { name: 'Progress' });
  await expect(progress.getByRole('status')).toHaveText('3 reviews kept on this device.');
  await expect(progress.getByText('Export from the Library to keep a copy.')).toBeVisible();

  // The clock is fixed, so all three were made at one time; 你好's second review is logged 1 ms after
  // its Again, the time it counted at, so a reload replays it after the Again (Task 7's review, F3).
  const records = (await kept(page, 'unsaved')) as { deckId: string; event: { time: string; key: string; direction: string; grade: string } }[];
  expect(records.map((r) => `${r.deckId} ${r.event.key} ${r.event.direction} ${r.event.grade}`)).toEqual([
    'deck-owner/decks@main:hsk/words.txt 茶 English>Hanzi good',
    'deck-owner/decks@main:hsk/words.txt 你好 English>Hanzi again',
    'deck-owner/decks@main:hsk/words.txt 你好 English>Hanzi easy',
  ]);
  const madeAt = new Date(2026, 11, 1, 9).getTime();
  expect(records.map((r) => Date.parse(r.event.time) - madeAt)).toEqual([0, 0, 1]);
  // A repo not ticked as the learner's: its log is never asked for (S55).
  expect(github.requests.slice(requests)).toEqual([]);
});

test("goal 2: a repo ticked as mine has its log read and kept, so Review keeps the schedule with GitHub out of reach", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
  // Both cards reviewed Easy yesterday, on another device: neither is due today.
  const log = writeLog(['茶', '你好'].map((key) => ({ time: new Date(2026, 10, 30, 9).toISOString(), key, event: 'review' as const, direction: 'English>Hanzi', grade: 'easy' as const })));
  await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/words.txt', text: DECK }, { path: 'hsk/words.reviews.tsv', text: log }] }]);
  const repo = await addRepo(page);
  await repo.getByRole('checkbox', { name: "This repo's progress is mine" }).check();
  await expect.poll(async () => (await kept(page, 'logs')).length).toBe(1);

  // GitHub out of reach from here on (the subway), and the app started again.
  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await page.goto('#/study?mode=review');
  await expect(page.getByText('Nothing to review today')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Progress' }).getByRole('status')).toHaveText("In the repo's log.");
});
