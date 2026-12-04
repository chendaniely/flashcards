import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_LEFT_BEHIND, orphanedProgress } from '../../progress';
import { resetDb } from '../../store';
import { AppDataProvider } from '../AppData';
import { OrphanedProgress } from './OrphanedProgress';

// The progress functions as they are, the list of progress left behind spied on so a test can say what it finds.
vi.mock('../../progress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../progress')>();
  return { ...actual, orphanedProgress: vi.fn(actual.orphanedProgress) };
});

const left = (count: number) => Array.from({ length: count }, (_, n) => ({ deckId: `local:deck-${n}.txt`, reviews: 1 }));
const AT_MOST = `At most ${MAX_LEFT_BEHIND.toLocaleString('en')} are listed here: Export progress in Settings saves every deck's.`;

beforeEach(async () => {
  await resetDb();
});

describe("the Library's progress left behind (council R8)", () => {
  it("says when the list is at its most, MAX_LEFT_BEHIND, and where every deck's progress is saved (the end council's security F1)", async () => {
    vi.mocked(orphanedProgress).mockResolvedValue(left(MAX_LEFT_BEHIND));
    render(
      <AppDataProvider>
        <OrphanedProgress />
      </AppDataProvider>,
    );
    const list = await screen.findByRole('article', { name: 'Progress for decks no longer here' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(MAX_LEFT_BEHIND);
    expect(within(list).getByText(AT_MOST)).toBeTruthy();
  });

  it('says nothing of it below that', async () => {
    vi.mocked(orphanedProgress).mockResolvedValue(left(2));
    render(
      <AppDataProvider>
        <OrphanedProgress />
      </AppDataProvider>,
    );
    const list = await screen.findByRole('article', { name: 'Progress for decks no longer here' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByText(AT_MOST)).toBeNull();
  });
});
