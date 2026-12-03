// The Guide as Phase 2 built it: Review is on the Study page, and the Guide says how progress is
// saved until the app commits it (the final review's spec F1).
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GuidePage } from './GuidePage';

describe('the Guide on Review and progress (final review, spec F1)', () => {
  it("never says Review comes later: the HSK recipe's directions are what Review schedules", () => {
    render(<GuidePage />);
    expect(screen.queryByText(/comes later/)).toBeNull();
    const hsk = screen.getByRole('article', { name: 'Chinese vocabulary: HSK 1' });
    expect(within(hsk).getByText(/its three directions are what Review schedules, each on its own; switch Study to Review to study them on a schedule\./)).toBeTruthy();
  });

  it('says Review is on the Study page, and how progress is saved: export, commit by hand, import', () => {
    render(<GuidePage />);
    expect(screen.getByRole('heading', { level: 3, name: 'Review and your progress' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Review, on the Study page' }).getAttribute('href')).toBe('#/study?mode=review');
    const saving = screen.getByText(/^Each grade is kept on this device first\./);
    expect(saving.textContent).toMatch(/Export progress/);
    expect(saving.textContent).toMatch(/Commit it by hand beside the deck/);
    expect(saving.textContent).toMatch(/Import progress/);
  });
});
