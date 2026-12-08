# fund-literature-index

Custom block. Fund literature index (`/fund-literature.html`): one table row per fund, with links to each of its documents on the fund's PDF viewer page. Rendered from the same fund documents sheet as the pdf-viewer block, so the index and the viewer pages cannot drift apart (no typo tab IDs, no direct PDF links).

## Authoring

Model: `simple` (block `fund-literature-index`, no items). Place it below the page H1.

Block rows (one row per field, in this order, all optional):

| Row | Field | Meaning |
| --- | --- | --- |
| 1 | Documents sheet | Link to the sheet. Empty = `/fund-literature/fund-documents` (fetched as `.json`). |
| 2 | Show fund name filter | `true` adds a labelled text box that filters the funds by name and announces "N of M funds". |

## Documents sheet

`/fund-literature/fund-documents` (AEM spreadsheet, `paths.json` maps it to `/fund-literature/fund-documents.json`), one row per fund + document. Read through `scripts/fund-documents.js` (paging past 1000 rows, multi-sheet shape, one fetch per sheet URL per page, shared with pdf-viewer).

| Column | Used for |
| --- | --- |
| `fundKey` | Groups rows into funds. Fund order = first appearance in the sheet (not alphabetical). |
| `fundName` | Row heading, linked to `pagePath`. Fallback: `fundKey`. |
| `pagePath` | Fund viewer page (EDS path, used as given). Document links: `<pagePath>?tabId=<tabId>`. |
| `tabId` | Viewer tab ID (`sp`, `p`, `sai`, `ar-a`, `ar-i`, `sar-a`, `sar-i`, `ar`, `safs`, `q1-holdings`, `q3-holdings`). |
| `indexLabel` | Optional short link text for the index, e.g. `SAI`, `Q1 Holdings`. Fallback: `label`, then `tabId`. |
| `label` | Viewer tab label (fallback link text). |
| `group` | Column: `Prospectus`, `SAI`, `Shareholder Reports`, `Financial Statements`, `Quarterly Holdings` (always shown, in this order). Any other group gets its own column after them (in document order); an empty group goes to an extra "Other documents" column, shown only when such rows exist. |
| `order` | Sort order of the links within a fund (rows without an order keep sheet order, last). |

Rows without `fundKey`, `pagePath` or `tabId` are skipped; a repeated `tabId` within a fund keeps the first row. A fund's missing documents simply do not appear.

## Rendering

A real `<table>` with a visually hidden caption, `<th scope="col">` headers (Fund Name, Prospectus, Statement of Additional Information (SAI), Shareholder Reports, Financial Statements, Quarterly Holdings) and a `<th scope="row">` fund name per row; each cell lists its links in a `<ul>`. Below 900px each row is shown as a card (fund name bar, then each group label from `data-label` with its links; two columns from 600px, empty groups hidden). From 900px it is the full table with a sticky header row.

The sheet is fetched without blocking `decorate()`. Errors show "Fund documents could not be loaded. Please try again later."; a sheet without usable rows shows "No fund documents are available." (both `role="status"`).

Theme tokens (optional): `--fund-literature-index-head-bg` (default `#918f90`), `--fund-literature-index-head-color` (default `#fff`), `--fund-literature-index-border-color`; links use `--link-color`.

## Supported variations

No variations.

## Universal Editor fields

- Fund Literature Index: Documents sheet (aem-content, default `/fund-literature/fund-documents`), Show fund name filter (boolean, default false).

## Document types and texts

`label`, `indexLabel`, `group` and `order` come from the document types sheet next to the documents sheet (`/fund-literature/document-types.json`, columns `tabId, label, indexLabel, group, order`) when the row's tab ID is listed there; otherwise the row's own values are used (also when the types sheet is missing). Link text: `indexLabel`, else `label`, else `tabId`.

Texts come from placeholders with English defaults: `fund-index-caption`, `fund-index-col-fund`, one `fund-index-col-<slug of group>` per column (`fund-index-col-prospectus`, `fund-index-col-sai`, `fund-index-col-shareholder-reports`, `fund-index-col-financial-statements`, `fund-index-col-quarterly-holdings`, `fund-index-col-other`; other groups fall back to the group name), `fund-index-filter-label`, `fund-index-count` (`{shown}`, `{total}`), `fund-index-no-match`, `fund-index-error`, `fund-index-empty`.
