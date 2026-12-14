// src/convert: decks in and out of other formats (Phase 3: spreadsheets and Anki text; Phase 4:
// .apkg). No network and no storage: it touches the DOM only through turndown's inert document and
// DOMParser, and the .xlsx writer's zip may start fflate's workers (Task 9). The barrel exports what
// other modules use.
export { ANKI_ID_SIDE, chooseAnkiKey, type AnkiKeyChoice } from './anki-key';
export { isAnkiText, readAnkiText, writeAnkiText } from './anki-text';
export { convertDeck, type ConvertOptions, type ConvertResult } from './convert';
export { BOM, writeCsv } from './csv';
export { exportTarget, htmlToMarkdown, LANGUAGE_TAG, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
export { decodeUtf8, IMPORT_EXTENSIONS, readImport } from './import';
export { MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, MAX_XLSX_BYTES } from './limits';
export { distinctPaths, fileBase, suggestedPath } from './paths';
export type { ImportedDeck, ImportResult } from './types';
export { readXlsx, SETTINGS_SHEET, writeXlsx } from './xlsx';
