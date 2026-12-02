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
 * (fallback label). The sheet is fetched without blocking decorate().
 */

import { fetchFundDocuments, groupByFund } from '../../scripts/fund-documents.js';

const GROUPS = [
  { id: 'prospectus', group: 'Prospectus', heading: 'Prospectus' },
  { id: 'sai', group: 'SAI', heading: 'Statement of Additional Information (SAI)' },
  { id: 'shareholder-reports', group: 'Shareholder Reports', heading: 'Shareholder Reports' },
  { id: 'financial-statements', group: 'Financial Statements', heading: 'Financial Statements' },
  { id: 'quarterly-holdings', group: 'Quarterly Holdings', heading: 'Quarterly Holdings' },
];
const OTHER_GROUP = { id: 'other', group: '', heading: 'Other documents' };
const CAPTION = 'Fund literature documents';
const ERROR_TEXT = 'Fund documents could not be loaded. Please try again later.';
const EMPTY_TEXT = 'No fund documents are available.';
const NO_MATCH_TEXT = 'No funds match your search.';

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

const groupFor = (doc) => {
  const name = doc.group.toLowerCase();
  return GROUPS.find(({ group }) => group.toLowerCase() === name) || OTHER_GROUP;
};

/** Lower-case text without accents, symbols or extra spaces, for matching. */
const normalize = (value) => value
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[®™℠]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

function buildTable(funds) {
  const isOther = (doc) => groupFor(doc) === OTHER_GROUP;
  const hasOther = funds.some((fund) => fund.documents.some(isOther));
  const columns = hasOther ? [...GROUPS, OTHER_GROUP] : GROUPS;

  const table = el('table', 'fund-literature-index-table');
  const caption = el('caption', 'fund-literature-index-caption');
  caption.textContent = CAPTION;

  const headRow = el('tr');
  const nameHeading = el('th', null, { scope: 'col' });
  nameHeading.textContent = 'Fund Name';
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
      const docs = fund.documents.filter((doc) => groupFor(doc) === column);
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

function buildFilter(uid, rows) {
  const wrap = el('div', 'fund-literature-index-filter');
  const label = el('label', null, { for: `${uid}-filter` });
  label.textContent = 'Filter by fund name';
  const input = el('input', null, {
    type: 'search',
    id: `${uid}-filter`,
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const count = el('p', 'fund-literature-index-count', { role: 'status', 'aria-live': 'polite' });
  const noMatch = el('p', 'fund-literature-index-no-match');
  noMatch.textContent = NO_MATCH_TEXT;
  noMatch.hidden = true;
  wrap.append(label, input, count, noMatch);

  const total = rows.length;
  const announce = (visible) => {
    count.textContent = `${visible} of ${total} funds`;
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
  fetchFundDocuments(sheet)
    .then((sheetRows) => {
      const funds = groupByFund(sheetRows).filter((fund) => fund.documents.length);
      const { table, rows } = buildTable(funds);
      if (!rows.length) {
        showMessage(EMPTY_TEXT);
        return;
      }
      if (filter) block.prepend(buildFilter(uid, rows));
      block.append(table);
    })
    .catch(() => showMessage(ERROR_TEXT))
    .finally(() => block.removeAttribute('aria-busy'));
}
