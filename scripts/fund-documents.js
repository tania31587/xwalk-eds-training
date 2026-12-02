/**
 * Fund documents sheet: shared by the pdf-viewer and fund-literature-index blocks.
 *
 * The sheet (AEM spreadsheet, published as /fund-literature/fund-documents.json)
 * has one row per fund + document. Columns:
 *   fundKey, fundName, pagePath, tabId, label, indexLabel (optional), group,
 *   order, pdfPath, shared
 *
 * Rows are fetched once per sheet URL and page view (in-memory cache), paging
 * past the 1000-row default limit. Single- and multi-sheet JSON are supported.
 */

export const DEFAULT_SHEET = '/fund-literature/fund-documents';
export const SHEET_PAGE_SIZE = 1000;

const sheetCache = new Map();

/** Trimmed string value of a sheet cell. */
const text = (value) => (value === undefined || value === null ? '' : String(value).trim());

/**
 * Same-origin JSON URL of a documents sheet.
 * @param {string} [value] authored sheet path or link (empty = default sheet)
 * @returns {string} e.g. /fund-literature/fund-documents.json
 */
export function toSheetUrl(value) {
  let path = DEFAULT_SHEET;
  if (value) {
    try {
      path = new URL(value, window.location.href).pathname;
    } catch {
      path = DEFAULT_SHEET;
    }
  }
  return `${path.replace(/\.(html|json)$/, '')}.json`;
}

/** Reads one sheet page; handles single- and multi-sheet JSON. */
async function fetchSheetPage(url, offset, sheetName) {
  const pageUrl = new URL(url, window.location.href);
  pageUrl.searchParams.set('offset', offset);
  pageUrl.searchParams.set('limit', SHEET_PAGE_SIZE);
  if (sheetName) pageUrl.searchParams.set('sheet', sheetName);
  const resp = await fetch(pageUrl);
  if (!resp.ok) throw new Error(`Sheet ${url} returned ${resp.status}`);
  let json = await resp.json();
  let name = sheetName;
  if (json[':type'] === 'multi-sheet' || Array.isArray(json[':names'])) {
    const names = json[':names'] || Object.keys(json).filter((key) => !key.startsWith(':'));
    name = name || (names.includes('default') ? 'default' : names[0]);
    json = json[name] || {};
  }
  const data = Array.isArray(json.data) ? json.data : [];
  const total = Number(json.total);
  return { data, total: Number.isFinite(total) ? total : data.length, name };
}

/**
 * All raw rows of a sheet, paging past the 1000-row default limit.
 * Cached per URL: blocks on the same page share one fetch. Failures are not cached.
 * @param {string} url sheet JSON URL (see toSheetUrl)
 * @returns {Promise<Object[]>}
 */
export function fetchSheetRows(url) {
  if (!sheetCache.has(url)) {
    const promise = (async () => {
      const first = await fetchSheetPage(url, 0);
      const offsets = [];
      for (let o = first.data.length; first.data.length && o < first.total; o += SHEET_PAGE_SIZE) {
        offsets.push(o);
      }
      const rest = await Promise.all(offsets.map((o) => fetchSheetPage(url, o, first.name)));
      return [first, ...rest].flatMap((page) => page.data);
    })();
    promise.catch(() => sheetCache.delete(url));
    sheetCache.set(url, promise);
  }
  return sheetCache.get(url);
}

/**
 * Rows of the documents sheet named by an authored value.
 * @param {string} [sheet] authored sheet path or link (empty = default sheet)
 * @returns {Promise<Object[]>}
 */
export function fetchFundDocuments(sheet) {
  return fetchSheetRows(toSheetUrl(sheet));
}

/**
 * Normalised document from a sheet row (all strings, order as a number or Infinity).
 * @param {Object} row raw sheet row
 */
export function toDocument(row) {
  const order = parseFloat(row.order);
  return {
    fundKey: text(row.fundKey),
    fundName: text(row.fundName),
    pagePath: text(row.pagePath),
    tabId: text(row.tabId),
    label: text(row.label),
    indexLabel: text(row.indexLabel),
    group: text(row.group),
    order: Number.isFinite(order) ? order : Infinity,
    pdfPath: text(row.pdfPath),
    shared: text(row.shared),
  };
}

/**
 * Stable sort by the order column; rows without an order keep sheet order, last.
 * @param {Object[]} docs normalised documents (see toDocument)
 */
export function sortByOrder(docs) {
  return docs
    .map((doc, index) => ({ doc, index }))
    .sort((a, b) => (a.doc.order === b.doc.order ? a.index - b.index : a.doc.order - b.doc.order))
    .map(({ doc }) => doc);
}

/**
 * Documents of one fund, sorted by order: match fundKey (case-insensitive),
 * else pagePath (with or without .html).
 * @param {Object[]} rows raw sheet rows
 * @param {string} fundKey
 * @param {string} [pagePath] fallback match
 */
export function documentsForFund(rows, fundKey, pagePath) {
  const docs = rows.map(toDocument);
  const key = text(fundKey).toLowerCase();
  let matches = key ? docs.filter((doc) => doc.fundKey.toLowerCase() === key) : [];
  if (!matches.length && pagePath) {
    const path = pagePath.replace(/\.html$/, '');
    matches = docs.filter((doc) => doc.pagePath.replace(/\.html$/, '') === path);
  }
  return sortByOrder(matches);
}

/**
 * Funds in sheet order (first appearance of each fundKey), each with its
 * documents sorted by order. Rows without fundKey, pagePath or tabId are
 * skipped; a repeated tabId within a fund keeps the first row.
 * @param {Object[]} rows raw sheet rows
 * @returns {{fundKey: string, fundName: string, pagePath: string, documents: Object[]}[]}
 */
export function groupByFund(rows) {
  const funds = new Map();
  rows.map(toDocument).forEach((doc) => {
    if (!doc.fundKey || !doc.pagePath || !doc.tabId) return;
    const key = doc.fundKey.toLowerCase();
    if (!funds.has(key)) {
      funds.set(key, {
        fundKey: doc.fundKey, fundName: '', pagePath: doc.pagePath, documents: [],
      });
    }
    const fund = funds.get(key);
    if (!fund.fundName && doc.fundName) fund.fundName = doc.fundName;
    fund.documents.push(doc);
  });
  return [...funds.values()].map((fund) => {
    const seen = new Set();
    const documents = sortByOrder(fund.documents).filter((doc) => {
      const id = doc.tabId.toLowerCase();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return { ...fund, fundName: fund.fundName || fund.fundKey, documents };
  });
}
