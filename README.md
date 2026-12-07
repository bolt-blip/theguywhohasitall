# TheGuyWhoHasItAll.com

Static affiliate gift site. Zero dependencies: `node build.mjs` turns `data/*.json` into `dist/`.

- Content: `data/products.json`, `data/categories.json`, `data/site.json` (see `data/README.md`)
- Look: `public/assets/site.css`; templates live in `build.mjs`
- Images: `public/img/products/`
- Deploy: GitHub Actions → GitHub Pages on every push to `main` (custom domain from `dist/CNAME`)
- Preview locally: `node build.mjs && npx serve dist`
