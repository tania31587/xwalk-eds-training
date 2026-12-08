# pdf-viewer

Custom block. PDF.js viewer with a toolbar for one PDF at a time: the PDF of the tab selected in the Document Tabs block of the same section, or the block's own Document path.

## Authoring

Model: `simple` (block `pdf-viewer`, no items).

| Row | Field | Meaning |
| --- | --- | --- |
| 1 | Document path (PDF) | Optional. Only for a viewer without Document Tabs, e.g. `/pdf/jnlst/jnlst-prospectus.pdf`. |

Where the document comes from, in this order:

1. A Document Tabs block (mode "Controls PDF viewer") in the same section that pairs with this viewer (the first viewer after the tabs, else any viewer in the section). The viewer reads the tabs' current selection (`tabsBlock.documentTabsSelection`) and listens to `document-tabs:change`, so both decoration orders work. The panel gets `role="tabpanel"` and `aria-labelledby` = the selected tab.
2. The Document path field (standalone).
3. Neither (TEMPORARY legacy fallback, remove after fund pages are migrated): fund pages authored before the Document Tabs block have one empty PDF Viewer and no Document Tabs in the section. The viewer then builds the dark title bar with the fund name as H1 (fund name from the sheet, else the page title without " | Jackson") and a Document Tabs instance for the page's fund (fund key = page name, default sheet), using `buildDocumentTabs` from the document-tabs block. Detection does not depend on the row count (old nodes may render with 1 or 4 rows).

## Supported variations

No variations.

## Universal Editor fields

- PDF Viewer: Document path (PDF) (text).

The former PDF Viewer Tab items (`pdf-viewer-item`) are replaced by Document Tab items of the Document Tabs block.

## Texts

From placeholders, with English defaults: `pdf-viewer-download`, `pdf-viewer-open-new-tab`, `pdf-viewer-error`, `pdf-viewer-download-document` (`{document}`), `pdf-viewer-no-documents`, `pdf-viewer-previous-page`, `pdf-viewer-next-page`, `pdf-viewer-page-number`, `pdf-viewer-page-of` (`{total}`), `pdf-viewer-zoom-out`, `pdf-viewer-zoom-in`, `pdf-viewer-fit-width`, and the screen reader texts `pdf-viewer-toolbar-label`, `pdf-viewer-document-label`, `pdf-viewer-loading` (`{document}`), `pdf-viewer-pages` (`{document}`, `{total}`).

## Viewer

PDF.js 6.5.438 is vendored in `lib/` (Apache-2.0, see `lib/LICENSE`) and loaded only when the block is on the page, without blocking `decorate()`. Pages render on demand (PDFViewer), byte ranges are fetched only as needed, the text layer is on. The previous document is destroyed when the document changes. On a load error the panel shows the `pdf-viewer-error` text with a direct download link.

To update PDF.js: `npm pack pdfjs-dist@<version>` in a scratch folder, then copy `build/pdf.min.mjs`, `build/pdf.worker.min.mjs`, `web/pdf_viewer.mjs`, `web/pdf_viewer.css` and the images that CSS references into `lib/` (same folder layout). The API and viewer versions must match.
