// src/store: what the device keeps, in IndexedDB (idb).
export type { LoadedDeck } from './types';
export type { PracticeChoices, SavedRepo, Settings } from './settings';
export { DB_NAME, DB_VERSION, onDbTrouble, openDb, resetDb, SupersededError, type DbTrouble, type LogStale } from './db';
export { getDeck, listDeckIds, listDecks, putDeck, putImport, removeDeck, type ImportedMedia } from './decks';
export { forgetMedia, getMedia, MEDIA_TYPES, MediaTypeError, pruneMedia, putMedia, sniffMediaType, type MediaType } from './media';
// Media keys are built with every other id, in src/github/ref.ts; the store's callers take them from here.
export { localMediaKey, mediaKey } from '../github';
export { forgetSkipped, getSkipped, saveSkipped, type SkippedMemos } from './skipped';
export { askPersistentStorage } from './persist';
export { clearRemoval, DEFAULT_SETTINGS, getPracticeChoices, getSettings, listRemovals, listRepos, markRemoval, savePracticeChoices, saveRepos, saveSettings } from './settings';
export { addUnsaved, addUnsavedEvents, confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLog, setMine, type CachedLog } from './reviews';
export type { ReviewChoices, StudyMode } from './settings';
export { getReviewChoices, getStudyMode, saveReviewChoices, saveStudyMode } from './settings';
