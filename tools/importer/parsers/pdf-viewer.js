/* eslint-disable */
/* global WebImporter */

/**
 * Parser for the Jackson fund literature viewer (.pdf-fund-navigation: logo bar
 * with the fund name, document tab bar, PDF.js viewer).
 *
 * Output (fund page structure):
 *   section 1 (style "title-bar"): H1 with the fund name, editable by authors
 *   section 2: empty Document Tabs block + empty PDF Viewer block
 *
 * Both blocks are imported empty on purpose: the tabs come from the shared
 * fund-documents sheet (fund key = page name) merged with the document-types
 * sheet, and the PDF Viewer shows the document selected in the tabs. No tab
 * label or PDF path is copied into the page.
 *
 * Block models: document-tabs (fundKey, sheet, defaultTab; Mode is a class) ->
 * three rows; pdf-viewer (document) -> one row. Empty cells get no field hint.
 */
export default function parse(element, { document }) {
  const fundName = (element.querySelector('.pdf-fund-name')?.textContent || '')
    .trim().replace(/\s+/g, ' ')
    || document.title.replace(/\s*\|\s*Jackson\s*$/i, '').trim();

  const titleBar = WebImporter.Blocks.createBlock(document, {
    name: 'Section Metadata',
    cells: { style: 'title-bar' },
  });
  const heading = document.createElement('h1');
  heading.textContent = fundName;

  const tabs = WebImporter.Blocks.createBlock(document, {
    name: 'document-tabs',
    cells: [[''], [''], ['']],
  });
  const viewer = WebImporter.Blocks.createBlock(document, {
    name: 'pdf-viewer',
    cells: [['']],
  });

  element.replaceWith(heading, titleBar, document.createElement('hr'), tabs, viewer);
}
