# Jackson Style Audit (POC)

Computed styles measured from the live sites with a browser, on the landing page of each
area. Desktop = 1280px viewport (27 Nov 2026), mobile = 390px viewport (30 Nov 2026).
Dash is out of scope for this round (not publicly reachable).

These values feed the theme tokens in `styles/styles.css` (`body.jackson`, `body.jackson-fp`,
`body.jackson-statefarm`, `body.ppm`).

## Sources

| Area (meeting note) | URL | AEM clientlib | Search |
|---|---|---|---|
| 1 / 1.1 Jackson.com, Jackson content | https://www.jackson.com/ | `jackson-aem/clientlibs/jackson-base` | Cludo (`customer.cludo.com` script, `#nav-cludo-search-form`) |
| 1.2 FP | https://www.jackson.com/financial-professional.html | `jackson-fp/clientlibs/jackson-fp-base` | Cludo |
| 1.3 State Farm | https://www.jackson.com/statefarm.html | `jackson-aem/clientlibs/jackson-base` | Cludo |
| 2 PPM | https://www.ppmamerica.com/ | `ppm/clientlibs/clientlib-site` | AEM Search (`form action="/search"`) |

## Jackson.com → `jackson`

| Element | Desktop | Mobile |
|---|---|---|
| Body / p | Apercu 19px / 26px, 400, `#000` on `#fff` | Apercu 15.2px / 20.8px |
| H1 | Superior Title 700, 46px / 56px, `#EB0028` | 28.8px / 36.8px |
| H2 | Superior Title 700, 40px / 50px, `#5C2642` | 32px / 40px |
| H3 | Superior Title 700, 34px / 44px, `#5C2642` | 27.2px / 35.2px |
| Primary CTA (`.primary-cta-button`) | Apercu 600 16px, uppercase, bg `#EB0028`, white, radius 0, pad 8px 25px | same |
| Arrow CTA (`.cta-arrow-button`) | Apercu 600 19–20px, uppercase, black, no bg, pad-left 22px (arrow) | 15.2px |
| Inline link | 600, `#EB0028` | same |
| Footer | bg `#DBCFC7`, text `#474546` | same |
| Section backgrounds | `#F8F5F4` (warm light), `#DADADA`, `#DBCFC7` (taupe), `#474546` (charcoal) | — |

## FP → `jackson-fp`

| Element | Desktop | Mobile |
|---|---|---|
| Body / p | Apercu 16px / 24px, 400, `#000` | same |
| H1 | Superior Title 700, 72px, `#3B052E` | 48px / 56px |
| H2 | Superior Title 700, 48px, `#3B052E` | 36px / 49px |
| H3 | Apercu 700, 14px / 19.6px, `#000` | same |
| Primary button (`.primary-button`) | Apercu 700 16px, sentence case, bg `#fff`, 1px `#000` border, radius 27px, pad 15px 32px 14px | same |
| Header "Sign in" | Apercu 700 12px, bg `#EBEBEB`, radius 27px | — |
| Inline link | 400, `#000` | same |
| Section backgrounds | `#EBEBEB`, `#D4B5A3`, `#000`, `#474546` | — |
| Footer | sitemap bg `#000` with white links; disclosures bg `#474546`, white text | — |

## State Farm → `jackson-statefarm` (public page is a hub shell, values to confirm)

| Element | Desktop | Mobile |
|---|---|---|
| Body | Apercu 19px, `#000` | 15.2px |
| H2 | Apercu 600, 22px / 34px, `#000` | same |
| H3 | Apercu 600, 16px, `#474546` | 12.8px / 16px |
| Links | 800, `#474546` | — |
| Accent / surface | `#EB0028`, `#EDEDED` | — |
| Footer | bg `#DBCFC7`, text `#474546` | same |
| Header | "Jackson hub" logo, nav: Products / Training / Contact Us | — |

## PPM → `ppm`

| Element | Desktop | Mobile |
|---|---|---|
| Body / p | AzoSans-Light 18px / 32px, `#25282A` | same |
| H1 | CenturyStd-Book 500, 48px, `#25282A` | 40px / 48px |
| H2 | AzoSans-Bold, 24px, uppercase | 20px / 24px |
| H3 | CenturyStd-Book 500, 32px | 24px / 28.8px |
| Button (`.cmp-button`) | AzoSans-Light 16px, bg `#008578`, white, 2px border `#008578`, radius 2px, pad 10px 60px | same |
| Secondary nav active | bg `#5BC2E7`, text `#323232` | — |
| Links | AzoSans-Bold 16px, uppercase, `#6A737B` | — |
| Section backgrounds | `#004F59` (dark teal), `#F4F4F4` | — |

## Font stand-ins (POC, free OFL fonts, self-hosted)

| Licensed font | Stand-in |
|---|---|
| Apercu | DM Sans (variable 400–800) |
| Superior Title | Playfair Display 700 |
| AzoSans | Jost (variable 300–700) |
| CenturyStd-Book | Libre Baskerville 400 |
