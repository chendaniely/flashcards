// Decks the src/convert tests share. Test-only: no app code imports this file.
import { parseDeck, type Deck } from '../format';

/** The table form every conversion is checked against: tags, a quoted multi-line cell, a "" quote,
 * and values that open with "#", "=" and "@". */
export const SAMPLE_NAME = 'HSK 1 · first words';
export const SAMPLE_TABLE = [
  '#separator:Pipe',
  `#deck:${SAMPLE_NAME}`,
  '#key:Hanzi',
  '#tts:zh-CN',
  '#directions:Hanzi>English,Pinyin; English>Hanzi,Pinyin',
  '#columns:English|Hanzi|Pinyin|Example|Tags',
  '#tags column:5',
  'hello|你好|nǐ hǎo|"你好！我叫小明。',
  '(a second line)"|greeting hsk1',
  'thanks|谢谢|xièxie|"He said ""thanks"" | twice"|hsk1',
  '"#hashtag"|井号|jǐng hào|=SUM(A1:A3) @dataclass|',
  '',
].join('\n');

export function sampleDeck(): Deck {
  const read = parseDeck(SAMPLE_TABLE, `${SAMPLE_NAME}.txt`);
  if (!read.ok) throw new Error(`the sample deck doesn't parse: ${JSON.stringify(read.errors)}`);
  return read.deck;
}

/** What "the same deck" means across formats: settings and cards; the file layout may differ. */
export function content(deck: Deck): Pick<Deck, 'settings' | 'cards'> {
  return { settings: deck.settings, cards: deck.cards };
}
