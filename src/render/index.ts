// src/render: deck values to what the page shows. Importing this barrel loads DOMPurify, which
// needs a DOM: pure code (src/convert) imports src/render/classify directly.
export type { ValueKind } from './classify';
export { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';
export { deckMediaRef, displayUrl, fetchDeckMedia, getDeckMedia, LOCAL_MEDIA_ROOT, localDeckUrl, type DeckMediaRef } from './deckMedia';
export { ErrorBoundary } from './ErrorBoundary';
export { renderMarkdown } from './markdown';
export { loadVoices, pickVoice, speak, whenVoicesReady, type SpeakResult } from './speech';
export { drawSmiles } from './smiles';
export { SideValue, type SideValueProps } from './SideValue';
