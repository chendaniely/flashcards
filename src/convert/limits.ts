// What a file picked for Import may cost, checked before any card is built (the Phase 3 start
// council's reliability 1 to 3 and security F7): a phone's tab must survive a huge or hostile file.
// docs/deck-format.md names each, under "Importing a file".

/** The largest file Import reads at all. */
export const MAX_IMPORT_BYTES = 10_000_000;
/** The most a workbook's parts may unzip to, in all, as the zip declares them. */
export const MAX_XLSX_BYTES = 50_000_000;
/** The most rows a sheet may use (its last value's row), and the most lines a text file may hold. */
export const MAX_IMPORT_ROWS = 50_000;
/** The most columns a sheet may use (A to BL), and the most sides a deck from a file may have. */
export const MAX_IMPORT_COLUMNS = 64;
/**
 * The most characters of text a workbook's cells may hold in all, each cell counted, however many
 * share one string: what a text file of MAX_IMPORT_BYTES could hold (the end council's reliability 1).
 */
export const MAX_IMPORT_CHARACTERS = 10_000_000;
/**
 * The most characters a deck's name or a side's name may have: every card keeps its side names, and
 * an Anki file's deck name is copied into each of its decks (wave 4b's reviews, S-I2 and P-I2).
 * The recipe decks' longest is 25.
 */
export const MAX_NAME_CHARS = 200;
