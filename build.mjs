// Static site generator for TheGuyWhoHasItAll.com. No dependencies.
// Usage: node build.mjs  ->  writes ./dist
import fs from 'node:fs';
import path from 'node:path';
import { icon } from './icons.mjs';

const root = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(root, 'dist');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));

const site = read('site.json');
const categories = read('categories.json');
const products = read('products.json');
const year = new Date().getUTCFullYear();

// ---------- validation ----------
const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
const seen = new Set();
for (const p of products) {
  for (const k of ['slug', 'name', 'category', 'why']) if (!p[k]) throw new Error(`Product missing "${k}": ${JSON.stringify(p).slice(0, 80)}`);
  if (!/^[a-z0-9-]+$/.test(p.slug)) throw new Error(`Bad slug: ${p.slug}`);
  if (seen.has(p.slug)) throw new Error(`Duplicate slug: ${p.slug}`);
  seen.add(p.slug);
  if (!catBySlug[p.category]) throw new Error(`Unknown category "${p.category}" on ${p.slug}`);
  for (const l of p.links || []) if (!/^https:\/\//.test(l.url || '')) throw new Error(`Link must be https on ${p.slug}`);
}

// Press-kit photos downloaded by fetch-images.mjs
for (const p of products) {
  if (!p.image && fs.existsSync(path.join(root, 'public/img/products', `${p.slug}.webp`))) p.image = `/img/products/${p.slug}.webp`;
}

// ---------- helpers ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const priceText = (p) => p.priceLabel || money(p.price);
const money = (n) => (n == null ? null : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: n % 1 ? 2 : 0 }));
const catUrl = (c) => `/c/${c.slug}/`;
const prodUrl = (p) => `/p/${p.slug}/`;
const inBudget = (p, b) => p.price != null && p.price >= b.min && (b.max == null || p.price < b.max);
const paras = (t = '') => t.split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join('\n');
const buyRel = (l) => (l.affiliate === false ? 'noopener' : 'sponsored nofollow noopener');

function write(rel, html) {
  const f = path.join(out, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}

function layout({ title, description, canonical, body, noindex = false, jsonld = [] }) {
  const fullTitle = title ? `${title} | ${site.name}` : `${site.name}: ${site.tagline}`;
  const url = site.url + canonical;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || site.description)}">
<link rel="canonical" href="${esc(url)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description || site.description)}">
<meta property="og:url" content="${esc(url)}">
<meta name="theme-color" content="#101010">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap row">
    <a class="logo" href="/">The Guy Who Has It All<span>.</span></a>
    <nav aria-label="Main">
      <a href="/#categories">Categories</a>
      <a href="/#finds">This week's finds</a>
      <a href="/#finder">Gift finder</a>
      <a href="/#list">Newsletter</a>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <nav aria-label="Categories" class="foot-cats">${categories.map((c) => `<a href="${catUrl(c)}">${esc(c.name)}</a>`).join('')}</nav>
    <div class="row foot-bottom">
      <p class="disclosure">We pick everything on this site ourselves. If you buy through our links, we may earn a commission. It never changes your price. <a href="/disclosure/">Affiliate disclosure</a></p>
      <p>&copy; ${year} TheGuyWhoHasItAll.com · <a href="/about/">About</a> · <a href="/privacy/">Privacy</a></p>
    </div>
  </div>
</footer>
<script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

function art(p, large = false) {
  const c = catBySlug[p.category];
  return `<div class="art art-${c.slug}${large ? ' art-lg' : ''}" aria-hidden="true">
    ${icon(c.slug, large ? 120 : 72, 'art-icon')}
    <span class="art-brand">${esc(p.brand && p.brand !== 'Various' ? p.brand : c.name)}</span>
  </div>`;
}

function card(p) {
  const c = catBySlug[p.category];
  const img = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.imageAlt || p.name)}" loading="lazy" width="680" height="440">`
    : art(p);
  const main = (p.links || [])[0];
  return `<article class="card" data-cat="${c.slug}">
  <a class="card-img" href="${prodUrl(p)}" tabindex="-1" aria-hidden="true">${img}</a>
  <div class="card-body">
    <a class="eyebrow" href="${catUrl(c)}">${esc(c.name)}</a>
    <h3><a href="${prodUrl(p)}">${esc(p.name)}</a></h3>
    <p class="why">${esc(p.why)}</p>
    <div class="card-foot">
      ${priceText(p) ? `<span class="price">${esc(priceText(p))}</span>` : '<span class="price muted">See price</span>'}
      ${main
        ? `<a class="btn-outline" href="${esc(main.url)}" rel="${buyRel(main)}" target="_blank">Check price →</a>`
        : `<a class="btn-outline" href="${prodUrl(p)}">See why →</a>`}
    </div>
  </div>
</article>`;
}

const grid = (list, empty = 'Finds for this one are coming soon.') =>
  list.length ? `<div class="grid-finds">${list.map(card).join('\n')}</div>` : `<p class="muted">${empty}</p>`;

const newsletter = () => `<section id="list" class="wrap section-tight">
  <div class="news">
    <div>
      <h2>5 cool things. Every Friday.</h2>
      <p>The best new finds before the holidays sneak up on you. No spam.</p>
    </div>
    <form ${site.newsletter.action ? `action="${esc(site.newsletter.action)}" method="post" target="_blank"` : 'data-pending="true"'} class="news-form">
      <label for="email" class="sr">Email address</label>
      <input id="email" name="email" type="email" required placeholder="you@email.com" autocomplete="email">
      <button type="submit">Sign me up</button>
      <p class="news-msg" role="status" hidden></p>
    </form>
  </div>
</section>`;

const budgetChips = (active) => `<div class="chips">${site.budgets
  .map((b) => `<a class="chip${b.slug === active ? ' on' : ''}" href="/budget/${b.slug}/">${esc(b.label)}</a>`)
  .join('')}</div>`;

const crumbs = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site.url + u })),
});

// ---------- build ----------
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
const urls = [];

// Home
{
  const featured = products.filter((p) => p.featured);
  const finds = featured.length ? featured : products.slice(0, 9);
  const usedCats = categories.filter((c) => finds.some((p) => p.category === c.slug));
  const body = `
<section class="hero-band">
  <div class="wrap hero">
    <div class="hero-copy">
      <p class="kicker">${esc(site.tagline)}</p>
      <h1>He doesn't have this. <em>Yet.</em></h1>
      <p class="lede">${esc(site.description)}</p>
      <div class="actions">
        <a class="btn" href="#categories">Browse categories</a>
        <a class="btn-ghost" href="#finder">Find a gift by budget</a>
      </div>
      <ul class="proof">
        <li><strong>${products.length}</strong> hand-picked finds</li>
        <li><strong>${categories.length}</strong> obsessions</li>
        <li><strong>5</strong> new finds every Friday</li>
      </ul>
    </div>
    ${(() => { const h = products.find((p) => p.heroPick) || finds[0]; const hc = catBySlug[h.category]; return `<a class="hero-pick" href="${prodUrl(h)}">
      <span class="tag">Find of the week</span>
      ${art(h, true)}
      <span class="hero-pick-body">
        <span class="eyebrow">${esc(hc.name)}</span>
        <span class="hero-pick-name">${esc(h.name)}</span>
        <span class="hero-pick-why">${esc(h.why)}</span>
        ${priceText(h) ? `<span class="price-tag">${esc(priceText(h))}</span>` : ''}
      </span>
    </a>`; })()}
  </div>
</section>

<section id="categories" class="wrap section">
  <h2>Pick his obsession</h2>
  <div class="grid-cats">
    ${categories.map((c) => { const n = products.filter((p) => p.category === c.slug).length; return `<a class="cat" href="${catUrl(c)}"><span class="cat-top">${icon(c.slug, 28, 'cat-icon')}<span class="cat-count">${n} ${n === 1 ? 'find' : 'finds'}</span></span><span class="cat-name">${esc(c.name)}</span><span class="cat-blurb">${esc(c.blurb)}</span></a>`; }).join('\n    ')}
  </div>
</section>

<section id="finds" class="band">
  <div class="wrap section">
    <div class="band-head">
      <h2>This week's finds</h2>
      <div class="filters" role="group" aria-label="Filter finds by category">
        <button type="button" class="chip on" data-filter="all" aria-pressed="true">All</button>
        ${usedCats.map((c) => `<button type="button" class="chip" data-filter="${c.slug}" aria-pressed="false">${esc(c.name)}</button>`).join('\n        ')}
      </div>
    </div>
    ${grid(finds)}
  </div>
</section>

<section id="finder" class="wrap section">
  <h2>What are you spending?</h2>
  <p class="muted big">Every pick is something he probably doesn't already own.</p>
  ${budgetChips()}
</section>
${newsletter()}`;
  write('index.html', layout({
    canonical: '/', body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url: site.url + '/' }],
  }));
  urls.push('/');
}

// Category pages
for (const c of categories) {
  const list = products.filter((p) => p.category === c.slug);
  const body = `
<section class="wrap page-head">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>${esc(c.name)}</span></nav>
  <div class="page-title">${icon(c.slug, 44, 'page-icon')}<h1>${esc(c.name)} gifts</h1></div>
  <p class="lede">${esc(c.blurb)}</p>
  <p class="count">${list.length} ${list.length === 1 ? 'find' : 'finds'}</p>
  ${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}
</section>
<section class="wrap section-tight">${grid(list)}</section>
<section class="wrap section-tight">
  <h2 class="h3">More obsessions</h2>
  <div class="chips">${categories.filter((x) => x !== c).map((x) => `<a class="chip" href="${catUrl(x)}">${esc(x.name)}</a>`).join('')}</div>
</section>
${newsletter()}`;
  write(`c/${c.slug}/index.html`, layout({
    title: `${c.name} gifts for the guy who has everything`,
    description: c.blurb, canonical: catUrl(c), body, noindex: list.length === 0,
    jsonld: [crumbs([['Home', '/'], [c.name, catUrl(c)]])],
  }));
  if (list.length) urls.push(catUrl(c));
}

// Product pages
for (const p of products) {
  const c = catBySlug[p.category];
  const links = p.links || [];
  const related = products.filter((x) => x.category === p.category && x !== p).slice(0, 3);
  const restricted = p.restricted || p.category === 'weapons';
  const adult = p.category === 'bar-and-smoke' && p.slug !== 'new-west-knifeworks-g-fusion-chef';
  const img = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.imageAlt || p.name)}" width="1200" height="900">`
    : art(p, true);
  const body = `
<article class="wrap product">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${catUrl(c)}">${esc(c.name)}</a> / <span>${esc(p.name)}</span></nav>
  <div class="product-grid">
    <div class="product-media">${img}${p.image && p.imageCredit ? `<p class="credit">Photo: ${esc(p.imageCredit)}</p>` : ''}</div>
    <div class="product-info">
      <a class="eyebrow" href="${catUrl(c)}">${esc(c.name)}</a>
      <h1>${esc(p.name)}</h1>
      ${p.brand ? `<p class="brand">by ${esc(p.brand)}</p>` : ''}
      <p class="why big">${esc(p.why)}</p>
      ${priceText(p) ? `<p class="price-lg">${esc(priceText(p))} <span class="muted small">${p.priceApprox ? 'approximate price' : 'list price'} as of ${esc(p.added ? new Date(p.added + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'our last check')}. Check the seller for today's price.</span></p>` : ''}
      <div class="buy">
        ${links.length
          ? links.map((l, i) => `<a class="${i ? 'btn-ghost' : 'btn'}" href="${esc(l.url)}" rel="${buyRel(l)}" target="_blank">${i ? 'Also at' : 'Check price at'} ${esc(l.retailer)} →</a>`).join('\n        ')
          : `<p class="note">Buy link coming soon.</p>`}
      </div>
      ${links.some((l) => l.affiliate !== false) ? `<p class="muted small">We may earn a commission if you buy through these links. <a href="/disclosure/">How this works</a></p>` : ''}
      ${adult ? `<p class="note">For adults 21 and over.</p>` : ''}
      ${restricted ? `<p class="note">Check your state and local laws before buying. Some sellers won't ship this item to every state.</p>` : ''}
    </div>
  </div>
  <div class="product-copy">
    <h2>Why he'll love it</h2>
    ${paras(p.description)}
    ${p.specs?.length ? `<h2>Quick specs</h2><ul class="specs">${p.specs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
  </div>
</article>
${related.length ? `<section class="band"><div class="wrap section"><h2>More ${esc(c.name)} finds</h2>${grid(related)}</div></section>` : ''}
${newsletter()}`;
  const productLd = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.why, category: c.name };
  if (p.brand) productLd.brand = { '@type': 'Brand', name: p.brand };
  if (p.image) productLd.image = p.image.startsWith('http') ? p.image : site.url + p.image;
  write(`p/${p.slug}/index.html`, layout({
    title: `${p.name}: a gift for the guy who has everything`,
    description: p.why, canonical: prodUrl(p), body, noindex: !!p.placeholder,
    jsonld: [crumbs([['Home', '/'], [c.name, catUrl(c)], [p.name, prodUrl(p)]]), productLd],
  }));
  if (!p.placeholder) urls.push(prodUrl(p));
}

// Budget pages
for (const b of site.budgets) {
  const list = products.filter((p) => inBudget(p, b)).sort((a, z) => a.price - z.price);
  const body = `
<section class="wrap page-head">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>Gift finder</span></nav>
  <h1>Gifts ${b.slug === '2000-plus' ? 'for when you want to go big' : esc(b.label.toLowerCase())}</h1>
  <p class="lede">Every pick is something he probably doesn't already own.</p>
  ${budgetChips(b.slug)}
</section>
<section class="wrap section-tight">${grid(list, 'Picks for this budget are coming soon.')}</section>
${newsletter()}`;
  write(`budget/${b.slug}/index.html`, layout({
    title: `Gifts for the guy who has everything: ${b.label}`, canonical: `/budget/${b.slug}/`, body, noindex: list.length === 0,
  }));
  if (list.length) urls.push(`/budget/${b.slug}/`);
}

// Static pages
const simple = (slug, title, html, description) => {
  write(`${slug}/index.html`, layout({ title, description, canonical: `/${slug}/`, body: `<section class="wrap page-head prose"><h1>${title}</h1>${html}</section>` }));
  urls.push(`/${slug}/`);
};
simple('about', 'About', `
<p>The Guy Who Has It All is a hand-picked list of rare, niche and genuinely cool things for the man who already owns everything. Most of it you won't find in the usual places.</p>
<p>We look for things with a story: small makers, cult-favorite gear, clever tools and objects he'll actually use or proudly show off.</p>
<p>Got a find we should know about? Tell us at <a href="mailto:hello@theguywhohasitall.com">hello@theguywhohasitall.com</a>.</p>`);
simple('disclosure', 'Affiliate disclosure', `
<p>We pick every product on this site ourselves. Some links are affiliate links: if you buy through them, the seller may pay us a small commission. It never changes the price you pay.</p>
<p>Affiliate links are marked as sponsored for search engines. Brands can't pay to be included in our picks. If we ever run a paid placement, it will be clearly labeled as sponsored.</p>
<p>Prices change often. The price you see on the seller's site at checkout is the one that counts.</p>`);
simple('privacy', 'Privacy', `
<p>We don't sell your data. If you sign up for the newsletter, we use your email address only to send it, and you can unsubscribe at any time.</p>
<p>When you click a link to a seller, that seller and any affiliate network may set cookies to track the referral. Their own privacy policies apply on their sites.</p>
<p>Questions: <a href="mailto:hello@theguywhohasitall.com">hello@theguywhohasitall.com</a>.</p>`);

// 404
write('404.html', layout({
  title: 'Not found', canonical: '/404.html', noindex: true,
  body: `<section class="wrap hero"><p class="kicker">404</p><h1>He doesn't have this page. Nobody does.</h1><div class="actions"><a class="btn" href="/">Back to the finds</a></div></section>`,
}));

// SEO files
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${site.url}${u}</loc></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`);
write('CNAME', site.domain + '\n');

console.log(`Built ${urls.length} indexable pages, ${products.length} products, ${categories.length} categories -> dist/`);
