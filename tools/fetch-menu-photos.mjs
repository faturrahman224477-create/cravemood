/* Ambil foto produk asli dari link pesanan, lalu simpan sebagai file lokal.
 *
 * Kenapa lokal, bukan hotlink: foto GoFood/Grab ada di CDN mereka, bisa berubah
 * atau mati kapan saja, dan aplikasi ini juga harus jalan offline (PWA).
 *
 * Sumber, berurutan:
 *   1. gofood.link  -> <meta og:image> berisi foto PRODUK itu sendiri
 *   2. app.grab.com -> query redirect menyimpan og_image (foto toko)
 *   3. ShopeeFood   -> hanya landing page JS, tidak ada foto produk
 *
 * Jebakan yang ditangani: 12 menu memakai link GoFood yang sama
 * (VfmYteW dipakai 8 menu). Kalau asal ambil, delapan menu akan menampilkan
 * satu foto yang sama. Jadi satu URL hanya boleh diberikan ke menu yang
 * namanya cocok dengan og:title; sisanya jatuh ke foto toko Grab.
 *
 *   node tools/fetch-menu-photos.mjs [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FFMPEG = require('ffmpeg-static');
const ROOT = process.cwd();
const OUT = path.join(ROOT, 'img', 'menu');
const TMP = path.join(ROOT, '.tmp-photo');
const FORCE = process.argv.includes('--force');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

/* og:image yang bukan foto makanan — jangan pernah dipakai */
const GENERIC = [/app\.grab\.com\/grab-app\.png/i, /homepagefe/i, /logo/i, /placeholder/i];

function menus() {
  const s = fs.readFileSync(path.join(ROOT, 'src', 'data.js'), 'utf8');
  const a = s.indexOf('const MENU = [');
  const b = s.slice(a, s.indexOf('\n];', a));
  return [...b.matchAll(/\{id:'([^']+)', name:'([^']+)'[^}]*?ln:\{([^}]*)\}/g)].map(r => {
    const ln = {};
    for (const m of r[3].matchAll(/(\w+):'([^']+)'/g)) ln[m[1]] = m[2];
    return { id: r[1], name: r[2], ln };
  });
}

const norm = s => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = s => norm(s).split(' ').filter(w => w.length > 2 && !['dan', 'the', 'isi', 'saus', 'pisah', 'spesial'].includes(w));

/* seberapa cocok judul halaman dengan nama menu (0 = tidak nyambung) */
function score(name, title) {
  if (!title) return 0;
  const t = norm(title);
  const words = tokens(name);
  if (!words.length) return 0;
  const hit = words.filter(w => t.includes(w)).length;
  return hit / words.length;
}

async function page(url) {
  const r = await fetch(url, {
    redirect: 'follow',
    headers: { 'user-agent': UA, 'accept-language': 'id-ID,id;q=0.9,en;q=0.8' },
    signal: AbortSignal.timeout(25000),
  });
  return { finalUrl: r.url, html: await r.text(), status: r.status };
}

function og(html, prop) {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'))
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
  return m ? m[1].replace(/&amp;/g, '&') : '';
}

async function fromGofood(url) {
  const { html, status } = await page(url);
  if (status !== 200) return null;
  return { img: og(html, 'og:image'), title: og(html, 'og:title') };
}

async function fromGrab(url) {
  const { finalUrl } = await page(url);
  const m = finalUrl.match(/[?&]og_image=([^&]+)/);
  const t = finalUrl.match(/[?&]og_title=([^&]+)/);
  return {
    img: m ? decodeURIComponent(m[1]) : '',
    title: t ? decodeURIComponent(t[1].replace(/\+/g, ' ')) : '',
  };
}

async function download(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, referer: 'https://gofood.co.id/' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('http ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 4000) throw new Error('terlalu kecil: ' + buf.length);
  /* sebagian CDN mengirim binary/octet-stream — percayai magic bytes, bukan header */
  const head = buf.subarray(0, 12).toString('hex');
  const isImg = head.startsWith('ffd8ff') || head.startsWith('89504e47') || (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP');
  if (!isImg) throw new Error('bukan gambar: ' + (r.headers.get('content-type') || '?') + ' ' + head.slice(0, 8));
  return buf;
}

function shrink(buf, dest, id) {
  fs.mkdirSync(TMP, { recursive: true });
  const src = path.join(TMP, id + '.src');
  fs.writeFileSync(src, buf);
  const args = [
    '-y', '-loglevel', 'error', '-i', src,
    /* 16:9 seperti kartunya, potong tengah supaya subjek tidak terpencar */
    '-vf', 'scale=720:405:force_original_aspect_ratio=increase,crop=720:405',
    '-q:v', '4', dest,
  ];
  /* spawn bisa kena timeout sesaat kalau 28 proses dijalankan beruntun */
  let last;
  for (let i = 0; i < 3; i++) {
    try { execFileSync(FFMPEG, args, { stdio: 'pipe' }); last = null; break; } catch (e) { last = e; }
  }
  fs.rmSync(src, { force: true });
  if (last) throw last;
}

const list = menus();
const byUrl = new Map();
for (const m of list) for (const [k, u] of Object.entries(m.ln)) {
  const key = k + ' ' + u;
  if (!byUrl.has(u)) byUrl.set(u, []);
  byUrl.get(u).push({ m, k });
}

const shared = [...byUrl.entries()].filter(([, v]) => v.length > 1);
console.log(`${list.length} menu, ${byUrl.size} link unik, ${shared.length} link dipakai bersama\n`);

/* 1. foto GoFood — satu URL hanya untuk menu yang judulnya cocok */
const picked = new Map();      /* id -> {url, src, title} */
const usedHash = new Map();    /* sha1 -> id */
fs.mkdirSync(OUT, { recursive: true });

for (const [url, owners] of byUrl.entries()) {
  if (!owners.some(o => o.k === 'go')) continue;
  let r;
  try { r = await fromGofood(url); } catch (e) { console.log('  gofood gagal', url, e.message); continue; }
  if (!r || !r.img || GENERIC.some(re => re.test(r.img))) continue;

  /* kalau link ini dipakai beberapa menu, berikan ke yang paling cocok saja */
  const ranked = owners.filter(o => o.k === 'go')
    .map(o => ({ ...o, s: score(o.m.name, r.title) }))
    .sort((a, b) => b.s - a.s);
  const best = ranked[0];
  if (!best || best.s <= 0) {
    console.log(`  lewati ${url} — judul "${r.title}" tidak cocok dengan ${owners.map(o => o.m.name).join(' / ')}`);
    continue;
  }
  if (ranked.length > 1) {
    console.log(`  ${url} dipakai ${ranked.length} menu → diberikan ke "${best.m.name}" (cocok ${(best.s * 100).toFixed(0)}%)`);
  }
  picked.set(best.m.id, { url: r.img, src: 'gofood', title: r.title });
}

/* 2. foto toko Grab untuk sisanya */
for (const m of list) {
  if (picked.has(m.id)) continue;
  if (!m.ln.grab) continue;
  let r;
  try { r = await fromGrab(m.ln.grab); } catch (e) { console.log('  grab gagal', m.id, e.message); continue; }
  if (!r.img || GENERIC.some(re => re.test(r.img))) continue;
  picked.set(m.id, { url: r.img, src: 'grab', title: r.title });
}

/* 3. unduh + kompres, tolak foto yang kembar */
const done = [];
for (const m of list) {
  const dest = path.join(OUT, m.id + '.jpg');
  /* file yang sudah ada selalu dipakai — termasuk foto yang ditaruh tangan
     untuk menu yang link-nya tidak menyediakan gambar */
  if (fs.existsSync(dest) && !FORCE) { done.push(m.id); continue; }
  if (!picked.has(m.id)) { console.log(`— ${m.id} (${m.name}): tidak ada foto, pakai ilustrasi`); continue; }
  const p = picked.get(m.id);
  let buf;
  try { buf = await download(p.url); } catch (e) { console.log(`— ${m.id}: unduh gagal (${e.message})`); continue; }
  const hash = crypto.createHash('sha1').update(buf).digest('hex');
  if (usedHash.has(hash)) {
    console.log(`— ${m.id}: foto kembar dengan ${usedHash.get(hash)}, dibuang`);
    continue;
  }
  usedHash.set(hash, m.id);
  try { shrink(buf, dest, m.id); } catch (e) { console.log(`— ${m.id}: ffmpeg gagal ${e.message}`); continue; }
  const kb = (fs.statSync(dest).size / 1024).toFixed(0);
  console.log(`✓ ${m.id.padEnd(14)} ${p.src.padEnd(7)} ${kb}KB  ${(p.title || '').slice(0, 46)}`);
  done.push(m.id);
}

/* 4. tulis peta untuk aplikasi */
const map = {};
for (const m of list) if (done.includes(m.id) && fs.existsSync(path.join(OUT, m.id + '.jpg'))) map[m.id] = 'img/menu/' + m.id + '.jpg';
const header = `/* dibuat oleh tools/fetch-menu-photos.mjs — jangan diedit tangan
   Foto produk asli dari link GoFood/Grab. Menu yang tidak punya foto tetap
   memakai ilustrasi SVG di src/food.js. */
const MENU_PHOTOS = ${JSON.stringify(map, null, 2)};
`;
fs.writeFileSync(path.join(ROOT, 'src', 'photos.js'), header, 'utf8');
console.log(`\n${Object.keys(map).length}/${list.length} menu punya foto → src/photos.js`);
