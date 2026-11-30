/**
 * Rich Text block
 *
 * Authored options (block classes): Style (lead, callout, quote, dark, accent,
 * jackson-highlight, two-columns), Theme override (theme-<name>) and Alignment.
 * The block follows the page theme through the shared design tokens.
 *
 * Inline styles: the Universal Editor "Styles" menu writes <span class="rte-*">.
 * As a fallback that always survives publishing, standard formatting is mapped
 * to the same styles:
 *   <u>             -> rte-highlight
 *   inline <code>   -> rte-pill
 *   bold + italic   -> rte-accent
 *   <sub>           -> rte-small
 */

const RTE_FILTER = 'rich-text-rte';

/**
 * Adds the inline style classes for standard formatting tags.
 * @param {Element} root the element containing the rich text
 */
function mapFallbackFormatting(root) {
  root.querySelectorAll('u').forEach((el) => el.classList.add('rte-highlight'));
  root.querySelectorAll('code').forEach((el) => {
    if (!el.closest('pre')) el.classList.add('rte-pill');
  });
  root.querySelectorAll('strong > em, em > strong').forEach((el) => {
    const outer = el.parentElement;
    if (outer.childNodes.length === 1) outer.classList.add('rte-accent');
  });
  root.querySelectorAll('sub').forEach((el) => el.classList.add('rte-small'));
}

/**
 * loads and decorates the block
 * @param {Element} block The block element
 */
export default function decorate(block) {
  const cell = block.querySelector(':scope > div > div') || block;
  cell.classList.add('rich-text-content');

  // Universal Editor: use the custom toolbar (Styles menu) for this text field
  block.querySelectorAll('[data-aue-type="richtext"], [data-richtext-prop]').forEach((el) => {
    if (el.dataset.aueType) el.dataset.aueFilter = RTE_FILTER;
    else el.dataset.richtextFilter = RTE_FILTER;
  });

  mapFallbackFormatting(cell);
}
