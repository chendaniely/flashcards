// The prompt the Guide offers for turning a photo of a vocabulary sheet into a deck. The app never
// calls an AI itself (Q&A 2): you paste this, with the photo, into an AI chat of your choice.
export const PHOTO_PROMPT = `Turn the vocabulary sheet in this photo into a flashcard deck for the flashcards app.

Write a table deck: plain text, one card per line, cells separated by |, starting with these header lines exactly:

#separator:Pipe
#html:false
#deck:<a short name for the sheet>
#columns:English|Hanzi|Pinyin|Audio
#key:Hanzi,Pinyin
#tts:zh-CN
#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio; Audio>Hanzi,English,Pinyin

Then one line per word on the sheet, in the sheet's order:
- English: a short English meaning.
- Hanzi: the word in simplified Chinese characters, as printed.
- Pinyin: the pinyin with tone marks (nǐ hǎo), not tone numbers, with the syllables of one word written together.
- Audio: tts: followed by the Hanzi, for example tts:你好. For a character with more than one reading, write a short common phrase that gives this line's reading instead, for example tts:一行字 for 行 háng, since a voice reads 行 alone as xíng.

Rules: no | inside a cell. A word the sheet gives twice with different readings (行 xíng, 行 háng) is two lines; the same word with the same reading is one. Leave out anything that isn't a word to learn (page numbers, headings). If a character is hard to read, give your best guess and add (?) to its English.

Reply with the deck file only, in one code block, so it can be pasted into the app's "Paste a deck" box or saved as a .txt file.`;
