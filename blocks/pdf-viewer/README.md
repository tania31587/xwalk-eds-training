# pdf-viewer

Custom block. Fund literature viewer: a title bar with the fund name (page H1), a bar of document tabs and an embedded PDF.js viewer for the selected document.

## Authoring

Model: `container` (block `pdf-viewer` with `pdf-viewer-item` children).

Block rows (one row per field, in this order, all optional):

| Row | Field | Meaning |
| --- | --- | --- |
| 1 | Fund name | Page heading. Empty = `fundName` from the sheet, then the page title without " \| Jackson". |
| 2 | Fund key | `fundKey` column in the sheet. Empty = page name, e.g. `jnl-mellon-consumer-staples-sector-fund`. |
| 3 | Documents sheet | Link to the sheet. Empty = `/fund-literature/fund-documents` (fetched as `.json`). |
| 4 | Default tab ID | Tab opened first. `?tabId=` in the URL wins; an unknown ID opens the first tab. |

Item rows (PDF Viewer Tab, three cells): `Tab label | Tab ID | Document path (PDF)`.

Precedence: if at least one tab item is authored, only the items are used and the sheet is not fetched. Otherwise the tabs are the sheet rows whose `fundKey` matches (fallback: `pagePath` equals the page path), sorted by `order`. Rows without a tab ID or PDF path are skipped, duplicate tab IDs keep the first row.

Standard tab IDs (external contract, keep exactly): `sp`, `p`, `sai`, `ar-a`, `ar-i`, `sar-a`, `sar-i`, `ar`, `safs`, `q1-holdings`, `q3-holdings`.

## Documents sheet

`/fund-literature/fund-documents` (AEM spreadsheet, `paths.json` maps it to `/fund-literature/fund-documents.json`). Columns: `fundKey, fundName, pagePath, tabId, label, indexLabel, group, order, pdfPath, shared` (`indexLabel` and `group` are used only by the fund-literature-index block). Fetching, paging (`?offset=&limit=1000` until `total`), the multi-sheet shape (`default` sheet, else the first one) and the per-URL cache live in the shared module `scripts/fund-documents.js`.

## Supported variations

No variations.

## Universal Editor fields

- PDF Viewer: Fund name (text), Fund key (text), Documents sheet (aem-content), Default tab ID (text).
- PDF Viewer Tab: Tab label (text), Tab ID (text), Document path (PDF) (text).

## Viewer

PDF.js 6.5.438 is vendored in `lib/` (Apache-2.0, see `lib/LICENSE`) and loaded only when the block is on the page, without blocking `decorate()`. Pages render on demand (PDFViewer), byte ranges are fetched only as needed, the text layer is on. The previous document is destroyed when the tab changes. On a load error the panel shows "This PDF could not be loaded. Please try again later." with a direct download link.

To update PDF.js: `npm pack pdfjs-dist@<version>` in a scratch folder, then copy `build/pdf.min.mjs`, `build/pdf.worker.min.mjs`, `web/pdf_viewer.mjs`, `web/pdf_viewer.css` and the images that CSS references into `lib/` (same folder layout). The API and viewer versions must match.
