/**
 * Fund literature index block: the table of every fund and its documents,
 * rendered from the shared fund documents sheet (the same sheet the pdf-viewer
 * block reads), so the index and the viewer pages cannot drift apart.
 *
 * Authored rows (xwalk renders one row per field, in model order):
 *   1 sheet  – documents sheet link (optional, default /fund-literature/fund-documents)
 *   2 filter – "true" shows a fund name filter above the table (optional)
 *
 * One table row per fund in sheet order (first appearance of each fundKey).
 * Each document links to <pagePath>?tabId=<tabId>, labelled with indexLabel
 * (fallback label). Label, indexLabel, group and order come from the document
 * types sheet next to the documents sheet when the tab ID is a known type.
 * Texts come from placeholders (fund-index-*) with English defaults.
 * The sheet is fetched without blocking decorate().
 */

import {
  fetchFundData, fetchTexts, format, groupByFund,
} from '../../scripts/fund-documents.js';

/** Known groups, in column order; other groups follow in document order. */
const GROUPS = [
  { group: 'Prospectus', heading: 'Prospectus' },
  { group: 'SAI', heading: 'Statement of Additional Information (SAI)' },
  { group: 'Shareholder Reports', heading: 'Shareholder Reports' },
  { group: 'Financial Statements', heading: 'Financial Statements' },
  { group: 'Quarterly Holdings', heading: 'Quarterly Holdings' },
];

const DEFAULT_TEXTS = {
  'fund-index-caption': 'Fund literature documents',
  'fund-index-col-fund': 'Fund Name',
  'fund-index-col-prospectus': 'Prospectus',
  'fund-index-col-sai': 'Statement of Additional Information (SAI)',
  'fund-index-col-shareholder-reports': 'Shareholder Reports',
  'fund-index-col-financial-statements': 'Financial Statements',
  'fund-index-col-quarterly-holdings': 'Quarterly Holdings',
  'fund-index-col-other': 'Other documents',
  'fund-index-filter-label': 'Filter by fund name',
  'fund-index-count': '{shown} of {total} funds',
  'fund-index-no-match': 'No funds match your filter.',
  'fund-index-error': 'Fund documents could not be loaded. Please try again later.',
  'fund-index-empty': 'No fund documents are available.',
};

/** Lower-case slug: "Shareholder Reports" → shareholder-reports. */
const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const OTHER_ID = 'other';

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

/** Reads sheet and filter from xwalk rows (one cell each) or key | value rows. */
function readConfig(block) {
  const config = {};
  const positional = [];
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (cells.length > 1) {
      const key = cellValue(cells[0]).toLowerCase().replace(/[^a-z]/g, '');
      if (key.includes('sheet')) config.sheet = cellValue(cells[1], true);
      else if (key.includes('filter')) config.filter = cellValue(cells[1]);
    } else {
      positional.push(cells[0]);
    }
  });
  if (config.sheet === undefined) config.sheet = cellValue(positional[0], true);
  if (config.filter === undefined) config.filter = cellValue(positional[1]);
  return {
    sheet: config.sheet,
    filter: ['true', 'yes', 'on', '1'].includes(String(config.filter).toLowerCase()),
  };
}

/** Link for a sheet path (optionally with ?tabId=), or null when it is not http(s). */
function toHref(pagePath, tabId) {
  let url;
  try {
    url = new URL(pagePath, window.location.href);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  if (tabId) url.searchParams.set('tabId', tabId);
  return url.origin === window.location.origin
    ? `${url.pathname}${url.search}${url.hash}`
    : url.href;
}

/** Column id of a document: slug of its group, "other" without a group. */
const columnId = (doc) => slug(doc.group) || OTHER_ID;

/**
 * Columns: the known groups first (always shown), then other groups in order
 * of their first document, then "Other documents" for documents without a group.
 * Headings come from the placeholder fund-index-col-<slug(group)>, else the group name.
 */
function buildColumns(funds, texts) {
  const heading = (id, fallback) => texts[`fund-index-col-${id}`] || fallback;
  const columns = GROUPS.map(({ group, heading: fallback }) => ({
    id: slug(group), heading: heading(slug(group), fallback),
  }));
  const extra = new Map();
  let hasOther = false;
  funds.flatMap((fund) => fund.documents)
    .sort((x, y) => x.order - y.order)
    .forEach((doc) => {
      const id = columnId(doc);
      if (id === OTHER_ID) hasOther = true;
      else if (!columns.some((c) => c.id === id) && !extra.has(id)) {
        extra.set(id, { id, heading: heading(id, doc.group) });
      }
    });
  columns.push(...extra.values());
  if (hasOther) columns.push({ id: OTHER_ID, heading: heading(OTHER_ID, 'Other documents') });
  return columns;
}

/** Lower-case text without accents, symbols or extra spaces, for matching. */
const normalize = (value) => value
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[®™℠]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

function buildTable(funds, texts) {
  const columns = buildColumns(funds, texts);

  const table = el('table', 'fund-literature-index-table');
  const caption = el('caption', 'fund-literature-index-caption');
  caption.textContent = texts['fund-index-caption'];

  const headRow = el('tr');
  const nameHeading = el('th', null, { scope: 'col' });
  nameHeading.textContent = texts['fund-index-col-fund'];
  headRow.append(nameHeading);
  columns.forEach(({ heading }) => {
    const th = el('th', null, { scope: 'col' });
    th.textContent = heading;
    headRow.append(th);
  });
  const thead = el('thead');
  thead.append(headRow);

  const tbody = el('tbody');
  const rows = [];
  funds.forEach((fund) => {
    const fundHref = toHref(fund.pagePath);
    if (!fundHref) return;
    const tr = el('tr');
    tr.dataset.fundKey = fund.fundKey;

    const th = el('th', 'fund-literature-index-fund', { scope: 'row' });
    const fundLink = el('a', null, { href: fundHref });
    fundLink.textContent = fund.fundName;
    th.append(fundLink);
    tr.append(th);

    columns.forEach((column) => {
      const td = el('td', `fund-literature-index-${column.id}`, { 'data-label': column.heading });
      const docs = fund.documents.filter((doc) => columnId(doc) === column.id);
      const items = docs.map((doc) => {
        const href = toHref(fund.pagePath, doc.tabId);
        if (!href) return null;
        const li = el('li');
        const a = el('a', null, { href });
        a.textContent = doc.indexLabel || doc.label || doc.tabId;
        li.append(a);
        return li;
      }).filter(Boolean);
      if (items.length) {
        const ul = el('ul', 'fund-literature-index-links');
        ul.append(...items);
        td.append(ul);
      } else {
        td.classList.add('fund-literature-index-empty');
      }
      tr.append(td);
    });

    rows.push({ tr, name: normalize(fund.fundName) });
    tbody.append(tr);
  });

  table.append(caption, thead, tbody);
  return { table, rows };
}

function buildFilter(uid, rows, texts) {
  const wrap = el('div', 'fund-literature-index-filter');
  const label = el('label', null, { for: `${uid}-filter` });
  label.textContent = texts['fund-index-filter-label'];
  const input = el('input', null, {
    type: 'search',
    id: `${uid}-filter`,
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const count = el('p', 'fund-literature-index-count', { role: 'status', 'aria-live': 'polite' });
  const noMatch = el('p', 'fund-literature-index-no-match');
  noMatch.textContent = texts['fund-index-no-match'];
  noMatch.hidden = true;
  wrap.append(label, input, count, noMatch);

  const total = rows.length;
  const announce = (visible) => {
    count.textContent = format(texts['fund-index-count'], { shown: visible, total });
  };
  let timer;
  input.addEventListener('input', () => {
    const query = normalize(input.value);
    let visible = 0;
    rows.forEach(({ tr, name }) => {
      const match = !query || name.includes(query);
      tr.hidden = !match;
      if (match) visible += 1;
    });
    noMatch.hidden = visible > 0;
    // announce once typing pauses, not on every key
    clearTimeout(timer);
    timer = setTimeout(() => announce(visible), 400);
  });
  announce(total);
  return wrap;
}

/**
 * loads and decorates the block
 * @param {Element} block The block element
 */
export default function decorate(block) {
  instance += 1;
  const uid = `fund-literature-index-${instance}`;
  const { sheet, filter } = readConfig(block);

  const status = el('p', 'fund-literature-index-status', { role: 'status' });
  status.hidden = true;
  block.replaceChildren(status);
  block.setAttribute('aria-busy', 'true');

  const showMessage = (message) => {
    status.textContent = message;
    status.hidden = false;
  };

  // not awaited: the table is below the page heading (LCP)
  const texts = fetchTexts(DEFAULT_TEXTS);
  Promise.all([fetchFundData(sheet), texts])
    .then(([{ rows: sheetRows, types }, t]) => {
      const funds = groupByFund(sheetRows, types).filter((fund) => fund.documents.length);
      const { table, rows } = buildTable(funds, t);
      if (!rows.length) {
        showMessage(t['fund-index-empty']);
        return;
      }
      if (filter) block.prepend(buildFilter(uid, rows, t));
      block.append(table);
    })
    .catch(() => texts.then((t) => showMessage(t['fund-index-error'])))
    .finally(() => block.removeAttribute('aria-busy'));
}
