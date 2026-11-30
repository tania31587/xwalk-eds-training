/**
 * Search block (POC: styling and configuration only)
 *
 * Rows: 1 = placeholder text, 2 = results page link (optional).
 * Block option (provider): "cludo" or "site-index".
 *   - cludo:      Jackson.com, FP and State Farm. Phase 2 loads the Cludo script
 *                 on first focus, using the customer and engine IDs from Jackson.
 *   - site-index: PPM. Phase 2 reads /query-index.json (helix-query.yaml),
 *                 replacing the server-side AEM Search.
 * The form submits ?q=<term> to the results page, so both providers can share
 * the same markup and theme styles.
 */

import { moveInstrumentation } from '../../scripts/scripts.js';

let instance = 0;

/**
 * loads and decorates the block
 * @param {Element} block The block element
 */
export default function decorate(block) {
  instance += 1;
  const rows = [...block.children];
  const placeholder = rows[0]?.textContent.trim() || 'Search';
  const resultsLink = rows[1]?.querySelector('a');
  const provider = block.classList.contains('site-index') ? 'site-index' : 'cludo';

  const form = document.createElement('form');
  form.className = 'search-form';
  form.setAttribute('role', 'search');
  form.method = 'get';
  form.action = resultsLink ? resultsLink.getAttribute('href') : window.location.pathname;
  form.dataset.provider = provider;

  const id = `search-input-${instance}`;
  const label = document.createElement('label');
  label.className = 'search-label';
  label.htmlFor = id;
  label.textContent = placeholder;

  const input = document.createElement('input');
  input.type = 'search';
  input.name = 'q';
  input.id = id;
  input.className = 'search-input';
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  const query = new URLSearchParams(window.location.search).get('q');
  if (query) input.value = query;

  const button = document.createElement('button');
  button.type = 'submit';
  button.className = 'search-submit';
  button.setAttribute('aria-label', 'Submit search');
  button.innerHTML = '<span class="search-icon" aria-hidden="true"></span>';

  form.append(label, input, button);
  if (rows[0]) moveInstrumentation(rows[0], form);
  block.replaceChildren(form);
}
