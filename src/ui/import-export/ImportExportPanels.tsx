import { ImportPanel } from './ImportPanel';

/** The page's body, loaded lazily by ImportExportPage. Task 8 adds the export section. */
export default function ImportExportPanels() {
  return (
    <section aria-labelledby="import-heading">
      <h3 id="import-heading">Import</h3>
      <ImportPanel />
    </section>
  );
}
