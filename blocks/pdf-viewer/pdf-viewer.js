/**
 * PDF Viewer block: a toolbar and a PDF.js viewer for one PDF at a time.
 *
 * Authored rows (xwalk renders one row per field, in model order):
 *   1 document – document path (PDF), optional, for standalone use
 *
 * Where the document comes from, in this order:
 *   1. a Document Tabs block (default mode) in the same section that pairs with
 *      this viewer (see findPairedTabs): its current selection
 *      (tabsBlock.documentTabsSelection) and every 'document-tabs:change' event;
 *   2. the block's own Document path;
 *   3. neither: TEMPORARY legacy fallback for fund pages authored before the
 *      Document Tabs block existed (title bar + tabs built in code).
 *
 * PDF.js (vendored in ./lib) is loaded without blocking decorate().
 */

import { loadCSS } from '../../scripts/aem.js';
import { fetchFundData, fetchTexts, format } from '../../scripts/fund-documents.js';
import {
  CHANGE_EVENT, buildDocumentTabs, findPairedTabs, toDocumentUrl,
} from '../document-tabs/document-tabs.js';

const DEFAULT_TEXTS = {
  'pdf-viewer-download': 'Download',
  'pdf-viewer-open-new-tab': 'Open in new tab',
  'pdf-viewer-error': 'This PDF could not be loaded. Please try again later.',
  'pdf-viewer-download-document': 'Download {document}',
  'pdf-viewer-no-documents': 'No documents are available for this fund.',
  'pdf-viewer-previous-page': 'Previous page',
  'pdf-viewer-next-page': 'Next page',
  'pdf-viewer-page-number': 'Page number',
  'pdf-viewer-page-of': 'of {total}',
  'pdf-viewer-zoom-out': 'Zoom out',
  'pdf-viewer-zoom-in': 'Zoom in',
  'pdf-viewer-fit-width': 'Fit to width',
  'pdf-viewer-toolbar-label': 'Document tools',
  'pdf-viewer-document-label': 'Document',
  'pdf-viewer-loading': 'Loading {document}',
  'pdf-viewer-pages': '{document}: {total} pages',
};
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

function pageTitle() {
  return document.title.replace(/\s*\|\s*Jackson\s*$/i, '').trim();
}

/** File name of a document path, used as its label in standalone mode. */
function fileName(path) {
  try {
    const name = new URL(path, window.location.href).pathname.split('/').pop();
    return decodeURIComponent(name || '') || path;
  } catch {
    return path;
  }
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
 * TEMPORARY legacy fallback – remove after fund pages are migrated.
 * Fund pages authored before the Document Tabs block have one empty PDF Viewer
 * and no title section: build the dark title bar (fund name as H1) and a
 * Document Tabs instance for the page's fund, inside the block, before the viewer.
 * @returns {Element} the Document Tabs element to listen to
 */
function buildLegacyHeader(block) {
  const titleBar = el('div', 'pdf-viewer-title');
  const heading = el('h1', 'pdf-viewer-fund-name');
  heading.textContent = pageTitle();
  titleBar.append(heading);
  const tabsBlock = el('div', 'document-tabs pdf-viewer-legacy-tabs');
  tabsBlock.dataset.blockName = 'document-tabs';
  block.prepend(titleBar, tabsBlock);
  titleBar.hidden = !heading.textContent;
  // start the sheet fetches now (shared cache), build the tabs once their CSS is in
  fetchFundData().catch(() => {});
  loadCSS(`${window.hlx?.codeBasePath || ''}/blocks/document-tabs/document-tabs.css`)
    .catch(() => {})
    .then(() => buildDocumentTabs(tabsBlock, { viewer: block }))
    .then(({ fundName }) => {
      if (fundName) heading.textContent = fundName;
      titleBar.hidden = !heading.textContent;
    });
  return tabsBlock;
}

/**
 * loads and decorates the block
 * @param {Element} block The block element
 */
export default function decorate(block) {
  instance += 1;
  if (!block.id) block.id = `pdf-viewer-${instance}`;
  const uid = block.id;

  // 1. read the authored document path (first row; old 4-row markup is empty)
  const firstCell = block.querySelector(':scope > div > div');
  const documentPath = cellValue(firstCell, true);
  const pairedTabs = findPairedTabs(block);

  let t = { ...DEFAULT_TEXTS };

  // 2. build the panel
  const panel = el('div', 'pdf-viewer-panel', { id: `${uid}-panel`, tabindex: '-1' });

  const toolbar = el('div', 'pdf-viewer-toolbar', { role: 'toolbar', 'aria-controls': `${uid}-scroller` });
  const prev = toolbarButton('pdf-viewer-prev', '', '&#8249;');
  const next = toolbarButton('pdf-viewer-next', '', '&#8250;');
  const pageLabel = el('label', 'pdf-viewer-page');
  const pageInput = el('input', 'pdf-viewer-page-input', {
    type: 'number', min: '1', inputmode: 'numeric',
  });
  pageInput.value = '1';
  pageInput.disabled = true;
  const pageCount = el('span', 'pdf-viewer-page-count');
  pageLabel.append(pageInput, pageCount);
  const zoomOut = toolbarButton('pdf-viewer-zoom-out', '', '&minus;');
  const zoomIn = toolbarButton('pdf-viewer-zoom-in', '', '+');
  const fitWidth = toolbarButton('pdf-viewer-fit', '', '&#8596;');
  const zoomValue = el('span', 'pdf-viewer-zoom-value', { 'aria-hidden': 'true' });
  const download = el('a', 'pdf-viewer-link pdf-viewer-download', { download: '' });
  const openTab = el('a', 'pdf-viewer-link pdf-viewer-open', { target: '_blank', rel: 'noopener' });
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
  const scroller = el('div', 'pdf-viewer-scroller', { id: `${uid}-scroller`, tabindex: '0' });
  const pages = el('div', 'pdfViewer');
  scroller.append(pages);
  stage.append(scroller);

  panel.append(toolbar, error, status, stage);
  block.replaceChildren(panel);

  // 3. viewer state
  let active = null; // { label, path }
  let pagesTotal = null;
  let viewer = null; // { pdfjsLib, pdfViewer, linkService }
  let loadingTask = null;
  let loadToken = 0;
  let errorState = null; // { key, tab } to re-render when the texts arrive

  const setLabel = (node, label) => {
    node.setAttribute('aria-label', label);
    node.title = label;
  };

  const applyTexts = () => {
    toolbar.setAttribute('aria-label', t['pdf-viewer-toolbar-label']);
    scroller.setAttribute('aria-label', t['pdf-viewer-document-label']);
    setLabel(prev, t['pdf-viewer-previous-page']);
    setLabel(next, t['pdf-viewer-next-page']);
    setLabel(zoomOut, t['pdf-viewer-zoom-out']);
    setLabel(zoomIn, t['pdf-viewer-zoom-in']);
    setLabel(fitWidth, t['pdf-viewer-fit-width']);
    pageInput.setAttribute('aria-label', t['pdf-viewer-page-number']);
    pageCount.textContent = format(t['pdf-viewer-page-of'], { total: pagesTotal ?? '–' });
    download.textContent = t['pdf-viewer-download'];
    openTab.textContent = t['pdf-viewer-open-new-tab'];
  };
  applyTexts();

  const setToolsEnabled = (enabled) => {
    [prev, next, zoomOut, zoomIn, fitWidth].forEach((button) => { button.disabled = !enabled; });
    pageInput.disabled = !enabled;
  };

  const updatePageState = () => {
    if (!viewer?.pdfViewer.pdfDocument) return;
    const { currentPageNumber, pagesCount } = viewer.pdfViewer;
    pagesTotal = pagesCount;
    pageInput.value = currentPageNumber;
    pageInput.max = pagesCount;
    pageCount.textContent = format(t['pdf-viewer-page-of'], { total: pagesCount });
    prev.disabled = currentPageNumber <= 1;
    next.disabled = currentPageNumber >= pagesCount;
  };

  const renderError = () => {
    if (!errorState) return;
    const { key, tab } = errorState;
    error.replaceChildren();
    const message = el('p');
    message.textContent = t[key];
    error.append(message);
    const url = tab && toDocumentUrl(tab.path);
    if (url) {
      const link = el('a', 'pdf-viewer-error-link', { href: url, download: '' });
      link.textContent = format(t['pdf-viewer-download-document'], { document: tab.label || fileName(tab.path) });
      const p = el('p');
      p.append(link);
      error.append(p);
    }
  };

  const showError = (key, tab) => {
    errorState = { key, tab };
    renderError();
    error.hidden = false;
    stage.hidden = true;
    status.textContent = '';
    panel.removeAttribute('aria-busy');
    setToolsEnabled(false);
  };

  const showNoDocuments = () => {
    loadToken += 1;
    active = null;
    toolbar.hidden = true;
    showError('pdf-viewer-no-documents');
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
      if (active) {
        status.textContent = format(t['pdf-viewer-pages'], { document: active.label, total: pagesCount });
      }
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

  /** Shows one document: { label, path }. */
  const showDocument = async (tab) => {
    loadToken += 1;
    const token = loadToken;
    active = tab;
    const url = toDocumentUrl(tab.path);
    closeDocument();
    errorState = null;
    error.hidden = true;
    stage.hidden = false;
    toolbar.hidden = false;
    setToolsEnabled(false);
    pagesTotal = null;
    pageInput.value = '1';
    pageCount.textContent = format(t['pdf-viewer-page-of'], { total: '–' });
    zoomValue.textContent = '';
    download.toggleAttribute('hidden', !url);
    openTab.toggleAttribute('hidden', !url);
    if (url) {
      download.href = url;
      openTab.href = url;
    }
    if (!url) {
      showError('pdf-viewer-error', tab);
      return;
    }
    panel.setAttribute('aria-busy', 'true');
    status.textContent = format(t['pdf-viewer-loading'], { document: tab.label });

    let lib;
    try {
      lib = await loadPdfJs();
    } catch {
      if (token === loadToken) showError('pdf-viewer-error', tab);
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
      if (token === loadToken) showError('pdf-viewer-error', tab);
    }
  };

  /** Applies a Document Tabs selection (event detail or current selection). */
  const showSelection = (selection) => {
    if (!selection) return;
    if (selection.tabElementId) {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', selection.tabElementId);
    }
    if (!selection.tabId) {
      showNoDocuments();
      return;
    }
    if (active && active.id === selection.tabId) return;
    showDocument({
      id: selection.tabId,
      label: selection.label || selection.tabId,
      path: selection.url || '',
    });
  };

  // 4. events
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

  // translated texts (never block decoration; defaults are shown meanwhile)
  fetchTexts(DEFAULT_TEXTS).then((texts) => {
    t = texts;
    applyTexts();
    renderError();
  });

  // 5. document source: paired Document Tabs, own Document path, legacy fallback
  loadPdfJs().catch(() => {});
  let tabsBlock = pairedTabs;
  if (!tabsBlock && !documentPath) {
    // TODO remove after fund pages are migrated (legacy fallback)
    tabsBlock = buildLegacyHeader(block);
    block.classList.add('pdf-viewer-legacy');
  }
  if (tabsBlock) {
    tabsBlock.addEventListener(CHANGE_EVENT, (event) => showSelection(event.detail));
    if (tabsBlock.documentTabsSelection) showSelection(tabsBlock.documentTabsSelection);
    else panel.setAttribute('aria-busy', 'true');
    return;
  }
  showDocument({ id: documentPath, label: fileName(documentPath), path: documentPath });
}
