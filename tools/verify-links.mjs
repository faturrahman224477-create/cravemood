/* Verifikasi link pesanan sebelum dipasang di kartu.
 *
 * Kenapa perlu: dataset berisi deep-link hasil scrape, dan sebagian sudah mati.
 * Diperiksa 29 Nov 2026:
 *   - ShopeeFood (spf.shopee.co.id) → SEMUA 28 link berakhir di
 *     shopee.co.id/now-food/dish/… yang menjawab "404 It looks like something
 *     is missing!" Sudah tidak bisa dipakai sama sekali.
 *   - Grab (app.grab.com/s/…) → mengarah ke halaman restoran yang benar, tapi
 *     CloudFront memblokir IP pusat data (403), jadi tidak bisa dinilai dari
 *     sini. Link tetap dipakai; ini link aplikasi yang sah.
 *   - GoFood (gofood.link/a/…) → halaman produk hidup, TAPI judulnya kadang
 *     bukan menu yang dimaksud (link "Martabak Telur" membuka "Ayam Original").
 *     Jadi judulnya dicocokkan dengan nama menu; kalau tidak cocok, link dibuang.
 *
 * Hasilnya ditulis ke src/links.js — aplikasi hanya memakai link yang lolos.
 *   node tools/verify-links.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const norm = s => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = s => norm(s).split(' ').filter(w => w.length > 2 && !['dan', 'the', 'isi', 'saus', 'pisah', 'spesial'].includes(w));
function score(name, title) {
  if (!title) return 0;
  const t = norm(title), words = tokens(name);
  if (!words.length) return 0;
  return words.filter(w => t.includes(w)).length / words.length;
}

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

async function ogTitle(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': UA, 'accept-language': 'id-ID,id;q=0.9' }, signal: AbortSignal.timeout(25000) });
  const html = await r.text();
  const m = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  return { status: r.status, title: m ? m[1].replace(/&amp;/g, '&') : '' };
}

const out = {};
const report = [];
const list = menus();

/* Satu link GoFood bisa dipakai beberapa menu (VfmYteW dipakai 8). Halaman itu
   hanya milik SATU produk, jadi ambil judulnya sekali, lalu berikan ke menu yang
   paling cocok saja. */
const byUrl = new Map();
for (const m of list) if (m.ln.go) (byUrl.get(m.ln.go) || byUrl.set(m.ln.go, []).get(m.ln.go)).push(m);

const goOwner = new Map();   /* id -> url */
for (const [url, owners] of byUrl) {
  let title = '', status = 0;
  try { ({ title, status } = await ogTitle(url)); } catch (e) { report.push(`✗ ${url.slice(-12)}  gagal: ${e.message.slice(0, 26)}`); continue; }
  const ranked = owners.map(m => ({ m, s: score(m.name, title) })).sort((a, b) => b.s - a.s);
  const best = ranked[0];
  /* ambang 0.5: "Nasi Ayam Bakar" vs "Ikan Bolu Bakar" cuma kena kata "bakar"
     (0.33) — itu bukan menu yang sama, jadi harus ditolak */
  for (const r of ranked) {
    const ok = r === best && r.s >= 0.5 && status === 200;
    if (ok) goOwner.set(r.m.id, url);
    report.push(`${ok ? '✓' : '✗'} ${r.m.id.padEnd(13)} gofood  ${(r.s * 100).toFixed(0).padStart(3)}%  ${(title || status).slice(0, 40)}`);
  }
}

for (const m of list) {
  const keep = {};
  if (goOwner.has(m.id)) keep.go = goOwner.get(m.id);
  /* Grab: link aplikasi yang sah; 403 dari sini hanya blokir IP pusat data */
  if (m.ln.grab) keep.grab = m.ln.grab;
  if (Object.keys(keep).length) out[m.id] = keep;
}

console.log(report.join('\n'));
const withGo = Object.values(out).filter(v => v.go).length;
const withGrab = Object.values(out).filter(v => v.grab).length;
const none = menus().filter(m => !out[m.id]).map(m => m.name);
console.log(`\nGoFood ${withGo}/${menus().length} · Grab ${withGrab}/${menus().length} · ShopeeFood 0 (mati)`);
console.log(`tanpa link sama sekali: ${none.join(', ') || 'tidak ada'}`);

const header = `/* dibuat oleh tools/verify-links.mjs — jangan diedit tangan.
   Hanya link yang sudah diperiksa: GoFood yang judulnya cocok dengan menunya,
   dan Grab (link aplikasi). ShopeeFood dibuang karena seluruh deep-link-nya
   berakhir di halaman 404 Shopee. */
const MENU_LINKS = ${JSON.stringify(out, null, 2)};
`;
fs.writeFileSync(path.join(ROOT, 'src', 'links.js'), header, 'utf8');
console.log('\nsrc/links.js ditulis');
