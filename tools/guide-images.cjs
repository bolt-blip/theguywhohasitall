// Renders share images for every gift guide (needs Playwright; run locally, commit the PNGs):
//   node tools/guide-images.cjs
// Writes public/og/guides/<slug>.jpg (1200x630, Open Graph) and public/pins/<slug>.jpg (1000x1500, Pinterest).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const guides = JSON.parse(fs.readFileSync(path.join(root, 'data/guides.json'), 'utf8'));
const products = JSON.parse(fs.readFileSync(path.join(root, 'data/products.json'), 'utf8'));
const bySlug = Object.fromEntries(products.map((p) => [p.slug, p]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fonts = '<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;600&display=swap" rel="stylesheet">';
const bg = 'radial-gradient(700px 420px at 88% 18%,rgba(226,184,74,.16),transparent 60%),linear-gradient(rgba(255,255,255,.03) 1px,transparent 1px) 0 0/48px 48px,linear-gradient(90deg,rgba(255,255,255,.03) 1px,transparent 1px) 0 0/48px 48px,#101010';
const page = (g, w, h, tall) => {
  const picks = g.sections.flatMap((s) => s.picks.map((x) => bySlug[x.slug]).filter(Boolean));
  const names = picks.slice(0, tall ? 6 : 3).map((p) => p.name);
  const titleSize = tall ? (g.title.length > 45 ? 92 : 108) : (g.title.length > 45 ? 70 : 82);
  return `<html><head>${fonts}<style>*{margin:0;box-sizing:border-box}body{background:#101010}
.b{width:${w}px;height:${h}px;padding:${tall ? '96px 80px' : '64px 76px'};display:flex;flex-direction:column;justify-content:space-between;background:${bg};color:#EDEAE3;font-family:'Space Grotesk',Arial,sans-serif}
.k{font-family:Inter;font-weight:600;font-size:${tall ? 30 : 22}px;letter-spacing:.16em;text-transform:uppercase;color:#E2B84A}
h1{font-size:${titleSize}px;line-height:1.02;letter-spacing:-.03em;font-weight:700;margin-top:${tall ? 40 : 22}px}
.n{margin-top:${tall ? 36 : 22}px;font-family:Inter;font-size:${tall ? 34 : 26}px;color:#B8B4AB}.n b{color:#E2B84A;font-weight:600}
ul{list-style:none;padding:0;margin-top:${tall ? 48 : 0}px;font-family:Inter;font-size:${tall ? 32 : 0}px;color:#EDEAE3}li{padding:14px 0;border-top:1px solid #2A2A2A}li:before{content:'→ ';color:#E2B84A}
.f{display:flex;justify-content:space-between;align-items:center;font-size:${tall ? 34 : 28}px;font-weight:700}.f span{color:#E2B84A}.f small{font-family:Inter;font-weight:400;font-size:${tall ? 26 : 21}px;color:#A9A59C}
</style></head><body><div class="b"><div><div class="k">${esc(g.kicker || 'Gift guide')}</div><h1>${esc(g.title)}</h1>
<div class="n"><b>${picks.length} picks</b> he probably doesn't own yet</div>${tall ? `<ul>${names.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>
<div class="f"><div>The Guy Who Has It All<span>.</span></div><small>theguywhohasitall.com</small></div></div></body></html>`;
};
(async () => {
  for (const d of ['public/og/guides', 'public/pins']) fs.mkdirSync(path.join(root, d), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const g of guides) {
    for (const [w, h, tall, dir] of [[1200, 630, false, 'public/og/guides'], [1000, 1500, true, 'public/pins']]) {
      await p.setViewportSize({ width: w, height: h });
      await p.setContent(page(g, w, h, tall), { waitUntil: 'networkidle' });
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(root, dir, `${g.slug}.jpg`), type: 'jpeg', quality: 86 });
    }
  }
  await b.close();
  console.log(`Rendered ${guides.length} guides`);
})();
