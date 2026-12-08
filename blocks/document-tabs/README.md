# document-tabs

Custom block. Red bar of document tabs. By default it selects the PDF shown by the PDF Viewer in the same section; in the "Shows sections" mode it shows one named page section per tab.

## Authoring

Model: `container` (block `document-tabs` with `document-tab` children).

Block rows (one row per field, in this order, all optional):

| Row | Field | Meaning |
| --- | --- | --- |
| 1 | Fund key | `fundKey` column in the documents sheet. Empty = page name, e.g. `jnl-mellon-consumer-staples-sector-fund`. |
| 2 | Documents sheet | Link to the sheet. Empty = `/fund-literature/fund-documents` (fetched as `.json`). |
| 3 | Default tab ID | Tab opened first. `?tabId=` in the URL wins; an unknown ID opens the default tab, else the first tab. |

Item rows (Document Tab, four cells): `Tab label | Tab ID | Document path (PDF) | Section name`.

Precedence: if at least one Document Tab is authored, only the items are used and the sheet is not fetched (labels as authored). Otherwise the tabs are the sheet rows whose `fundKey` matches (fallback: `pagePath` equals the page path), merged with the document types sheet and sorted by `order`. Rows without a tab ID or PDF path are skipped, duplicate tab IDs keep the first row.

Document types: `document-types` sheet in the same folder as the documents sheet (`/fund-literature/document-types.json`), columns `tabId, label, indexLabel, group, order`. For a known tab ID, label, indexLabel, group and order come from the types sheet (the row's values are ignored); unknown tab IDs or a missing types sheet keep the row's values.

Standard tab IDs (external contract, keep exactly): `sp`, `p`, `sai`, `ar-a`, `ar-i`, `sar-a`, `sar-i`, `ar`, `safs`, `q1-holdings`, `q3-holdings`.

## Supported variations

| Option (Mode) | Class | Behaviour |
| --- | --- | --- |
| Controls PDF viewer (default) | – | Pairs with the first PDF Viewer after the tabs in the same section, else any PDF Viewer in the section. On load and on every change it dispatches the bubbling `document-tabs:change` event (`detail { tabId, label, url, fundName, tabElementId }`) and keeps the same object in `block.documentTabsSelection` (and `block.dataset.activeTabId`) so a viewer decorated later can read it. No documents: `tabId` and `url` are `null`. Tabs have `aria-controls` = the viewer panel. |
| Shows sections | `sections` | Each tab shows the page sections whose first heading (`h1`–`h6`) text or id matches its Section name, case-insensitive and slug-tolerant (`New York` matches `<h2 id="new-york">New York</h2>`), and hides the other sections targeted by its tabs (`hidden` + `aria-hidden`). `data-name` / `data-section-name` and the section id are checked first; xwalk does not render the section Name field on published pages, so the heading is what matches on real content (`data-aue-label`, the Name in Universal Editor, is only an editor fallback). Targeted sections get `role="tabpanel"` and `aria-labelledby`; sections not matched by any tab are left alone. Needs authored items. |

## Universal Editor fields

- Document Tabs: Fund key (text), Documents sheet (aem-content), Default tab ID (text), Mode (select: Controls PDF viewer / Shows sections).
- Document Tab: Tab label (text), Tab ID (text), Document path (PDF) (text), Section name (text).

## Behaviour and accessibility

`role="tablist"` (label from placeholder `document-tabs-label`, default "Fund documents"), `role="tab"` buttons with `aria-selected` and a roving tabindex: Arrow Left/Right, Home and End move focus, Enter/Space activates. Activating a tab updates `?tabId=` with `history.replaceState`. On mobile the bar is one horizontally scrollable row and the selected tab is scrolled into view.

Colours: `--document-tabs-bg`, `--document-tabs-active-bg`, `--document-tabs-color` theme tokens, falling back to the legacy `--pdf-viewer-tab-*` tokens and the jackson.com colours.

`buildDocumentTabs(element, config)` is exported for the PDF Viewer's temporary legacy fallback (old fund pages without a Document Tabs block).
