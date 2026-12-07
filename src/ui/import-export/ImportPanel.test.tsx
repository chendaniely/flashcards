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
  it('clears the file input after a pick, so an edited file of the same name fires change again', async () => {
    const input = await picker();
    await userEvent.upload(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await screen.findByRole('article', { name: 'Preview of Tiny' });
    expect(input.value).toBe('');
  });
});
