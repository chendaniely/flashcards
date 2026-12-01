# Recipe decks

The four recipe decks the app's Guide offers. The app bundles this folder, so its decks are in the
Library and study offline from the first visit. This README and the license aren't decks: the
Library lists them as skipped, with the reason.

The decks are licensed CC BY 4.0 ([`LICENSE.md`](LICENSE.md)): share and adapt them, crediting
this repo.

| Deck | Format | Shows |
|---|---|---|
| [`chinese/hsk1-first-words.txt`](chinese/hsk1-first-words.txt) | table | Hanzi on a 田字格 grid, tone-marked pinyin, `tts:` audio, three directions, a key of two sides (行 xíng and 行 háng are two cards; 行 is HSK 3–4, included to show homographs) |
| [`chemistry/named-reactions.md`](chemistry/named-reactions.md) | blocks | multi-line steps, SMILES reaction diagrams, tags |
| [`data-science/wrangling-rosetta.md`](data-science/wrangling-rosetta.md) | blocks | the same task in pandas, dplyr and SQL, as highlighted code |
| [`data-science/ml-concepts.md`](data-science/ml-concepts.md) | blocks | formulas drawn by KaTeX |

The Rosetta works on the palmerpenguins data: `penguins` (species, island, bill_length_mm,
bill_depth_mm, flipper_length_mm, body_mass_g, sex, year), and for the join, `islands` (island,
area_km2). Load it with `library(palmerpenguins)` in R (R 4.5's built-in `penguins` has different
column names, such as `body_mass`) and `from palmerpenguins import load_penguins` in Python. The SQL
is SQLite, and PostgreSQL runs it too; SQL promises no row order without an `ORDER BY`.

Each card's three answers give the same rows and columns on this data, missing values included.
That holds because `species` and `island` are never missing: with gaps in a grouping column,
pandas' `groupby` drops the missing group (`dropna=False` keeps it), and with gaps in a join key,
pandas and dplyr match missing to missing but SQL never joins NULL to NULL.

How to write decks: [`docs/deck-format.md`](../docs/deck-format.md).
