/**
 * PDF Viewer block (fund literature viewer)
 *
 * Authored rows (xwalk renders one row per field, in model order):
 *   1 fundName   – page heading in the title bar (optional)
 *   2 fundKey    – key in the documents sheet (optional, default = page name)
 *   3 sheet      – documents sheet link (optional, default /fund-literature/fund-documents)
 *   4 defaultTab – tab opened first (optional, ?tabId= wins)
 * followed by pdf-viewer-item rows with three cells: label | tabId | document.
 *
 * Tabs: authored items win. Without items, the tabs come from the sheet rows
 * whose fundKey matches, sorted by "order".
 *
 * PDF.js (vendored in ./lib) is loaded without blocking decorate(): the title
 * and tab bar are built first, the viewer renders when the library arrives.
 */

import { loadCSS } from '../../scripts/aem.js';
import { moveInstrumentation } from '../../scripts/scripts.js';
import { documentsForFund, fetchFundDocuments } from '../../scripts/fund-documents.js';

const ERROR_TEXT = 'This PDF could not be loaded. Please try again later.';
const NO_TABS_TEXT = 'No documents are available for this fund.';
const AUTO_SCALES = ['page-width', 'page-fit', 'auto'];

let instance = 0;
let pdfjsPromise;

/** Loads PDF.js, its viewer components and CSS once per page. */
function loadPdfJs() {
  if (!pdfjsPromise) {
    const base = `${window.hlx?.codeBasePath || ''}/blocks/pdf-viewer/lib`;
    pdfjsPromise = (async () => {
      const [pdfjsLib] = await Promise.all([
        import(`${base}/build/pdf.min.mjs`),
        loadCSS(`${base}/web/pdf_viewer.css`),
      ]);
      // pdf_viewer.mjs reads the API from globalThis.pdfjsLib (window)
      window.pdfjsLib = window.pdfjsLib || pdfjsLib;
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${base}/build/pdf.worker.min.mjs`;
      const viewerLib = await import(`${base}/web/pdf_viewer.mjs`);
      // one worker per page, shared by all documents and blocks
      const worker = new pdfjsLib.PDFWorker();
      return { pdfjsLib, viewerLib, worker };
    })();
    pdfjsPromise.catch(() => { pdfjsPromise = null; });
  }
  return pdfjsPromise;
}

/** Text of a cell, or the href of its link. */
function cellValue(cell, preferLink = false) {
  if (!cell) return '';
  const link = cell.querySelector('a');
  if (preferLink && link) return link.getAttribute('href') || '';
  return cell.textContent.trim();
}

/** Safe http(s) URL for a document path, or null. */
function toDocumentUrl(path) {
  const value = (path || '').trim();
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function pageName() {
  const segments = window.location.pathname.replace(/\/$/, '').split('/');
  return (segments.pop() || '').replace(/\.html$/, '');
}

function pageTitle() {
  return document.title.replace(/\s*\|\s*Jackson\s*$/i, '').trim();
}

/** Tabs for a fund from sheet rows: match fundKey (or pagePath), sort by order. */
function tabsFromSheet(rows, fundKey) {
  return documentsForFund(rows, fundKey, window.location.pathname).map((doc) => ({
    id: doc.tabId,
    label: doc.label,
    path: doc.pdfPath,
    fundName: doc.fundName,
  }));
}

/** Drops tabs without an ID or document, de-duplicates IDs (first wins). */
function cleanTabs(tabs) {
  const seen = new Set();
  return tabs.filter((tab) => {
    if (!tab.id || !tab.path || seen.has(tab.id)) return false;
    seen.add(tab.id);
    return true;
  });
}

function el(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

function toolbarButton(className, label, symbol) {
  const button = el('button', `pdf-viewer-tool ${className}`, { type: 'button', 'aria-label': label, title: label });
  button.innerHTML = `<span aria-hidden="true">${symbol}</span>`;
  button.disabled = true;
  return button;
}

/**
 * loads and decorates the block
 * @param {Element} block The block element
 */
export default function decorate(block) {
  instance += 1;
  const uid = `pdf-viewer-${instance}`;

  // 1. read authored config and items
  const configCells = [];
  const items = [];
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    const isItem = row.dataset.aueModel === 'pdf-viewer-item' || cells.length > 1;
    if (isItem) items.push({ row, cells });
    else configCells.push(cells[0]);
  });
  const fundName = cellValue(configCells[0]);
  const fundKey = cellValue(configCells[1]) || pageName();
  const sheet = cellValue(configCells[2], true);
  const defaultTab = cellValue(configCells[3]);

  const authoredTabs = items.map(({ row, cells }, index) => ({
    label: cellValue(cells[0]),
    id: cellValue(cells[1]) || `tab-${index + 1}`,
    path: cellValue(cells[2], true),
    row,
  })).filter((tab) => tab.label || tab.path);

  // 2. build the title bar, tab bar and panel
  const titleBar = el('div', 'pdf-viewer-title');
  const heading = el('h1', 'pdf-viewer-fund-name');
  heading.textContent = fundName || pageTitle();
  titleBar.append(heading);

  const tablist = el('div', 'pdf-viewer-tabs', { role: 'tablist', 'aria-label': 'Fund documents' });

  const panel = el('div', 'pdf-viewer-panel', { role: 'tabpanel', id: `${uid}-panel`, tabindex: '-1' });

  const toolbar = el('div', 'pdf-viewer-toolbar', { role: 'toolbar', 'aria-label': 'Document tools', 'aria-controls': `${uid}-scroller` });
  const prev = toolbarButton('pdf-viewer-prev', 'Previous page', '&#8249;');
  const next = toolbarButton('pdf-viewer-next', 'Next page', '&#8250;');
  const pageLabel = el('label', 'pdf-viewer-page');
  const pageInput = el('input', 'pdf-viewer-page-input', {
    type: 'number', min: '1', inputmode: 'numeric', 'aria-label': 'Page number',
  });
  pageInput.value = '1';
  pageInput.disabled = true;
  const pageCount = el('span', 'pdf-viewer-page-count');
  pageCount.textContent = 'of –';
  pageLabel.append(pageInput, pageCount);
  const zoomOut = toolbarButton('pdf-viewer-zoom-out', 'Zoom out', '&minus;');
  const zoomIn = toolbarButton('pdf-viewer-zoom-in', 'Zoom in', '+');
  const fitWidth = toolbarButton('pdf-viewer-fit', 'Fit to width', '&#8596;');
  const zoomValue = el('span', 'pdf-viewer-zoom-value', { 'aria-hidden': 'true' });
  const download = el('a', 'pdf-viewer-link pdf-viewer-download', { download: '' });
  download.textContent = 'Download';
  const openTab = el('a', 'pdf-viewer-link pdf-viewer-open', { target: '_blank', rel: 'noopener' });
  openTab.textContent = 'Open in new tab';
  const pageGroup = el('div', 'pdf-viewer-tool-group');
  pageGroup.append(prev, pageLabel, next);
  const zoomGroup = el('div', 'pdf-viewer-tool-group');
  zoomGroup.append(zoomOut, zoomValue, zoomIn, fitWidth);
  const linkGroup = el('div', 'pdf-viewer-tool-group pdf-viewer-links');
  linkGroup.append(download, openTab);
  toolbar.append(pageGroup, zoomGroup, linkGroup);

  const error = el('div', 'pdf-viewer-error', { role: 'alert' });
  error.hidden = true;
  const status = el('p', 'pdf-viewer-status', { 'aria-live': 'polite' });

  const stage = el('div', 'pdf-viewer-stage');
  const scroller = el('div', 'pdf-viewer-scroller', { id: `${uid}-scroller`, tabindex: '0', 'aria-label': 'Document' });
  const pages = el('div', 'pdfViewer');
  scroller.append(pages);
  stage.append(scroller);

  panel.append(toolbar, error, status, stage);
  block.replaceChildren(titleBar, tablist, panel);

  // 3. viewer state
  let tabs = [];
  let buttons = [];
  let active = null;
  let viewer = null; // { pdfjsLib, pdfViewer, linkService }
  let loadingTask = null;
  let loadToken = 0;

  const setToolsEnabled = (enabled) => {
    [prev, next, zoomOut, zoomIn, fitWidth].forEach((button) => { button.disabled = !enabled; });
    pageInput.disabled = !enabled;
  };

  const updatePageState = () => {
    if (!viewer?.pdfViewer.pdfDocument) return;
    const { currentPageNumber, pagesCount } = viewer.pdfViewer;
    pageInput.value = currentPageNumber;
    pageInput.max = pagesCount;
    pageCount.textContent = `of ${pagesCount}`;
    prev.disabled = currentPageNumber <= 1;
    next.disabled = currentPageNumber >= pagesCount;
  };

  const showError = (message, tab) => {
    error.replaceChildren();
    const text = el('p');
    text.textContent = message;
    error.append(text);
    const url = tab && toDocumentUrl(tab.path);
    if (url) {
      const link = el('a', 'pdf-viewer-error-link', { href: url, download: '' });
      link.textContent = `Download ${tab.label || 'the PDF'}`;
      const p = el('p');
      p.append(link);
      error.append(p);
    }
    error.hidden = false;
    stage.hidden = true;
    status.textContent = '';
    panel.removeAttribute('aria-busy');
    setToolsEnabled(false);
  };

  const ensureViewer = ({ pdfjsLib, viewerLib, worker }) => {
    if (viewer) return viewer;
    const {
      EventBus, LinkTarget, PDFLinkService, PDFViewer,
    } = viewerLib;
    const eventBus = new EventBus();
    const linkService = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK });
    const pdfViewer = new PDFViewer({
      container: scroller,
      viewer: pages,
      eventBus,
      linkService,
      textLayerMode: 1,
      annotationMode: pdfjsLib.AnnotationMode.ENABLE,
    });
    linkService.setViewer(pdfViewer);
    eventBus.on('pagesinit', () => {
      pdfViewer.currentScaleValue = 'page-width';
    });
    eventBus.on('pagesloaded', ({ pagesCount }) => {
      updatePageState();
      if (active) status.textContent = `${active.label}: ${pagesCount} pages`;
    });
    eventBus.on('pagechanging', updatePageState);
    eventBus.on('scalechanging', ({ scale }) => {
      zoomValue.textContent = `${Math.round(scale * 100)}%`;
    });
    let resizeTimer;
    new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const scaleValue = pdfViewer.currentScaleValue;
        if (pdfViewer.pdfDocument && AUTO_SCALES.includes(scaleValue)) {
          pdfViewer.currentScaleValue = scaleValue;
        }
      }, 150);
    }).observe(stage);
    viewer = {
      pdfjsLib, pdfViewer, linkService, worker,
    };
    return viewer;
  };

  const closeDocument = () => {
    if (viewer) {
      viewer.pdfViewer.setDocument(null);
      viewer.linkService.setDocument(null);
    }
    if (loadingTask) {
      loadingTask.destroy();
      loadingTask = null;
    }
  };

  const showTab = async (tab) => {
    loadToken += 1;
    const token = loadToken;
    const url = toDocumentUrl(tab.path);
    closeDocument();
    error.hidden = true;
    stage.hidden = false;
    setToolsEnabled(false);
    pageInput.value = '1';
    pageCount.textContent = 'of –';
    zoomValue.textContent = '';
    download.toggleAttribute('hidden', !url);
    openTab.toggleAttribute('hidden', !url);
    if (url) {
      download.href = url;
      openTab.href = url;
    }
    if (!url) {
      showError(ERROR_TEXT, tab);
      return;
    }
    panel.setAttribute('aria-busy', 'true');
    status.textContent = `Loading ${tab.label}`;

    let lib;
    try {
      lib = await loadPdfJs();
    } catch {
      if (token === loadToken) showError(ERROR_TEXT, tab);
      return;
    }
    if (token !== loadToken) return;
    const {
      pdfjsLib, pdfViewer, linkService, worker,
    } = ensureViewer(lib);
    const task = pdfjsLib.getDocument({
      url,
      worker,
      isEvalSupported: false,
      enableXfa: false,
      // load only the byte ranges needed for visible pages (large prospectuses)
      disableAutoFetch: true,
      disableStream: true,
    });
    loadingTask = task;
    try {
      const pdf = await task.promise;
      if (token !== loadToken) return;
      pdfViewer.setDocument(pdf);
      linkService.setDocument(pdf, null);
      panel.removeAttribute('aria-busy');
      setToolsEnabled(true);
    } catch {
      if (token === loadToken) showError(ERROR_TEXT, tab);
    }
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
    buttons.forEach((button) => {
      const selected = button.dataset.tabId === tab.id;
      button.setAttribute('aria-selected', selected);
      button.tabIndex = selected ? 0 : -1;
      if (selected) {
        panel.setAttribute('aria-labelledby', button.id);
        if (focus) button.focus();
        revealSelectedTab();
      }
    });
    if (updateUrl) {
      const pageUrl = new URL(window.location.href);
      pageUrl.searchParams.set('tabId', tab.id);
      window.history.replaceState(window.history.state, '', pageUrl);
    }
    showTab(tab);
  };

  const findTab = (id) => {
    if (!id) return null;
    return tabs.find((tab) => tab.id === id)
      || tabs.find((tab) => tab.id.toLowerCase() === id.toLowerCase())
      || null;
  };

  const renderTabs = (list) => {
    tabs = cleanTabs(list);
    if (!tabs.length) {
      tablist.hidden = true;
      toolbar.hidden = true;
      showError(NO_TABS_TEXT);
      return;
    }
    tablist.hidden = false;
    buttons = tabs.map((tab) => {
      const button = el('button', 'pdf-viewer-tab', {
        type: 'button',
        role: 'tab',
        id: `${uid}-tab-${tab.id}`,
        'aria-selected': 'false',
        'aria-controls': panel.id,
        tabindex: '-1',
      });
      button.dataset.tabId = tab.id;
      button.dataset.pdfPath = tab.path;
      button.textContent = tab.label || tab.id;
      if (tab.row) moveInstrumentation(tab.row, button);
      button.addEventListener('click', () => {
        if (active !== tab) select(tab, { updateUrl: true });
      });
      return button;
    });
    tablist.replaceChildren(...buttons);
    const requested = new URLSearchParams(window.location.search).get('tabId');
    select(findTab(requested) || findTab(defaultTab) || tabs[0]);
  };

  // 4. events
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

  prev.addEventListener('click', () => { if (viewer) viewer.pdfViewer.previousPage(); });
  next.addEventListener('click', () => { if (viewer) viewer.pdfViewer.nextPage(); });
  zoomOut.addEventListener('click', () => { if (viewer) viewer.pdfViewer.decreaseScale(); });
  zoomIn.addEventListener('click', () => { if (viewer) viewer.pdfViewer.increaseScale(); });
  fitWidth.addEventListener('click', () => { if (viewer) viewer.pdfViewer.currentScaleValue = 'page-width'; });
  pageInput.addEventListener('change', () => {
    if (!viewer?.pdfViewer.pdfDocument) return;
    const { pagesCount } = viewer.pdfViewer;
    const page = Math.min(Math.max(parseInt(pageInput.value, 10) || 1, 1), pagesCount);
    viewer.pdfViewer.currentPageNumber = page;
    pageInput.value = page;
  });

  // 5. tabs: authored items first, otherwise the documents sheet (not awaited)
  if (authoredTabs.length) {
    renderTabs(authoredTabs);
    loadPdfJs().catch(() => {});
    return;
  }
  loadPdfJs().catch(() => {});
  panel.setAttribute('aria-busy', 'true');
  fetchFundDocuments(sheet)
    .then((rows) => {
      const sheetTabs = tabsFromSheet(rows, fundKey);
      if (!fundName && sheetTabs[0]?.fundName) heading.textContent = sheetTabs[0].fundName;
      renderTabs(sheetTabs);
    })
    .catch(() => {
      tablist.hidden = true;
      toolbar.hidden = true;
      showError(NO_TABS_TEXT);
    });
}
