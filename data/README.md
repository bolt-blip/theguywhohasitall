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
| imageSrc | no | press-kit photo URL; CI downloads it to /img/products/<slug>.webp (only sources whose terms allow it) |
| imageCredit | no | shown under the product photo |
| links | no | [{ "retailer": "Makera", "url": "https://…", "affiliate": true }] — first link is the main button |
| featured | no | true = in "This week's finds" on the homepage |
| heroPick | no | true on one product = "Find of the week" card in the homepage hero |
| placeholder | no | true = shows a "details coming soon" note and adds noindex |
| restricted | no | true = shows the local-laws note (blades, air guns) |
| added | no | YYYY-MM-DD |
