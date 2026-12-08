/**
 * Document Tabs block: the red bar of document tabs of a fund literature page.
 *
 * Authored rows (xwalk renders one row per field, in model order):
 *   1 fundKey    – key in the documents sheet (optional, default = page name)
 *   2 sheet      – documents sheet link (optional, default /fund-literature/fund-documents)
 *   3 defaultTab – tab opened first (optional, ?tabId= wins)
 * followed by document-tab items with four cells: label | tabId | document | section.
 *
 * Tabs: authored items win. Without items, the tabs come from the documents
 * sheet rows of the fund, merged with the document types and sorted by order.
 *
 * Modes (block option, "Mode" field):
 *   (default) "Controls PDF viewer": the selected tab's PDF is shown by the
 *     PDF Viewer of the same section (first .pdf-viewer after the tabs, else
 *     any in the section). On load and on every change the block dispatches a
 *     bubbling CustomEvent 'document-tabs:change' with
 *     detail { tabId, label, url, fundName, tabElementId }, and keeps the same
 *     object in block.documentTabsSelection (plus block.dataset.activeTabId),
 *     so a viewer decorated later can read it. No documents: tabId and url null.
 *   "sections": each tab shows the page sections whose first heading (text or
 *     id) matches the item's Section name (case-insensitive, slug-tolerant) and
 *     hides the other targeted sections. Sections not
 *     targeted by any tab are left alone.
 */

import { moveInstrumentation } from '../../scripts/scripts.js';
import {
  documentsForFund, fetchFundData, fetchTexts,
} from '../../scripts/fund-documents.js';

export const CHANGE_EVENT = 'document-tabs:change';

const DEFAULT_TEXTS = {
  'document-tabs-label': 'Fund documents',
};

let instance = 0;

function el(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

/** Text of a cell, or the href of its link. */
function cellValue(cell, preferLink = false) {
  if (!cell) return '';
  const link = cell.querySelector('a');
  if (preferLink && link) return link.getAttribute('href') || '';
  return cell.textContent.trim();
}

/** Safe http(s) URL for a document path, or null. */
export function toDocumentUrl(path) {
  const value = (path || '').trim();
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Last path segment of the page, without .html (the default fund key). */
export function pageName() {
  const segments = window.location.pathname.replace(/\/$/, '').split('/');
  return (segments.pop() || '').replace(/\.html$/, '');
}

/** Lower-case slug for name matching: "New York" = "new-york" = "NEW_YORK". */
const slug = (value) => String(value || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

/**
 * Names a section can be targeted by, in order: data-name / data-section-name
 * (section metadata, if a project renders it), the section's id, its first
 * heading's text and id. xwalk does not render the section "Name" field on
 * published pages, so the first heading is what matches on real content.
 * data-aue-label (the Name field) exists only in Universal Editor and is used
 * there as a last fallback.
 */
function sectionNames(section) {
  const heading = section.querySelector('h1, h2, h3, h4, h5, h6');
  return [
    section.dataset.name,
    section.dataset.sectionName,
    section.id,
    heading?.textContent,
    heading?.id,
    section.dataset.aueLabel,
  ].map(slug).filter(Boolean);
}

const isSectionsMode = (block) => block.classList.contains('sections');

/**
 * The PDF Viewer a Document Tabs block controls: the first .pdf-viewer after
 * the tabs in the same section, else any .pdf-viewer in the section.
 * @param {Element} tabsBlock
 * @returns {Element|null}
 */
export function findPairedViewer(tabsBlock) {
  // tabs built by a viewer (legacy fallback) belong to that viewer
  const owner = tabsBlock.parentElement?.closest('.pdf-viewer');
  if (owner) return owner;
  const section = tabsBlock.closest('.section') || tabsBlock.parentElement;
  if (!section) return null;
  const viewers = [...section.querySelectorAll('.pdf-viewer')]
    .filter((viewer) => !viewer.contains(tabsBlock));
  const after = viewers.find((viewer) => (
    // eslint-disable-next-line no-bitwise
    tabsBlock.compareDocumentPosition(viewer) & Node.DOCUMENT_POSITION_FOLLOWING));
  return after || viewers[0] || null;
}

/**
 * The Document Tabs block (viewer mode) that controls a PDF Viewer, or null.
 * @param {Element} viewerBlock
 * @returns {Element|null}
 */
export function findPairedTabs(viewerBlock) {
  const section = viewerBlock.closest('.section') || viewerBlock.parentElement;
  if (!section) return null;
  return [...section.querySelectorAll('.document-tabs')]
    .find((tabs) => !isSectionsMode(tabs) && findPairedViewer(tabs) === viewerBlock) || null;
}

/** Element id, assigned when missing. */
function ensureId(node, fallback) {
  if (!node.id) node.id = fallback;
  return node.id;
}

/** Drops tabs without an ID or target, de-duplicates IDs (first wins). */
function cleanTabs(tabs, sectionsMode) {
  const seen = new Set();
  return tabs.filter((tab) => {
    const id = (tab.id || '').toLowerCase();
    const hasTarget = sectionsMode ? tab.section : tab.path;
    if (!id || !hasTarget || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Reads the authored config rows and document-tab items of a block. */
function readAuthored(block) {
  const configCells = [];
  const items = [];
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    const isItem = row.dataset.aueModel === 'document-tab' || cells.length > 1;
    if (isItem) items.push({ row, cells });
    else configCells.push(cells[0]);
  });
  const tabs = items.map(({ row, cells }, index) => ({
    label: cellValue(cells[0]),
    id: cellValue(cells[1]) || `tab-${index + 1}`,
    path: cellValue(cells[2], true),
    section: cellValue(cells[3]),
    row,
  })).filter((tab) => tab.label || tab.path || tab.section);
  return {
    fundKey: cellValue(configCells[0]),
    sheet: cellValue(configCells[1], true),
    defaultTab: cellValue(configCells[2]),
    tabs,
  };
}

/**
 * Builds the tab bar in a block element and wires it up. Used by decorate()
 * and by the PDF Viewer's legacy fallback (block created in code).
 * @param {Element} block element with the class document-tabs (content is replaced)
 * @param {Object} config
 * @param {Object[]} [config.tabs] authored tabs { id, label, path, section, row }
 * @param {string} [config.fundKey] fund key (default page name)
 * @param {string} [config.sheet] documents sheet (default /fund-literature/fund-documents)
 * @param {string} [config.defaultTab] tab ID opened first
 * @returns {Promise<{ fundName: string, tabs: Object[] }>} resolves when the
 *   tabs are rendered (sheet loaded); fundName from the sheet, if any
 */
export async function buildDocumentTabs(block, config = {}) {
  instance += 1;
  const uid = `document-tabs-${instance}`;
  const sectionsMode = isSectionsMode(block);
  const fundKey = config.fundKey || pageName();
  const authored = config.tabs || [];

  const tablist = el('div', 'document-tabs-list', { role: 'tablist' });
  tablist.hidden = true;
  block.replaceChildren(tablist);
  block.dataset.mode = sectionsMode ? 'sections' : 'viewer';

  let tabs = [];
  let buttons = [];
  let active = null;
  let fundName = '';
  let panelId = '';

  const setSelection = (tab, button) => {
    const detail = {
      tabId: tab ? tab.id : null,
      label: tab ? tab.label : null,
      url: tab ? toDocumentUrl(tab.path) : null,
      fundName,
      tabElementId: button ? button.id : null,
    };
    block.documentTabsSelection = detail;
    if (tab) block.dataset.activeTabId = tab.id;
    else delete block.dataset.activeTabId;
    block.dispatchEvent(new CustomEvent(CHANGE_EVENT, { bubbles: true, detail }));
  };

  // sections mode: sections per tab (matched by section name)
  const sectionsFor = (tab) => {
    const name = slug(tab.section);
    if (!name) return [];
    return [...document.querySelectorAll('main .section')]
      .filter((section) => !section.contains(block) && sectionNames(section).includes(name));
  };

  const showSections = (tab) => {
    tabs.forEach((other) => {
      other.sections.forEach((section) => {
        const shown = other === tab;
        section.hidden = !shown;
        section.setAttribute('aria-hidden', String(!shown));
      });
    });
    // a section targeted by two tabs: the selected tab wins
    tab.sections.forEach((section) => {
      section.hidden = false;
      section.setAttribute('aria-hidden', 'false');
      section.setAttribute('aria-labelledby', tab.buttonId);
    });
  };

  // keep the selected tab visible in the scrollable mobile tab bar
  const revealSelectedTab = () => {
    const button = buttons.find((b) => b.getAttribute('aria-selected') === 'true');
    if (!button || !tablist.clientWidth) return;
    const bar = tablist.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    if (box.left < bar.left || box.right > bar.right) {
      tablist.scrollLeft += box.left - bar.left - (bar.width - box.width) / 2;
    }
  };
  // the section is hidden while it loads: reveal again once the bar has a size
  new ResizeObserver(revealSelectedTab).observe(tablist);

  const select = (tab, { focus = false, updateUrl = false } = {}) => {
    if (!tab) return;
    active = tab;
    let selectedButton = null;
    buttons.forEach((button) => {
      const selected = button.dataset.tabId === tab.id;
      button.setAttribute('aria-selected', selected);
      button.tabIndex = selected ? 0 : -1;
      if (selected) {
        selectedButton = button;
        if (focus) button.focus();
      }
    });
    revealSelectedTab();
    if (updateUrl) {
      const pageUrl = new URL(window.location.href);
      pageUrl.searchParams.set('tabId', tab.id);
      window.history.replaceState(window.history.state, '', pageUrl);
    }
    if (sectionsMode) showSections(tab);
    else setSelection(tab, selectedButton);
  };

  const findTab = (id) => {
    if (!id) return null;
    return tabs.find((tab) => tab.id === id)
      || tabs.find((tab) => tab.id.toLowerCase() === id.toLowerCase())
      || null;
  };

  const renderTabs = (list) => {
    tabs = cleanTabs(list, sectionsMode);
    if (!tabs.length) {
      tablist.hidden = true;
      block.dataset.empty = 'true';
      if (!sectionsMode) setSelection(null, null);
      return;
    }
    delete block.dataset.empty;
    tablist.hidden = false;
    buttons = tabs.map((tab) => {
      const button = el('button', 'document-tabs-tab', {
        type: 'button',
        role: 'tab',
        id: `${uid}-tab-${slug(tab.id) || 'tab'}`,
        'aria-selected': 'false',
        tabindex: '-1',
      });
      tab.buttonId = button.id;
      tab.sections = [];
      if (sectionsMode) {
        tab.sections = sectionsFor(tab);
        const ids = tab.sections.map((section, i) => {
          section.setAttribute('role', 'tabpanel');
          if (!section.hasAttribute('aria-labelledby')) section.setAttribute('aria-labelledby', button.id);
          return ensureId(section, `${uid}-panel-${slug(tab.id)}${i ? `-${i + 1}` : ''}`);
        });
        if (ids.length) button.setAttribute('aria-controls', ids.join(' '));
      } else if (panelId) {
        button.setAttribute('aria-controls', panelId);
      }
      button.dataset.tabId = tab.id;
      if (tab.path) button.dataset.pdfPath = tab.path;
      if (tab.section) button.dataset.section = tab.section;
      button.textContent = tab.label || tab.id;
      if (tab.row) moveInstrumentation(tab.row, button);
      button.addEventListener('click', () => {
        if (active !== tab) select(tab, { updateUrl: true });
      });
      return button;
    });
    tablist.replaceChildren(...buttons);
    const requested = new URLSearchParams(window.location.search).get('tabId');
    select(findTab(requested) || findTab(config.defaultTab) || tabs[0]);
  };

  // keyboard: arrows/Home/End move focus (roving tabindex), Enter/Space activate
  tablist.addEventListener('keydown', (event) => {
    const index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    const keys = {
      ArrowRight: (index + 1) % buttons.length,
      ArrowLeft: (index - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    buttons.forEach((button, i) => { button.tabIndex = i === keys[event.key] ? 0 : -1; });
    buttons[keys[event.key]].focus();
  });

  // Tab out of the tab bar: the selected tab is the next entry point again
  tablist.addEventListener('focusout', (event) => {
    if (tablist.contains(event.relatedTarget)) return;
    buttons.forEach((button) => {
      button.tabIndex = button.getAttribute('aria-selected') === 'true' ? 0 : -1;
    });
  });

  // viewer mode: the tabs control the paired viewer's panel (id shared by both blocks)
  if (!sectionsMode) {
    const viewer = config.viewer || findPairedViewer(block);
    if (viewer) panelId = `${ensureId(viewer, `${uid}-viewer`)}-panel`;
  }

  const texts = fetchTexts(DEFAULT_TEXTS).then((t) => {
    tablist.setAttribute('aria-label', t['document-tabs-label']);
  });
  tablist.setAttribute('aria-label', DEFAULT_TEXTS['document-tabs-label']);

  if (authored.length) {
    renderTabs(authored);
    await texts;
    return { fundName, tabs };
  }
  if (sectionsMode) {
    // sections mode needs authored items (the sheet has no section names)
    renderTabs([]);
    return { fundName, tabs };
  }
  block.setAttribute('aria-busy', 'true');
  try {
    const { rows, types } = await fetchFundData(config.sheet);
    const docs = documentsForFund(rows, fundKey, window.location.pathname, types);
    fundName = docs.find((doc) => doc.fundName)?.fundName || '';
    renderTabs(docs.map((doc) => ({ id: doc.tabId, label: doc.label, path: doc.pdfPath })));
  } catch {
    renderTabs([]);
  } finally {
    block.removeAttribute('aria-busy');
  }
  return { fundName, tabs };
}

/**
 * loads and decorates the block
 * @param {Element} block The block element
 */
export default async function decorate(block) {
  const authored = readAuthored(block);
  // not awaited: the sheet must not block the section (LCP is the heading)
  buildDocumentTabs(block, authored);
}
