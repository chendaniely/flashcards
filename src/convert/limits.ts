// What a file picked for Import may cost, checked before any of it is parsed (the Phase 3 start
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
