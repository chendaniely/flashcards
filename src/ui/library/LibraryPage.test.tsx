import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { localDeckUrl } from '../../render';
import { getDeck, listDecks, listRemovals, listRepos, openDb, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { App } from '../App';
import { PHOTO_PROMPT } from '../guide/photoPrompt';
import { fencedDeck, parseRepoInput } from './LibraryPage';
import { refreshRepo } from './refresh';
import { forgetRefreshes } from './refreshes';

beforeEach(async () => {
  forgetRefreshes(); // refreshes outlive a page, so they would outlive a test too
  await resetDb();
  window.location.hash = '#/library';
});

describe('parseRepoInput', () => {
  it('reads owner/repo, or a github.com address with a branch and folder', () => {
    expect(parseRepoInput('learner/chinese-decks')).toEqual({ owner: 'learner', repo: 'chinese-decks' });
    expect(parseRepoInput(' https://github.com/learner/chinese-decks.git ')).toEqual({ owner: 'learner', repo: 'chinese-decks' });
    expect(parseRepoInput('https://github.com/learner/chinese-decks/tree/main/hsk1/chapter-1')).toEqual({
      owner: 'learner',
      repo: 'chinese-decks',
      branch: 'main',
      folder: 'hsk1/chapter-1',
    });
  });

  it('S17: refuses anything that is not a repo, . and .. included', () => {
    for (const text of ['', 'chinese-decks', 'learner/', '../etc/passwd', 'https://example.org/a/b', 'a/b/c', 'learner/.', 'learner/..', 'learner/decks/tree/main/../../x', 'learner\\decks', 'learner/decks/tree/main/a\\b']) {
      expect(parseRepoInput(text)).toBeNull();
    }
  });

  it('Task 0a standards M5: refuses a branch with a ":", as git does, but not a folder with one', () => {
    expect(parseRepoInput('https://github.com/learner/decks/tree/a:b/hsk1')).toBeNull();
    expect(parseRepoInput('https://github.com/learner/decks/tree/main/a:b')).toEqual({ owner: 'learner', repo: 'decks', branch: 'main', folder: 'a:b' });
  });
});

describe('Add', () => {
  it('reliability 7: a whole repo of more than 10 MB of deck files asks for a folder first, and Read them all reads it', async () => {
    const files = Array.from({ length: 7 }, (_, i) => ({ path: `f${i}.csv`, text: 'a,b\n1,2\n' }));
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'course', branch: 'main', files }] });
    // GitHub's first tree says each file is 1.5 MB: 10.5 MB in all.
    fake.answer('/repos/learner/course/git/trees/main', {
      status: 200,
      body: { truncated: false, tree: files.map(({ path }) => ({ path, type: 'blob', sha: fake.sha('learner', 'course', path), size: 1_500_000 })) },
    });
    vi.stubGlobal('fetch', fake.fetch);
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'learner/course');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    const entry = await screen.findByRole('article', { name: 'learner/course decks' });
    expect((await within(entry).findByRole('status')).textContent).toMatch(/^This repo holds 7 files that could be decks, 10\.5 MB in all, so none was read yet\./);
    expect(await listDecks()).toEqual([]);
    await userEvent.click(within(entry).getByRole('button', { name: 'Read them all' }));
    await waitFor(async () => expect(await listDecks()).toHaveLength(7));
  });

  it('F4: refuses this app\'s own repo with a sentence, since its decks are bundled', async () => {
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'https://github.com/chendaniely/Flashcards');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect((await screen.findByRole('alert')).textContent).toBe("That is this app's own repo, and its decks are already here, built in.");
  });

  it('Task 0a standards I2: one repo is one entry: a second spelling of a repo in the Library is refused, naming the entry it matches', async () => {
    vi.stubGlobal('fetch', new FakeGitHub({ repos: [{ owner: 'learner', repo: 'decks', branch: 'main', files: [] }] }).fetch);
    await saveRepos([{ owner: 'learner', repo: 'decks', folder: 'hsk1' }]);
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'https://github.com/Learner/Decks');
    await userEvent.type(screen.getByLabelText('Folder'), 'hsk2');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That repo is in the Library already as learner/decks · hsk1/: add it spelled learner/decks.');
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'decks', folder: 'hsk1' }]);
  });

  it('S17: refuses ., .., backslashes, control characters and (standards M5) a ":" in the branch field', async () => {
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'learner/decks');
    for (const branch of ['..', '.', 'a\\b', 'a\tb', 'a:b']) {
      await userEvent.clear(screen.getByLabelText('Branch'));
      await userEvent.type(screen.getByLabelText('Branch'), branch === 'a\tb' ? 'a' : branch);
      if (branch === 'a\tb') fireEvent.change(screen.getByLabelText('Branch'), { target: { value: branch } });
      await userEvent.click(screen.getByRole('button', { name: 'Add' }));
      expect((await screen.findByRole('alert')).textContent).toBe('Write the branch as a name like main, without . .., a colon or backslashes.');
    }
  });

  it('S17: refuses . .. and backslashes in the folder field', async () => {
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'learner/decks');
    for (const folder of ['..', 'a/./b', 'a\\b']) {
      await userEvent.clear(screen.getByLabelText('Folder'));
      await userEvent.type(screen.getByLabelText('Folder'), folder);
      await userEvent.click(screen.getByRole('button', { name: 'Add' }));
      expect(screen.getByRole('alert').textContent).toBe('Write the repo as owner/repo, or paste its github.com address.');
    }
  });
});

describe('Remove', () => {
  const deckFile = (cell: string) => ({ path: `${cell}.txt`, text: `#columns:A|B\n${cell}|y\n` });

  /** A fake GitHub whose answer for `heldPath` waits until release(): a refresh still reading. */
  function heldGitHub(repos: { repo: string; files: string[] }[], heldPath: string) {
    const fake = new FakeGitHub({ repos: repos.map(({ repo, files }) => ({ owner: 'learner', repo, branch: 'main', files: files.map(deckFile) })) });
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (new Request(input).url.includes(heldPath)) await held;
        return fake.fetch(input, init);
      }),
    );
    return { fake, release };
  }

  async function addRepo(name: string) {
    await userEvent.type(await screen.findByLabelText('Repo'), `learner/${name}`);
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  }

  /** Lets the last writes land. */
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

  it("standards M2: an entry the app can't read hides no other entry, and Add and Remove keep it", async () => {
    const odd = { owner: 'learner', name: 'from-another-version' };
    const saved = async () => (await openDb()).get('meta', 'repos');
    await (await openDb()).put('meta', [{ owner: 'learner', repo: 'one' }, odd] as never, 'repos');
    vi.stubGlobal('fetch', new FakeGitHub({ repos: [{ owner: 'learner', repo: 'two', branch: 'main', files: [deckFile('b')] }] }).fetch);
    render(<App />);
    expect(await screen.findByRole('article', { name: 'learner/one decks' })).toBeTruthy();
    await addRepo('two');
    await waitFor(async () => expect(await getDeck('learner/two@main:b.txt')).toBeTruthy());
    expect(await saved()).toEqual([{ owner: 'learner', repo: 'one' }, { owner: 'learner', repo: 'two' }, odd]);
    await userEvent.click(within(screen.getByRole('article', { name: 'learner/one decks' })).getByRole('button', { name: 'Remove' }));
    await waitFor(async () => expect(await saved()).toEqual([{ owner: 'learner', repo: 'two' }, odd]));
  });

  it('rereview 4a Minor 2: Remove marks the entry before its wait, and clears the mark once its decks are gone', async () => {
    const { release } = heldGitHub([{ repo: 'marked', files: ['a', 'b'] }], '/marked/contents/b.txt');
    render(<App />);
    await addRepo('marked');
    await waitFor(async () => expect(await getDeck('learner/marked@main:a.txt')).toBeTruthy());
    await userEvent.click(within(screen.getByRole('article', { name: 'learner/marked decks' })).getByRole('button', { name: 'Remove' }));
    // The app closed now would leave the mark, and its next start would finish the Remove.
    await waitFor(async () => expect(await listRemovals()).toEqual([{ owner: 'learner', repo: 'marked' }]));
    expect(await listRepos()).toEqual([]);
    release();
    await waitFor(async () => expect(await listRemovals()).toEqual([]));
    expect(await listDecks()).toEqual([]);
  });

  it('R5: Remove right after Add, while its refresh is reading, leaves no deck of the repo behind', async () => {
    const { release } = heldGitHub([{ repo: 'race', files: ['a', 'b'] }], '/race/contents/b.txt');
    render(<App />);
    await addRepo('race');
    await waitFor(async () => expect(await getDeck('learner/race@main:a.txt')).toBeTruthy());
    const repo = screen.getByRole('article', { name: 'learner/race decks' });
    await userEvent.click(within(repo).getByRole('button', { name: 'Remove' }));
    release();
    await waitFor(() => expect(screen.queryByRole('article', { name: 'learner/race decks' })).toBeNull());
    await waitFor(async () => expect(await listRepos()).toEqual([]));
    // Remove's last write clears its mark, after its refresh stopped and its decks went: wait for that
    // work, not for a time, which a loaded machine overran (the Phase 3 listing run).
    await waitFor(async () => expect(await listRemovals()).toEqual([]));
    expect(await listDecks()).toEqual([]);
  });

  it('I2: left and come back to mid-refresh, the entry shows busy, Refresh starts no second one, and Remove stops it', async () => {
    const { fake, release } = heldGitHub([{ repo: 'away', files: ['a', 'b', 'c'] }], '/away/contents/b.txt');
    render(<App />);
    await addRepo('away');
    await waitFor(async () => expect(await getDeck('learner/away@main:a.txt')).toBeTruthy());
    const go = (hash: string) =>
      act(async () => {
        window.location.hash = hash;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    await go('#/about');
    await go('#/library');
    const repo = await screen.findByRole('article', { name: 'learner/away decks' });
    expect((within(repo).getByRole('button', { name: 'Refreshing…' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(within(repo).getByRole('button', { name: 'Remove' }));
    release();
    await waitFor(() => expect(screen.queryByRole('article', { name: 'learner/away decks' })).toBeNull());
    await settle();
    expect(await listDecks()).toEqual([]);
    expect(fake.requests.filter((request) => request.includes('/contents/b.txt'))).toHaveLength(1);
  });

  it('rereview 4a New 1: Remove while a read is held, then Add the same entry: the list keeps it, with its decks', async () => {
    const { fake, release } = heldGitHub([{ repo: 'back', files: ['a', 'b'] }], '/back/contents/b.txt');
    render(<App />);
    await addRepo('back');
    await waitFor(async () => expect(await getDeck('learner/back@main:a.txt')).toBeTruthy());
    await userEvent.click(within(screen.getByRole('article', { name: 'learner/back decks' })).getByRole('button', { name: 'Remove' }));
    await waitFor(async () => expect(await listRepos()).toEqual([]));
    await addRepo('back');
    await waitFor(async () => expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'back' }]));
    release();
    await waitFor(async () => expect(await getDeck('learner/back@main:b.txt')).toBeTruthy());
    await settle();
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'back' }]);
    expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['learner/back@main:a.txt', 'learner/back@main:b.txt']);
    expect(screen.getByRole('article', { name: 'learner/back decks' })).toBeTruthy();
    expect(fake.requests.filter((request) => request.includes('/contents/b.txt'))).toHaveLength(2);
  });

  it("rereview 4a Minor 1: Remove, leave and come back, Add the repo on a branch: the old Remove spares the new entry's decks", async () => {
    const { release } = heldGitHub([{ repo: 'nav', files: ['a', 'b'] }], '/nav/contents/b.txt');
    render(<App />);
    await addRepo('nav');
    await waitFor(async () => expect(await getDeck('learner/nav@main:a.txt')).toBeTruthy());
    await userEvent.click(within(screen.getByRole('article', { name: 'learner/nav decks' })).getByRole('button', { name: 'Remove' }));
    await waitFor(async () => expect(await listRepos()).toEqual([]));
    const go = (hash: string) =>
      act(async () => {
        window.location.hash = hash;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
    await go('#/about');
    await go('#/library');
    await userEvent.type(await screen.findByLabelText('Branch'), 'main');
    await addRepo('nav');
    await waitFor(async () => expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'nav', branch: 'main' }]));
    release();
    await waitFor(async () => expect(await getDeck('learner/nav@main:b.txt')).toBeTruthy());
    await settle();
    expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['learner/nav@main:a.txt', 'learner/nav@main:b.txt']);
  });

  it('I1: while a Remove waits for its refresh, a repo added is kept and another removed stays removed', async () => {
    const { release } = heldGitHub(
      [
        { repo: 'slow', files: ['a', 'b'] },
        { repo: 'quick', files: ['q'] },
        { repo: 'other', files: ['o'] },
      ],
      '/slow/contents/b.txt',
    );
    await saveRepos([{ owner: 'learner', repo: 'other' }]);
    await refreshRepo({ owner: 'learner', repo: 'other' });
    render(<App />);
    await addRepo('slow');
    await waitFor(async () => expect(await getDeck('learner/slow@main:a.txt')).toBeTruthy());
    await userEvent.click(within(screen.getByRole('article', { name: 'learner/slow decks' })).getByRole('button', { name: 'Remove' }));
    // The Remove of slow now waits for its refresh. Meanwhile: quick is added, and other removed.
    await addRepo('quick');
    await waitFor(async () => expect(await getDeck('learner/quick@main:q.txt')).toBeTruthy());
    await userEvent.click(within(screen.getByRole('article', { name: 'learner/other decks' })).getByRole('button', { name: 'Remove' }));
    await waitFor(async () => expect(await getDeck('learner/other@main:o.txt')).toBeUndefined());
    release();
    await waitFor(() => expect(screen.queryByRole('article', { name: 'learner/slow decks' })).toBeNull());
    await settle();
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'quick' }]);
    expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['learner/quick@main:q.txt']);
    expect(screen.getAllByRole('article', { name: /^learner\// }).map((article) => article.getAttribute('aria-label'))).toEqual(['learner/quick decks']);
  });
});

describe('Flags on a deck', () => {
  const stored = (text: string): LoadedDeck => {
    const result = parseDeck(text, 'd.txt');
    if (!result.ok) throw new Error('fixture does not read');
    return {
      id: 'learner/d@main:d.txt',
      repo: { owner: 'learner', repo: 'd', branch: 'main' },
      path: 'd.txt',
      url: 'https://raw.githubusercontent.com/learner/d/main/d.txt',
      sha: 'x',
      deck: result.deck,
      flagged: result.flagged,
      fetchedAt: '2026-01-01T00:00:00.000Z',
    };
  };

  it('F1, S57: a flag with no card, two clashing directions, shows on the deck and says what Review leaves out', async () => {
    await saveRepos([{ owner: 'learner', repo: 'd' }]);
    await putDeck(stored('#columns:Hanzi|English|Pinyin\n#directions:Hanzi>English; Hanzi>English,Pinyin\n茶|tea|chá\n'));
    render(<App />);
    const repo = await screen.findByRole('article', { name: 'learner/d decks' });
    const flag = await within(repo).findByText(/^Flagged: Line 2: Two directions start Hanzi>English;/);
    expect(flag.textContent).toMatch(/ Practice still studies the deck; Review leaves out the clashing directions\.$/);
  });

  it('G12: a flag on a card says Review leaves that card out', async () => {
    await saveRepos([{ owner: 'learner', repo: 'd' }]);
    await putDeck(stored('#columns:English|Hanzi\n#key:Hanzi\nOK|行\nrow|行\n'));
    render(<App />);
    const repo = await screen.findByRole('article', { name: 'learner/d decks' });
    const flag = await within(repo).findByText(/^Flagged: Line 4: Card 2 repeats/);
    expect(flag.textContent).toMatch(/ Practice still studies the deck; Review leaves the card out\.$/);
  });
});

describe('fencedDeck', () => {
  it('reads the one code block in the text, with or without a language, and with words around it', () => {
    expect(fencedDeck('```\na|b\nc|d\n```')).toBe('a|b\nc|d');
    expect(fencedDeck('\n```text\n---\nsides: [A]\n---\n```\n')).toBe('---\nsides: [A]\n---');
    expect(fencedDeck('````markdown\nA: x\n```sql\nSELECT 1;\n```\n````')).toBe('A: x\n```sql\nSELECT 1;\n```');
    expect(fencedDeck('Here it is:\n```\na|b\n```')).toBe('a|b');
    expect(fencedDeck('```\na|b\n```\nHope that helps!')).toBe('a|b');
    expect(fencedDeck('Sure, here you go.\r\n\r\n```text\r\na|b\r\n```\r\nAsk if you want more.')).toBe('a|b');
    expect(fencedDeck('```\n```')).toBe('');
  });

  it('standards I1: reads the block below a --- rule or a heading with a colon, as AI answers often put them', () => {
    expect(fencedDeck('Sure, here is your deck.\n\n---\n\n```text\na|b\n```')).toBe('a|b');
    expect(fencedDeck('---\n```text\na|b\n```\n---\nAsk for more.')).toBe('a|b');
    expect(fencedDeck('## Note: your deck\n\n```text\na|b\n```')).toBe('a|b');
    expect(fencedDeck('### Sheet 1: vocabulary\n```\na|b\n```')).toBe('a|b');
  });

  it('rereview 4b Minor 1: a "# Deck: …" heading first is the answer\'s, not a header line', () => {
    expect(fencedDeck('# Deck: HSK 1\n\n```text\na|b\n```')).toBe('a|b');
    expect(fencedDeck('# Columns: English and Hanzi\n```\na|b\n```')).toBe('a|b');
    // A header line as Anki writes it, with no space after #, still starts a deck read whole.
    expect(fencedDeck('#deck:SQL\n#columns:Task|SQL\n"Count"|"\n```sql\nSELECT 1;\n```\n"\n')).toBeNull();
  });

  it('rereview 4b Minor 2: a deck that starts with a byte-order mark is still a deck, read whole', () => {
    expect(fencedDeck('\uFEFF---\ndeck: SQL\nsides: [Task, SQL]\n---\nTask: Count\n\nSQL:\n```sql\nSELECT 1;\n```\n\n---\n')).toBeNull();
    expect(fencedDeck('\uFEFF#columns:Task|SQL\n"Count"|"\n```sql\nSELECT 1;\n```\n"\n')).toBeNull();
  });

  it('reads nothing from text with no code block, two of them, an unclosed one, or a deck holding one', () => {
    for (const text of [
      'a|b\n',
      '```\na|b',
      'Here:\n```\na|b\n```\nand also:\n```\nc|d\n```',
      'One ``` inline is not a block.',
      // A block deck (front matter first) or a table deck (header lines first) whose card holds the code block.
      '---\ndeck: SQL\nsides: [Task, SQL]\n---\nTask: Count\n\nSQL:\n```sql\nSELECT COUNT(*) FROM t;\n```\n\n---\n',
      '#columns:Task|SQL\n"Count"|"\n```sql\nSELECT 1;\n```"\n',
    ]) {
      expect(fencedDeck(text)).toBeNull();
    }
  });
});

describe('Paste a deck', () => {
  it("S63: the photo prompt's answer, pasted with its code fence, reads as the deck inside the fence", async () => {
    // The prompt's own sample answer, as photoPrompt.test.ts builds it, in the one code block the prompt asks for.
    const header = PHOTO_PROMPT.split('\n').filter((line) => line.startsWith('#'));
    const deck = [...header.map((line) => line.replace('<a short name for the sheet>', 'Sheet 1')), 'OK|行|xíng|tts:行', 'row|行|háng|tts:一行字'];
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
    await userEvent.paste(['```text', ...deck, '```', ''].join('\n'));
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    await waitFor(() => expect(window.location.hash).toContain('study'));
    const stored = await getDeck('local:sheet-1.txt');
    expect(stored?.deck.settings.sides).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio']);
    expect(stored?.deck.settings.deck).toBe('Sheet 1');
    expect(stored?.deck.cards).toHaveLength(2);
  });

  describe("goal F1: the photo prompt's answer with words around its code block reads as the deck inside it, and the page says so", () => {
    const header = PHOTO_PROMPT.split('\n').filter((line) => line.startsWith('#'));
    const deck = [...header.map((line) => line.replace('<a short name for the sheet>', 'Sheet 1')), 'OK|行|xíng|tts:行', 'row|行|háng|tts:一行字'];
    const block = ['```text', ...deck, '```'];
    it.each([
      ['a sentence before', ['Here is the deck.', '', ...block]],
      ['a sentence after', [...block, '', 'Let me know if you want an Example column.']],
      ['both', ['Sure, here is your deck:', ...block, 'Let me know if you want an Example column.']],
    ])('%s', async (_case, lines) => {
      render(<App />);
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
      await userEvent.paste(lines.join('\n'));
      expect(within(box).getByRole('status').textContent).toBe('The deck is read from the code block in the pasted text, leaving out anything around it.');
      await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
      await waitFor(() => expect(window.location.hash).toContain('study'));
      const stored = (await listDecks()).find((loaded) => loaded.repo === null);
      expect(stored?.deck.settings.sides).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio']);
      expect(stored?.deck.settings.deck).toBe('Sheet 1');
      expect(stored?.deck.cards).toHaveLength(2);
    });

    it('standards I1: "Sure, here you go." and a --- rule above a simple deck', async () => {
      render(<App />);
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
      await userEvent.paste('Sure, here you go.\n\n---\n\n```text\nEnglish|Hanzi\ntea|茶\nhello|你好\n```\n');
      expect(within(box).getByRole('status').textContent).toBe('The deck is read from the code block in the pasted text, leaving out anything around it.');
      await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
      await waitFor(() => expect(window.location.hash).toContain('study'));
      const stored = (await listDecks()).find((loaded) => loaded.repo === null);
      expect(stored?.deck.settings.sides).toEqual(['English', 'Hanzi']);
      expect(stored?.deck.cards.map((card) => card.values.Hanzi)).toEqual(['茶', '你好']);
    });

    it('the same answer with no code block is refused, saying to paste only the deck', async () => {
      render(<App />);
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
      await userEvent.paste(['Here is the deck.', ...deck].join('\n'));
      expect(within(box).queryByRole('status')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
      expect((await within(box).findByRole('alert')).textContent).toBe('Line 1 names one side, and a deck needs at least two. If you pasted it, paste only the deck itself.');
    });
  });

  it('a fenced paste that does not read shows the deck text in the box, so the line in the message is the line there', async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    const text = box.querySelector('textarea') as HTMLTextAreaElement;
    await userEvent.click(text);
    await userEvent.paste('```\n#columns:English|Hanzi\ntea|茶|extra\n```');
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Line 2 has 3 cells, but there are 2 sides.');
    expect(text.value).toBe('#columns:English|Hanzi\ntea|茶|extra');
  });

  it('goal F8: a second paste never replaces the first: each gets its own id and file name, from its deck name or a numbered pasted-N', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    render(<App />);
    /** Pastes text into the Library's box (with a file name, if given), studies it, and comes back. */
    const paste = async (text: string, fileName?: string) => {
      await act(async () => {
        window.location.hash = '#/library';
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      if (fileName) await userEvent.type(within(box).getByRole('textbox', { name: /File name/ }), fileName);
      await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
      await userEvent.paste(text);
      await userEvent.click(within(box).getByRole('button', { name: 'Study this deck' }));
      await waitFor(() => expect(window.location.hash).toContain('study'));
      return decodeURIComponent(window.location.hash.slice(window.location.hash.indexOf('deck=') + 5));
    };
    expect(await paste('#columns:English|Hanzi\ntea|茶\n')).toBe('local:pasted-1.txt');
    expect(await paste('#columns:English|Hanzi\nmilk|奶\n')).toBe('local:pasted-2.txt');
    expect(await paste('#deck:HSK 1 · first words\n#columns:English|Hanzi\nhello|你好\n')).toBe('local:hsk-1-first-words.txt');
    expect(await paste('#deck:HSK 1 · first words\n#columns:English|Hanzi\nthank you|谢谢\n')).toBe('local:hsk-1-first-words-2.txt');
    expect(await paste('---\ndeck: Named reactions\nsides: [Name, Steps]\n---\nName: SN2\n\nSteps: Backside attack.\n\n---\n')).toBe('local:named-reactions.md');
    expect(await paste('Term,Meaning\nmean,the average\n', 'terms.csv')).toBe('local:terms.csv');
    expect(await paste('Term,Meaning\nmode,the most common\n', 'terms.csv')).toBe('local:terms-2.csv');
    const kept = await listDecks();
    expect(kept.map((loaded) => [loaded.id, loaded.path, loaded.deck.cards[0].values])).toEqual([
      ['local:hsk-1-first-words-2.txt', 'hsk-1-first-words-2.txt', { English: 'thank you', Hanzi: '谢谢' }],
      ['local:hsk-1-first-words.txt', 'hsk-1-first-words.txt', { English: 'hello', Hanzi: '你好' }],
      ['local:named-reactions.md', 'named-reactions.md', { Name: 'SN2', Steps: 'Backside attack.' }],
      ['local:pasted-1.txt', 'pasted-1.txt', { English: 'tea', Hanzi: '茶' }],
      ['local:pasted-2.txt', 'pasted-2.txt', { English: 'milk', Hanzi: '奶' }],
      ['local:terms-2.csv', 'terms-2.csv', { Term: 'mode', Meaning: 'the most common' }],
      ['local:terms.csv', 'terms.csv', { Term: 'mean', Meaning: 'the average' }],
    ]);
    // A deck with no name of its own is named after its file.
    expect(kept.find((loaded) => loaded.id === 'local:pasted-2.txt')?.deck.settings.deck).toBe('pasted-2');
    expect(confirm).not.toHaveBeenCalled();
  });

  it("writes over nothing: a deck another tab keeps at the paste's name after the paste found it free stays, and the paste says to try again (Task 7a's re-review)", async () => {
    const read = parseDeck('#columns:English|Hanzi\nmilk|奶\n', 'pasted-1.txt');
    if (!read.ok) throw new Error(JSON.stringify(read.errors));
    const other: LoadedDeck = { id: 'local:pasted-1.txt', repo: null, path: 'pasted-1.txt', url: localDeckUrl('local:pasted-1.txt', 'pasted-1.txt'), sha: null, deck: read.deck, flagged: [], fetchedAt: '2026-12-01T09:00:00.000Z' };
    const proto = IDBObjectStore.prototype;
    const get = Object.getOwnPropertyDescriptor(proto, 'get')?.value as IDBObjectStore['get'];
    let raced = false;
    proto.get = function (this: IDBObjectStore, query: IDBValidKey | IDBKeyRange) {
      const request = get.call(this, query);
      if (!raced && this.name === 'decks' && query === 'local:pasted-1.txt') {
        raced = true;
        // Once the paste has found the name free, and before it writes, another tab keeps a deck there.
        request.addEventListener('success', () => this.transaction.db.transaction('decks', 'readwrite').objectStore('decks').put(other));
      }
      return request;
    };
    try {
      render(<App />);
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
      await userEvent.paste('#columns:English|Hanzi\ntea|茶\n');
      await userEvent.click(within(box).getByRole('button', { name: 'Study this deck' }));
      expect((await within(box).findByRole('alert')).textContent).toBe(
        'Nothing was kept on this device: its decks changed after this paste looked at them. Study this deck again to keep it under a name no deck has.',
      );
    } finally {
      proto.get = get;
    }
    expect(raced).toBe(true);
    expect(await listDecks()).toEqual([other]);
    expect(window.location.hash).toBe('#/library');
  });

  it("names a pasted deck's file as Import does, composed, so a name typed on a Mac makes the same file (the Phase 3 start council's goal fit 8)", async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
    // "Pínyìn" as a Mac may type it: each accent its own code point (NFD).
    await userEvent.paste(`#deck:${'Pínyìn'.normalize('NFD')}\n#columns:English|Hanzi\ntea|茶\n`);
    await userEvent.click(within(box).getByRole('button', { name: 'Study this deck' }));
    await waitFor(async () => expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['local:pínyìn.txt'.normalize('NFC')]));
  });

  it("refuses a typed file name the app wouldn't keep a deck's progress under, saying why, and keeps nothing (the Phase 2 end council's security F1)", async () => {
    render(<App />);
    for (const fileName of ['notes/../words.txt', 'a//b.txt', `${'x'.repeat(1_000)}.txt`, '\u202Etxt.exe.txt', 'a\u0085b.txt']) {
      const box = await screen.findByRole('form', { name: 'Paste a deck' });
      const name = within(box).getByRole('textbox', { name: /File name/ });
      await userEvent.clear(name);
      await userEvent.click(name);
      await userEvent.paste(fileName);
      const text = box.querySelector('textarea') as HTMLTextAreaElement;
      await userEvent.clear(text);
      await userEvent.click(text);
      await userEvent.paste('#columns:English|Hanzi\ntea|茶\n');
      await userEvent.click(within(box).getByRole('button', { name: 'Study this deck' }));
      expect((await within(box).findByRole('alert')).textContent).toBe(
        'A file name has at most 1,000 characters, with no \\, control character or mark that turns the text\'s direction, and no empty, "." or ".." folder in it.',
      );
    }
    expect(window.location.hash).toBe('#/library');
    expect((await listDecks()).filter((loaded) => loaded.repo === null)).toEqual([]);
  });

  it("S63, S05: a pasted deck's flags show under On this device, with their lines", async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}#key:Hanzi{enter}OK|行{enter}row|行{enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    await waitFor(() => expect(window.location.hash).toContain('study'));
    await act(async () => {
      window.location.hash = '#/library';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const device = await screen.findByRole('article', { name: 'On this device' });
    const flag = await within(device).findByText(/^Flagged: Line 4: Card 2 repeats the key "行" of card 1\./);
    expect(flag.textContent).toMatch(/ Practice still studies the deck; Review leaves the card out\.$/);
  });

  it('R1: a pasted deck whose card would overflow the renderer is studied, its side shown as plain text, and the app stays', async () => {
    const hostile = '>'.repeat(2000);
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
    await userEvent.paste(`#columns:Front|Back\n${hostile}|${hostile}\n`);
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    const card = await screen.findByRole('article', { name: /^Card from / });
    expect(within(card).getByText(/, so it shows as plain text\.$/)).toBeTruthy();
    expect(card.querySelector('.plain')?.textContent).toBe(hostile);
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeTruthy();
  });

  it('G6: studies a pasted table on this device, and names the line of a mistake', async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}tea|茶|extra{enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    expect(screen.getByRole('alert').textContent).toBe('Line 2 has 3 cells, but there are 2 sides.');
    await userEvent.clear(box.querySelector('textarea') as HTMLTextAreaElement);
    await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}tea|茶{enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    await waitFor(() => expect(window.location.hash).toBe(`#/study?deck=${encodeURIComponent('local:pasted-1.txt')}`));
    expect((await getDeck('local:pasted-1.txt'))?.deck.cards[0].values).toEqual({ English: 'tea', Hanzi: '茶' });
  });
});
