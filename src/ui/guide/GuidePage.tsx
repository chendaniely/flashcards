// The Guide: how decks work, Review and the decks it deals, both ways to keep progress until the app
// commits it (Settings' progress file between devices, a deck's log committed by hand; Dan, phase 2
// Q&A item 6), four recipes to study and copy, and the photo-to-deck prompt.
import { useState } from 'react';
import { href, navigate } from '../router';
import { builtinFile, builtinId } from '../library/builtin';
import { PHOTO_PROMPT } from './photoPrompt';

const SPEC_URL = 'https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md';

interface Recipe {
  path: string;
  title: string;
  what: string;
}

export const RECIPES: Recipe[] = [
  {
    path: 'decks/chinese/hsk1-first-words.txt',
    title: 'Chinese vocabulary: HSK 1',
    what: 'A table deck: English, Hanzi, Pinyin, a spoken tts: side and an example sentence. Its key is Hanzi and Pinyin together, so 行 xíng and 行 háng are two cards. In Study settings, start each card from the Hanzi, the English or the Audio; its three directions are what Review schedules, each on its own; switch Study to Review to study them on a schedule (once you have decks of your own, tick it in Review\'s Study settings). Try typing the Pinyin with tone numbers: cha2 becomes chá.',
  },
  {
    path: 'decks/chemistry/named-reactions.md',
    title: 'Organic chemistry: named reactions',
    what: 'A block deck: each reaction has its conditions, numbered steps and a smiles: diagram drawn from SMILES, plus tags. Study from the name, or from the drawn reaction.',
  },
  {
    path: 'decks/data-science/wrangling-rosetta.md',
    title: 'Data wrangling Rosetta: pandas, dplyr and SQL',
    what: 'A block deck: one task, three languages, as highlighted code. Each of the four sides can be the prompt, so you can translate from any language to the others.',
  },
  {
    path: 'decks/data-science/ml-concepts.md',
    title: 'Machine learning concepts',
    what: 'A block deck of formulas written as $$…$$ and drawn by KaTeX, with what each one means. Study from the name or from the formula.',
  },
];

function CopyButton({ text }: { text: string }) {
  const [said, setSaid] = useState('');
  return (
    <span className="row">
      <button
        type="button"
        className="btn primary"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => setSaid('Copied.'),
            () => setSaid('Copying was refused; select the text and copy it instead.'),
          )
        }
      >
        Copy the prompt
      </button>
      <span className="note" role="status">{said}</span>
    </span>
  );
}

export function GuidePage() {
  return (
    <section className="page prose">
      <h2>Guide</h2>

      <h3>How decks work</h3>
      <p>
        A deck is one plain-text file, and every card in it has the same sides, as many as you like: English, Hanzi, Pinyin and
        audio for a word; name, conditions, steps and a diagram for a reaction. Any side can be the question.
      </p>
      <ul>
        <li>
          <strong>The table format</strong> (<code>.txt</code>, <code>.tsv</code>, <code>.csv</code>): one card per line, with
          Anki's own header lines. A spreadsheet saved as CSV is already a deck.
        </li>
        <li>
          <strong>The block format</strong> (<code>.md</code>): settings at the top, then <code>Side: value</code> lines, a
          line of <code>---</code> after each card. Good for long sides, steps and code.
        </li>
        <li>
          Values are Markdown, plus <code>tts:</code> for speech, <code>[sound:…]</code> for audio, <code>smiles:</code> for
          chemistry, and one to six Hanzi drawn on a practice grid.
        </li>
        <li>
          Put pictures and sounds beside the deck (<code>media/cat.png</code>): each is kept on the device the first time its
          card shows, then works offline. An image at a full web address works offline once it has been shown; a sound at a
          full address needs the network.
        </li>
      </ul>
      <p>
        Put decks in a GitHub repo and add it in the <a href={href('/library')}>Library</a>. Every rule, with examples, is in{' '}
        <a href={SPEC_URL} target="_blank" rel="noopener noreferrer">the deck format spec</a>.
      </p>

      <h3>Review and your progress</h3>
      <p>
        <a href={href('/study?mode=review')}>Review, on the Study page</a>, shows the cards due today across its ticked decks,
        then new cards up to a daily limit, each direction of a card on its own schedule. Practice, beside it, leaves the
        schedule alone.
      </p>
      <p>
        It deals from every deck you add from a repo or paste; the recipes below only while you have no deck of your own, or
        once you tick them in Review&apos;s Study settings. Untick a deck there to leave it out: it stays out, and a deck you
        add later joins on its own.
      </p>
      <p>
        Each grade is kept on this device first. The app doesn&apos;t write to GitHub yet: writing to a repo, even a public
        one, needs a sign-in token, and sign-in comes in a later version of the app (Phase 7 of its plan). Until then, keep
        your progress in one of two ways, or both:
      </p>
      <ul>
        <li>
          <strong>One progress file for every deck, to move between devices.</strong> Settings&apos; Export progress downloads
          one file holding every deck&apos;s reviews. Move it to your other phone, by AirDrop or a cloud drive, then use Import
          progress in Settings there: it merges, so neither phone&apos;s reviews are lost. Keep a copy as a backup too: a phone
          may clear what a site keeps after days unused.
        </li>
        <li>
          <strong>A deck&apos;s log, kept beside it in its repo.</strong> In the Library, open the deck&apos;s progress line
          and use its Export progress: it downloads the deck&apos;s review log (<code>words.txt</code> gives{' '}
          <code>words.reviews.tsv</code>). Commit it by hand beside the deck in your own repo, under exactly that name: a
          browser that downloaded it before may save it as <code>words.reviews (1).tsv</code>, so rename it first. Tick
          &ldquo;This repo&apos;s progress is mine&rdquo; on that repo, on each device you study on, and Review reads it as your
          log there.
          A deck&apos;s Import progress, which every deck has, reads such a file into that deck, on this device or another.
        </li>
      </ul>

      <h3>Recipes</h3>
      <p>
        The recipe decks are licensed{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>: share and
        adapt them, crediting this project.
      </p>
      {RECIPES.map((recipe) => (
        <article className="panel recipe" key={recipe.path} aria-label={recipe.title}>
          <h4>{recipe.title}</h4>
          <p>{recipe.what}</p>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => navigate(`/study?deck=${encodeURIComponent(builtinId(recipe.path))}`)}>
              Study this
            </button>
            <code className="note">{recipe.path}</code>
          </div>
          <details>
            <summary>See the deck file</summary>
            <pre>{builtinFile(recipe.path)}</pre>
          </details>
        </article>
      ))}

      <h3>Make a deck in a spreadsheet</h3>
      <p>
        A deck can start in Excel or Numbers. On <a href={href('/import-export')}>Import / Export</a>, export a recipe deck as an
        Excel workbook (.xlsx) and use it as a template: the cards on the first sheet, under a first row naming the sides, and the
        settings on a sheet named <code>settings</code>, one a row, its name then its value. A key of two sides, such as{' '}
        <code>Hanzi,Pinyin</code>, keeps 行 xíng and 行 háng two cards. Keep it as .xlsx. CSV UTF-8 keeps Hanzi, where a plain CSV
        may not, but Excel saves only the active sheet as CSV, so the settings sheet (the key, the speech, the deck's name) is
        lost; "Download for your repo" keeps them. In Numbers, use File › Export To › Excel. A template made from a recipe imports
        as a new deck of your own, beside the recipe, never in its place: give each deck made from it its own name in the{' '}
        <code>settings</code> sheet, so Import never takes one for a copy of another.
      </p>
      <p>
        Open the file on Import / Export, on the laptop; on a phone, try opening it from Files or Drive. "Study on this device"
        keeps it on that device only, where a phone may clear it after days unused. For every device, press "Download for your
        repo", commit that deck file to your deck repo,
        and refresh the repo in the Library: a workbook committed as it is shows there as skipped, since decks in repos are text.
        A deck studied here first stays on this device as a second copy once the repo's is read: export the copy's progress,
        commit it beside the deck, and remove the copy in the Library. The Library reads a deck file of up to 2 MB.
        A deck from a repo comes back the same way: export it, edit it, import it, and Replace keeps its progress, card by card.
        Replace has the Library read the deck from its repo again at its next refresh, so commit the edited file there first, or
        the repo's version comes back.
      </p>
      <h3>From a photo to a deck</h3>
      <p>
        Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat. Paste its answer into the
        Library's "Paste a deck" box to study it on this device: a sentence before or after its code block is fine, as the
        deck is read from the block. Or save the block's text as a <code>.txt</code> file and open it in{' '}
        <a href={href('/import-export')}>Import / Export</a> to study it on this device, or commit it to your deck repo
        yourself and refresh the Library. The app itself never sends anything to an AI.
      </p>
      <pre className="prompt-text">{PHOTO_PROMPT}</pre>
      <CopyButton text={PHOTO_PROMPT} />
    </section>
  );
}
