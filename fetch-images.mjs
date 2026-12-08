// Downloads press-kit product photos listed as imageSrc in data/products.json,
// resizes them and saves public/img/products/<slug>.webp. Runs in CI (needs `sharp`).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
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
    let buf = Buffer.from(await res.arrayBuffer());
    // Press kits shipped as .zip: imageZipEntry is a regex picking the file inside.
    if (buf[0] === 0x50 && buf[1] === 0x4b) { // 'PK' = zip archive
      const zf = path.join(os.tmpdir(), `${p.slug}.zip`);
      fs.writeFileSync(zf, buf);
      const names = execFileSync('unzip', ['-Z1', zf], { maxBuffer: 1 << 26 }).toString().split('\n').filter(n => /\.(jpe?g|png|webp|tiff?)$/i.test(n) && !n.startsWith('__MACOSX'));
      const pick = p.imageZipEntry && names.find(n => new RegExp(p.imageZipEntry, 'i').test(n));
      if (!pick) { console.log(`ZIP ${p.slug} entries:\n  ` + names.slice(0, 80).join('\n  ')); throw new Error('no imageZipEntry match'); }
      buf = execFileSync('unzip', ['-p', zf, pick], { maxBuffer: 1 << 28 });
      fs.unlinkSync(zf);
    }
    await sharp(buf).resize({ width: 1200, height: 900, fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toFile(out);
    ok++; console.log(`ok   ${p.slug}`);
  } catch (e) { fail++; console.log(`FAIL ${p.slug}: ${e.message}`); }
}
console.log(`images: ${ok} ok, ${fail} failed`);
