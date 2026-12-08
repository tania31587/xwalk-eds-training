/**
 * Fund documents sheet: shared by the document-tabs, pdf-viewer and
 * fund-literature-index blocks.
 *
 * The sheet (AEM spreadsheet, published as /fund-literature/fund-documents.json)
 * has one row per fund + document. Columns:
 *   fundKey, fundName, pagePath, tabId, label, indexLabel (optional), group,
 *   order, pdfPath, shared
 *
 * Rows are fetched once per sheet URL and page view (in-memory cache), paging
 * past the 1000-row default limit. Single- and multi-sheet JSON are supported.
 *
 * Document types: an optional sibling sheet "document-types" in the same folder
 * (e.g. /fund-literature/document-types.json), one row per tab ID with the
 * columns tabId, label, indexLabel, group, order. When a row's tabId is a known
 * type, label, indexLabel, group and order come from the type (the row's own
 * values are ignored); unknown tab IDs, or a missing types sheet, keep the
 * row's values.
 *
 * Placeholders: translatable UI texts from /placeholders.json (columns Key and
 * Text), always merged over English defaults (see fetchTexts).
 */

export const DEFAULT_SHEET = '/fund-literature/fund-documents';
export const SHEET_PAGE_SIZE = 1000;
export const DOCUMENT_TYPES_NAME = 'document-types';
export const PLACEHOLDERS_URL = '/placeholders.json';

const sheetCache = new Map();
const typesCache = new Map();
let placeholdersPromise;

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
 * URL of the document types sheet next to a documents sheet.
 * @param {string} [sheet] authored documents sheet path or link (empty = default sheet)
 * @returns {string} e.g. /fund-literature/document-types.json
 */
export function toTypesUrl(sheet) {
  const url = toSheetUrl(sheet);
  return `${url.substring(0, url.lastIndexOf('/') + 1)}${DOCUMENT_TYPES_NAME}.json`;
}

/**
 * Document types next to a documents sheet, keyed by lower-case tabId.
 * Never rejects: a missing or broken types sheet resolves to an empty map
 * (cached per URL for the page view, like the documents sheet).
 * @param {string} [sheet] authored documents sheet path or link
 * @returns {Promise<Map<string, {tabId: string, label: string, indexLabel: string,
 *   group: string, order: number}>>}
 */
export function fetchDocumentTypes(sheet) {
  const url = toTypesUrl(sheet);
  if (!typesCache.has(url)) {
    typesCache.set(url, fetchSheetRows(url)
      .then((rows) => {
        const types = new Map();
        rows.forEach((row) => {
          const tabId = text(row.tabId);
          if (!tabId || types.has(tabId.toLowerCase())) return;
          const order = parseFloat(row.order);
          types.set(tabId.toLowerCase(), {
            tabId,
            label: text(row.label),
            indexLabel: text(row.indexLabel),
            group: text(row.group),
            order: Number.isFinite(order) ? order : Infinity,
          });
        });
        return types;
      })
      .catch(() => new Map()));
  }
  return typesCache.get(url);
}

/**
 * A normalised document with its document type applied: a known tabId takes
 * label, indexLabel, group and order from the type; otherwise unchanged.
 * @param {Object} doc normalised document (see toDocument)
 * @param {Map} [types] document types (see fetchDocumentTypes)
 */
export function applyDocumentType(doc, types) {
  const type = types?.get(doc.tabId.toLowerCase());
  if (!type) return doc;
  return {
    ...doc,
    label: type.label,
    indexLabel: type.indexLabel,
    group: type.group,
    order: type.order,
  };
}

/**
 * Raw rows normalised and merged with the document types.
 * @param {Object[]} rows raw sheet rows
 * @param {Map} [types] document types (see fetchDocumentTypes)
 */
export function mergeDocumentTypes(rows, types) {
  return rows.map((row) => applyDocumentType(toDocument(row), types));
}

/**
 * Documents sheet rows and the document types next to it, fetched in parallel.
 * Rejects only when the documents sheet fails.
 * @param {string} [sheet] authored documents sheet path or link
 * @returns {Promise<{rows: Object[], types: Map}>}
 */
export async function fetchFundData(sheet) {
  const [rows, types] = await Promise.all([fetchFundDocuments(sheet), fetchDocumentTypes(sheet)]);
  return { rows, types };
}

/**
 * Documents of one fund, sorted by order: match fundKey (case-insensitive),
 * else pagePath (with or without .html).
 * @param {Object[]} rows raw sheet rows
 * @param {string} fundKey
 * @param {string} [pagePath] fallback match
 * @param {Map} [types] document types (see fetchDocumentTypes)
 */
export function documentsForFund(rows, fundKey, pagePath, types) {
  const docs = mergeDocumentTypes(rows, types);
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
 * @param {Map} [types] document types (see fetchDocumentTypes)
 * @returns {{fundKey: string, fundName: string, pagePath: string, documents: Object[]}[]}
 */
export function groupByFund(rows, types) {
  const funds = new Map();
  mergeDocumentTypes(rows, types).forEach((doc) => {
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

/**
 * Placeholder texts (/placeholders.json, columns Key | Text), fetched once per
 * page view. Never rejects: a missing sheet resolves to an empty map.
 * @returns {Promise<Map<string, string>>} exact key → text (keys also lower-cased)
 */
export function fetchPlaceholderTexts() {
  if (!placeholdersPromise) {
    placeholdersPromise = fetchSheetRows(PLACEHOLDERS_URL)
      .then((rows) => {
        const texts = new Map();
        rows.forEach((row) => {
          const key = text(row.Key ?? row.key);
          const value = text(row.Text ?? row.text);
          if (key && value) texts.set(key.toLowerCase(), value);
        });
        return texts;
      })
      .catch(() => new Map());
  }
  return placeholdersPromise;
}

/**
 * UI texts: placeholders merged over the given English defaults. Only keys
 * present in defaults are returned; missing or empty placeholders keep the
 * default.
 * @param {Object<string, string>} defaults key → English text
 * @returns {Promise<Object<string, string>>}
 */
export async function fetchTexts(defaults) {
  const placeholders = await fetchPlaceholderTexts();
  return Object.fromEntries(Object.entries(defaults)
    .map(([key, value]) => [key, placeholders.get(key.toLowerCase()) || value]));
}

/**
 * Fills {name} tokens in a text, e.g. format('of {total}', { total: 4 }).
 * Unknown tokens are left as they are.
 * @param {string} template
 * @param {Object} values
 */
export function format(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) => (
    values[name] === undefined || values[name] === null ? match : String(values[name])));
}
