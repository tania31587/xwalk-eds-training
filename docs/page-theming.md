# Page, Hierarchy & Brand Theming (Jackson POC)

How this project gives different pages, and whole branches of the AEM page tree,
different brand looks. Built as a reusable pattern for the Jackson crosswalk/EDS
migration. Measured source values: [jackson-style-audit.md](./jackson-style-audit.md).

## Theme catalogue

| Theme (class) | Brand / meeting note | Search | Fonts (POC stand-ins) |
|---|---|---|---|
| `jackson` | Jackson.com, Jackson content (1, 1.1) | Cludo | DM Sans + Playfair Display |
| `jackson-fp` | Financial Professionals (1.2) | Cludo | DM Sans + Playfair Display |
| `jackson-statefarm` | State Farm partner hub (1.3), values to confirm | Cludo | DM Sans |
| `ppm` | PPM America (2) | Site index (replaces AEM Search) | Jost + Libre Baskerville |
| — | Dash (3) | — | out of scope this round |

Key differences: heading font and color per level (Jackson red H1 / plum H2–H3, FP
aubergine, PPM serif H1/H3 + uppercase sans H2), body size (19 / 16 / 18px), button
shape (square uppercase red, outlined pill, teal 2px), link style, footer colors,
section surfaces, nav/footer content (State Farm, PPM) and search provider.

## The levels

| Level | Authoring | Resulting markup | Styled by |
|---|---|---|---|
| Page theme | Page Properties → **Theme** (`models/_page.json`) | `<meta name="theme" content="jackson-fp">` → `<body class="jackson-fp">` | `body.<theme>` token block in `styles/styles.css` |
| Hierarchy theme | Bulk metadata sheet `/content/page-styling/metadata` | Same `<meta name="theme">` on every matching page | Same as above |
| Block / section theme override | Rich Text → **Theme override** | `<div class="rich-text theme-ppm">` | `main .theme-<theme>` (same token block) |
| Section style | Section → **Style** (Highlight, Dark, Accent, Jackson Inline Highlight) | `<div class="section dark">` | `main .section.<style>`, follows the active theme |
| Inline style | Rich Text → Styles menu, or standard formatting | `<span class="rte-highlight">` / `<u>` | `blocks/rich-text/rich-text.css` |

`decorateTemplateAndTheme()` in `scripts/aem.js` turns the `theme` metadata into body
classes. **Precedence:** a theme set in a page's own properties overrides the bulk
metadata row. Leaving it on *Default* lets the page inherit from the sheet.

## Path → theme mapping (bulk metadata)

| URL | theme | nav | footer |
|---|---|---|---|
| `/jackson/**` | jackson | | |
| `/jackson/financial-professionals/**` | jackson-fp | | |
| `/jackson/statefarm/**` | jackson-statefarm | `/jackson/statefarm/nav` | `/jackson/statefarm/footer` |
| `/ppm/**` | ppm | `/ppm/nav` | `/ppm/footer` |

Keep the more specific rows below the general `/jackson/**` row; confirm on the
preview which row wins when several match. For the real migration, PPM (own domain)
would normally be its own EDS site sharing this code, with one `/**` → `ppm` row.

## Design tokens

Themes only set CSS custom properties. Global rules read them with fallbacks equal to
the boilerplate look, so unthemed pages are unchanged. Token groups (full list in the
`:root` comment of `styles/styles.css`):

- text: `--body-font-family`, `--body-font-size-*`, `--body-font-weight`, `--body-line-height`, `--text-color`
- headings: `--heading-font-family`, `--heading-font-weight`, `--heading-color`, `--h1-color`, `--h2-*`, `--h3-*`, `--heading-font-size-*`
- links: `--link-color`, `--link-hover-color`, `--link-font-weight`, `--link-text-transform`
- buttons: `--button-radius`, `--button-padding`, `--button-text-transform`, `--button-primary-*`, `--button-secondary-*`
- surfaces: `--light-color`, `--surface-dark-color`, `--surface-accent-color`, `--highlight-border-color`
- header / footer: `--nav-link-font-weight`, `--footer-bg`, `--footer-color`, `--footer-link-color`

Mobile values are the defaults; desktop values are set in the `width >= 900px` query.

## Fonts

No licensed fonts in the POC. Free OFL fonts are self-hosted in `fonts/` (Latin WOFF2):

| Licensed font | Stand-in | File |
|---|---|---|
| Apercu | DM Sans (variable 400–800) | `dm-sans-variable.woff2` (37 KB) |
| Superior Title | Playfair Display 700 | `playfair-display-bold.woff2` (23 KB) |
| AzoSans | Jost (variable 300–700) | `jost-variable.woff2` (27 KB) |
| CenturyStd-Book | Libre Baskerville 400 | `libre-baskerville-regular.woff2` (20 KB) |

`loadFonts()` in `scripts/scripts.js` loads only the font file of the themes on the page
(`THEME_FONTS` map): `styles/fonts-jackson.css` or `styles/fonts-ppm.css`, plus the
fonts of any block-level `.theme-*` override. Unthemed pages keep `styles/fonts.css`.
Size-matched fallbacks (`*-fallback` in `styles/styles.css`) limit layout shift; their
`size-adjust` values are estimates to re-check on a machine with Arial and Georgia.

**Switching to the licensed fonts later:** replace the WOFF2 files and `@font-face`
blocks in the brand's font CSS, update the font names in that theme's tokens, and
re-tune its fallback. No block or content changes.

## Rich Text block (`blocks/rich-text`)

- Fields: Text (rich text), Style (Lead, Callout, Quote, Dark, Accent, Jackson Inline
  Highlight, Two Columns), Theme override, Alignment. Options become block classes.
- Custom Universal Editor toolbar: filter `rich-text-rte` (in `_rich-text.json`) with a
  **Styles** menu (`rte-highlight`, `rte-pill`, `rte-accent`, `rte-small`, `rte-lead`). No
  free text color picker (hex colors would ignore the theme). The block JS points its
  rich text field at this filter.
- Fallback formatting, always kept by publishing: underline → Highlight, inline code →
  Pill, bold + italic → Accent text, subscript → Small print.
- To confirm on a published page: whether the `rte-*` span classes survive. If not,
  drop the Styles menu and keep the fallback formatting only.

## Search block (`blocks/search`) – styling only

- Fields: Placeholder, Results page, Provider (`cludo` / `site-index`).
- Renders an accessible search form (`?q=`) styled from theme tokens.
- Phase 2: Cludo script loaded on first focus (needs Jackson's customer / engine IDs);
  `site-index` results from `/query-index.json` (`helix-query.yaml`) for PPM.

## Adding a brand theme

1. Add an option to the `theme` select in `models/_page.json`.
2. Add `body.<theme>, main .theme-<theme> { … }` tokens (mobile) plus the desktop query
   in `styles/styles.css`, and add `.theme-<theme>` to the base-text rule.
3. Add the theme to `THEME_FONTS` in `scripts/scripts.js` (and a font CSS if new fonts).
4. Optionally add it to the Rich Text "Theme override" options.
5. `npm run build:json`, `npm run lint`, commit; add a bulk metadata row.

## Required configuration

- `paths.json` maps `/content/page-styling/` to `/` and publishes the bulk metadata
  sheet as `/metadata.json`.
- The site configuration's content source must point at
  `https://<author>/bin/franklin.delivery/<org>/<repo>/main` for **this** repository.
- The AEM technical account needs publish permission in the site access configuration.
- Publish the bulk metadata sheet and nav/footer fragments along with the pages.
