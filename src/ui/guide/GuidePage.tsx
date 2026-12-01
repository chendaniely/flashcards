// The Guide: how decks work, four recipes to study and copy, and the photo-to-deck prompt.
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
    what: 'A table deck: English, Hanzi, Pinyin, a spoken tts: side and an example sentence. Its key is Hanzi and Pinyin together, so 行 xíng and 行 háng are two cards. In Study settings, start each card from the Hanzi, the English or the Audio; its three directions are for Review, which comes later. Try typing the Pinyin with tone numbers: cha2 becomes chá.',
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

      <h3>From a photo to a deck</h3>
      <p>
        Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat. Paste its answer into the
        Library's "Paste a deck" box to study it on this device: a sentence before or after its code block is fine, as the
        deck is read from the block. Or save the block's text as a .txt file in your deck repo and refresh the Library. The
        app itself never sends anything to an AI.
      </p>
      <pre className="prompt-text">{PHOTO_PROMPT}</pre>
      <CopyButton text={PHOTO_PROMPT} />
    </section>
  );
}
