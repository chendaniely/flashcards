import { ExportPanel } from './ExportPanel';
import { ImportPanel } from './ImportPanel';

/** The page's body, loaded lazily by ImportExportPage. */
export default function ImportExportPanels() {
  return (
    <>
      <section aria-labelledby="import-heading">
        <h3 id="import-heading">Import</h3>
        <ImportPanel />
      </section>
      <section aria-labelledby="export-heading">
        <h3 id="export-heading">Export</h3>
        <ExportPanel />
      </section>
    </>
  );
}
