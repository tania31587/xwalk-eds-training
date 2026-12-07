/* eslint-disable */
/* global WebImporter */

/**
 * Cleanup and page metadata for Jackson fund literature pages.
 *
 * beforeTransform: removes the cookie consent UI and other non-content markup.
 * afterTransform: keeps only the imported blocks, and sets the page title to the
 * fund name (some live titles end in " | Jackson", some don't) and a description
 * (the live pages have none), so createMetadata writes consistent values.
 */
const H = { before: 'beforeTransform', after: 'afterTransform' };

export default function transform(hookName, element, payload) {
  const { document } = payload;

  if (hookName === H.before) {
    WebImporter.DOMUtils.remove(element, [
      '#onetrust-consent-sdk',
      '#onetrust-banner-sdk',
      '.onetrust-pc-dark-filter',
      'noscript',
      'iframe',
      'link',
      'style',
    ]);
    const name = element.querySelector('.pdf-fund-name')?.textContent.trim().replace(/\s+/g, ' ');
    if (name) element.setAttribute('data-fund-name', name);
  }

  if (hookName === H.after) {
    const fundName = element.getAttribute('data-fund-name')
      || document.title.replace(/\s*\|\s*Jackson\s*$/i, '').trim();
    element.removeAttribute('data-fund-name');

    // keep only what the parser produced (fund heading, section break, block
    // tables), lifted to the top level in document order; drop leftover markup
    const keep = [...element.querySelectorAll('h1, hr, table')]
      .filter((node) => !node.parentElement.closest('table'));
    element.replaceChildren(...keep);

    if (fundName) {
      document.title = fundName;
      let desc = document.head.querySelector('meta[name="description"]');
      if (!desc) {
        desc = document.createElement('meta');
        desc.setAttribute('name', 'description');
        document.head.append(desc);
      }
      desc.setAttribute('content', `Prospectus, shareholder reports, financial statements and holdings for ${fundName}.`);
    }
  }
}
