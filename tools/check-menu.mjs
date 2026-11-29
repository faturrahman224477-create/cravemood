/* Menu data + illustrations + delivery links. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH);
const BASE = process.argv[2] || 'http://127.0.0.1:8787/';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? 'PASS ' : 'FAIL ') + m); };

const b = await chromium.launch({ args: ['--mute-audio'] });
const p = await b.newPage({ viewport: { width: 420, height: 900 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
await p.goto(BASE, { waitUntil: 'networkidle' });
await p.waitForTimeout(900);

await p.evaluate(() => { App.tmpName = 'Budi'; return doRegister(true); });
await p.waitForTimeout(400);
await p.evaluate(() => enterApp());
await p.waitForTimeout(1400);

/* ---------- data shape ---------- */
const data = await p.evaluate(() => ({
  n: MENU.length,
  moods: MENU.reduce((a, m) => { a[m.moods[0]] = (a[m.moods[0]] || 0) + 1; return a; }, {}),
  noLinks: MENU.filter(m => !m.ln || !Object.keys(m.ln).length).map(m => m.name),
  noArt: MENU.filter(m => !m.art).map(m => m.name),
  badPrice: MENU.filter(m => !(m.lo > 0 && m.hi >= m.lo)).map(m => `${m.name}:${m.lo}-${m.hi}`),
  dupNames: Object.entries(MENU.reduce((a, m) => { a[m.name] = (a[m.name] || 0) + 1; return a; }, {}))
    .filter(([, v]) => v > 1).map(([k]) => k),
  dupStallMenu: MENU.length - new Set(MENU.map(m => m.stall + '|' + m.name)).size,
  linkHosts: [...new Set(MENU.flatMap(m => Object.values(m.ln || {})).map(u => new URL(u).host))],
  badLinks: MENU.flatMap(m => Object.entries(m.ln || {})).filter(([, u]) => !/^https:\/\//.test(u)).map(([k]) => k),
}));
ok(data.n === 28, `28 menus loaded (got ${data.n})`);
ok(JSON.stringify(data.moods) === JSON.stringify({ senang: 7, bingung: 8, sedih: 7, marah: 6 }),
  `mood split matches the dataset: ${JSON.stringify(data.moods)}`);
ok(data.dupStallMenu === 0, `no duplicate dish at the same store (${data.dupStallMenu})`);
ok(data.dupNames.length === 0, `no duplicate dish names (${data.dupNames.join(', ') || 'none'})`);
ok(data.badPrice.length === 0, `every price is a real range (${data.badPrice.join(', ') || 'ok'})`);
ok(data.noArt.length === 0, `every dish has an illustration (${data.noArt.join(', ') || 'ok'})`);

/* ---------- foto produk asli ---------- */
const photos = await p.evaluate(() => (typeof MENU_PHOTOS === 'undefined' ? null : MENU_PHOTOS));
const ids = await p.evaluate(() => MENU.map(m => m.id));
ok(!!photos, 'MENU_PHOTOS is bundled');
const pIds = Object.keys(photos || {});
ok(pIds.length === ids.length, `every dish has a real photo (${pIds.length}/${ids.length})`);
ok(pIds.every(id => ids.includes(id)), 'every photo id belongs to a menu');
ok(pIds.every(id => photos[id] === 'img/menu/' + id + '.jpg'), 'photo paths follow img/menu/<id>.jpg');
const noPhoto = ids.filter(id => !pIds.includes(id));
console.log(`   still illustrated only: ${noPhoto.join(', ') || 'none'}`);
ok(data.badLinks.length === 0, 'all delivery links are https');
ok(data.linkHosts.every(h => /shopee|grab|gofood/.test(h)), `raw dataset hosts: ${data.linkHosts.join(', ')}`);

/* ---------- link affiliate: persis dataset, tidak boleh diubah ---------- */
const rawLinks = await p.evaluate(() => MENU.map(m => ({ id: m.id, ln: m.ln || {} })));
const allUrls = rawLinks.flatMap(m => Object.values(m.ln));
ok(allUrls.length === 74, `all ${allUrls.length} dataset links are present`);
ok(allUrls.every(u => /^https:\/\//.test(u)), 'every link is https');
ok(allUrls.filter(u => /spf\.shopee\.co\.id/.test(u)).length === 28,
  'all 28 ShopeeFood affiliate links survive verbatim');
ok(allUrls.filter(u => /gofood\.link/.test(u)).length === 23, 'all 23 GoFood links survive');
ok(allUrls.filter(u => /app\.grab\.com/.test(u)).length === 23, 'all 23 GrabFood links survive');

/* ---------- bubble mood: tidak menyebut nama menu lagi ---------- */
const says = await p.evaluate(() => {
  const prev = App.lang, names = MENU.map(m => m.name), out = {};
  for (const l of ['id', 'en', 'zh', 'hi']) {
    App.lang = l;
    const text = MOODS.map(m => mSay(m)).join(' | ');
    out[l] = { text, named: names.filter(n => text.includes(n)) };
  }
  App.lang = prev;
  return out;
});
for (const l of ['id', 'en', 'zh', 'hi']) {
  ok(says[l].named.length === 0, `${l}: mood bubble never names a dish (${says[l].named.slice(0, 2).join(', ') || 'ok'})`);
}
ok(/Ada menu buat kamu di bawah/.test(says.id.text), 'Indonesian bubble says "Ada menu buat kamu di bawah"');

/* ---------- the card actually renders it ---------- */
await p.evaluate(() => go('home'));
await p.waitForTimeout(600);
const pill = await p.$('.mpill[data-mood="senang"]');
if (pill) await pill.click();
await p.waitForTimeout(1200);

const card = await p.evaluate(() => {
  const c = document.querySelector('#recs .pickcard');
  if (!c) return null;
  const svg = c.querySelector('.fc-photo svg.fc-art');
  const img = c.querySelector('.fc-photo img.fc-img');
  const links = [...c.querySelectorAll('.fc-plat a')];
  return {
    art: !!svg,
    artBox: svg ? Math.round(svg.getBoundingClientRect().width) : 0,
    artShapes: svg ? svg.querySelectorAll('path,circle,rect,ellipse').length : 0,
    photo: img ? img.getAttribute('src') : '',
    photoW: img ? img.naturalWidth : 0,
    photoBox: img ? Math.round(img.getBoundingClientRect().width) : 0,
    name: c.querySelector('.fc-name')?.textContent,
    meta: c.querySelector('.fc-meta')?.textContent,
    price: c.querySelector('.fc-price')?.textContent,
    links: links.map(a => a.getAttribute('href')),
    platCount: c.querySelectorAll('.fc-plat a, .fc-plat .off').length,
    off: c.querySelectorAll('.fc-plat .off').length,
    placeholder: c.textContent.includes('Foto menu'),
  };
});
/* foto produk asli: harus benar-benar termuat (naturalWidth > 0), bukan cuma tag img */
ok(/^img\/menu\/[a-z]+\.jpg$/.test(card.photo), `card shows the real product photo (${card.photo || 'none'})`);
ok(card.photoW >= 600, `photo actually decoded (${card.photoW}px wide, shown at ${card.photoBox}px)`);
ok(card.art, 'illustration still sits behind the photo as fallback');
ok(!card.placeholder, 'the "Foto menu" placeholder is gone');
ok(/Rp/.test(card.price), `price rendered: "${card.price}"`);
ok(card.links.length >= 1, `delivery links are real anchors (${card.links.length})`);
ok(card.links.every(h => /^https:\/\/(spf\.shopee\.co\.id|app\.grab\.com|gofood\.link)\//.test(h)),
  `link targets: ${card.links.join(' ')}`);
ok(card.platCount === 3, `all three platforms are offered (${card.platCount})`);
/* yang tampil harus benar-benar string dari dataset, bukan link hasil tebakan */
const rendered = await p.evaluate(() => {
  const c = document.querySelector('#recs .pickcard');
  const m = MENU.find(x => x.name === c.querySelector('.fc-name').textContent);
  return { name: m.name, want: Object.values(m.ln), got: [...c.querySelectorAll('.fc-plat a')].map(a => a.getAttribute('href')) };
});
ok(rendered.want.every(u => rendered.got.includes(u)),
  `rendered links are byte-for-byte the dataset links for ${rendered.name}`);
ok(/±\d+ mnt/.test(card.meta), `eta rendered: "${card.meta}"`);
await p.screenshot({ path: '/tmp/menu-home.png' });

/* ---------- distance reacts to the chosen street ---------- */
const dist = await p.evaluate(() => {
  const out = {};
  for (const s of ['pendidikan', 'tidungraya', 'hertasning']) {
    App.street = s;
    out[s] = MENU.map(m => distOf(m));
  }
  App.street = 'pendidikan';
  return { out, spread: MENU.map(m => distOf(m)) };
});
const spread = dist.spread;
ok(Math.max(...spread) - Math.min(...spread) > 1.5, `distances differ per store (${Math.min(...spread)}–${Math.max(...spread)} km)`);
const moved = dist.out.pendidikan.filter((d, i) => Math.abs(d - dist.out.tidungraya[i]) > 0.3).length;
ok(moved > 15, `changing the street moves most stores (${moved}/28)`);

/* ---------- every mood has dishes ---------- */
for (const mood of ['senang', 'sedih', 'marah', 'bingung']) {
  const n = await p.evaluate(m => {
    App.mood = m; App.moodPicked = true;
    return MENU.filter(x => x.moods.indexOf(m) > -1).length;
  }, mood);
  ok(n >= 6, `mood ${mood} has ${n} dishes`);
}

/* ---------- open a delivery link in a new tab ---------- */
const popup = await p.evaluate(() => {
  const a = document.querySelector('#recs .pickcard .fc-plat a');
  return a ? { target: a.target, rel: a.rel } : null;
});
ok(popup && popup.target === '_blank' && /noopener/.test(popup.rel), 'links open safely in a new tab');

ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);

await b.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
process.exit(fails.length ? 1 : 0);
