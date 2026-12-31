// Static site generator for TheGuyWhoHasItAll.com. No dependencies.
// Usage: node build.mjs  ->  writes ./dist
import fs from 'node:fs';
import path from 'node:path';
import { icon } from './icons.mjs';
import crypto from 'node:crypto';

const root = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(root, 'dist');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));

const site = read('site.json');
const regLive = !!(site.registry?.projectId && site.registry?.apiKey);
const categories = read('categories.json');
const products = read('products.json');
const guides = fs.existsSync(path.join(root, 'data', 'guides.json')) ? read('guides.json') : [];
const suggestions = read('suggestions.json'); // moderation for /wanted/: see data/README.md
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
const prodBySlug = Object.fromEntries(products.map((p) => [p.slug, p]));
for (const [id, slug] of Object.entries(suggestions.added)) if (!prodBySlug[slug]) throw new Error(`suggestions.json: "${id}" points to unknown product "${slug}"`);
const guideSeen = new Set();
for (const g of guides) {
  for (const k of ['slug', 'title', 'description', 'intro', 'sections', 'published']) if (!g[k]) throw new Error(`Guide missing "${k}": ${g.slug || g.title}`);
  if (!/^[a-z0-9-]+$/.test(g.slug)) throw new Error(`Bad guide slug: ${g.slug}`);
  if (guideSeen.has(g.slug)) throw new Error(`Duplicate guide slug: ${g.slug}`);
  guideSeen.add(g.slug);
  for (const s of g.sections) for (const pick of s.picks || []) if (!prodBySlug[pick.slug]) throw new Error(`Guide ${g.slug} picks unknown product "${pick.slug}"`);
}
const guideImg = (g) => (fs.existsSync(path.join(root, 'public/og/guides', `${g.slug}.jpg`)) ? `/og/guides/${g.slug}.jpg` : null);
const pinImg = (g) => (fs.existsSync(path.join(root, 'public/pins', `${g.slug}.jpg`)) ? `/pins/${g.slug}.jpg` : null);
const guidePicks = (g) => g.sections.flatMap((s) => (s.picks || []).map((x) => prodBySlug[x.slug]));
const guideTitle = (g) => (g.seoTitle || g.title).replace('{count}', guidePicks(g).length);
const guidesFor = (p) => guides.filter((g) => guidePicks(g).includes(p));
const fmtDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const latest = (...ds) => ds.filter(Boolean).sort().pop();

// Press-kit photos downloaded by fetch-images.mjs
for (const p of products) {
  if (!p.image && fs.existsSync(path.join(root, 'public/img/products', `${p.slug}.webp`))) p.image = `/img/products/${p.slug}.webp`;
}

// Cache-busting versions for CSS/JS
const ver = (f) => crypto.createHash('sha1').update(fs.readFileSync(path.join(root, 'public', f))).digest('hex').slice(0, 8);
const cssV = ver('assets/site.css'), jsV = ver('assets/site.js');

// ---------- helpers ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const priceText = (p) => p.priceLabel || money(p.price);
const money = (n) => (n == null ? null : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: n % 1 ? 2 : 0 }));
const catUrl = (c) => `/c/${c.slug}/`;
const prodUrl = (p) => `/p/${p.slug}/`;
const inBudget = (p, b) => p.price != null && p.price >= b.min && (b.max == null || p.price < b.max);
const paras = (t = '') => t.split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join('\n');
const buyRel = (l) => (l.affiliate === false ? 'noopener' : 'sponsored nofollow noopener');

const wantedStrip = () => (regLive ? `<section class="wrap section-tight"><div class="wanted-strip"><div><h2>Want something we don't have?</h2><p class="muted">Suggest it, and see what other people are hoping we'll add.</p></div><a class="btn" href="/wanted/">Suggest an item</a></div></section>` : '');

function write(rel, html) {
  const f = path.join(out, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}

// Titles: keep the brand suffix only when the whole thing stays short enough for search results.
const makeTitle = (title) => {
  if (!title) return `Unique Gifts for Men Who Have Everything | ${site.name}`;
  const withBrand = `${title} | ${site.name}`;
  return withBrand.length <= 65 ? withBrand : title;
};
const absUrl = (u) => (!u ? null : u.startsWith('http') ? u : site.url + u);
// "Save to Pinterest" link: plain URL, no Pinterest script or tracking on the page.
const pinLink = (pageUrl, media, text) => media ? `<a class="btn-outline pin-save" href="https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(site.url + pageUrl)}&media=${encodeURIComponent(absUrl(media))}&description=${encodeURIComponent(text)}" target="_blank" rel="noopener nofollow">Save to Pinterest</a>` : '';

// Raw verification snippets (affiliate networks etc.) placed on the homepage only; delete the file once verified.
const homeVerify = fs.existsSync(path.join(root, 'data/verify/homepage.html')) ? fs.readFileSync(path.join(root, 'data/verify/homepage.html'), 'utf8') : '';

function layout({ title, description, canonical, body, noindex = false, jsonld = [], ogType = 'website', image, article }) {
  const fullTitle = makeTitle(title);
  const url = site.url + canonical;
  const desc = description || site.description;
  const ogImage = absUrl(image) || site.url + '/og/default.png';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
${canonical === '/' ? homeVerify : ''}
${site.googleVerification ? `<meta name="google-site-verification" content="${esc(site.googleVerification)}">` : ''}
${site.bingVerification ? `<meta name="msvalidate.01" content="${esc(site.bingVerification)}">` : ''}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(ogImage)}">
${image ? '' : '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">'}
<meta property="og:image:alt" content="${esc(site.name)}">
${article ? `<meta property="article:published_time" content="${article.published}">\n<meta property="article:modified_time" content="${article.updated || article.published}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="alternate" type="application/rss+xml" title="${esc(site.name)} gift guides" href="/feed.xml">
${site.ga4Id ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(site.ga4Id)}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(site.ga4Id)});</script>` : ''}
<meta name="theme-color" content="#101010">
<link rel="icon" href="/favicon.ico?v=${ver('favicon.ico')}" sizes="32x32">
<link rel="icon" href="/favicon.svg?v=${ver('favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=${ver('apple-touch-icon.png')}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css?v=${cssV}">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap row">
    <a class="logo" href="/"><svg viewBox="0 0 100 100" width="36" height="36" aria-hidden="true" focusable="false"><rect x="2" y="22" width="12" height="17" rx="3" fill="#E2B84A"/><rect x="2" y="61" width="12" height="17" rx="3" fill="#E2B84A"/><rect x="9" y="6" width="85" height="88" rx="13" fill="#1C1C1C" stroke="#E2B84A" stroke-width="4"/><circle cx="51.5" cy="50" r="29" fill="#0A0A0A" stroke="#E2B84A" stroke-width="8"/><rect x="48" y="29" width="7" height="42" rx="3" transform="rotate(0 51.5 50)" fill="#E2B84A"/><rect x="48" y="29" width="7" height="42" rx="3" transform="rotate(60 51.5 50)" fill="#E2B84A"/><rect x="48" y="29" width="7" height="42" rx="3" transform="rotate(120 51.5 50)" fill="#E2B84A"/></svg><b>The Guy Who Has It All<span>.</span></b></a>
    <nav aria-label="Main">
      <a href="/gifts/">All gifts</a>
      <a href="/guides/">Gift guides</a>
      ${regLive ? '<a href="/list/">His list</a>' : ''}
      ${regLive ? '<a href="/wanted/">Most wanted</a>' : ''}
      <a href="/#categories">Categories</a>
      <a href="/#finds">This week's finds</a>
      <a href="/gift-finder/">Gift finder</a>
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
    ${guides.length ? `<nav aria-label="Gift guides" class="foot-cats foot-guides">${guides.map((g) => `<a href="/guides/${g.slug}/">${esc(g.title)}</a>`).join('')}</nav>` : ''}
    <div class="row foot-bottom">
      <p class="disclosure">We pick everything on this site ourselves. If you buy through our links, we may earn a commission. It never changes your price. <a href="/disclosure/">Affiliate disclosure</a></p>
      <p>&copy; ${year} TheGuyWhoHasItAll.com · <a href="/about/">About</a> · <a href="/privacy/">Privacy</a></p>
    </div>
  </div>
</footer>
<script src="/assets/site.js?v=${jsV}" defer></script>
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
    ? `<img src="${esc(p.image)}" alt="${esc(altFor(p))}" loading="lazy" width="680" height="440">`
    : art(p);
  const main = (p.links || [])[0];
  return `<article class="card" data-cat="${c.slug}" data-price="${p.price ?? ''}" data-photo="${p.image ? 1 : 0}" data-featured="${p.featured ? 1 : 0}">
  <a class="card-img" href="${prodUrl(p)}" tabindex="-1" aria-hidden="true">${img}</a>
  <div class="card-body">
    <a class="eyebrow" href="${catUrl(c)}">${esc(c.name)}</a>
    <h3><a href="${prodUrl(p)}">${esc(p.name)}</a></h3>
    <p class="why">${esc(p.why)}</p>
    <div class="card-foot">
      ${priceText(p) ? `<span class="price">${esc(priceText(p))}</span>` : '<span class="price muted">See price</span>'}
      ${main
        ? `<a class="btn-outline" href="${esc(main.url)}" rel="${buyRel(main)}" target="_blank" data-out="${p.slug}">Check price →</a>`
        : `<a class="btn-outline" href="${prodUrl(p)}">See why →</a>`}
    </div>
  </div>
</article>`;
}

const altFor = (p) => p.imageAlt || `${p.name}${p.brand && p.brand !== 'Various' && !p.name.includes(p.brand) ? ` by ${p.brand}` : ''}`;
const faqLd = (faqs) => ({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});
const productFaqs = (p, c) => {
  const out = [];
  const links = p.links || [];
  if (priceText(p)) out.push([`How much does the ${p.name} cost?`, `${priceText(p)}${p.priceApprox ? ', approximately,' : ''} at our last check. Prices change, so check the seller for today's price.`]);
  if (links.length) out.push([`Where can I buy the ${p.name}?`, `${links.map((l) => l.retailer).join(', ').replace(/, ([^,]*)$/, ' or $1')}. We link straight to ${links.length > 1 ? 'these sellers' : 'the seller'}.`]);
  if (p.whoFor) out.push([`Is the ${p.name} a good gift for a man who has everything?`, `${p.why} ${p.whoFor}`]);
  if (p.restricted || c.slug === 'weapons') out.push([`Is the ${p.name} legal to buy?`, `It's legal to buy and own in most US states, but rules vary. Check your state and local laws first, and note that some sellers won't ship to every state.`]);
  return out;
};

const guideCard = (g) => `<a class="guide-card" href="/guides/${g.slug}/">
  <span class="eyebrow">${esc(g.kicker || 'Gift guide')}</span>
  <span class="guide-card-title">${esc(g.title)}</span>
  <span class="guide-card-desc">${esc(g.description)}</span>
  <span class="guide-card-meta">${guidePicks(g).length} picks →</span>
</a>`;

const grid = (list, empty = 'Finds for this one are coming soon.') =>
  list.length ? `<div class="grid-finds">${list.map(card).join('\n')}</div>` : `<p class="muted">${empty}</p>`;

// Interactive filter bar (category / price / sort). Works on the .grid-finds that follows it.
const filterBar = (list, { cats = true } = {}) => {
  const used = categories.filter((c) => list.some((p) => p.category === c.slug));
  const prices = site.budgets.filter((b) => list.some((p) => inBudget(p, b)));
  return `<div class="filterbar" data-filterbar>
  ${cats && used.length > 1 ? `<div class="filters" role="group" aria-label="Filter by category" data-group="cat">
    <button type="button" class="chip on" data-value="all" aria-pressed="true">All</button>
    ${used.map((c) => `<button type="button" class="chip" data-value="${c.slug}" aria-pressed="false">${esc(c.name)}</button>`).join('\n    ')}
  </div>` : ''}
  <div class="filter-row">
    ${prices.length > 1 ? `<div class="filters" role="group" aria-label="Filter by price" data-group="price">
      <span class="filter-label">Price</span>
      <button type="button" class="chip chip-sm on" data-value="all" aria-pressed="true">Any</button>
      ${prices.map((b) => `<button type="button" class="chip chip-sm" data-value="${b.min}-${b.max ?? ''}" aria-pressed="false">${esc(b.label)}</button>`).join('\n      ')}
    </div>` : ''}
    <label class="sort">Sort
      <select data-sort>
        <option value="default">Our picks</option>
        <option value="price-asc">Price: low to high</option>
        <option value="price-desc">Price: high to low</option>
      </select>
    </label>
  </div>
  <p class="filter-count muted small" role="status" aria-live="polite"></p>
</div>`;
};

const newsletter = () => `<section id="list" class="wrap section-tight">
  <div class="news">
    <div>
      <h2>5 cool things. Every Friday.</h2>
      <p>The best new finds before the holidays sneak up on you. No spam.</p>
    </div>
    <form ${site.newsletter.action ? `action="${esc(site.newsletter.action)}" method="post" target="_blank" data-live="true"` : 'data-pending="true"'} class="news-form">
      <label for="email" class="sr">Email address</label>
      <input id="email" name="email_address" type="email" required placeholder="you@email.com" autocomplete="email">
      <button type="submit">Sign me up</button>
      <p class="news-msg" role="status" hidden></p>
    </form>
  </div>
</section>`;

const budgetChips = (active) => `<div class="chips">${site.budgets
  .map((b) => `<a class="chip${b.slug === active ? ' on' : ''}" href="/budget/${b.slug}/">${esc(b.label)}</a>`)
  .join('')}</div>`;

const itemList = (name, list, url) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name,
  url: site.url + url,
  numberOfItems: list.length,
  itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: site.url + prodUrl(p), name: p.name })),
});
const org = {
  '@type': 'Organization',
  '@id': site.url + '/#org',
  name: site.name,
  url: site.url + '/',
  logo: { '@type': 'ImageObject', url: site.url + '/og/logo.png', width: 512, height: 512 },
  ...(site.email ? { email: site.email } : {}),
};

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
        <a class="btn-ghost" href="/gift-finder/">Find his gift in 4 questions</a>
      </div>
      <ul class="proof">
        <li><strong>${products.length}</strong> hand-picked finds</li>
        <li><strong>${categories.length}</strong> obsessions</li>
        <li><strong>5</strong> new finds every Friday</li>
      </ul>
    </div>
    ${(() => { const h = products.find((p) => p.heroPick) || finds[0]; const hc = catBySlug[h.category]; return `<a class="hero-pick" href="${prodUrl(h)}">
      <span class="tag">Find of the week</span>
      ${h.image ? `<img class="hero-pick-img" src="${esc(h.image)}" alt="${esc(altFor(h))}" width="680" height="425" fetchpriority="high">` : art(h, true)}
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
      <a href="/gifts/">See all ${products.length} gifts →</a>
    </div>
    ${filterBar(finds)}
    ${grid(finds)}
    <div class="see-all"><a class="btn" href="/gifts/">See all ${products.length} gifts →</a><p class="muted">You're looking at ${finds.length} of ${products.length}. Browse the full list by category, price or newest.</p></div>
  </div>
</section>

${guides.length ? `<section id="guides" class="wrap section">
  <div class="band-head"><h2>Gift guides</h2><a href="/guides/">All guides →</a></div>
  <div class="grid-guides">${guides.slice(0, 6).map(guideCard).join('\n')}</div>
</section>` : ''}

<section id="finder" class="band"><div class="wrap section">
  <h2>What are you spending?</h2>
  <p class="muted big">Every pick is something he probably doesn't already own. Or <a href="/gift-finder/">answer 4 quick questions</a> and we'll pick for you.</p>
  ${budgetChips()}
</div></section>
${wantedStrip()}
${newsletter()}`;
  write('index.html', layout({
    canonical: '/', body,
    jsonld: [
      { '@context': 'https://schema.org', '@graph': [
        org,
        { '@type': 'WebSite', '@id': site.url + '/#website', name: site.name, alternateName: 'TheGuyWhoHasItAll.com', url: site.url + '/', description: site.description, publisher: { '@id': site.url + '/#org' } },
      ] },
      itemList("This week's finds", finds, '/'),
    ],
  }));
  urls.push(['/', latest(...products.map((p) => p.added), ...guides.map((g) => g.updated))]);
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
<section class="wrap section-tight">${list.length > 3 ? filterBar(list, { cats: false }) : ''}${grid(list)}</section>
${(() => { const gs = guides.filter((g) => guidePicks(g).some((p) => p.category === c.slug)).slice(0, 3); return gs.length ? `<section class="wrap section-tight"><h2 class="h3">Gift guides with ${esc(c.name.toLowerCase())} picks</h2><div class="grid-guides">${gs.map(guideCard).join('')}</div></section>` : ''; })()}
<section class="wrap section-tight">
  <h2 class="h3">More obsessions</h2>
  <div class="chips">${categories.filter((x) => x !== c).map((x) => `<a class="chip" href="${catUrl(x)}">${esc(x.name)}</a>`).join('')}</div>
</section>
${newsletter()}`;
  write(`c/${c.slug}/index.html`, layout({
    title: `${c.name} gifts for the man who has everything`,
    description: `${list.length} hand-picked ${c.name.toLowerCase()} gifts for the guy who has everything. ${c.blurb}`,
    canonical: catUrl(c), body, noindex: list.length === 0,
    jsonld: [crumbs([['Home', '/'], [c.name, catUrl(c)]]), itemList(`${c.name} gifts`, list, catUrl(c))],
  }));
  if (list.length) urls.push([catUrl(c), latest(...list.map((p) => p.added))]);
}

const regItems = products.filter((p) => !p.placeholder).map((p) => ({ s: p.slug, n: p.name, c: catBySlug[p.category].name, i: p.image || null }));
const regScripts = (withItems) => `<script>window.REG_CFG=${JSON.stringify(regLive ? { projectId: site.registry.projectId, apiKey: site.registry.apiKey } : {})};${withItems ? `window.REG_ITEMS=${JSON.stringify(regItems).replace(/</g, '\\u003c')};` : ''}</script>
<script src="/assets/registry.js?v=${ver('assets/registry.js')}" defer></script>`;
// Product pages
for (const p of products) {
  const c = catBySlug[p.category];
  const links = p.links || [];
  const related = products.filter((x) => x.category === p.category && x !== p).slice(0, 3);
  const restricted = p.restricted || p.category === 'weapons';
  const adult = p.category === 'bar-and-smoke' && p.slug !== 'new-west-knifeworks-g-fusion-chef';
  const img = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(altFor(p))}" width="1200" height="900" fetchpriority="high" decoding="async">`
    : art(p, true);
  const budget = p.price != null ? site.budgets.find((b) => inBudget(p, b)) : null;
  const faqs = productFaqs(p, c);
  const body = `
<article class="wrap product">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${catUrl(c)}">${esc(c.name)}</a> / <span>${esc(p.name)}</span></nav>
  <div class="product-grid">
    <div class="product-media">${img}${p.image && p.imageCredit ? `<p class="credit">Photo: ${p.imageCreditUrl ? `<a href="${esc(p.imageCreditUrl)}" rel="noopener" target="_blank">${esc(p.imageCredit)}</a>` : esc(p.imageCredit)}</p>` : ''}${p.brandNote ? `<p class="credit brand-note">${esc(p.brandNote)}</p>` : ''}</div>
    <div class="product-info">
      <a class="eyebrow" href="${catUrl(c)}">${esc(c.name)}</a>
      <h1>${esc(p.name)}</h1>
      ${p.brand ? `<p class="brand">by ${esc(p.brand)}</p>` : ''}
      <p class="why big">${esc(p.why)}</p>
      ${priceText(p) ? `<p class="price-lg">${esc(priceText(p))} <span class="muted small">${p.priceApprox ? 'approximate price' : 'list price'} as of ${esc(p.added ? new Date(p.added + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'our last check')}. Check the seller for today's price.</span></p>` : ''}
      <div class="buy">
        ${links.length
          ? links.map((l, i) => `<a class="${i ? 'btn-ghost' : 'btn'}" href="${esc(l.url)}" rel="${buyRel(l)}" target="_blank" data-out="${p.slug}">${i ? 'Also at' : 'Check price at'} ${esc(l.retailer)} →</a>`).join('\n        ')
          : `<p class="note">Buy link coming soon.</p>`}
      </div>
      ${links.some((l) => l.affiliate !== false) ? `<p class="muted small">We may earn a commission if you buy through these links. <a href="/disclosure/">How this works</a></p>` : ''}
      ${regLive ? `<div class="reg-mark" data-reg-mark="${p.slug}"></div>` : ''}
      ${adult ? `<p class="note">For adults 21 and over.</p>` : ''}
      ${restricted ? `<p class="note">Check your state and local laws before buying. Some sellers won't ship this item to every state.</p>` : ''}
    </div>
  </div>
  <div class="product-copy">
    <h2>Why he'll love it</h2>
    ${paras(p.description)}
    ${p.whoFor ? `<h2>Who it's for</h2>${paras(p.whoFor)}` : ''}
    ${p.specs?.length ? `<h2>Quick specs</h2><ul class="specs">${p.specs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${p.buyingTip ? `<h2>Before you buy</h2>${paras(p.buyingTip)}` : ''}
    ${faqs.length ? `<h2>Questions</h2><div class="faq">${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>` : ''}
    ${guidesFor(p).length ? `<h2>Featured in</h2><ul class="featured-in">${guidesFor(p).map((g) => `<li><a href="/guides/${g.slug}/">${esc(g.title)}</a></li>`).join('')}</ul>` : ''}
    <p class="more-links">More ideas: <a href="${catUrl(c)}">all ${esc(c.name)} gifts</a>${budget ? ` · <a href="/budget/${budget.slug}/">${esc(budget.label.toLowerCase().startsWith('go big') ? 'gifts over $2,000' : 'gifts ' + budget.label.replace(/^Under/, 'under'))}</a>` : ''} · <a href="/gifts/">every gift</a> · <a href="/gift-finder/">gift finder quiz</a></p>
    ${pinLink(prodUrl(p), p.image, `${p.name}: gift idea for the man who has everything`)}
  </div>
</article>
${related.length ? `<section class="band"><div class="wrap section"><h2>More ${esc(c.name)} finds</h2>${grid(related)}</div></section>` : ''}
${newsletter()}
${regLive ? regScripts(false) : ''}`;
  const productLd = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: [p.why, p.whoFor].filter(Boolean).join(' '), category: c.name };
  if (p.brand) productLd.brand = { '@type': 'Brand', name: p.brand };
  if (p.image) productLd.image = absUrl(p.image);
  productLd.url = site.url + prodUrl(p);
  if (p.price != null && !p.priceApprox && !p.priceLabel?.includes('–') && links[0]) {
    productLd.offers = { '@type': 'Offer', price: Number(p.price).toFixed(2), priceCurrency: 'USD', url: links[0].url, seller: { '@type': 'Organization', name: links[0].retailer } };
  }
  // Google's Product snippet and Merchant listing reports need both an offer and an image.
  // We are a guide, not the seller, so only emit Product markup when we can supply both;
  // otherwise the page keeps its breadcrumb and FAQ markup only.
  const emitProduct = !!(productLd.offers && productLd.image);
  const pTitle = `${p.name}: gift idea for the man who has everything`;
  write(`p/${p.slug}/index.html`, layout({
    title: pTitle.length <= 65 ? pTitle : `${p.name} gift idea`,
    description: `${p.why}${priceText(p) ? ` ${priceText(p)}.` : ''}`, canonical: prodUrl(p), body, noindex: !!p.placeholder, image: p.image,
    jsonld: [crumbs([['Home', '/'], [c.name, catUrl(c)], [p.name, prodUrl(p)]]), ...(emitProduct ? [productLd] : []), ...(faqs.length ? [faqLd(faqs)] : [])],
  }));
  if (!p.placeholder) urls.push([prodUrl(p), p.updated || p.added]);
}

// All gifts page
{
  const body = `
<section class="wrap page-head">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>All gifts</span></nav>
  <h1>Every gift for the guy who has everything</h1>
  <p class="lede">All ${products.length} finds in one place. Filter by his obsession and your budget.</p>
</section>
<section class="wrap section-tight">${filterBar(products)}${grid(products)}</section>
${wantedStrip()}
${newsletter()}`;
  write('gifts/index.html', layout({
    title: 'All gifts for the man who has everything',
    description: `Browse all ${products.length} hand-picked gifts for men who have everything. Filter by category and price, from under $100 to go-big gifts.`,
    canonical: '/gifts/', body,
    jsonld: [crumbs([['Home', '/'], ['All gifts', '/gifts/']]), itemList('All gifts', products, '/gifts/')],
  }));
  urls.push(['/gifts/', latest(...products.map((p) => p.added))]);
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
  const bName = b.max == null ? `Luxury gifts over ${money(b.min)}` : b.min === 0 ? `Gifts under ${money(b.max)}` : `Gifts from ${money(b.min)} to ${money(b.max)}`;
  write(`budget/${b.slug}/index.html`, layout({
    title: `${bName} for the man who has everything`,
    description: `${list.length} unique ${bName.toLowerCase()} for men who have everything. Rare, niche and hand-picked finds he probably doesn't own yet.`,
    canonical: `/budget/${b.slug}/`, body, noindex: list.length === 0,
    jsonld: [crumbs([['Home', '/'], [b.label, `/budget/${b.slug}/`]]), itemList(bName, list, `/budget/${b.slug}/`)],
  }));
  if (list.length) urls.push([`/budget/${b.slug}/`, latest(...list.map((p) => p.added))]);
}

// Gift guides
const pickRow = (p, note, n) => {
  const c = catBySlug[p.category];
  const main = (p.links || [])[0];
  const img = p.image ? `<img src="${esc(p.image)}" alt="${esc(altFor(p))}" loading="lazy" width="680" height="440">` : art(p);
  return `<article class="pick" id="${p.slug}">
  <a class="pick-media" href="${prodUrl(p)}" tabindex="-1" aria-hidden="true">${img}</a>
  <div class="pick-body">
    <p class="pick-num">${n}. <a class="eyebrow" href="${catUrl(c)}">${esc(c.name)}</a></p>
    <h3><a href="${prodUrl(p)}">${esc(p.name)}</a></h3>
    ${p.brand && p.brand !== 'Various' ? `<p class="brand">by ${esc(p.brand)}</p>` : ''}
    <p class="pick-note">${esc(note || p.why)}</p>
    <div class="card-foot">
      ${priceText(p) ? `<span class="price">${esc(priceText(p))}</span>` : '<span class="price muted">See price</span>'}
      <span class="pick-actions">
        <a href="${prodUrl(p)}">Details</a>
        ${main ? `<a class="btn-outline" href="${esc(main.url)}" rel="${buyRel(main)}" target="_blank" data-out="${p.slug}">Check price at ${esc(main.retailer)} →</a>` : ''}
      </span>
    </div>
  </div>
</article>`;
};


for (const g of guides) {
  const url = `/guides/${g.slug}/`;
  const picks = guidePicks(g);
  let n = 0;
  const hasRestricted = picks.some((p) => p.restricted || p.category === 'weapons');
  const mine = new Set(picks);
  const others = guides.filter((x) => x !== g)
    .map((x) => [x, guidePicks(x).filter((p) => mine.has(p)).length + (x.pillar ? 0.5 : 0)])
    .sort((a, z) => z[1] - a[1]).slice(0, 3).map(([x]) => x);
  const cats = categories.filter((c) => picks.some((p) => p.category === c.slug));
  const body = `
<article class="guide">
  <header class="wrap page-head guide-head">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides/">Gift guides</a> / <span>${esc(g.title)}</span></nav>
    <p class="kicker">${esc(g.kicker || 'Gift guide')}</p>
    <h1>${esc(g.title)}</h1>
    <p class="byline">By the editors of ${esc(site.name)} · Updated <time datetime="${g.updated || g.published}">${fmtDate(g.updated || g.published)}</time> · ${picks.length} picks</p>
    ${pinLink(url, pinImg(g) || picks.find((x) => x.image)?.image, g.title)}
    <div class="prose guide-intro">${paras(g.intro)}</div>
    <p class="muted small guide-disclosure">We pick everything ourselves. If you buy through our links we may earn a commission, at no cost to you. <a href="/disclosure/">How this works</a></p>
    ${hasRestricted ? '<p class="note">Some picks below are blades or sporting weapons. Check your state and local laws before buying; some sellers won\'t ship to every state.</p>' : ''}
    <nav class="toc" aria-label="In this guide"><p class="toc-title">In this guide</p><ol>${g.sections.map((s, i) => `<li><a href="#s${i + 1}">${esc(s.heading)}</a></li>`).join('')}${(g.tips || []).map((t, i) => `<li><a href="#t${i + 1}">${esc(t.heading)}</a></li>`).join('')}${g.faq?.length ? '<li><a href="#faq">Questions</a></li>' : ''}</ol></nav>
  </header>
  <div class="wrap guide-body">
    ${g.sections.map((s, i) => `<section class="guide-section" id="s${i + 1}">
      <h2>${esc(s.heading)}</h2>
      ${s.text ? `<div class="prose">${paras(s.text)}</div>` : ''}
      <div class="picks">${(s.picks || []).map((x) => pickRow(prodBySlug[x.slug], x.note, ++n)).join('\n')}</div>
    </section>`).join('\n')}
    ${(g.tips || []).map((t, i) => `<section class="guide-section prose" id="t${i + 1}"><h2>${esc(t.heading)}</h2>${paras(t.text)}</section>`).join('\n')}
    ${g.faq?.length ? `<section class="guide-section" id="faq"><h2>Questions</h2><div class="faq">${g.faq.map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</div></section>` : ''}
    <section class="guide-section"><h2 class="h3">Keep browsing</h2><p class="muted">Not sure yet? <a href="/gift-finder/">Answer 4 quick questions</a> and we'll pick for you.</p><div class="chips">${cats.map((c) => `<a class="chip" href="${catUrl(c)}">${esc(c.name)} gifts</a>`).join('')}${site.budgets.map((b) => `<a class="chip" href="/budget/${b.slug}/">${esc(b.label)}</a>`).join('')}</div></section>
  </div>
</article>
${others.length ? `<section class="band"><div class="wrap section"><h2>More gift guides</h2><div class="grid-guides">${others.map(guideCard).join('')}</div></div></section>` : ''}
${newsletter()}`;
  write(`guides/${g.slug}/index.html`, layout({
    title: guideTitle(g), description: g.description, canonical: url, body, ogType: 'article', article: g, image: guideImg(g),
    jsonld: [
      crumbs([['Home', '/'], ['Gift guides', '/guides/'], [g.title, url]]),
      {
        '@context': 'https://schema.org', '@type': 'Article', headline: guideTitle(g), description: g.description,
        datePublished: g.published, dateModified: g.updated || g.published, image: [absUrl(guideImg(g) || '/og/default.png')],
        mainEntityOfPage: site.url + url, author: { '@type': 'Organization', name: `${site.name} editors`, url: site.url + '/about/' },
        publisher: org,
      },
      itemList(g.title, picks, url),
      ...(g.faq?.length ? [faqLd(g.faq.map((x) => [x.q, x.a]))] : []),
    ],
  }));
  urls.push([url, g.updated || g.published]);
}

if (guides.length) {
  const body = `
<section class="wrap page-head">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>Gift guides</span></nav>
  <h1>Gift guides for the man who has everything</h1>
  <p class="lede">Hand-picked lists for every obsession and budget. Start with <a href="/guides/${guides.find((g) => g.pillar)?.slug || guides[0].slug}/">the big list</a> if you don't know where to begin.</p>
</section>
<section class="wrap section-tight"><div class="grid-guides">${guides.map(guideCard).join('\n')}</div></section>
${newsletter()}`;
  write('guides/index.html', layout({
    title: 'Gift guides for the man who has everything', canonical: '/guides/', body,
    description: 'Gift guides for men who have everything: Christmas ideas, luxury picks, gifts under $50 and $200, and guides for gamers, engineers, woodworkers, riders, hunters, whiskey lovers and more.',
    jsonld: [crumbs([['Home', '/'], ['Gift guides', '/guides/']]), {
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'Gift guides',
      itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: `${site.url}/guides/${g.slug}/`, name: g.title })),
    }],
  }));
  urls.push(['/guides/', latest(...guides.map((g) => g.updated || g.published))]);
}

// Gift finder quiz (logic in public/assets/site.js, [data-quiz])
{
  const who = [
    ['dad', 'Dad', 'gifts-for-dad-who-has-everything'], ['husband', 'Husband', 'gifts-for-husband-who-has-everything'],
    ['boyfriend', 'Boyfriend', 'gifts-for-boyfriend-who-has-everything'], ['brother', 'Brother', 'gifts-for-brother-who-has-everything'],
    ['grandpa', 'Grandpa', 'gifts-for-grandpa-who-has-everything'], ['friend', 'Friend or coworker', 'gifts-for-the-man-who-has-everything'],
  ].filter(([, , g]) => guides.some((x) => x.slug === g));
  const vibes = [
    ['useful', 'Something he will use every week', 'workshop desk-and-edc garage-and-ride outdoor'],
    ['fun', 'Something fun to play with', 'nerd bar-and-smoke garage-and-ride'],
    ['weird', 'Something weird he will talk about', 'oddities nerd weapons'],
    ['any', 'Surprise me', ''],
  ];
  const opt = (name, value, label, type = 'radio') => `<label class="quiz-opt"><input type="${type}" name="${name}" value="${esc(value)}"><span>${esc(label)}</span></label>`;
  const body = `
<section class="wrap page-head">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>Gift finder</span></nav>
  <h1>Find his gift in 4 questions</h1>
  <p class="lede">Tell us a little about him and we'll pull the best matches from all ${products.length} finds. Takes about 20 seconds.</p>
</section>
<section class="wrap section-tight">
  <form class="quiz" data-quiz>
    <fieldset class="quiz-step" data-step="1">
      <legend><span class="quiz-n">1 of 4</span> Who's it for?</legend>
      <div class="quiz-opts">${who.map(([v, l, g]) => opt('who', v, l).replace('<input', `<input data-guide="/guides/${g}/" data-label="${esc(l)}"`)).join('')}</div>
    </fieldset>
    <fieldset class="quiz-step" data-step="2" hidden>
      <legend><span class="quiz-n">2 of 4</span> What's he into? <span class="muted small">Pick any that fit</span></legend>
      <div class="quiz-opts">${categories.map((c) => opt('cat', c.slug, c.name, 'checkbox')).join('')}</div>
      <div class="quiz-nav"><button type="button" class="btn-ghost" data-back>Back</button><button type="button" class="btn" data-next>Next</button></div>
    </fieldset>
    <fieldset class="quiz-step" data-step="3" hidden>
      <legend><span class="quiz-n">3 of 4</span> What are you spending?</legend>
      <div class="quiz-opts">${site.budgets.map((b) => opt('budget', `${b.min}-${b.max ?? ''}`, b.label)).join('')}${opt('budget', 'any', 'Not sure yet')}</div>
      <div class="quiz-nav"><button type="button" class="btn-ghost" data-back>Back</button></div>
    </fieldset>
    <fieldset class="quiz-step" data-step="4" hidden>
      <legend><span class="quiz-n">4 of 4</span> What kind of gift?</legend>
      <div class="quiz-opts">${vibes.map(([v, l, cats]) => opt('vibe', v, l).replace('<input', `<input data-cats="${cats}"`)).join('')}</div>
      <div class="quiz-nav"><button type="button" class="btn-ghost" data-back>Back</button></div>
    </fieldset>
    <div class="quiz-result" data-result hidden>
      <h2 data-result-title>Our picks for him</h2>
      <p class="muted" data-result-sub></p>
      <p class="quiz-actions"><button type="button" class="btn-ghost" data-restart>Start over</button> <a class="btn-ghost" data-guide-link href="/guides/">Read the full guide →</a></p>
    </div>
  </form>
  <div class="grid-finds quiz-grid" data-quiz-grid hidden>${products.map(card).join('\n')}</div>
  <p class="see-all" data-quiz-more hidden><button type="button" class="btn">Show more matches</button></p>
</section>
${newsletter()}`;
  write('gift-finder/index.html', layout({
    title: 'Gift finder: find a gift for the man who has everything',
    description: `Answer 4 quick questions about him and get hand-picked gift ideas from ${products.length} rare, niche finds. For dads, husbands, brothers and the guy who has it all.`,
    canonical: '/gift-finder/', body,
    jsonld: [crumbs([['Home', '/'], ['Gift finder', '/gift-finder/']])],
  }));
  urls.push(['/gift-finder/', latest(...products.map((p) => p.added))]);
}

// Static pages
const simple = (slug, title, html, description) => {
  write(`${slug}/index.html`, layout({ title, description, canonical: `/${slug}/`, body: `<section class="wrap page-head prose"><h1>${title}</h1>${html}</section>` }));
  urls.push([`/${slug}/`]);
};
simple('about', 'About', `
<p>The Guy Who Has It All is a hand-picked list of rare, niche and genuinely cool things for the man who already owns everything. Most of it you won't find in the usual places.</p>
<p>We look for things with a story: small makers, cult-favorite gear, clever tools and objects he'll actually use or proudly show off.</p>
<p>Got a find we should know about? ${regLive ? 'Add it to the <a href="/wanted/">Most wanted</a> list, or tell' : 'Tell'} us at <a href="mailto:hello@theguywhohasitall.com">hello@theguywhohasitall.com</a>.</p>`, 'Who we are and how we pick rare, niche gifts for the man who has everything.');
simple('disclosure', 'Affiliate disclosure', `
<p>We pick every product on this site ourselves. Some links are affiliate links: if you buy through them, the seller may pay us a small commission. It never changes the price you pay.</p>
<p>Affiliate links are marked as sponsored for search engines. Brands can't pay to be included in our picks. If we ever run a paid placement, it will be clearly labeled as sponsored.</p>
<p>Prices change often. The price you see on the seller's site at checkout is the one that counts.</p>`, 'How affiliate links work on The Guy Who Has It All, and why they never change your price.');
simple('privacy', 'Privacy', `
<p>We don't sell your data. If you sign up for the newsletter, we use your email address only to send it, and you can unsubscribe at any time.</p>
${regLive ? `<p><strong>Gift lists.</strong> If you make a list on our <a href="/list/">His list</a> page, we store your first name (if you give one) and the products you mark. We don't store your phone number itself, only a scrambled code made from it, so we can find your list when someone types the number. Anyone who knows your number can see and change your list. We never text or call you and never sell this data. To delete a list, unmark everything, or email us.</p>` : ''}
${regLive ? `<p><strong>Suggestions.</strong> When you suggest an item on our <a href="/wanted/">Most wanted</a> page, we store the item name and how many people want it, and everyone can see both. We don't store who suggested it, so please don't put personal details in the box. Your browser remembers what you tapped so you aren't counted twice.</p>` : ''}
<p>When you click a link to a seller, that seller and any affiliate network may set cookies to track the referral. Their own privacy policies apply on their sites.</p>
${site.ga4Id ? `<p>We use Google Analytics to count visitors and see which pages and links are popular. It sets cookies and collects things like the pages you view, your approximate location, device and browser. We don't use it to identify you, and we don't sell this data. You can opt out with <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google's opt-out add-on</a> or by blocking cookies. See <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how Google uses this data</a>.</p>` : ''}
<p>Questions: <a href="mailto:hello@theguywhohasitall.com">hello@theguywhohasitall.com</a>.</p>`, 'Privacy policy for The Guy Who Has It All.');

// "His list" registry page (public/assets/registry.js). Live when site.registry has projectId + apiKey; otherwise a browser-only demo.
write('list/index.html', layout({
  title: 'His gift list: what he has and what he wants', canonical: '/list/', noindex: !regLive,
  description: 'Look up a guy by his phone number to see what he already has and what he wants. Or make your own list so nobody buys you a duplicate.',
  body: `<section class="wrap page-head reg">
  ${regLive ? '<p class="kicker">His list</p>' : '<p class="kicker">Demo · saves only in this browser</p>'}
  <h1>Stop guessing what he has.</h1>
  <p class="lede">He marks what he already owns and what he wants. You look him up by phone number before you buy.</p>
  <div class="chips reg-tabs" role="tablist">
    <button class="chip on" data-tab="find" role="tab" aria-selected="true">Look someone up</button>
    <button class="chip" data-tab="mine" role="tab" aria-selected="false">Make or edit my list</button>
  </div>
  <div class="reg-panel" data-panel="find">
    <form class="reg-step" data-step="lookup">
      <h2>Who are you shopping for?</h2>
      <p class="muted">Enter his full phone number.</p>
      <div class="reg-row"><input name="phone" type="tel" placeholder="(555) 555-0123" required><button class="btn">Look him up</button></div>
    </form>
    <div class="reg-result"></div>
  </div>
  <div class="reg-panel" data-panel="mine" hidden>
    <form class="reg-step" data-step="phone">
      <h2>Make or edit your list</h2>
      <p class="muted"><strong>Already made one?</strong> Enter the same number to open it and change it. Your number is how people find your list. We don't text you, call you or share it. Anyone who knows your number can see the list.</p>
      <div class="reg-row"><input name="first" placeholder="First name" maxlength="30" autocomplete="given-name"><input name="phone" type="tel" placeholder="(555) 555-0123" required autocomplete="tel"><button class="btn">Open my list</button></div>
    </form>
    <div class="reg-step" data-step="list" hidden>
      <div class="reg-bar">
        <p><strong class="reg-who"></strong> · <span class="reg-count"></span><br><span class="muted small">Tap Has it, Want it or Not interested to change your list. Changes save automatically.</span></p>
        <button class="btn-ghost" data-switch>Use a different number</button>
      </div>
      <p class="reg-err reg-save-msg" hidden>Some changes didn't save. Reload the page and try again.</p>
      <div class="chips reg-filter"><button class="chip on" data-f="all">All</button><button class="chip" data-f="want">Want it</button><button class="chip" data-f="have">Has it</button><button class="chip" data-f="nope">Not interested</button></div>
      <ul class="reg-items"></ul>
    </div>
  </div>
</section>
${regScripts(true)}`,
}));
if (regLive) urls.push(['/list/']);

// "Most wanted" page (public/assets/wanted.js). Visitor text stays out of search results: the page is noindex.
if (regLive) write('wanted/index.html', layout({
  title: 'Most wanted: suggest a gift we should add', canonical: '/wanted/', noindex: true,
  description: "Want something we don't have yet? Suggest it, and see what other people are hoping we'll add.",
  body: `<section class="wrap page-head" data-wanted>
  <p class="kicker">Most wanted</p>
  <h1>What should we add next?</h1>
  <p class="lede">Suggest something you want to see here. If someone beat you to it, tap to say you want it too. We look at the most wanted items first.</p>
  <form class="wanted-form">
    <label for="want-item">What do you want?</label>
    <div class="reg-row"><input id="want-item" name="item" minlength="3" maxlength="60" placeholder="Brand and model work best" autocomplete="off" required><button class="btn">Suggest it</button></div>
    <p class="muted small">Everyone can see what you type here. Product names only, please.</p>
    <p class="wanted-msg" data-msg role="status" hidden></p>
  </form>
  <div class="chips" data-sorts><button class="chip on" data-sort-by="wants" aria-pressed="true">Most wanted</button><button class="chip" data-sort-by="created" aria-pressed="false">Newest</button></div>
  <ul class="wants" data-list><li class="muted want-empty">Loading…</li></ul>
  <noscript><p class="note">This page needs JavaScript to show the list.</p></noscript>
</section>
<script>window.REG_CFG=${JSON.stringify({ projectId: site.registry.projectId, apiKey: site.registry.apiKey })};window.WANTED_MOD=${JSON.stringify(suggestions).replace(/</g, '\\u003c')};window.REG_ITEMS=${JSON.stringify(regItems.map(({ s, n }) => ({ s, n }))).replace(/</g, '\\u003c')};</script>
<script src="/assets/wanted.js?v=${ver('assets/wanted.js')}" defer></script>`,
}));

// Old URLs (removed or renamed products): instant meta-refresh + canonical, which Google treats as a redirect.
for (const [from, to] of Object.entries(site.redirects || {})) {
  const target = site.url + to;
  write(from.replace(/^\//, '') + 'index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="${esc(target)}"><meta http-equiv="refresh" content="0; url=${esc(to)}"><meta name="robots" content="noindex"></head><body><p>This page moved to <a href="${esc(to)}">${esc(target)}</a>.</p></body></html>`);
}

// 404
write('404.html', layout({
  title: 'Not found', canonical: '/404.html', noindex: true,
  body: `<section class="wrap hero"><p class="kicker">404</p><h1>He doesn't have this page. Nobody does.</h1><div class="actions"><a class="btn" href="/">Back to the finds</a></div></section>`,
}));

// SEO files
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, mod]) => `  <url><loc>${site.url}${u}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
const rfc822 = (d) => new Date(d + 'T12:00:00Z').toUTCString();
write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${esc(site.name)} gift guides</title>
  <link>${site.url}/guides/</link>
  <atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/>
  <description>${esc(site.description)}</description>
  <language>en-us</language>
${[...guides].sort((a, z) => (z.updated || z.published).localeCompare(a.updated || a.published)).map((g) => `  <item><title>${esc(g.title)}</title><link>${site.url}/guides/${g.slug}/</link><guid>${site.url}/guides/${g.slug}/</guid><pubDate>${rfc822(g.published)}</pubDate><description>${esc(g.description)}</description></item>`).join('\n')}
</channel>
</rss>
`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /404.html\n\nSitemap: ${site.url}/sitemap.xml\n`);
write('CNAME', site.domain + '\n');

console.log(`Built ${urls.length} indexable pages, ${products.length} products, ${categories.length} categories, ${guides.length} guides -> dist/`);
