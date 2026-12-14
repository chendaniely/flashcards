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
    expect(
      within(hsk).getByText(/its three directions are what Review schedules, each on its own; switch Study to Review to study them on a schedule \(once you have decks of your own, tick it in Review's Study settings\)\./),
    ).toBeTruthy();
  });

  it("says which decks Review deals: every deck from a repo or a paste, the recipes aside, an untick kept, a later deck joining (Dan, phase 2 Q&A item 4)", () => {
    render(<GuidePage />);
    const decks = screen.getByText(/^It deals from every deck/);
    expect(decks.textContent).toBe(
      "It deals from every deck you add from a repo or paste; the recipes below only while you have no deck of your own, or once you tick them in Review's Study settings. Untick a deck there to leave it out: it stays out, and a deck you add later joins on its own.",
    );
  });

  it('says Review is on the Study page', () => {
    render(<GuidePage />);
    expect(screen.getByRole('heading', { level: 3, name: 'Review and your progress' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Review, on the Study page' }).getAttribute('href')).toBe('#/study?mode=review');
  });

  it("explains both ways to keep progress until the app writes to GitHub, and that writing needs a token, which comes in Phase 7 (Dan, phase 2 Q&A item 6)", () => {
    render(<GuidePage />);
    expect(screen.getByText(/^Each grade is kept on this device first\./).textContent).toMatch(
      /The app doesn't write to GitHub yet: writing to a repo, even a public one, needs a sign-in token, and sign-in comes in a later version of the app \(Phase 7 of its plan\)\./,
    );
    const file = screen.getByText('One progress file for every deck, to move between devices.').closest('li')?.textContent ?? '';
    expect(file).toMatch(/Settings' Export progress downloads one file holding every deck's reviews/);
    expect(file).toMatch(/by AirDrop or a cloud drive, then use Import progress in Settings there/);
    const log = screen.getByText("A deck's log, kept beside it in its repo.").closest('li')?.textContent ?? '';
    expect(log).toMatch(/use its Export progress: it downloads the deck's review log/);
    expect(log).toMatch(/Commit it by hand beside the deck in your own repo, under exactly that name/);
    expect(log).toMatch(/words\.reviews \(1\)\.tsv/);
    expect(log).toMatch(/This repo's progress is mine/);
    expect(log).toMatch(/Review reads it as your log/);
    expect(log).toMatch(/A deck's Import progress, which every deck has/);
  });
});

describe("the Guide's spreadsheet recipe (the Phase 3 start council's goal fit 9)", () => {
  it('says how to lay out a deck in a spreadsheet, and how it reaches every device until the app writes to GitHub', () => {
    render(<GuidePage />);
    const heading = screen.getByRole('heading', { level: 3, name: 'Make a deck in a spreadsheet' });
    const recipe = [heading.nextElementSibling, heading.nextElementSibling?.nextElementSibling].map((p) => p?.textContent ?? '').join(' ');
    expect(recipe).toMatch(/the cards on the first sheet, under a first row naming the sides, and the settings on a sheet named settings/);
    expect(recipe).toMatch(/Hanzi,Pinyin/);
    expect(recipe).toMatch(/CSV UTF-8/);
    expect(recipe).toMatch(/Excel saves only the active sheet as CSV, so the settings sheet \(the key, the speech, the deck's name\) is lost; "Download for your repo" keeps them/);
    expect(recipe).toMatch(/press "Download for your repo", commit that deck file to your deck repo/);
    expect(recipe).toMatch(/a workbook committed as it is shows there as skipped/);
  });

  it("says what Replace does to a repo deck, promises no Replace for a recipe, and words the phone as what to try (the final review's P-M5)", () => {
    render(<GuidePage />);
    const heading = screen.getByRole('heading', { level: 3, name: 'Make a deck in a spreadsheet' });
    const recipe = [heading.nextElementSibling, heading.nextElementSibling?.nextElementSibling].map((p) => p?.textContent ?? '').join(' ');
    // Replace clears the deck's sha, so the next refresh reads the repo's file again (importActions.ts).
    expect(recipe).toMatch(
      /Replace keeps its progress, card by card\. Replace has the Library read the deck from its repo again at its next refresh, so commit the edited file there first, or the repo's version comes back\./,
    );
    // The recipes aren't kept on the device, so an import never finds one to replace.
    expect(recipe).toMatch(/A template made from a recipe imports as a new deck of your own, beside the recipe, never in its place:/);
    expect(recipe).toMatch(/give each deck made from it its own name in the settings sheet, so Import never takes one for a copy of another\./);
    // Dan's phone check of Files and Drive is still to come (the Q&A page's Waiting on Dan).
    expect(recipe).toMatch(/on a phone, try opening it from Files or Drive/);
    expect(recipe).not.toMatch(/on a phone from Files or Drive/);
  });
});
