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
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Wikimedia asks for an identifying User-Agent and rate-limits bursts (HTTP 429),
// so pace those requests and retry with backoff.
async function get(url) {
  const wm = /wikimedia\.org/.test(url);
  const headers = { 'User-Agent': wm ? 'TheGuyWhoHasItAllImageBuild/1.0 (https://theguywhohasitall.com)' : 'Mozilla/5.0 (compatible; TheGuyWhoHasItAll site build)' };
  for (let i = 0; ; i++) {
    if (wm) await sleep(2000);
    const res = await fetch(url, { headers });
    if ((res.status !== 429 && res.status !== 503) || i >= 4) return res;
    const wait = Number(res.headers.get('retry-after')) || 10 * (i + 1);
    console.log(`  ${res.status}, retrying in ${wait}s`);
    await sleep(Math.min(wait, 60) * 1000);
  }
}
for (const p of products) {
  if (!p.imageSrc) continue;
  const out = path.join(dir, `${p.slug}.webp`);
  // A sidecar .src file records which source and fit made the cached image, so
  // changing imageSrc or imageFit regenerates it.
  const stamp = out + '.src', want = `${p.imageSrc} ${p.imageFit || 'cover'} ${p.imageCrop ? JSON.stringify(p.imageCrop) : ''}`;
  if (fs.existsSync(out) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === want) { ok++; continue; }
  try {
    // imageSrc may also be a repo path (e.g. data/photos/x.jpg) for photos a brand emailed us.
    let buf;
    if (!/^https?:/i.test(p.imageSrc)) buf = fs.readFileSync(path.join(root, p.imageSrc));
    else {
      const res = await get(p.imageSrc);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      buf = Buffer.from(await res.arrayBuffer());
    }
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
    // imageFit "contain" letterboxes wide shots on white instead of cropping them.
    const fit = p.imageFit === 'contain'
      ? { width: 1200, height: 900, fit: 'contain', background: '#ffffff' }
      : { width: 1200, height: 900, fit: 'cover', position: 'attention' };
    // imageCrop {left, top, width, height} cuts a region (e.g. a caption bar) before resizing.
    let img = sharp(buf);
    if (p.imageCrop) img = sharp(await img.extract(p.imageCrop).toBuffer());
    await img.flatten({ background: '#ffffff' }).resize(fit).webp({ quality: 78 }).toFile(out);
    fs.writeFileSync(stamp, want);
    ok++; console.log(`ok   ${p.slug}`);
  } catch (e) { fail++; console.log(`FAIL ${p.slug}: ${e.message}`); }
}
console.log(`images: ${ok} ok, ${fail} failed`);
