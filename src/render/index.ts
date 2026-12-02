// src/render: deck values to what the page shows. Importing this barrel loads DOMPurify, which
// needs a DOM; what kind a value is, and where its URLs point, is src/format's (values.ts), for
// code without one. The barrel exports what other modules use (simplicity 7).
export { getDeckMedia, localDeckUrl, type DeckMediaRef } from './deckMedia';
export { ErrorBoundary } from './ErrorBoundary';
export { renderMarkdown } from './markdown';
export { speak, type SpeakResult } from './speech';
export { SideValue, type SideValueProps } from './SideValue';
