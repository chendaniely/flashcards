// About: what the app is, and what leaves the device.
import { href } from '../router';

export function AboutPage() {
  return (
    <section className="page prose">
      <h2>About</h2>
      <p>
        Flashcards with any number of sides, studied from plain-text decks kept in GitHub repos. A word can carry its English,
        Hanzi, Pinyin and a recording; a reaction its name, conditions, steps and a drawn structure. Any side can be the
        question.
      </p>
      <h3>What leaves this device</h3>
      <ul>
        <li>
          The app itself sends requests only to GitHub (<code>api.github.com</code>), to list and read the deck repos in your{' '}
          <a href={href('/library')}>Library</a>. There is no server, no account and no tracking.
        </li>
        <li>Images and sounds a deck names by a full address load from that address, as on any web page.</li>
        <li>
          Speaking <code>tts:</code> sides uses the voices on this device. Some browsers' voices send the side's text to the
          browser's maker instead, for example Google or Apple, to be spoken. Those are used only if you allow them: the first
          time Play finds only such a voice for a side's language, the app asks, and{' '}
          <a href={href('/settings')}>Allow online voices</a> in Settings keeps your answer, where you can change it.
        </li>
      </ul>
      <h3>What stays on this device</h3>
      <p>
        Decks you have loaded, your settings, and each picture or sound beside a deck (once its card has shown it) are kept
        in this browser, so studying works offline. An image a deck names by a full address works offline once it has been
        shown; a sound named by a full address needs the network. The app asks the browser to keep this storage; a phone may
        still clear it after weeks without use.
      </p>
      <h3>Source and format</h3>
      <p>
        The code and the four recipe decks are at{' '}
        <a href="https://github.com/chendaniely/flashcards" target="_blank" rel="noopener noreferrer">github.com/chendaniely/flashcards</a>.
        Decks are plain text: <a href="https://github.com/chendaniely/flashcards/blob/main/docs/deck-format.md" target="_blank" rel="noopener noreferrer">the deck format</a>{' '}
        says how to write them.
      </p>
    </section>
  );
}
