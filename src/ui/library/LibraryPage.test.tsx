import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDeck, resetDb } from '../../store';
import { App } from '../App';
import { parseRepoInput } from './LibraryPage';

beforeEach(async () => {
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
});

describe('Add', () => {
  it('F4: refuses this app\'s own repo with a sentence, since its decks are bundled', async () => {
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'https://github.com/chendaniely/Flashcards');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect((await screen.findByRole('alert')).textContent).toBe("That is this app's own repo, and its decks are already here, built in.");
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

describe('Paste a deck', () => {
  it('G6: studies a pasted table on this device, and names the line of a mistake', async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}tea|茶|extra{enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    expect(screen.getByRole('alert').textContent).toBe('Line 2 has 3 cells, but there are 2 sides.');
    await userEvent.clear(box.querySelector('textarea') as HTMLTextAreaElement);
    await userEvent.type(box.querySelector('textarea') as HTMLTextAreaElement, '#columns:English|Hanzi{enter}tea|茶{enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    await waitFor(() => expect(window.location.hash).toBe(`#/study?deck=${encodeURIComponent('local:pasted.txt')}`));
    expect((await getDeck('local:pasted.txt'))?.deck.cards[0].values).toEqual({ English: 'tea', Hanzi: '茶' });
  });
});
