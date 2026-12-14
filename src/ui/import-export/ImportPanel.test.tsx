import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BOM } from '../../convert';
import { putDeck, resetDb, type LoadedDeck } from '../../store';
import { App } from '../App';
import { downloadBlob } from '../download';
import { parseDeck } from '../../format';

// Downloads are recorded, never made: a test reads each file's name and text.
vi.mock('../download', async (importOriginal) => ({ ...(await importOriginal<typeof import('../download')>()), downloadBlob: vi.fn() }));

const CSV = '#separator:Comma\n#deck:Tiny\n#key:Hanzi\n#columns:English,Hanzi\ntea,茶\n';

beforeEach(async () => {
  await resetDb();
  window.location.hash = '#/import-export';
  vi.mocked(downloadBlob).mockClear();
});

/** What a download saved: its name, and its text. */
async function saved(): Promise<{ name: string; text: string }[]> {
  return Promise.all(
    vi.mocked(downloadBlob).mock.calls.map(
      ([name, blob]) =>
        new Promise<{ name: string; text: string }>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve({ name, text: String(reader.result) });
          reader.onerror = () => reject(reader.error);
          reader.readAsText(blob);
        }),
    ),
  );
}

/** A deck in a repo the Library read, at this path, named so: what an import of its file is matched to. */
async function repoDeck(path: string, name: string) {
  const parsed = parseDeck(`#deck:${name}\n#key:Hanzi\n#columns:English|Hanzi\ntea|茶\n`, 'x.txt');
  if (!parsed.ok) throw new Error('fixture');
  const loaded: LoadedDeck = {
    id: `learner/chinese@main:${path}`,
    repo: { owner: 'learner', repo: 'chinese', branch: 'main' },
    path,
    url: `https://raw.githubusercontent.com/learner/chinese/main/${encodeURI(path)}`,
    sha: 'abc123',
    deck: parsed.deck,
    flagged: [],
    fetchedAt: '2026-11-30T00:00:00.000Z',
  };
  await putDeck(loaded);
}

/** A CSV of one deck, as a file of this name. */
const csvFile = (name: string, deck: string) => new File([`#separator:Comma\n#deck:${deck}\n#key:Hanzi\n#columns:English,Hanzi\ntea,茶\n`], name, { type: 'text/csv' });

async function picker() {
  render(<App />);
  return (await screen.findByLabelText('Choose a file')) as HTMLInputElement;
}

/** The Import section: the page also has Export's, with its own status region. */
const importing = () => within(screen.getByRole('region', { name: 'Import' }));

describe('ImportPanel', () => {
  it('is a page like the others: a section.page titled by an h2, with the app header the only h1', async () => {
    await picker();
    expect(screen.getByRole('heading', { level: 2, name: 'Import / Export' }).closest('section.page')).not.toBeNull();
    expect(screen.queryByRole('heading', { level: 1, name: 'Import / Export' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('ties its hint to the input, and mounts the status empty so a screen reader announces what fills it', async () => {
    const input = await picker();
    const hint = document.getElementById(input.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toMatch(/\.txt, \.md, \.csv/);
    expect(importing().getByRole('status').textContent).toBe('');
    await userEvent.upload(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
    await waitFor(() => expect(importing().getByRole('status').textContent).toContain('On this device now: Tiny.'));
    expect(importing().getAllByRole('status')).toHaveLength(1);
  });

  it("keeps Replace's button out of the alert that asks about it", async () => {
    const input = await picker();
    await userEvent.upload(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
    await screen.findByText(/On this device now/);
    await userEvent.upload(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
    const replace = await screen.findByRole('button', { name: 'Replace on this device' });
    expect(replace.closest('[role=alert]')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Already on this device');
  });

  it('cuts a long value at a character, never inside a surrogate pair', async () => {
    const input = await picker();
    await userEvent.upload(input, new File([`#separator:Comma\n#deck:Long\n#key:Hanzi\n#columns:English,Hanzi\n${'😀'.repeat(100)},茶\n`], 'long.csv', { type: 'text/csv' }));
    const cell = (await screen.findByRole('cell', { name: /^😀/ })).textContent ?? '';
    expect(cell).toBe(`${'😀'.repeat(79)}…`);
  });

  it("says a refusal in the repo's note error style", async () => {
    const input = await picker();
    await userEvent.upload(input, new File(['#deck:Bad\n#columns:A|B\n#key:Nope\nx|y\n'], 'bad.txt', { type: 'text/plain' }));
    const alert = await screen.findByRole('alert');
    expect(alert.className).toBe('note error');
    expect(screen.getByRole('list', { name: 'Import errors' }).className).toBe('note error');
  });

  it('clears the file input after a pick, so an edited file of the same name fires change again', async () => {
    const input = await picker();
    await userEvent.upload(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await screen.findByRole('article', { name: 'Preview of Tiny' });
    expect(input.value).toBe('');
  });
});

describe("Replace's note on where a deck comes from (the final review's S-M1)", () => {
  const fromRepo = /The Library reads it from its repo again at its next refresh: commit the edited file there first\./;
  const study = async (input: HTMLInputElement, file: File) => {
    await userEvent.upload(input, file);
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
  };

  it("leaves the repo sentence off a deck kept on this device, whatever the list calls where it's from", async () => {
    const input = await picker();
    await study(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await screen.findByText(/On this device now/);
    await study(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    expect((await screen.findByRole('list', { name: 'Replacing' })).textContent).not.toMatch(fromRepo);
  });

  it('says a repo deck is read from its repo again at the next refresh', async () => {
    await repoDeck('hsk1/ch3.txt', 'Ch3');
    await study(await picker(), csvFile('ch3.csv', 'Ch3'));
    expect((await screen.findByRole('list', { name: 'Replacing' })).textContent).toMatch(fromRepo);
  });
});

describe("a deck found through a copy's number (wave 4a's re-review, N1)", () => {
  const said = 'It was found as a numbered copy of ch3.txt, with the same deck name: if this file is a different deck, give it its own deck name in the file, then import it again.';

  it('says so on the question, and not for a file of its own name', async () => {
    await repoDeck('hsk1/ch3.txt', 'Ch3');
    const input = await picker();
    await userEvent.upload(input, csvFile('ch3 (1).csv', 'Ch3'));
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
    expect((await screen.findByRole('list', { name: 'Replacing' })).textContent).toContain(`.txt). ${said}`);
    await userEvent.upload(input, csvFile('ch3.csv', 'Ch3'));
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
    await waitFor(() => expect(screen.getByRole('list', { name: 'Replacing' }).textContent).not.toContain(said));
  });

  it("says so in the download's note", async () => {
    await repoDeck('hsk1/ch3.txt', 'Ch3');
    await userEvent.upload(await picker(), csvFile('ch3-2.csv', 'Ch3'));
    await userEvent.click(await screen.findByRole('button', { name: 'Download for your repo' }));
    await waitFor(() => expect(importing().getByRole('status').textContent).toContain('Commit it as hsk1/ch3.txt in learner/chinese (branch main), in place of the one there.'));
    expect((await screen.findByRole('list', { name: 'Download notes' })).textContent).toBe(`Ch3: ${said}`);
  });
});

describe('Download for your repo', () => {
  const download = () => userEvent.click(screen.getByRole('button', { name: 'Download for your repo' }));
  const choose = async (file: File) => {
    await userEvent.upload(await picker(), file);
    await screen.findByRole('button', { name: 'Download for your repo' });
  };
  const status = () => importing().getByRole('status');

  it.each([
    ['hsk1/Chapter 3.txt', 'Chapter 3', 'Chapter 3.csv', 'table', 'Chapter 3.txt'],
    ['ch3.csv', 'Ch3', 'ch3.csv', 'csv', 'ch3.csv'],
  ])("saves a deck under its repo file's own name, in that file's format, so committed in its place it is the same deck (S-I1): %s", async (path, name, imported, format, saves) => {
    await repoDeck(path, name);
    await choose(csvFile(imported, name));
    expect((screen.getByLabelText('Deck file') as HTMLSelectElement).value).toBe(format);
    await download();
    await waitFor(() => expect(status().textContent).toContain(`Downloaded ${saves}.`));
    expect((await saved()).map((file) => file.name)).toEqual([saves]);
    const exact = saves.replace(/\.(\w+)$/, ' (1).$1');
    expect(status().textContent).toContain(`Commit it as ${path} in learner/chinese (branch main), in place of the one there. Use exactly that name: a browser that downloaded it before may save it as ${exact}`);
  });

  it("warns that another format won't replace the repo's file, and names it as what it is: a new deck", async () => {
    await repoDeck('hsk1/Chapter 3.txt', 'Chapter 3');
    await choose(csvFile('Chapter 3.csv', 'Chapter 3'));
    await userEvent.selectOptions(screen.getByLabelText('Deck file'), 'blocks');
    const hint = document.getElementById(screen.getByLabelText('Deck file').getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toMatch(/hsk1\/Chapter 3\.txt/);
    expect(hint?.textContent).toMatch(/won't replace it: committed, it is a new deck, and its progress isn't carried over/);
    await download();
    await waitFor(() => expect(status().textContent).toContain('Downloaded Chapter 3.md.'));
    expect(status().textContent).toMatch(/it is not hsk1\/Chapter 3\.txt in learner\/chinese \(branch main\), so committed it is a new deck, its progress not carried/);
  });

  it("on a tie, names the decks that match and what tells them apart; followed, the same file downloads as the one it came from (the wave's review, S-I1, P-F5)", async () => {
    await repoDeck('hsk1/chapter-1.txt', 'chapter-1');
    await repoDeck('hsk2/chapter-1.txt', 'chapter-1');
    await choose(csvFile('chapter-1.csv', 'chapter-1'));
    await download();
    await waitFor(() => expect(status().textContent).toContain('Downloaded chapter-1.txt. Commit it to your deck repo.'));
    expect((await screen.findByRole('list', { name: 'Download notes' })).textContent).toBe(
      'chapter-1 matches 2 decks from your repos, chapter-1 (learner/chinese, hsk1/chapter-1.txt) and chapter-1 (learner/chinese, hsk2/chapter-1.txt), so it is named as a new deck: committed, it is one more. To replace the one this file came from, give each of the others its own deck name (a #deck: line in its file, then Refresh its repo), then open this file here again and download it.',
    );
    // The advice followed: hsk2's file gains its own #deck: line, and a refresh reads it.
    await repoDeck('hsk2/chapter-1.txt', 'HSK 2 · chapter 1');
    await userEvent.upload(screen.getByLabelText('Choose a file'), csvFile('chapter-1.csv', 'chapter-1'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download for your repo' }).hasAttribute('disabled')).toBe(false));
    await download();
    await waitFor(() => expect(status().textContent).toContain('Commit it as hsk1/chapter-1.txt in learner/chinese (branch main), in place of the one there.'));
    expect(screen.queryByRole('list', { name: 'Download notes' })).toBeNull();
  });

  it("past 2 MB, says no device will read the file from a repo, and doesn't promise that every device will (the end council, reliability 2)", async () => {
    await choose(new File([`#separator:Comma\n#deck:Big\n#key:Hanzi\n#columns:English,Hanzi\n${'x'.repeat(2_100_000)},茶\n`], 'big.csv', { type: 'text/csv' }));
    await download();
    await waitFor(() => expect(status().textContent).toContain('Downloaded big.txt.'));
    expect(status().textContent).toMatch(/Then refresh the repo in the Library, which skips a deck file over 2 MB: see the notes below\.$/);
    expect((await screen.findByRole('list', { name: 'Download notes' })).textContent).toContain('big.txt: It is 2.1 MB, and no device will read it from a repo');
  });

  it("names a copy kept by Study on this device, and how to remove it (the end council, reliability 3)", async () => {
    await choose(csvFile('tiny.csv', 'Tiny'));
    await userEvent.click(screen.getByRole('button', { name: 'Study on this device' }));
    await waitFor(() => expect(status().textContent).toContain('On this device now: Tiny.'));
    await download();
    await waitFor(() => expect(status().textContent).toContain('Downloaded tiny.txt.'));
    expect(status().textContent).toContain(
      "This device also keeps Tiny as tiny.txt, apart from the repo: once the repo's deck is in the Library, export this copy's progress there, commit it beside the deck, and remove the copy in the Library, or Review deals both.",
    );
  });

  it('says the repo\'s file wins at the next refresh over a repo deck replaced on this device (the end council, goal fit 8)', async () => {
    await repoDeck('hsk1/ch3.txt', 'Ch3');
    await choose(csvFile('ch3.csv', 'Ch3'));
    await userEvent.click(screen.getByRole('button', { name: 'Study on this device' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Replace on this device' }));
    await waitFor(() => expect(status().textContent).toContain('On this device now: Ch3.'));
    await download();
    await waitFor(() => expect(status().textContent).toContain('Downloaded ch3.txt.'));
    expect(status().textContent).toContain("This device's Ch3 holds this file's cards only until the Library's next refresh, which reads the repo's file over it: commit this one first.");
    expect(status().textContent).not.toContain('This device also keeps');
  });

  it('with no repo deck to replace, names the exact file to commit, and says a browser may add (1)', async () => {
    await choose(csvFile('tiny.csv', 'Tiny'));
    expect(document.getElementById(screen.getByLabelText('Deck file').getAttribute('aria-describedby') ?? '')?.textContent).toMatch(/Choose the format of the file it replaces/);
    await download();
    await waitFor(() => expect(status().textContent).toContain('Downloaded tiny.txt. Commit it to your deck repo'));
    expect(status().textContent).toContain('may save it as tiny (1).txt');
    expect((await saved()).map((file) => file.name)).toEqual(['tiny.txt']);
  });

  it.each([
    ['blocks', 'tiny.md', /^---\n/],
    ['csv', 'tiny.csv', /English,Hanzi/],
    ['tsv', 'tiny.tsv', /English\tHanzi/],
  ])('downloads %s as %s, a file the Library reads back as the same deck (P-I1)', async (format, name, shape) => {
    await choose(csvFile('tiny.csv', 'Tiny'));
    await userEvent.selectOptions(screen.getByLabelText('Deck file'), format);
    await download();
    await waitFor(() => expect(status().textContent).toContain(`Downloaded ${name}.`));
    const [file] = await saved();
    expect(file?.name).toBe(name);
    const text = (file?.text ?? '').replace(BOM, '');
    expect(text).toMatch(shape);
    const read = parseDeck(text, name);
    expect(read.ok && [read.deck.settings.deck, read.deck.cards.map((c) => c.values.Hanzi)]).toEqual(['Tiny', ['茶']]);
  });

  it('lists what a spreadsheet may read as a formula under "Download notes", after the download', async () => {
    await choose(new File(['#deck:Formulas\n#columns:A|B\n#key:A\n=1+1|x\n'], 'formulas.txt', { type: 'text/plain' }));
    await userEvent.selectOptions(screen.getByLabelText('Deck file'), 'csv');
    await download();
    const notes = await screen.findByRole('list', { name: 'Download notes' });
    expect(notes.textContent).toMatch(/^formulas\.csv: In 1 cell, the first character other than white space is =/);
    expect((await saved()).map((file) => file.name)).toEqual(['formulas.csv']);
  });

  it('refuses a name the device would not keep with a sentence naming the deck, in the "Nothing was downloaded:" alert, and saves nothing (M-B)', async () => {
    await choose(csvFile(`${'a'.repeat(1_000)}.csv`, 'Long'));
    await download();
    const alert = await screen.findByText('Nothing was downloaded:');
    expect(alert.getAttribute('role')).toBe('alert');
    const errors = screen.getByRole('list', { name: 'Download errors' }).textContent ?? '';
    expect(errors).toMatch(/^Long: its file name, made from its name, breaks the rule for a deck kept on this device: at most 1,000 characters/);
    expect(errors).not.toMatch(/localDeckId|isLocalName|RangeError/);
    expect(downloadBlob).not.toHaveBeenCalled();
  });

  it('downloads each deck of a file that holds two, and says to commit each', async () => {
    await choose(new File(['#separator:tab\n#html:false\n#deck column:1\nVerbs\t走\twalk\nNouns\t茶\ttea\n'], 'words.txt', { type: 'text/plain' }));
    await userEvent.selectOptions(screen.getByLabelText('Deck file'), 'table');
    await download();
    await waitFor(() => expect(status().textContent).toMatch(/^Downloaded .*\.txt, .*\.txt\. Commit each to your deck repo/));
    expect((await saved()).map((file) => file.name).sort()).toEqual(['nouns.txt', 'verbs.txt']);
  });
});
