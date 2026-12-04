// src/github: the only network code. Phase 1 reads public repos; Phase 2 names ids, keys and paths
// (ref.ts); Phase 7 adds the token and commits.
export type { RepoFile, RepoRef } from './types';
export { FileTooLargeError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
export { API_ORIGIN, request, REQUEST_TIMEOUT_MS, requestJson } from './client';
export { APP_REPO, defaultBranch, forkOf, listFiles, listTree, MAX_FILE_BYTES, readBytes, readText } from './repo';
export { rawUrl, repoPathFromRawUrl } from './raw';
export { decodePath, deckId, deckPathOf, encodePath, entryKey, isRepoMedia, localDeckId, localMediaKey, mediaKey, mediaPrefixes, repoApiPath, repoKey, repoName, repoPrefix, safeBranch, safeSegments, sameRepo } from './ref';
export { inRepo } from './ref';
export { deckKey, deckRepoOf, fileKey, isDeckId, isLocalName, MAX_LOCAL_NAME } from './ref';
