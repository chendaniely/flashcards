import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../store';
import { App } from '../App';

const CSV = '#separator:Comma\n#deck:Tiny\n#key:Hanzi\n#columns:English,Hanzi\ntea,茶\n';

beforeEach(async () => {
  await resetDb();
  window.location.hash = '#/import-export';
});

async function picker() {
  render(<App />);
  return (await screen.findByLabelText('Choose a file')) as HTMLInputElement;
}

describe('ImportPanel', () => {
  it('is a page like the others: a section.page titled by an h2, with the app header the only h1', async () => {
    await picker();
    expect(screen.getByRole('heading', { level: 2, name: 'Import / Export' }).closest('section.page')).not.toBeNull();
    expect(screen.queryByRole('heading', { level: 1, name: 'Import / Export' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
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
