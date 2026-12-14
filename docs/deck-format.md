# The deck format

**Version 3** (2026-12-07). This page is the contract for deck files: what the flashcards app
reads and writes, and what a script in R, Python or anything else should write. A later version
only adds rules; a file that follows version 1 always reads the same way, with two exceptions, both
from version 3: a key naming one side more than twice is read with the side once; and Import reads a
file whose header lines are all ones Anki or this app's Anki export writes, in Anki's shape
(`#separator:tab` spelled so, with an `#html:` line, or one of Anki's `… column:` lines; the whole
rule is under *Importing a file*), as Anki's text, its fields as HTML when it says `#html:true`,
where the Library reads it as a deck file. Every example below
that names a file is read by a test (`src/format/spec-examples.test.ts`), and the review log's
example is read and written back by another (`src/progress/log.test.ts`), so the examples and the
app can't drift apart.

## A deck

A deck is one text file, UTF-8, holding cards. Every card has the same **sides** (English, Hanzi,
Pinyin, …), any number of them. The file's extension picks the format:

| Extension | Format | Good for |
|---|---|---|
| `.txt`, `.tsv`, `.csv` | the table format: one card per line | vocabulary, anything from a spreadsheet |
| `.md` | the block format: one card per block of lines | long sides: steps, code, formulas |

Both formats hold the same settings and the same cards, and the app converts one to the other
without losing anything.

The Library reads a deck file from a repo up to 2 MB; a larger one is listed as skipped. Import
reads files up to 10 MB, so a deck kept from one can pass 2 MB: a deck whose file would pass 2 MB
has to be split into smaller decks before its file goes in a repo, and Export and "Download for
your repo" say so.

## Settings

| Setting | Meaning | Default |
|---|---|---|
| `deck` | the deck's name | the file name without its extension |
| `columns` (table) or `sides` (blocks) | the side names, in order | required |
| `key` | the side, or sides joined by commas (`Hanzi,Pinyin`), that identify a card: its progress follows the key | the first studied side |
| `tts` | the language `tts:` values are spoken in, as a BCP 47 tag, e.g. `zh-CN` | none |
| `directions` | the study directions: each names a prompt side and the sides it reveals | the first studied side reveals the rest |
| `tags` | the side that holds each card's tags, space-separated; it is never studied or shown | none |

A **key** of several sides joins their values with ` · `, so two cards may share a Hanzi as long
as their Pinyin differs: 行 · xíng and 行 · háng are two cards. A key that names a side twice reads
as written (`#key:Hanzi,Hanzi` keys 行 · 行), so a card keeps the key its progress is under; one that
names a side more than twice counts each side once, with a warning naming it (version 3).

A **direction** is written `Prompt>Side,Side`: `Hanzi>English,Pinyin` shows the Hanzi and reveals
the English and the Pinyin. Review (spaced repetition) schedules each direction of a card on its
own, and an Anki export makes one card type per direction. A direction is known by its prompt side
and the first side it reveals: `Hanzi>Pinyin` and `Hanzi>English` are two directions, and the
sides revealed after the first can change without losing the card's progress.

A **side name** can't hold `:` `>` `,` `;` `|`, a tab or a line break, and can't start with `#`,
`"` or `\`: those characters separate sides, keys, directions and columns. In a table deck it
can't hold the deck's separator either (a space, with `#separator:Space`).

## Side values

Every value is Markdown: text, lists, *emphasis*, `inline code`, fenced code blocks (highlighted
by their language), images as `![alt](url)`, and formulas as `$…$` (inline) or `$$…$$` (display),
drawn by KaTeX. Four kinds of value are drawn differently:

| Value | Drawn as |
|---|---|
| `tts:你好` | a play button that speaks the text, in the deck's `tts` language |
| `[sound:url]` | an audio player (Anki's own way of naming a sound) |
| `smiles:CC(=O)O.OCC>>CC(=O)OCC.O` | a structure, or with `>>` a reaction, drawn from SMILES |
| one to six Chinese characters and nothing else | each character on a 田字格 practice grid |

A `smiles:` value draws only the text up to the first space: text after a space isn't drawn. A value
longer than 400 characters, or with more than 20 ring-closure digits (about 10 rings), shows as
text, with a short reason. In a reaction (with `>`) the 20 digits are for each molecule, and 60
for the whole reaction.

Any other value is Markdown, with a budget: a value longer than 20,000 characters, or nested more
than 50 levels deep, shows as plain text with the reason, and so does one the app fails to draw.
A line's depth is its leading indentation at two spaces a level (a tab counts as four spaces),
plus each quote marker `>` and list marker before its text; `{` braces count by how deeply they
nest anywhere in the value, code included (an escaped `\{` doesn't count). A value with more than
500 formulas draws the first 500, and shows the rest as their TeX, with the reason. A hostile side
can't blank the app, and the time one side takes to draw is bounded.

A **URL** is a full `https://` address, or a path relative to the deck file: `media/cat.png`
beside `animals.txt`, or `../shared/bell.mp3`. A value that starts with `//` (or `\\`) isn't a
path beside the deck: it names a host, so `//example.org/cat.png` loads from another https host,
`https://example.org/cat.png`, as a full address does. Anything that isn't `https:` once resolved
(`http:`, `javascript:`, `data:`) is dropped.

**Media beside the deck** (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV, checked by content)
is fetched the first time a card shows it, then kept on the device for offline study. Media at a
full address belongs to another site: an image works offline once it has been shown; audio doesn't
work offline. Put sounds beside the deck to study them anywhere.

**Values are never raw HTML.** HTML inside a value is cleaned: tags that can run code, and every
event attribute, are removed before anything is shown. Only a link (`<a>`, or `[text](url)`) keeps
a link target (`href`), and it opens in a new tab; a `#fragment` link shows as its text. `style`, `autoplay`
and `popover` are dropped: a sound plays as Settings' autoplay says. A `class` keeps only the names
the app's own drawing gives (the code highlighter's names, `language-…` and `math-display`), and
`aria-live` and its kin and the `<output>` element are dropped. A `role` is kept only when it is
`img`, `math`, `presentation` or `none`, and a `tabindex` only when it is `-1`. The colours, fonts,
sizes and backgrounds of old HTML (`color`, `bgcolor`, `face`, `size` and `background`) are dropped,
and so is `border`, except on a table. So are MathML's `mathcolor`, `mathbackground` and `mathsize`
in HTML a deck writes (a formula written as TeX keeps its colours), and the attributes that name
another element by its id (`aria-describedby`, `aria-labelledby`, `aria-controls`, `aria-owns`,
`aria-activedescendant`, `aria-details`, `aria-errormessage`, `aria-flowto`, `aria-actions`,
`aria-labeledby`, a misspelling Chromium follows, a `<label>`'s `for`, a cell's `headers` and
`commandfor`). A `<details>` fold shows as plain text: its `<summary>` as a paragraph, then
the rest, nothing folded. So no deck HTML sets a control's, a landmark's or a notice's `role`, a Tab
stop ahead of the app's, a colour from old HTML, or a reference to the app's own elements. What
stays: a deck's links, and audio or video with `controls`, keep their roles and Tab stops, in the
card's order, and `<progress>` and `<meter>` keep theirs. A deck's own `<nav>`, `<main>`, `<aside>`,
labelled `<section>` and `<search>` elements are still landmarks, inside the card. A picture can
still look like anything.

Leading and trailing spaces and blank lines around a value are dropped, in both formats.

**A typed answer** (when the study settings type a side) matches the value when it matches any of
its `;`-separated parts, ignoring case, spaces, punctuation, words in parentheses and a leading
"to": `eat` matches `to eat`, and `row` matches `row; line (of text)`.

## The table format

One card per line, with Anki's text-import header lines (Anki 2.1.54 and later) and the app's own.

```text file=hsk1.txt cards=3 key=Hanzi,Pinyin sides=English,Hanzi,Pinyin,Audio,Example
#separator:Pipe
#html:false
#deck:HSK 1 · first words
#columns:English|Hanzi|Pinyin|Audio|Example
#key:Hanzi,Pinyin
#tts:zh-CN
#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio
hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。
OK; all right|行|xíng|tts:行|明天去，行吗？——行！
row; line (of text)|行|háng|tts:一行字|这一行字很小。
```

The háng card speaks `tts:一行字`, because a voice reads 行 alone as xíng.

**Header lines** come first, one `#name:value` per line; blank lines among them are allowed.

| Header | From | Meaning |
|---|---|---|
| `#separator:` | Anki | `Pipe`, `Tab`, `Comma`, `Semicolon`, `Colon` or `Space` (any case), or the character itself |
| `#html:` | Anki | `true` or `false`; kept as written, values are read as Markdown either way (Import reads `#html:true` with `#separator:tab` as Anki's text: *Importing a file*) |
| `#deck:` | Anki | the `deck` setting |
| `#columns:` | Anki | the side names, split by the separator |
| `#tags column:` | Anki | the `tags` setting, as the side's column number, counting from 1 |
| `#key:` | this app | the `key` setting |
| `#tts:` | this app | the `tts` setting |
| `#directions:` | this app | the directions, `;` between them |

Any other `#name:` line (Anki's `#notetype:`, say) is reported, ignored, and left out when the app
saves the deck. Anki's `#tags:` header, which tags every note, is one of these: in this format a
card's tags live in its tags column.

**Without `#separator:`** a `.csv` uses commas, a `.tsv` tabs, and a `.txt` the first of tab,
`|`, `,` and `;` found in its `#columns:` line (or first row).

**Cards** follow, one per line; blank lines are skipped. A line may have fewer cells than there are
sides (the rest are empty), never more. A cell that holds the separator, a double quote or a line
break is written in double quotes, with `""` for a quote inside, as in Anki's text import:

```text file=quoted.txt cards=2 key=Front sides=Front,Back
#separator:Pipe
#columns:Front|Back
"either | or"|"two lines:
first, then second"
"say ""hi"""|greet
```

**A plain spreadsheet** with no `#` lines at all is a deck too: its first row names the sides, and
the deck is named after the file. It needs at least two sides. This is what a spreadsheet saved as
CSV looks like:

```text file=statistics.csv cards=3 key=Term sides=Term,Meaning
Term,Meaning
mean,"the sum, divided by the count"
median,the middle value when sorted
mode,the most common value
```

A file whose first row names only one side isn't a deck: a `LICENSE.txt`, say, or a sentence above
a pasted deck that holds no tab, `|`, `,` or `;` (a sentence with a comma names two sides, so this
rule doesn't catch it). It is refused at that line: a refresh lists the file as skipped, with the
reason, and a paste shows the message in the box:

```text file=LICENSE.txt error-line=1
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
```

**A pasted deck** (the Library's "Paste a deck") is read as a file is, with one addition for an AI
chat's answer: text holding exactly one code block fenced with backticks, with sentences before or
after it, is read from inside that block, and the page says so. A `---` rule or a heading above the
block is part of the answer, `# Deck: …` included. Text whose first line starts a deck (front
matter, or a header line such as `#columns:`, with no space after the `#`) is read whole: the block
is a card's code.

**Tags** live in a side named by `#tags column:`, space-separated, as Anki writes them:

```text file=animals.tsv cards=2 key=English sides=English,Hanzi,Tags
#separator:Tab
#columns:English	Hanzi	Tags
#tags column:3
cat	猫	animals hsk2
dog	狗	animals hsk2
```

## The block format

YAML front matter holds the settings; then each card is `Side: value` lines, with a blank line
between sides (so GitHub shows each side as its own paragraph), and a line of `---` after the card.

````markdown file=named-reactions.md cards=2 key=Name sides=Name,Conditions,Steps,Reaction
---
deck: Named reactions
sides: [Name, Conditions, Steps, Reaction]
key: Name
---
Name: Fischer esterification

Conditions: A carboxylic acid and an alcohol, catalytic H₂SO₄, heat.

Steps:
1. Protonate the carbonyl oxygen.
2. The alcohol attacks the carbonyl carbon.
3. Water leaves, and loss of a proton gives the ester.

Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O

---
Name: SN2 substitution

Steps:
1. The nucleophile attacks from the side opposite the leaving group.
2. The bond to the nucleophile forms as the bond to the leaving group breaks.

---
````

**Front matter** keys are the settings: `deck`, `sides` (a list), `key`, `tts`, `tags`, and
`directions`, a list of `Prompt>Side,Side` strings (one `;`-joined string also reads). Any other
key is reported, ignored, and left out when the app saves the deck.

**A side starts** at a line that begins with a declared side name and a colon. Its value runs until
the next such line or the `---` that ends the card. A line that starts with any other word and a
colon (`Note: …`) belongs to the value. A side may start on its own line (`Steps:`) with its value
below. Sides a card leaves out are empty.

**Inside a fenced code block** (```` ``` ```` or `~~~`) nothing starts a side or ends the card, so
code can hold `Name:` or `---`. A block a value opens must close inside that value.

**Outside a fenced block,** a value line that would read as a side's start or the card's end is
written with a backslash in front: `\---` for a horizontal rule, `\Conditions: acid` for a line
that starts with a side name and a colon. The reader takes the backslash away. A line that already
starts with backslashes before such text gets one more (`\\Name:` reads as `\Name:`); any other
line that starts with a backslash is read as written.

````markdown file=escapes.md cards=1 key=Name sides=Name,Steps
---
deck: Escapes
sides: [Name, Steps]
---
Name: A side holding structure-like lines

Steps:
1. Mix.
\---
\Name: this line belongs to Steps
\\---

---
````

Read back, that card's Steps side has four lines: `1. Mix.`, `---`, `Name: this line belongs to
Steps`, and `\---` (the text itself starts with a backslash, so it is written with two).

````markdown file=rosetta.md cards=1 key=Task sides=Task,pandas,dplyr,SQL,Tags
---
deck: Data wrangling Rosetta
sides: [Task, pandas, dplyr, SQL, Tags]
key: Task
tags: Tags
directions:
  - Task>pandas,dplyr,SQL
  - pandas>Task,dplyr,SQL
---
Task: Count the rows in each group: penguins per species

pandas:
```python
penguins.groupby("species").size().reset_index(name="n")
```

dplyr:
```r
penguins |> count(species)
```

SQL:
```sql
SELECT species, COUNT(*) AS n
FROM penguins
GROUP BY species
ORDER BY species;
```

Tags: grouping counting

---
````

## Checks

A deck that fails one of these checks is listed with the reason and its line, and is not studied:

- the deck has no name, or its side names are missing, empty, repeated, or break the side-name
  rule above; a table with no header lines names fewer than two sides in its first row;
- the `key` names a side the deck doesn't have, or the tags side; the `tags` setting names a side
  the deck doesn't have;
- a direction names a side the deck doesn't have.

A card whose key is empty (any of its key sides blank), or repeats another card's key, is
**flagged**: the Library shows its line and reason, Practice still studies the deck, and Review
leaves out every card with that key, the first one included, so no two cards share a history, until
the key is fixed (a key of two sides often is the fix).

A deck whose two directions share both a prompt side and the first side they reveal is flagged the
same way: the Library shows the line of the `directions` setting, Practice still studies the deck,
and Review leaves out every direction sharing that pair until one is changed. A direction's review
history is tied to that pair, so change one of the two to tell them apart.

```text file=duplicate-key.txt cards=2 key=Hanzi sides=English,Hanzi flagged-line=4
#columns:English|Hanzi
#key:Hanzi
tea|茶
tea (drink)|茶
```

```text file=shared-prompt.txt cards=1 key=Hanzi sides=Hanzi,English,Pinyin flagged-line=2
#columns:Hanzi|English|Pinyin
#directions:Hanzi>English; Hanzi>English,Pinyin
茶|tea|chá
```

````markdown file=README.md error-line=1
# Decks

This folder holds decks. A README isn't one: it has no front matter.
````

## How the app writes decks

The app writes one standard layout, so writing a deck it read from its own output changes nothing.
The first save of a hand-written deck may tidy it once: header lines in the order of the table
above, `#html:` and `#key:` always written, the default directions left out, cells trimmed and
quoted only where needed; front matter as `deck`, `sides`, `key` (a list when it names several
sides), then `tts`, `tags` and `directions` when set, with the sides a card leaves empty left out,
and value lines escaped as above. A plain spreadsheet stays plain unless a setting needs a header
line. Before it saves, the app reads what it wrote back and refuses to save a deck that wouldn't
read back the same, naming the card and side.

**A spreadsheet's CSV** may use semicolons (where the comma is the decimal mark), pad `#` lines
with separators, or hold empty rows: a `.csv` with semicolons and no commas in its first row is
read with semicolons, trailing separators on `#` lines are dropped, and rows with no values are
skipped.

## Review logs

Progress is a plain-text log beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`
(the deck's file name with `.reviews.tsv` for its extension). A file whose name ends `.reviews.tsv`
is a log: the app never reads it as a deck. A log saved under another name, such as
`chapter-3.reviews (1).tsv` (a browser's name for a second download), is read as neither: the
Library lists it as skipped, with the name to give it. The app reads, merges and writes it; a person or a
script can read it too. UTF-8, one line per event, fields separated by a tab, no header line. A
byte-order mark at the start is ignored, and a line may end in LF, CRLF or CR alone; a blank line
is skipped:

| Event | Fields |
|---|---|
| a review | time, key, `review`, direction, grade, typed answer (only when one was typed) |
| a key renamed | time, old key, `rename`, new key |
| a side renamed | time, nothing, `rename-side`, old side name, new side name |

- **time:** UTC, ISO 8601, ending in `Z`, as `2026-12-01T09:30:00.000Z`. By hand, the seconds and
  milliseconds may be left out, and the milliseconds written with fewer than three digits (`.5` is
  `.500`); the app writes every time back in the long form. A time with more than three digits
  after the seconds, or one that doesn't exist (February 30, `T24:00`, month 13, a year before
  0100), is a line the app can't read: it is named, never moved to another moment. A review the
  device dates at or before its direction's last one (a clock set back) is logged 1 ms after that
  one, the time it counted at, so the log replays it in the order it was made.
- **key:** the card's key: its value on the key side, or the key sides' values joined with ` · `
  (`行 · xíng`).
- **direction:** written in full, `Prompt>Shown,Shown`, for people reading the log; one with no
  prompt or no `>` is a line the app can't read. The app uses
  only the prompt side and the first side shown: a direction's history belongs to the card's key,
  its prompt side and its first revealed side, so adding sides, or changing the sides revealed
  after the first, starts nothing over; changing the first revealed side starts it over.
- **grade:** `again`, `hard`, `good` or `easy`.
- **typed answer:** `Side: answer`, several joined by `; `.
- **renames:** after a `rename` or `rename-side`, the old name's history belongs to the new one,
  and so does a review logged later under the old name (by a device that hadn't seen the rename, or
  for a card added by hand under that name), until a rename gives the old name to another card; an
  old side name's, until a `rename-side` onto that name. A rename *from* an old name (a device that
  hadn't seen the first rename renames the card again) moves no history: the card the old name was
  sent to keeps its reviews, and from then on the old name means the rename's new name. After `a`
  renamed to `b` and then `a` renamed to `c`, `b` keeps the reviews logged under `a` so far, and a
  review logged later under `a` joins `c`. A `rename-side` from an old side name does the same.
- A tab, a line break or a backslash inside a field is written `\t`, `\n` or `\\` (a carriage
  return `\r`); any other backslash is kept as written. A field whose first character other than
  white space (a space, a no-break space, …) is `=`, `+`, `-`, `@` or `"` is written with a
  backslash before it (`\=SUM(A1:A3)`,
  `\"=1+1"`), so a spreadsheet opening the file shows it as text and never runs it as a formula
  (a spreadsheet drops a leading `"` before it looks); readers drop that backslash at the start of
  a field, and only there.

```tsv
2026-12-01T09:30:00.000Z	你好	review	Hanzi>English,Pinyin,Audio	good
2026-12-01T09:31:12.000Z	茶	review	English>Hanzi,Pinyin	hard	Pinyin: chá
2026-12-01T09:32:00.000Z	\=SUM(A1:A3)	review	Formula>Meaning	easy
2026-12-02T10:00:00.000Z	茶	rename	茶叶
2026-12-02T10:01:00.000Z		rename-side	English	Meaning
```

Two logs merge by union: each distinct line once, in time order (lines with the same time by their
text). The app never writes a log back without a line it can't read: it names the line (the first
100 such lines by number, then how many more), and that deck's own export (its log, from the
Library) is refused until the line is fixed. A log over 10 MB isn't read: the app names it as too
large and keeps the copy it read before, and that deck's own export is refused until it is
smaller; at about 60 bytes a review, 10 MB is years of daily study for one deck. An import keeps
none of a log's lines that would make the deck's log over 10 MB. Until the app can sign in to
GitHub (a later version of the app), it reads a committed log only from a repo the learner has marked as
theirs ("This repo's progress is mine", in the Library), keeps every review on the device, and
exports a deck's progress as this same file, to commit beside the deck by hand; anyone else's
progress stays on their device and exports the same way. For a repo marked as theirs, the Library
says when the app last checked the repo's log, to within the hour, or that it never has read it, and the export reads
the log again first. The export is the file to commit in place of the repo's log only while the app
has read that log and its last check found no newer one; when a check sees a newer log it couldn't
read, it says when it last read the log. When GitHub can't be reached to check the log, the export
and the Library say so, with when the log was last checked, until a check succeeds: the file can
replace it only if nothing was committed since.

### A progress file

The app's Settings page exports every deck's progress in one file, for a backup or another device,
and imports it back, merging as above. Each deck's log lines follow a line of `#deck`, a tab, and the
deck's id: `owner/repo@branch:path` for a deck from a repo, `local:<file name>` for one kept on the
device only, the file name as the app makes one: at most 1,000 characters, with no `\`, no control
character (C0 or C1), no mark that turns the text's direction (U+061C, U+200E, U+200F, U+202A to
U+202E, U+2066 to U+2069), and no empty, `.` or `..` folder. The id is written as a field is, its escapes and its
backslash before a formula sign included. A `#deck` line naming anything else is named at its line,
and its whole section is skipped: none of the lines under it is imported, and the import says so in
those words. An id finds its deck with the owner and repo in any case, as GitHub reads them, and the
branch and path as written. A byte-order mark, line ends and blank lines are read as in a log.
Several sections may name one deck: they are read as one. One import adds at most 1,000 decks the
device has neither a deck nor progress for; the sections of any more are skipped, and the import
names them from the first one's line (importing the file again adds up to 1,000 more). The app reads
no progress file over 50 MB, and keeps none of a deck's lines from one when they would make that
deck's log over 10 MB; it names either. It is
not a file to commit: a deck's own log is exported from that deck in the Library, and that deck's
Import, given a progress file, takes only that deck's lines and names the rest as Settings' to
import. It holds what the device has, so a deck whose committed log has lines the app can't read
gives its readable lines, and the rest stay in the repo.

```tsv progress-file decks=2 events=3
#deck	learner/chinese@main:hsk1/chapter-3.txt
2026-12-01T09:30:00.000Z	你好	review	Hanzi>English,Pinyin,Audio	good
2026-12-01T09:31:12.000Z	茶	review	English>Hanzi,Pinyin	hard	Pinyin: chá
#deck	local:pasted-1.txt
2026-12-02T08:00:00.000Z	\=SUM(A1)	review	Formula>Meaning	again
```

## CSV and TSV from the app

The app writes a `.csv` or `.tsv` deck with a UTF-8 byte-order mark first, so Excel shows Hanzi
correctly, and reads it with or without one. Import refuses a file that isn't UTF-8: in Excel, save
it as "CSV UTF-8 (Comma delimited)". A deck repo's file that isn't UTF-8 is read anyway, with �
(U+FFFD) for each character the Library can't decode, so save it as CSV UTF-8 before committing it.
A deck whose name its file's name wouldn't give back is
written with its header lines, so it keeps its name. To edit a deck in Excel, prefer `.xlsx`: a
spreadsheet may read a CSV cell that starts with `=`, `+`, `-`, `@` or `"` (after any white space) as a
formula, a deck name, side name or tag included, and the app warns when an export has one.

## Excel workbooks (`.xlsx`)

A workbook holds one deck. The app reads and writes it like this:

| Sheet | Holds |
|---|---|
| the first sheet not named `settings` (the app names it `cards`) | the side names in its first row, then one card per row |
| a sheet named `settings`, in any case | one setting a row: its name in column A, its value in column B; a first row reading `setting`, `value` is a heading |

The settings take the table format's names and text: `deck`, `key` (one side, or several joined
with commas, `Hanzi,Pinyin`), `tts`, `directions` (`Hanzi>English,Pinyin; English>Hanzi`) and
`tags` (the name of the side holding each card's tags). A workbook without a `settings` sheet is
a deck named after the file, keyed on its first side. The app's own CSV or TSV, opened in a
spreadsheet and saved as a workbook, reads too: its header lines are the first sheet's first rows.
Every cell reads as text: a number by its stored value, not as the cell shows it (`3`, `4.5`; a cell
showing `50%` reads `0.5`), a date as `YYYY-MM-DD`, with the time when the cell has one, `TRUE` and
`FALSE`, a formula as the value it last showed, and an empty cell, or an error such as `#N/A`, as
an empty value. Blank rows, and columns with neither a side name nor a value, are skipped. A
column with values but no side name is refused. A repeated or empty key is flagged with its row,
as in the table format. Other sheets, and the cards sheet's formulas and errors, are named in a
warning. The app writes each value it writes as a text cell in the text format, so a spreadsheet keeps
a value that starts with `=` as typed; a cell left empty, or a row added below, takes the spreadsheet's
own format. What Import reads at most is under *Importing a file*.

An Excel workbook (`.xlsx`) in a repo isn't read as a deck: the app lists it as skipped and says what to do. Open it on the Import / Export page and download its deck file to commit, which keeps its settings; or save it as CSV UTF-8, though Excel saves only the active sheet as CSV, so the `settings` sheet (the key, `tts`, the deck's name) is lost that way. A `.xls`, `.xlsm`, `.ods` or `.numbers` file is listed as skipped the same way, saying to save it as `.xlsx` or CSV UTF-8 first.

## Anki plain text

The app reads the file Anki writes with **File › Export › Notes in Plain Text** (Anki 2.1.55 or
later), and writes one that Anki imports with **File › Import**.

| Header line | Read as |
|---|---|
| `#separator:` | the separator: `tab`, `comma`, `semicolon`, `space`, `pipe`, `colon`, or one character |
| `#html:true` | fields are HTML, turned into Markdown: `<b>` → `**`, `<br>` → a line break, `\(…\)` → `$…$`, `\[…\]` → `$$…$$`, a whole-field `[anki:tts lang=zh_CN]…[/anki:tts]` → `tts:…`; `[sound:…]` kept |
| `#columns:` | the side names, in order |
| `#deck:`, `#deck column:N` | the deck: each Anki deck in the file becomes a deck of its own, two whose names make one file name numbered (`-2`) |
| `#notetype:`, `#notetype column:N` | the note type: two note types in one Anki deck become two decks, `Deck · Note type`; Anki's stock types name their sides (`Front`, `Back`; `Text`, `Back Extra`), others are `Field 1`, `Field 2`, … |
| `#tags column:N`, `#tags:` | each card's tags, in a side named `Tags` |
| `#guid column:N` | each note's Anki ID, used only when no field can be the key |
| `#key:`, `#tts:`, `#directions:` | the app's settings: `#tts:` for every deck in the file; `#key:` and `#directions:` when it holds one deck |

The key is the app's `#key:` when there is one. Otherwise it is the first field, if every note
fills it in differently, else the first field that does, else a new side, `Anki ID`, holding
each note's Anki ID. Homographs (行 xíng, 行 háng) still import. A row that starts with `#` after
the header lines is a comment, as it is to Anki. Images and sounds that name files in Anki's
media folder are kept as written, with a warning, but don't show: a text export doesn't include
the files. Subscripts and superscripts (`<sub>`, `<sup>`) keep only their text, `H<sub>2</sub>O` reading
as `H2O`, with a warning naming the fields. A backslash that Markdown would need only to keep a character as text is left out, so
`a_b`, `C:\Users`, `x * y` and a leading `=` read as written.

Writing: `#separator:tab`, `#html:true`, `#deck:`, `#columns:` (the side names) and, for a deck
with tags, `#tags column:N`; then the app's `#key:`, `#tts:` (when the deck has a valid speech
language) and `#directions:`, which Anki's import skips. Each card is one note, and each side is a
field holding that side's Markdown as HTML (`$…$` → `\(…\)`, a line break → `<br>`, `<`, `>` and
`&` escaped, raw HTML shown as text, only `https:` links and media-file paths kept: relative, read
percent-decoded, not starting with `/`, `\`, `?` or `#`, with no `\` or control character anywhere,
no `.` or `..` folder, and not under `_anki/`; a path with a bare `%`, such as `100%.png`, doesn't
decode, so it is dropped), or a `tts:` value as Anki's
speech tag, written only when the deck's `tts` is a language tag such as `zh-CN`; otherwise the
setting is left out, with a warning, and the values stay text. The deck's name and the tags are
escaped the same way, since Anki shows them as HTML. A field that starts with `#` is quoted, so
Anki doesn't read its row as a comment. The app reads the file back before it gives it out, and
names the first value that wouldn't come back the same, such as `__bold__`, which comes back as
`**bold**`. It also names each card whose first field, the deck's first side that isn't the tags,
is empty: Anki skips such a note without a word. Directions don't become Anki card types in a text
file: pick a note type with a field for each side in Anki's import dialog, and set Tags to
"Nothing" for a deck without tags.

## Importing a file

The Import / Export page reads a deck file (`.txt`, `.md`, `.csv`, `.tsv`), an Excel workbook
(`.xlsx`) or Anki's plain text, and shows a preview first. A text file is read as Anki's text
when every `#` line at its top is a header Anki writes (`#separator:`, `#html:`, `#tags:`,
`#columns:`, `#deck:`, `#notetype:` and the `… column:` lines) or one of this app's (`#key:`,
`#tts:`, `#directions:`), and it has Anki's shape: with `#columns:`, `#separator:tab` spelled so
and `#html:true`, as this app's Anki export writes them; without `#columns:`, `#separator:tab` and
an `#html:` line, as Anki's own export writes them, or one of Anki's `#guid column:`,
`#notetype column:`, `#deck column:` or `#tags column:` lines. Its fields are read as HTML when it
says `#html:true`. Any other file is a deck file (the app's deck files spell a tab
`#separator:Tab`): one that says `#html:true` has its values read as Markdown, and the preview says
so. So that a phone can hold what it
reads, it refuses a file over 10 MB before reading it, and, before it builds any card: a workbook
whose parts would unzip to over 50 MB; a sheet that uses more than 50,000 rows or 64 columns (A to
BL), a stray value far down or to the right included; a text file of more than 50,000 lines; a
deck of more than 64 sides; a deck name or side name of more than 200 characters; and a workbook whose cells hold more than 10,000,000 characters of text in
all, a value shown in many cells counted in each. A review log (`*.reviews.tsv`) is never read as a deck: it goes back in through its deck's
Import in the Library, or a progress file through Settings. A deck kept from a file is named
after the file (`ch3.xlsx` is kept as `ch3.txt`, and Export's `ch3.anki.txt` as `ch3.txt` too),
so a deck exported, edited and imported again is the same deck, with its progress. The one
exception is an Anki text file of several decks: one file name can't name them all, so each is
kept named after its own Anki deck (`#deck:` or `#deck column:`), as under *Anki plain text*.

## Versions

- **1** (2026-11-30): the table and block formats, the six settings (a key of one or more
  sides), the four drawn kinds of value, and backslash escapes in the block format.
- **2** (2026-12-02): review logs, `<deck>.reviews.tsv`, beside each deck; a progress
  file of every deck's log, each after a #deck line.
- **3** (2026-12-07): Excel workbooks and Anki plain text, read and written; what Import reads; a
  key naming any side more than twice counts each side once (one naming no side more than twice
  reads as written).
