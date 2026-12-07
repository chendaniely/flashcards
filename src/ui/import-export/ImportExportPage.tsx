import { lazy, Suspense } from 'react';

// The panels pull in the spreadsheet libraries, turndown and (Phase 4) the .apkg code, so they
// load only when this page opens, never on the study path (council Y4).
const Panels = lazy(() => import('./ImportExportPanels'));

export function ImportExportPage() {
  return (
    <div className="page import-export">
      <h1>Import / Export</h1>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <Panels />
      </Suspense>
    </div>
  );
}
