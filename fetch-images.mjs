// Downloads press-kit product photos listed as imageSrc in data/products.json,
// resizes them and saves public/img/products/<slug>.webp. Runs in CI (needs `sharp`).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const root = path.dirname(new URL(import.meta.url).pathname);
const products = JSON.parse(fs.readFileSync(path.join(root, 'data/products.json'), 'utf8'));
const dir = path.join(root, 'public/img/products');
fs.mkdirSync(dir, { recursive: true });
let ok = 0, fail = 0;
for (const p of products) {
  if (!p.imageSrc) continue;
  const out = path.join(dir, `${p.slug}.webp`);
  if (fs.existsSync(out)) { ok++; continue; }
  try {
    const res = await fetch(p.imageSrc, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheGuyWhoHasItAll site build)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await sharp(buf).resize({ width: 1200, height: 900, fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toFile(out);
    ok++; console.log(`ok   ${p.slug}`);
  } catch (e) { fail++; console.log(`FAIL ${p.slug}: ${e.message}`); }
}
console.log(`images: ${ok} ok, ${fail} failed`);
