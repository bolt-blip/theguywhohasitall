# Content data

Everything on the site is generated from these files. Add a product by adding an object to `products.json` and opening a PR; the site rebuilds on merge.

## products.json fields
| field | required | notes |
|---|---|---|
| slug | yes | URL: /p/<slug>/ — lowercase, hyphens |
| name, brand | yes | |
| category | yes | a `slug` from categories.json |
| price | no | number in USD used for budget pages, or null |
| priceLabel | no | display text, e.g. "From $1,399" or "~$100–$200" (defaults to price) |
| priceApprox | no | true = price not confirmed on the brand site |
| why | yes | one-line hook shown on cards |
| description | yes | longer write-up; blank line = new paragraph |
| specs | no | list of short strings |
| image | no | path under /public, e.g. "/img/products/flipper-zero.jpg", or full https URL |
| imageAlt | no | |
| brandNote | no | short line shown under the photo, e.g. a no-affiliation note a brand asked for |
| (local photos) | | imageSrc can be a repo path like data/photos/name.jpg, for photos brands send as attachments |
| imageCrop | no | {left, top, width, height} in source pixels, cut before resizing (e.g. to drop a caption bar) |
| imageFit | no | "contain" fits the whole photo on white (for very wide shots) instead of the default crop |
| imageSrc | no | press-kit photo URL; CI downloads it to /img/products/<slug>.webp (only sources whose terms allow it) |
| imageCredit | no | shown under the product photo |
| imageCreditUrl | no | link for the credit (for Wikimedia Commons, the file page, which shows the license) |
| links | no | [{ "retailer": "Makera", "url": "https://…", "affiliate": true }] — first link is the main button |
| featured | no | true = in "This week's finds" on the homepage |
| heroPick | no | true on one product = "Find of the week" card in the homepage hero |
| placeholder | no | true = shows a "details coming soon" note and adds noindex |
| restricted | no | true = shows the local-laws note (blades, air guns) |
| added | no | YYYY-MM-DD |

## guides.json fields (gift-guide articles at /guides/<slug>/)
| field | required | notes |
|---|---|---|
| slug | yes | URL: /guides/<slug>/ — use the search phrase, e.g. `gifts-for-tech-guys` |
| title | yes | H1 on the page |
| seoTitle | no | `<title>` tag, under ~60 characters; `{count}` is replaced with the number of picks |
| description | yes | meta description, ~150 characters |
| kicker | no | small label above the title |
| pillar | no | true on the main guide; linked from /guides/ |
| published, updated | yes / no | YYYY-MM-DD; bump `updated` when you change a guide |
| intro | yes | blank line = new paragraph |
| sections | yes | [{ heading, text?, picks: [{ slug, note }] }]; slug must exist in products.json |
| tips | no | [{ heading, text }] shown after the picks |

## site.json SEO fields
- `googleVerification`: the content value of Google Search Console's HTML-tag verification.
- `bingVerification`: the content value of Bing Webmaster Tools' `msvalidate.01` tag.
- `public/og/default.png` is the social share image used when a page has no product photo.
- `ga4Id`: Google Analytics 4 measurement ID (`G-XXXXXXX`). When set, the tag is added to every page and the privacy page gains an analytics paragraph.

## site.json: registry ("His list" at /list/)
`"registry": { "projectId": "<firebase project id>", "apiKey": "<firebase web API key>" }` turns on the /list/ page (indexed, in nav) and the "I have this / I want this" buttons on product pages. Without it, /list/ is a noindex demo that saves only in the visitor's browser. Lists live in Firestore collection `lists`, keyed by SHA-256 of the phone number; access rules are in `/firestore.rules` (paste into Firebase console > Firestore > Rules when they change). The web API key is public by design; the rules are what protect the data.

## suggestions.json ("Most wanted" at /wanted/)
Visitors' suggestions live in Firestore collection `suggestions` (id = the name in lowercase with dashes) and appear right away. Rules block links, phone numbers and rude words. A suggestion with 3 reports disappears for everyone until it's reviewed. This file is how we moderate without the Firebase console:
- `hide`: ids to remove from the page.
- `keep`: ids to show no matter how many reports they get.
- `added`: `{ "<id>": "<product slug>" }` once we add the item; the suggestion then links to the product.

- `imageZipEntry` (optional): when `imageSrc` is a press-kit .zip, a regex picking the image file inside it. Leave it unmatched once and the CI log lists the zip contents.

## More product fields (SEO)
- `whoFor`: 1–2 sentences on who the gift suits; shown as "Who it's for" and used in the product FAQ.
- `buyingTip`: 1–2 sentences of practical buying advice (stock, sizing, add-ons, laws); shown as "Before you buy".
- Guides can also have `faq: [{ q, a }]`, shown as a Questions section with FAQPage schema.
- Guide share images: run `node tools/guide-images.cjs` (needs Playwright) after adding or renaming a guide, and commit `public/og/guides/*.jpg` (1200x630 share previews) and `public/pins/*.jpg` (1000x1500 Pinterest pins). Pages fall back to the default image if a file is missing.

## Gift finder and click tracking

- `/gift-finder/` is a 4-question quiz built from all products (logic in `public/assets/site.js`, `[data-quiz]`). Recipient answers link to the matching recipient guide; add a row to `who` in `build.mjs` if you add a new recipient guide.
- Store links carry `data-out="<product slug>"`. site.js sends a GA4 `store_click` event (params: product, store, page_type) for those and `outbound_link` for other external links. The quiz sends `quiz_start` and `quiz_complete`.
- `site.json` `redirects`: map of old path to new path. When you remove or rename a product, add its old `/p/<slug>/` here so search engines and old links land somewhere useful.
