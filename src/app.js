/* ===== CraveMood app ===== */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/* canonical public link — used whenever the current address is not the real hosted URL
   (e.g. inside the Android app the page runs on https://localhost) */
const PUBLIC_URL = 'https://cravemood.apps.workbuddy.host/?sharecode=NG6DCXKIRE';

/* Google Sheets bridge — Apps Script Web App URL.
   Set this to the /exec URL once the script is deployed in the owner's Google account.
   Registration and login events are posted here; the script adds the WITA timestamp. */
const SHEET_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbycOUvKyboDebg6QE200FirBM1ZZYjuNLeGGzyaaiFnKgiPum83eSQI22_Iv7VKn8q7/exec';

/* Status VIP dibaca langsung dari sheet yang dibagikan publik.
   Webhook v3.0 yang sekarang dipasang hanya menulis dan membalas info singkat
   untuk semua GET — action=cek_vip tidak dijawab. Google Visualization JSONP
   ini membaca tab yang sama tanpa perlu deploy ulang Apps Script. */
const VIP_SHEET_ID = '1_np192gRgODOvtFTkgYZiZS6t8pe1H_ms7DyZRjBcwY';
const VIP_SHEET_URL = 'https://docs.google.com/spreadsheets/d/' + VIP_SHEET_ID + '/gviz/tq';

/* Apps Script tidak mengirim header CORS, jadi fetch() biasa tidak bisa membaca
   balasannya. Kita pakai JSONP (<script>) — tulisannya tetap terjadi di server,
   dan kita benar-benar bisa memastikan barisnya tersimpan. */
let _cmSheetSeq = 0;
function sheetCall(params, cb) {
  if (!SHEET_WEBHOOK_URL) return;
  const name = 'cmSheet' + (++_cmSheetSeq) + '_' + Date.now().toString(36);
  const qs = new URLSearchParams(Object.assign({}, params, { callback: name, _t: Date.now() }));
  const s = document.createElement('script');
  let done = false;
  const cleanup = () => { delete window[name]; if (s.parentNode) s.parentNode.removeChild(s); };
  window[name] = data => { done = true; cleanup(); try { cb && cb(data, 'ok'); } catch (e) {} };
  s.onerror = () => { if (!done) { done = true; cleanup(); cb && cb(null, 'error'); } };
  s.src = SHEET_WEBHOOK_URL + '?' + qs.toString();
  document.head.appendChild(s);
  /* timeout = mungkin server sudah menyimpan; JANGAN diulang supaya tidak dobel */
  setTimeout(() => { if (!done) { done = true; cleanup(); cb && cb(null, 'timeout'); } }, 15000);
}

/* Webhook v3 hanya menulis lewat POST JSON. fetch dengan Content-Type
   application/json memicu preflight CORS yang tidak dijawab Apps Script,
   jadi body dikirim sebagai text/plain dalam mode no-cors — request tetap
   sampai dan baris tetap tersimpan. Role ini tidak bisa dibaca (opaque),
   jadi keberhasilan dianggap ok selama request tidak gagal di jaringan. */
function sheetPost(params, cb) {
  if (!SHEET_WEBHOOK_URL) return;
  fetch(SHEET_WEBHOOK_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(params),
    cache: 'no-store'
  }).then(() => cb && cb({ status: 'success' }, 'ok'))
    .catch(() => cb && cb(null, 'error'));
}

function reportToSheet(action, user, attempt) {
  if (!SHEET_WEBHOOK_URL || !user) return;
  const tries = attempt || 0;
  let payload;
  try {
    payload = {
      action: action,
      nama_lengkap: user.name || '',
      nomor_wa: user.contact || '',
      email_gmail: /@gmail\.com$/i.test(user.email || '') ? user.email : '',
      user_id: user.id || '',
      session_id: 'SES-' + Date.now().toString(36).toUpperCase(),
      sumber_trafik: document.referrer ? 'Referral' : 'Direct',
      perangkat: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop',
      bahasa_pilihan: App.lang || 'id',
      mode_interaksi: 'chat',
      kategori_mood: App.mood || 'def',
      klik_order: 'Tidak'
    };
  } catch (e) { return; }
  sheetPost(payload, (res, why) => {
    if (res && res.status === 'success') return;
    /* ulangi HANYA kalau request tidak sampai ke server (bukan ditolak server) */
    if (!res && why === 'error' && tries < 2) {
      setTimeout(() => reportToSheet(action, user, tries + 1), 1800);
      return;
    }
    if (!res) console.warn('[CraveMood] catatan Sheets tidak terkirim (' + why + ')');
    else console.warn('[CraveMood] Sheets menolak:', res.message);
  });
}

/* ===== VIP dibaca dari sheet =====
   Status VIP ditentukan di spreadsheet (status_langganan + paket_langganan +
   tgl_berakhir_langganan), bukan di perangkat. Jadi mengubah baris di sheet
   langsung mengubah status di aplikasi setelah halaman dibuka/reload. */
let _cmVipSeq = 0;
function vipSheetRead(cb) {
  const name = 'cmVip' + (++_cmVipSeq) + '_' + Date.now().toString(36);
  const qs = new URLSearchParams({
    sheet: 'Data_Pengunjung',
    tqx: 'responseHandler:' + name,
    t: String(Date.now())
  });
  const s = document.createElement('script');
  let done = false;
  const cleanup = () => {
    try { delete window[name]; } catch (e) { window[name] = undefined; }
    if (s.parentNode) s.parentNode.removeChild(s);
  };
  window[name] = data => { done = true; cleanup(); try { cb && cb(data || null); } catch (e) {} };
  s.onerror = () => { if (!done) { done = true; cleanup(); cb && cb(null); } };
  s.src = VIP_SHEET_URL + '?' + qs.toString();
  document.head.appendChild(s);
  setTimeout(() => { if (!done) { done = true; cleanup(); cb && cb(null); } }, 12000);
}

function vipCell(row, idx) {
  const c = (idx == null || !row || !row.c) ? null : row.c[idx];
  if (!c || c.v == null) return '';
  return String(c.f != null && c.f !== '' ? c.f : c.v);
}
function vipDate(v) {
  const s = String(v || '').trim();
  let m = s.match(/^Date\((\d+),(\d+),(\d+)\)$/);
  if (m) return new Date(Number(m[1]), Number(m[2]), Number(m[3]));
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function vipIso(v) {
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = vipDate(s);
  if (!d) return '';
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function vipToday() { return vipIso(new Date()); }

function refreshVip(cb) {
  const u = App.user;
  if (!u || !u.id || !VIP_SHEET_URL) { if (cb) cb(false); return; }
  vipSheetRead(res => {
    if (!res || !res.table || !res.table.cols || !res.table.rows) { if (cb) cb(false); return; }
    const idx = {};
    res.table.cols.forEach((c, i) => { idx[c.label] = i; });
    const uid = String(u.id || '').trim();
    const wa = String(u.contact || '').replace(/\D/g, '');
    const today = vipToday();
    let best = null, menunggu = false;
    res.table.rows.forEach(row => {
      const rowUid = vipCell(row, idx['user_id']);
      const rowWa = vipCell(row, idx['Nomor Whatsapp']).replace(/\D/g, '');
      const mine = (uid && rowUid === uid) || (wa && rowWa === wa);
      if (!mine) return;
      const status = vipCell(row, idx['status_langganan']).trim();
      if (status === 'Menunggu') { menunggu = true; return; }
      if (status !== 'Aktif') return;
      const paket = vipCell(row, idx['paket_langganan']).trim();
      if (!/^(1|3|12) Bulan$/.test(paket)) return;
      const sampai = vipIso(vipCell(row, idx['tgl_berakhir_langganan']));
      if (!sampai || !vipDate(sampai) || sampai < today) return;
      if (!best || sampai > best.sampai) best = { paket: paket, sampai: sampai };
    });
    const on = !!best;
    const changed = !!u.vip !== on;
    App.vipMenunggu = !best && menunggu;
    App.vipSampai = best ? best.sampai : null;
    u.vip = on;
    u.vip_expiry = best ? best.sampai : null;
    try { DB.setVip(u.id, on, best ? best.sampai : null); } catch (e) {}
    if (cb) cb(changed, on);
  });
}

/* ===== Google Sign-In =====
   Butuh OAuth Client ID dari Google Cloud Console (lihat PANDUAN_Google_Login.md).
   Selama kosong, tombol Google disembunyikan supaya tidak jadi jalan buntu. */
const GOOGLE_CLIENT_ID = '';

/* ===== Sistem Level =====
   Aturan:
   1. Semua pengguna baru mulai di LEVEL 1 — tidak ada level awal dari mood/streak.
   2. Naik level HANYA lewat transaksi nyata: kirim pesanan ke ShopeeFood / GrabFood /
      GoFood (menekan tombol platform di halaman Keranjang = 1 transaksi tercatat).
   3. Maksimal 1 transaksi dihitung per hari. Jadi level mengukur konsistensi
      berbelanja, bukan jumlah klik — tidak bisa dinaikkan dengan spam.
   4. Ambang level memakai bilangan segitiga (1, 3, 6, 10, 15, …) supaya makin
      tinggi level makin terasa usahanya.
        L1 = 0 hari   L2 = 1    L3 = 3    L4 = 6    L5 = 10
        L6 = 15       L7 = 21   L8 = 28   L9 = 36
   5. Level tidak pernah turun. */
const LEVEL_MIN = [0, 1, 3, 6, 10, 15, 21, 28, 36];
const LEVEL_MAX = LEVEL_MIN.length;

function levelOf(days) {
  let lv = 1;
  for (let i = 0; i < LEVEL_MIN.length; i++) if (days >= LEVEL_MIN[i]) lv = i + 1;
  return lv;
}
function levelInfo(days) {
  const n = Math.max(0, days || 0);
  const lv = levelOf(n);
  const cur = LEVEL_MIN[lv - 1];
  const next = lv < LEVEL_MAX ? LEVEL_MIN[lv] : null;
  return {
    lv, days: n, cur, next,
    need: next === null ? 0 : next - n,
    pct: next === null ? 100 : Math.round(((n - cur) / (next - cur)) * 100)
  };
}
function myLevel() {
  return levelInfo(App.user ? DB.orderDays(App.user.id) : 0);
}

function appLink() {
  const here = location.href.split('#')[0];
  if (/^https?:\/\//i.test(here) && /sharecode=/.test(here)) return here;
  return PUBLIC_URL;
}

/* capek & kecewa are no longer offered — their dishes now answer to sedih */
try {
  MENU.forEach(m => {
    if (m.moods && (m.moods.indexOf('capek') > -1 || m.moods.indexOf('kecewa') > -1)) {
      m.moods = Array.from(new Set(m.moods.concat('sedih')));
    }
  });
} catch (e) {}

const App = {
  user: null, lang: 'id', mood: 'senang', cat: 'Semua', street: 'pendidikan',
  cart: {}, messages: [], spinning: false, lastSpin: null, costum: '', moodPicked: false,
  /* VIP studio — warna dasar + aksesori Cimo (dipakai semua mood, termasuk marah) */
  cimoColor: '', cimoAcc: [],
  /* how many months back the recap calendar is looking (0 = this month) */
  recapOffset: 0,
  settings: { sound: true, speak: true, vol: 1, voiceLang: 'id', theme: 'light' },
};

const t = k => {
  const d = I18N[App.lang] || I18N.id;
  return d[k] !== undefined ? d[k] : (I18N.en[k] !== undefined ? I18N.en[k] : k);
};
/* mood / category labels in the active language */
function mL(m) { const x = MOODI18N[m.k]; return (x && x[App.lang] && x[App.lang][0]) || m.label; }
function mS(m) { const x = MOODI18N[m.k]; return (x && x[App.lang] && x[App.lang][1]) || m.sub; }
function mD(m) { const x = MOODI18N[m.k]; return (x && x[App.lang] && x[App.lang][2]) || m.dish; }
function cL(c) { const x = CATI18N[c]; return (x && x[App.lang]) || c; }
/* localized mood label for any mood key (recap calendar tooltips) */
function mLabel(k) { const m = MOODS.find(x => x.k === k); return m ? mL(m) : (MOODLBL[k] || k); }
/* static shell copy — meta, cartbar and modal titles follow the chosen language */
function applyStaticI18n() {
  document.documentElement.lang = App.lang;
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute('content', t('meta_desc'));
  const cv = $('#cartViewBtn'); if (cv) cv.textContent = t('cart_view');
  const cb = $('#cbt'); if (cb && !$('#cartbar').classList.contains('on')) cb.textContent = `🛒 0 ${t('item')}`;
  $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$('[data-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.aria)); });
}
/* full sentence Cimo says for a mood — no dish name: the cards right below
   already show it, and naming it here just spoils the pick */
function mSay(m) {
  const bank = MOODSAY[m.k] || MOODSAY.bingung;
  const tpl = bank[App.lang] || bank.id;
  const nm = (App.user && App.user.name) || (App.lang === 'en' ? 'you' : App.lang === 'zh' ? '你' : App.lang === 'hi' ? 'तुम' : 'kamu');
  return tpl.replace(/\{name\}/g, nm);
}

/* ---------- distance ---------- */
function distKm(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.max(0.6, 2 * R * Math.asin(Math.sqrt(h)) * 1.25);
}
function streetOf(i) { return STREETS[i] || STREETS[0]; }
function curStreet() { return STREETS.find(s => s.id === App.street) || STREETS[0]; }
function distOf(item) {
  /* every menu now carries the store's own coordinates (mapped from its
     address), so the estimate is store-to-street, not street-to-street */
  const to = (item.lat && item.lng) ? item : streetOf(item.st);
  return +(distKm(curStreet(), to) + jitter(item.id)).toFixed(1);
}
function minsOf(item) { return Math.max(8, Math.round(distOf(item) * 3.6)); }
function jitter(id) { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return (h % 16) / 10; }

/* ---------- persistence ---------- */
function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(App.cart)); } catch (e) {} }
function loadCart() { try { App.cart = JSON.parse(localStorage.getItem(CART_KEY) || '{}') || {}; } catch (e) { App.cart = {}; } }
function saveSettings() { DB.setSetting('settings', App.settings); }
function savePrefs() { DB.setSetting('prefs', { lang: App.lang, mood: App.mood, street: App.street, costum: App.costum, pet: App.pet, cimoColor: App.cimoColor, cimoAcc: App.cimoAcc }); }
function loadPrefs() {
  const p = DB.getSetting('prefs', {});
  if (p.lang && I18N[p.lang]) App.lang = p.lang;
  if (p.mood) App.mood = normMood(p.mood);
  if (p.street) App.street = p.street;
  if (p.costum) App.costum = p.costum;
  App.cimoColor = /^#[0-9a-f]{6}$/i.test(p.cimoColor || '') ? p.cimoColor : '';
  App.cimoAcc = Array.isArray(p.cimoAcc) ? p.cimoAcc.filter(x => CIMO_ACC_LIST.some(a => a.id === x)) : [];
  App.pet = p.pet || null;
  const s = DB.getSetting('settings', null);
  if (s) App.settings = Object.assign(App.settings, s);
  Voice.setAll({ volume: App.settings.vol, enabled: App.settings.speak });
  SFX.enabled = App.settings.sound;
}

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const e = $('#toast');
  e.textContent = msg; e.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove('on'), 2400);
}

/* ---------- theme ---------- */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', App.settings.theme || 'light');
}

/* ---------- mood-tinted page background ----------
   the whole page shifts to the colour of the emotion the user tapped
   (marah = warm orange, bingung = mint, sedih = soft blue, ...) */
function hex2rgb(h) {
  h = String(h).replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function mixHex(base, color, t) {
  const A = hex2rgb(base), B = hex2rgb(color);
  const c = i => Math.round(A[i] * (1 - t) + B[i] * t);
  return '#' + [c(0), c(1), c(2)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function applyMoodBg() {
  const root = document.documentElement;
  const m = MOODS.find(x => x.k === App.mood);
  const picked = !!App.moodPicked;
  const c = (picked && m) ? m.c : '#ff9ec5';
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const A = dark ? mixHex('#2a1730', c, picked ? 0.30 : 0.20) : mixHex('#ffffff', c, picked ? 0.46 : 0.26);
  const B = dark ? mixHex('#241529', c, picked ? 0.22 : 0.14) : mixHex('#ffffff', c, picked ? 0.30 : 0.16);
  const C = dark ? mixHex('#201226', c, 0.10) : mixHex('#fff2ea', c, picked ? 0.11 : 0.07);
  const D = dark ? mixHex('#1d1022', c, 0.06) : mixHex('#fff6ef', c, picked ? 0.04 : 0.02);
  root.style.setProperty('--bgA', A);
  root.style.setProperty('--bgB', B);
  root.style.setProperty('--bgC', C);
  root.style.setProperty('--bgD', D);
  root.style.setProperty('--moodc', c);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', A);
}

/* ---------- cart ---------- */
function cartCount() { return Object.values(App.cart).reduce((a, b) => a + b, 0); }
function cartTotals() {
  let c = 0, lo = 0, hi = 0;
  for (const id in App.cart) {
    const it = MENU.find(m => m.id === id); if (!it) continue;
    const q = App.cart[id];
    c += q; lo += q * it.lo; hi += q * it.hi;
  }
  return { c, lo, hi };
}
function addToCart(id, silent) {
  App.cart[id] = (App.cart[id] || 0) + 1;
  saveCart(); SFX.play('add');
  const it = MENU.find(m => m.id === id);
  if (!silent) toast((it ? it.name : '') + ' ' + t('add_ok'));
  updateCartBar();
  if (currentView === 'home') renderRecs();
  else if (currentView === 'cart') renderCart();
  else if (currentView === 'spin') { const b = $('#spinResult'); if (b && App.lastSpin) renderSpinResult(App.lastSpin); }
}
function decCart(id) {
  if (!App.cart[id]) return;
  App.cart[id]--; SFX.play('remove');
  if (App.cart[id] <= 0) delete App.cart[id];
  saveCart(); updateCartBar();
  if (currentView === 'home') renderRecs();
  else if (currentView === 'cart') renderCart();
  else if (currentView === 'spin') { const b = $('#spinResult'); if (b && App.lastSpin) renderSpinResult(App.lastSpin); }
}
function updateCartBar() {
  const { c, lo, hi } = cartTotals();
  const bar = $('#cartbar');
  const hide = currentView === 'cart' || currentView === 'chat';
  bar.classList.toggle('on', c > 0 && !hide);
  $('#cbt').textContent = `🛒 ${c} ${t('item')} · ±${rp(lo)} – ${rp(hi)}`;
  const cv = $('#cartViewBtn'); if (cv) cv.textContent = t('cart_view');
  const b = $('#navbadge'); if (b) { b.textContent = c; b.style.display = c ? 'grid' : 'none'; }
  const tb = $('#tabbadge'); if (tb) { tb.textContent = c; tb.style.display = c ? 'grid' : 'none'; }
  const mb = $('#topbadge'); if (mb) { mb.textContent = c; mb.style.display = c ? 'grid' : 'none'; }
}

/* ---------- nav ---------- */
/* VIP is intentionally NOT a tab — it lives inside Profil */
const NAV = [
  ['home', 'home', 'nav_home'],
  ['recap', 'recap', 'nav_recap'],
  ['cart', 'bag', 'nav_cart'],
];
/* Desktop sidebar stays clean (3 items). Profil comes back as a fourth
   bottom tab on HP, where there is no sidebar to reach it from. */
const TABNAV = NAV.concat([['profile', 'user', 'nav_profile']]);

function renderNav() {
  const sb = $('#navlist');
  sb.innerHTML = NAV.map(([v, ic, k]) =>
    `<button class="navbtn" data-go="${v}">${icon(ic)}<span>${t(k)}</span>${v === 'cart' ? `<span class="bdg" id="navbadge" style="display:none">0</span>` : ''}</button>`
  ).join('');
  const tb = $('#tabbar');
  tb.innerHTML = TABNAV.map(([v, ic, k]) =>
    `<button data-go="${v}">${icon(ic)}<span>${t(k)}</span>${v === 'cart' ? `<span class="bdg" id="tabbadge" style="display:none">0</span>` : ''}</button>`
  ).join('');
  const s = $('#sidefoot');
  if (s) s.innerHTML = `
    <div class="minicard" data-go="profile" role="button" tabindex="0" title="${esc(t('nav_profile'))}" aria-label="${esc(t('nav_profile'))}">
      <div style="width:38px;height:38px;flex:none">${cimo(App.mood, 36, false, App.costum)}</div>
      <div style="min-width:0"><b>${esc(App.user ? App.user.name : t('guest'))}</b><small>${esc(curStreet().name.replace('Jalan ', 'Jl. '))}</small></div>
    </div>`;
  updateCartBar();
}

/* ---------- views ---------- */
let currentView = 'home';

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? t('greet_morning') : h < 15 ? t('greet_noon') : h < 19 ? t('greet_evening') : t('greet_night');
}

function viewHome() {
  const name = App.user ? App.user.name : t('guest');
  const moodObj = MOODS.find(m => m.k === App.mood) || MOODS[0];
  const picked = !!App.moodPicked;
  const ask = t('home_ask').replace('{name}', esc(name));
  return `
  <div class="hometop">
    <div>
      <div class="brandrow"><img class="cm-logo home" src="cravemood-ob-logo.png" alt="CraveMood"><img class="cm-logo home darklogo" src="cravemood-ob-logo-dark.png" alt="CraveMood"></div>
    </div>
    <div style="display:flex;align-items:center;gap:7px">
      <button class="iconbtn" data-go="chat" aria-label="${esc(t('nav_chat'))}" title="${t('nav_chat')}">${icon('chat')}</button>
      <button class="iconbtn vipbtn" data-go="vip" aria-label="${esc(t('vip_tip'))}" title="${t('vip_tip')}">👑</button>
      <button class="avatarbtn" data-go="profile" aria-label="profile" id="heroCimo">${cimo('def', 40)}</button>
    </div>
  </div>

  <div class="homebody">

  <div class="hero2">
    <div class="bigcimo ${picked ? 'picked' : ''}" id="sayCimo">${cimo(picked ? App.mood : 'def', 208)}</div>
    <div class="saybubble" id="say" role="status" aria-live="polite">${picked ? esc(mSay(moodObj)) : esc(ask)}</div>
  </div>

  <div class="moodrow" id="moods">
    ${MOODS.map(m => `<button class="mpill ${m.k === App.mood && picked ? 'on' : ''}" data-mood="${m.k}" style="--c:${m.c}">
      <span class="mf">${cimo(m.face, 38)}</span><b>${mL(m)}</b></button>`).join('')}
  </div>

  ${picked ? `
  <div class="locbar">
    ${icon('pin')}
    <select id="streetSel" aria-label="location">
      ${STREETS.map(s => `<option value="${s.id}" ${s.id === App.street ? 'selected' : ''}>${s.name}</option>`).join('')}
    </select>
    <span class="dist">${recList().length} rekomendasi</span>
  </div>

  ${CATS.length > 1 ? `
  <div class="chips" id="cats">
    ${CATS.map(c => `<button class="chip ${c === App.cat ? 'on' : ''}" data-cat="${c}">${cL(c)}</button>`).join('')}
  </div>` : ''}

  <div class="recs" id="recs"></div>

  <button class="shuffle" id="shuffleBtn">
    <span class="sico">${icon('wheel')}</span>
    <span style="flex:1;min-width:0"><b>${t('shuffle_t')}</b><small>${t('shuffle_s')}</small></span>
    <span class="go">›</span>
  </button>
  ` : `<p class="pickhint">${t('home_hint')}</p>`}
  </div>`;
}

function recList() {
  /* the category chips are gone — anything still stored from an older session
     must not narrow the list down to a category the user can no longer change */
  if (CATS.indexOf(App.cat) < 0) App.cat = 'Semua';
  let list = MENU.filter(m => m.moods.indexOf(App.mood) > -1);
  if (App.cat !== 'Semua') list = list.filter(m => m.cat === App.cat);
  if (!list.length) list = MENU.filter(m => m.moods.indexOf(App.mood) > -1).slice(0, 3);
  list.sort((a, b) => distOf(a) - distOf(b));
  return list.slice(0, App.cat === 'Semua' ? 3 : 6);
}

/* satu harga jangan terbaca "Rp 30.000 – 30.000"; dipakai kartu, roda, dan riwayat */
function priceOf(m) {
  const hi = String(m.hi).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return m.lo === m.hi ? rp(m.lo) : `${rp(m.lo)} – ${hi}`;
}

/* foto produk asli untuk sebuah menu (kosong kalau belum ada) */
function menuShot(id) {
  return (typeof MENU_PHOTOS !== 'undefined' && MENU_PHOTOS[id]) || '';
}

/* Potongan roda memakai ikon saja. Foto asli dari toko TETAP dipakai di hasil
   putaran, kartu menu, dan keranjang — lihat menuShot()/renderSpinResult(). */
function segPic(m, i) {
  return `<b class="ficon" aria-hidden="true">${foodEmoji(m, i)}</b>`;
}

function renderRecs() {
  const box = $('#recs'); if (!box) return;
  const list = recList();
  if (!list.length) { box.innerHTML = `<div class="empty"><div class="big">${cimo('bingung', 90)}</div><p>${t('home_none')}</p></div>`; return; }
  /* palet kartu pastel seperti mockup */
  const PAL = [
    { bg: '#ffe9c9', ink: '#8a5a2a' },
    { bg: '#ffdfe6', ink: '#b8346f' },
    { bg: '#dcf3e0', ink: '#2f7d4f' }
  ];
  box.innerHTML = list.map((m, i) => {
    const q = App.cart[m.id] || 0;
    const lbl = i === 0 ? t('pick_t') : (m.viral ? '✦ ' + t('viral') : t('tag_fit'));
    const pal = PAL[i % PAL.length];
    const price = priceOf(m);
    const eta = m.eta || minsOf(m);
    /* Link dipakai persis apa adanya dari dataset — kata kuncinya affiliate.
       Link ShopeeFood adalah tautan komisi: tidak boleh diganti, dipangkas, atau
       dibuang meski halaman web desktop-nya kadang menampilkan 404. */
    const ln = m.ln || {};
    /* Link affiliate tetap persis dari dataset. Tombol hanya membuka pemilih
       platform — dulu <a data-plat> memicu JUGA openPlatform(), sehingga dua
       halaman dibuka sekaligus (salah satunya shopeefood.co.id/search). */
    const plat = [['spf', 'ShopeeFood', '#ee4d2d'], ['go', 'GoFood', '#ee2737'], ['grab', 'GrabFood', '#00b14f']]
      .map(([k, label, col]) => ln[k]
        ? `<button type="button" data-menu-link="${m.id}" data-plink="${k}" title="${esc(label)}"><i style="background:${col}"></i>${label}</button>`
        : `<span class="off" title="${esc(t('link_na'))}"><i style="background:${col}"></i>${label}</span>`)
      .join('');
    /* foto produk asli dari link pesanan; ilustrasi tetap di belakangnya
       sebagai cadangan kalau file tidak ada atau gagal dimuat (offline, dsb) */
    const photo = (typeof MENU_PHOTOS !== 'undefined' && MENU_PHOTOS[m.id]) || '';
    const shot = photo
      ? `<img class="fc-img" src="${esc(photo)}" alt="${esc(m.name)}" loading="lazy" decoding="async" onerror="this.remove()">`
      : '';
    return `<article class="pickcard fcard" style="--cb:${pal.bg};--ci:${pal.ink}">
      <div class="fc-top"><span class="fc-badge">${lbl}</span></div>
      <div class="fc-slot">
        <div class="fc-photo${photo ? ' has-shot' : ''}">${shot}${foodArt(m.art, m.tone, m.name)}</div>
        <div class="fc-plat">${plat}</div>
      </div>
      <b class="fc-name">${esc(m.name)}</b>
      <small class="fc-meta">${esc(m.stall)} · ${esc(curStreet().area)} · ±${eta} mnt</small>
      <div class="fc-foot">
        <div><small>${t('est')}</small><b class="fc-price">${price}</b></div>
        ${q ? `<span class="step"><button data-dec="${m.id}">−</button><i>${q}</i><button data-inc="${m.id}">+</button></span>`
            : `<button class="fadd" data-add="${m.id}">+ ${t('home_add')}</button>`}
      </div>
    </article>`;
  }).join('');
}


/* "Putar acak" — a real spinning-wheel popup */
let popItems = [], popRot = 0, popSpinning = false;

function openSpinPop() {
  const m = $('#spinModal');
  if (!m) return;
  popRot = 0;
  m.classList.add('on');
  renderSpinPop();
}

function renderSpinPop() {
  popItems = wheelItems();
  if (!popItems.length) popItems = recList();
  const n = popItems.length, seg = 360 / n;
  const cols = ['#ffd9e6', '#ffe9c9', '#d9f0e3', '#dbe9fb', '#eee0fb', '#ffe3d4', '#f4f7c9', '#e2f4f8'];
  const grad = popItems.map((_, i) => `${cols[i % cols.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  $('#spinPopBody').innerHTML = `
    <p class="hint" style="text-align:center;margin-bottom:12px">${t('spin_pop_sub')}</p>
    <div class="popwheelbox">
      <svg class="pointer" width="28" height="34" viewBox="0 0 34 40"><path d="M17 38L4 10a14 14 0 0 1 26 0z" fill="#ff5f98" stroke="#fff" stroke-width="3"/></svg>
      <div class="wheel popwheel" id="popWheel" style="background:conic-gradient(${grad})">
        ${popItems.map((m, i) => {
          const ang = i * seg + seg / 2, rad = (ang - 90) * Math.PI / 180, R = 30;
          const px = 50 + R * Math.cos(rad), py = 50 + R * Math.sin(rad);
          return `<div class="seg"><span style="left:${px.toFixed(2)}%;top:${py.toFixed(2)}%">${segPic(m, i)}</span></div>`;
        }).join('')}
        <div class="hub">${cimo(App.mood, 42)}</div>
      </div>
    </div>
    <div id="popResult"></div>
    <button class="btn block" id="popSpinBtn" style="margin-top:14px">${t('spin_now')}</button>`;
  $('#popSpinBtn').onclick = spinPopGo;
}

function spinPopGo() {
  if (popSpinning) return;
  const wheel = $('#popWheel'); if (!wheel) return;
  const n = popItems.length, seg = 360 / n;
  const idx = Math.floor(Math.random() * n);
  const center = idx * seg + seg / 2;
  const jitter = (Math.random() - 0.5) * (seg * 0.5);
  const turns = 5 + Math.floor(Math.random() * 3);
  popRot += turns * 360 + (360 - center) + jitter;
  popSpinning = true;
  const btn = $('#popSpinBtn');
  if (btn) { btn.disabled = true; btn.classList.add('hide'); }
  const res = $('#popResult'); if (res) res.innerHTML = '';
  SFX.play('spin');
  SFX.spinTicks(3800);
  wheel.style.transition = 'transform 3.8s cubic-bezier(.12,.72,.06,1)';
  wheel.style.transform = `rotate(${popRot}deg)`;
  setTimeout(() => {
    popSpinning = false;
    const pick = popItems[idx];
    App.lastSpin = pick;
    SFX.play('success');
    const q = App.cart[pick.id] || 0;
    if (res) res.innerHTML = `<div class="spinresult">
      <div class="srpic">${menuShot(pick.id) ? `<img src="${esc(menuShot(pick.id))}" alt="" onerror="this.remove()">` : art(pick.art, 46)}</div>
      <div style="flex:1;min-width:0">
        <b>${esc(pick.name)}</b>
        <small>${esc(pick.stall)} · ${distOf(pick).toFixed(1).replace('.', ',')} km</small>
        <strong>${priceOf(pick)}</strong>
      </div>
    </div>
    <div class="srbtns">
      <button class="btn block ghost" id="popAgainBtn">${t('spin_again2')}</button>
      <button class="btn block" data-add="${pick.id}">${t('spin_add')}</button>
    </div>`;
    const again = $('#popAgainBtn'); if (again) again.onclick = spinPopGo;
    if (App.user) DB.logSpin(App.user.id, pick.id).catch(() => {});
  }, 3900);
}

/* ---------- spinner ---------- */
function wheelItems() {
  /* 6 slices instead of 8: each slice is wider, so the dish name can be big and readable */
  let l = MENU.filter(m => m.moods.indexOf(App.mood) > -1);
  if (l.length < 6) l = l.concat(MENU.filter(m => l.indexOf(m) === -1));
  return l.slice(0, 6);
}

function viewSpin() {
  const items = wheelItems();
  const n = items.length, seg = 360 / n;
  const cols = ['#ffd9e6', '#ffe9c9', '#d9f0e3', '#dbe9fb', '#eee0fb', '#ffe3d4', '#f4f7c9', '#e2f4f8'];
  const grad = items.map((_, i) => `${cols[i % cols.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  return `
  <div class="pagetitle"><div><h1>${t('spin_t')}</h1><p>${t('spin_sub')}</p></div>
    <span class="tag mint">${mL(MOODS.find(m => m.k === App.mood) || MOODS[0])}</span></div>

  <div class="card" style="padding:22px 18px">
    <div class="spinwrap">
      <div class="wheelbox">
        <svg class="pointer" width="34" height="40" viewBox="0 0 34 40"><path d="M17 38L4 10a14 14 0 0 1 26 0z" fill="#ff5f98" stroke="#fff" stroke-width="3"/></svg>
        <div class="wheel" id="wheel" style="background:conic-gradient(${grad})">
          ${items.map((m, i) => {
            const ang = i * seg + seg / 2, rad = (ang - 90) * Math.PI / 180, R = 29;
            const px = 50 + R * Math.cos(rad), py = 50 + R * Math.sin(rad);
            return `<div class="seg"><span style="left:${px.toFixed(2)}%;top:${py.toFixed(2)}%">${segPic(m, i)}</span></div>`;
          }).join('')}
          <div class="hub" style="left:calc(50% - 32px);top:calc(50% - 32px)">${cimo(App.mood, 52)}</div>
        </div>
      </div>
      <div class="spininfo">
        <h2 id="spinTitle">${t('spin_win')}</h2>
        <p>${t('spin_sub')}</p>
        <button class="btn block" id="spinBtn">${icon('wheel')} ${t('spin_go')}</button>
        <div id="spinResult"></div>
        <div id="spinHist"></div>
      </div>
    </div>
  </div>`;
}

function doSpin() {
  if (App.spinning) return;
  const wheel = $('#wheel'); if (!wheel) return;
  const items = wheelItems(), n = items.length, seg = 360 / n;
  const idx = Math.floor(Math.random() * n);
  const center = idx * seg + seg / 2;
  const jitter = (Math.random() - 0.5) * (seg * 0.55);
  const turns = 5 + Math.floor(Math.random() * 3);
  const prev = Number(wheel.dataset.rot || 0);
  const target = prev + turns * 360 + (360 - center) + jitter;
  wheel.dataset.rot = target;
  App.spinning = true;
  SFX.play('spin');
  SFX.spinTicks(4200);
  wheel.style.transition = 'transform 4.6s cubic-bezier(.12,.72,.06,1)';
  wheel.style.transform = `rotate(${target}deg)`;
  setTimeout(() => {
    App.spinning = false;
    App.lastSpin = items[idx];
    App.spinHist = (App.spinHist || []).concat(items[idx].name).slice(-8);
    SFX.play('success');
    renderSpinResult(items[idx]);
    if (App.user) DB.logSpin(App.user.id, items[idx].id).catch(() => {});
  }, 4700);
}

function renderSpinHist() {
  const hist = $('#spinHist'); if (!hist) return;
  const h = App.spinHist || [];
  hist.innerHTML = `<div class="history"><span class="muted" style="border:0;background:none">${t('spin_hist')}:</span>${h.length ? h.slice(-5).map(k => `<span>${esc(k)}</span>`).join('') : '<span>—</span>'}</div>`;
}

function renderSpinResult(m) {
  const box = $('#spinResult'); if (!box) return;
  const q = App.cart[m.id] || 0;
  box.innerHTML = `<div class="spinres">
    <div class="pic" style="background:linear-gradient(135deg,${MOODC[m.moods[0]][0]}66,${MOODC[m.moods[0]][1]}44)">${menuShot(m.id) ? `<img src="${esc(menuShot(m.id))}" alt="" onerror="this.remove()">` : art(m.art, 58)}</div>
    <div style="flex:1;min-width:0">
      <b style="font:700 .95rem Fredoka;display:block">${esc(m.name)}</b>
      <small class="muted" style="font-size:.72rem;font-weight:700">${esc(m.stall)} · ${distOf(m).toFixed(1).replace('.', ',')} km</small>
      <div style="margin-top:6px;display:flex;gap:6px">
        ${q ? `<span class="step" style="align-self:center"><button data-dec="${m.id}">−</button><i>${q}</i><button data-inc="${m.id}">+</button></span>`
            : `<button class="addbtn" data-add="${m.id}" style="background:var(--pk2);color:#fff">+ ${t('home_add')}</button>`}
        <button class="addbtn" id="spinAgain" style="border-color:var(--ln);color:var(--ink)">${t('spin_again')}</button>
      </div>
    </div></div>`;
  renderSpinHist();
}

/* ---------- chat ---------- */
function viewChat() {
  return `
  <div class="chatwrap">
    <div class="chathead">
      <div class="av">${cimo('def', 38)}<i class="dot"></i></div>
      <div style="flex:1;min-width:0">
        <b>${t('chat_t')}</b>
        <small id="chatStatus">${t('chat_on')}</small>
      </div>
      <button class="iconbtn" id="voiceToggle" title="${t('prof_voice')}">${icon('volume')}</button>
      <button class="iconbtn" id="chatReset" title="${t('chat_reset_tip')}">${icon('reset')}</button>
    </div>
    <div class="chatbody" id="chatBody"></div>
    <div class="quick" id="quick"></div>
    <div class="composer">
      <div class="inp"><textarea id="chatInput" rows="1" placeholder="${t('chat_ph')}"></textarea></div>
      <button class="mic" id="micBtn" title="${t('chat_voice_tip')}">${icon('mic')}</button>
      <button class="send" id="sendBtn" disabled>${icon('send')}</button>
    </div>
  </div>`;
}

function renderMessages() {
  const b = $('#chatBody'); if (!b) return;
  b.innerHTML = `<div class="day">${new Date().toLocaleDateString(App.lang === 'id' ? 'id-ID' : App.lang === 'zh' ? 'zh-CN' : App.lang === 'hi' ? 'hi-IN' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })}</div>` +
    App.messages.map(m => `<div class="msg ${m.role === 'me' ? 'me' : ''}">
      ${m.role === 'cimo' ? `<div class="av">${cimo(m.mood || App.mood, 26)}</div>` : ''}
      <div class="bub">${esc(m.text)}</div>
    </div>`).join('');
  b.scrollTop = b.scrollHeight;
}

function renderChips(list) {
  const q = $('#quick'); if (!q) return;
  /* chips bisa datang sebagai string, atau pasangan [teks, kunci] */
  const src = list || ChatEngine.chips();
  const chips = src.map(x => Array.isArray(x) ? x[0] : x);
  q.innerHTML = chips.map(c => `<button data-chip="${esc(c)}">${esc(c)}</button>`).join('');
}

function addMsg(role, text, mood) {
  App.messages.push({ role, text, mood: mood || App.mood });
  if (App.messages.length > 120) App.messages.shift();
  renderMessages();
}

async function sendChat(text) {
  text = String(text || '').trim();
  if (!text) return;
  const input = $('#chatInput');
  if (input) { input.value = ''; input.style.height = 'auto'; }
  $('#sendBtn').disabled = true;
  addMsg('me', text);
  SFX.play('tap');
  if (App.user) DB.logChat(App.user.id, 'user', text).catch(() => {});

  const b = $('#chatBody');
  const typing = document.createElement('div');
  typing.className = 'msg'; typing.id = 'typing';
  typing.innerHTML = `<div class="av">${cimo('def', 26)}</div><div class="typing"><i></i><i></i><i></i></div>`;
  b.appendChild(typing); b.scrollTop = b.scrollHeight;

  const res = await ChatEngine.reply(text);
  await new Promise(r => setTimeout(r, 420 + Math.random() * 480));
  const tp = $('#typing'); if (tp) tp.remove();

  addMsg('cimo', res.text, res.mood);
  App.mood = normMood(res.mood);
  renderChips(res.chips);
  if (App.user) DB.logChat(App.user.id, 'cimo', res.text).catch(() => {});

  if (App.settings.speak && Voice.supported) {
    Voice.speak(String(res.speak || res.text).replace(/\*[^*]+\*/g, ''), { lang: App.settings.voiceLang || App.lang });
  }
  updatePetFace();
}

/* ---------- order forwarded (prototipe: "Daftar pesananmu sudah disalin") ---------- */
function viewOrderSent() {
  const k = App.lastPlatform || 'shopeefood';
  const info = { shopeefood:['ShopeeFood','#f05a28'], grabfood:['GrabFood','#00a651'], gofood:['GoFood','#ee2737'] }[k] || ['ShopeeFood','#f05a28'];
  const { lo, hi } = cartTotals();
  const ids = Object.keys(App.cart);
  const rows = ids.map(id => {
    const m = MENU.find(x => x.id === id); if (!m) return '';
    const q = App.cart[id];
    return `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;font-size:.86rem">
      <span>${q}× ${esc(m.name)}</span><b>${rp(m.lo * q)} – ${rp(m.hi * q)}</b></div>`;
  }).join('');
  return `<div class="ordersent">
    <div class="cimo-glow">${cimo('senang', 124)}</div>
    <div class="saybubble" style="margin:4px auto 14px">${esc(t('os_done').replace('{plat}', info[0]))}</div>
    <div class="card" style="text-align:left">
      <div class="oshead">
        <span class="oslogo" style="background:${info[1]}">${info[0].charAt(0)}</span>
        <div style="flex:1;min-width:0"><small>${t('os_to')}</small><b>${info[0]}</b></div>
        <span class="oscopy">${t('os_copied')}</span>
      </div>
      <div class="osrows">${rows}</div>
      <div class="ostotal"><span>${t('cart_total')}</span><b>±${rp(lo)} – ${rp(hi)}</b></div>
    </div>
    <div class="osbtns">
      <button class="btn block" id="osShare">${icon('share')} ${t('cart_share')}</button>
      <button class="btn block ghost" data-go="cart">${t('os_back')}</button>
    </div>
  </div>`;
}

/* ---------- cart view ---------- */
function viewCart() {
  return `<div class="pagetitle"><div><h1>${t('cart_t')} 🛒</h1><p>${t('cart_sub')}</p></div></div>
  <div class="card" id="cartCard"></div>`;
}

function renderCart() {
  const box = $('#cartCard'); if (!box) return;
  const ids = Object.keys(App.cart);
  if (!ids.length) {
    box.innerHTML = `<div class="empty"><div class="big">${cimo('kecewa', 110)}</div><p>${t('cart_empty')}</p>
      <button class="btn sm" data-go="home" style="margin-top:12px">${t('nav_home')}</button></div>`;
    return;
  }
  const { c, lo, hi } = cartTotals();
  box.innerHTML = ids.map(id => {
    const m = MENU.find(x => x.id === id); if (!m) return '';
    const mood = MOODC[m.moods[0]] || MOODC.def;
    const q = App.cart[id];
    return `<div class="cartrow" style="background:${mood[0]}55;border-color:${mood[1]}44">
      <div class="cphoto">${menuShot(m.id) ? `<img src="${esc(menuShot(m.id))}" alt="" onerror="this.remove()">` : ''}<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#3a2142" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5-6 6-3-3-4 4"/></svg></div>
      <div class="cinfo">
        <b style="color:${mood[1]}">${esc(m.name)}</b>
        <small>${esc(m.stall)} · ${distOf(m).toFixed(1).replace('.', ',')} km</small>
        <span class="cprice">${t('est')} ${rp(m.lo * q)} – ${rp(m.hi * q)}</span>
      </div>
      <span class="cstep"><button data-dec="${id}">−</button><i>${q}</i><button data-inc="${id}">+</button></span>
    </div>`;
  }).join('') + `
    <div class="totline"><span>${t('cart_total')}</span><span style="color:var(--pk2)">±${rp(lo)} – ${rp(hi)}</span></div>
    <p class="hint" style="margin-bottom:14px">${t('cart_note')}</p>
    <b style="font-size:.86rem">${t('cart_plat')}</b>
    <div class="platmain">
      <button class="plat big" data-plat="shopeefood" style="--pc:#f05a28">
        <i style="background:#f05a28"><svg viewBox="0 0 24 24"><text x="12" y="17.5" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" font-family="Fredoka,sans-serif">S</text></svg></i>
        <span><b>ShopeeFood</b><small>${t('cart_go')} ↗</small></span>
        <em class="arrow">›</em>
      </button>
    </div>
    <div class="platsub">
      ${[['GrabFood', '#00a651', 'grabfood', 'G'], ['GoFood', '#ee2737', 'gofood', 'Go']].map(([n, col, k, letter]) =>
        `<button class="plat sm" data-plat="${k}" style="--pc:${col}">
          <i style="background:${col}"><svg viewBox="0 0 24 24"><text x="12" y="17.5" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" font-family="Fredoka,sans-serif">${letter}</text></svg></i>
          <span>${n}</span></button>`).join('')}
    </div>
    <button class="btn block" id="openShare" style="margin-top:14px">${icon('share')} ${t('cart_share')}</button>`;
}

/* dataset keys (spf/go/grab) -> keys used by the cart search URLs */
const ORDER_PLATFORMS = [
  { k: 'spf', full: 'shopeefood', label: 'ShopeeFood', col: '#ee4d2d' },
  { k: 'go', full: 'gofood', label: 'GoFood', col: '#ee2737' },
  { k: 'grab', full: 'grabfood', label: 'GrabFood', col: '#00b14f' },
];
function searchUrl(full, name) {
  const q = encodeURIComponent((name || 'makanan') + ' Makassar');
  return {
    gofood: 'https://gofood.co.id/id/search?q=' + q,
    grabfood: 'https://food.grab.com/id/id/search?query=' + q,
    /* shopeefood.co.id/search sudah mati; halaman web ShopeeFood dicabut.
       Yang masih jalan adalah pencarian Shopee biasa + parameter affiliate. */
    shopeefood: 'https://shopee.co.id/search?keyword=' + q + '&mmp_pid=an_11301152061&utm_source=an_11301152061',
  }[full] || '';
}
/* Jembatan: HP membuka aplikasi Shopee lewat link affiliate asli, desktop
   diarahkan ke halaman Shopee yang masih bisa dibuka. Link di dataset tetap
   dipakai apa adanya — jembatan ini hanya memilih tujuan akhir. */
function shopeeBridgeUrl(original, menu) {
  const base = new URL('shopee.html', location.href).toString();
  return base + '?u=' + encodeURIComponent(original || '') + '&q=' + encodeURIComponent(menu ? menu.name : '');
}
function logOrderPlatform(full, ids) {
  if (!App.user) return;
  const before = myLevel();
  Promise.resolve(DB.addOrder(App.user.id, { kind: 'platform', platform: full, items: ids || [] }))
    .catch(() => {})
    .then(() => {
      const after = myLevel();
      if (after.lv > before.lv) { SFX.play('success'); toast(t('lvl_up').replace('{lv}', after.lv)); }
    });
}
function openPlatform(k) {
  const ids = Object.keys(App.cart);
  const dk = { shopeefood: 'spf', gofood: 'go', grabfood: 'grab' }[k] || '';
  /* Link affiliate dari dataset dipakai lebih dulu. URL pencarian generik
     (shopeefood.co.id/search?...) sering kena DNS error dan bukan sumber
     komisi — itu yang menyebabkan halaman "tidak dapat menjangkau". */
  const withLink = ids.map(id => MENU.find(x => x.id === id)).filter(Boolean)
    .find(m => dk && m.ln && m.ln[dk]);
  const m = withLink || MENU.find(x => x.id === ids[0]);
  const exact = dk && withLink ? withLink.ln[dk] : '';
  const url = exact || searchUrl(k, m ? m.name : '');
  SFX.play('pop');
  if (!navigator.onLine) { copyText(url); toast(t('link_offline')); return; }
  logOrderPlatform(k, ids);
  App.lastPlatform = k;
  window.open(k === 'shopeefood' && exact ? shopeeBridgeUrl(exact, withLink) : url, '_blank', 'noopener,noreferrer');
  go('ordersent');
}

/* ---------- pemilih link pesanan dari kartu menu ----------
   URL affiliate di dataset tidak diubah. User tinggal pilih platform yang
   benar-benar bisa dibuka di perangkatnya, atau menyalin link untuk dibuka
   di browser lain. Juga menggantikan perilaku lama yang membuka DUA tab. */
let linkPickMenu = null, linkPickKey = '';
function openLinkChooser(id, k) {
  const menu = MENU.find(x => x.id === id);
  if (!menu) return;
  const avail = ORDER_PLATFORMS.filter(p => menu.ln && menu.ln[p.k]);
  if (!avail.length) { toast(t('link_na')); return; }
  linkPickMenu = menu;
  linkPickKey = avail.some(p => p.k === k) ? k : avail[0].k;
  const modal = $('#linkModal');
  if (modal) modal.classList.add('on');
  renderLinkChooser();
}
function renderLinkChooser() {
  const box = $('#linkBody'); if (!box || !linkPickMenu) return;
  const m = linkPickMenu;
  const avail = ORDER_PLATFORMS.filter(p => m.ln && m.ln[p.k]);
  const active = avail.find(p => p.k === linkPickKey) || avail[0];
  box.innerHTML = `
    <div class="linkintro"><b>${esc(m.name)}</b><small>${t('link_pick_sub')}</small></div>
    ${navigator.onLine ? '' : `<div class="linkwarn">${t('link_offline_tip')}</div>`}
    ${avail.map(p => `
      <div class="linkrow ${p.k === active.k ? 'on' : ''}" data-plink-pick="${p.k}" role="button" tabindex="0">
        <i style="background:${p.col}"></i>
        <span class="lname">${p.label}</span>
        <button type="button" class="lcopy" data-plink-copy="${p.k}">${t('link_copy')}</button>
        <button type="button" class="lgo" data-plink-open="${p.k}">${t('link_open')}</button>
      </div>`).join('')}
    <div class="linkurlbox">
      <label>${active.label}</label>
      <input id="linkUrl" readonly value="${esc(m.ln[active.k])}" aria-label="${active.label}">
    </div>
    ${active.k === 'spf' ? `<p class="linkhint">${t('shopee_note')}</p>` : ''}
    <p class="linkhint"><b>${t('link_manual_t')}</b> — ${t('link_manual_sub')}</p>
    <button class="btn block ghost" id="linkSearchBox" style="margin-top:10px">${t('link_search')}</button>`;
  const url = $('#linkUrl'); if (url) url.onclick = () => url.select();
  const sb = $('#linkSearchBox');
  if (sb) sb.onclick = () => openOrderLink(searchUrl(active.full, m.name), active.full, m.id);
}
function openOrderLink(url, full, menuId) {
  if (!url) return;
  /* Wi-Fi tanpa internet tetap bisa membuat PWA kebuka dari cache; jangan
     buka tab yang hanya akan menampilkan "server tidak dapat ditemukan" */
  if (!navigator.onLine) { copyText(url); toast(t('link_offline')); return; }
  logOrderPlatform(full, menuId ? [menuId] : []);
  const menu = menuId ? MENU.find(x => x.id === menuId) : null;
  const dest = full === 'shopeefood' ? shopeeBridgeUrl(url, menu) : url;
  window.open(dest, '_blank', 'noopener,noreferrer');
  const modal = $('#linkModal'); if (modal) modal.classList.remove('on');
}

/* ---------- recap ---------- */
function iso(y, m, d) { return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function moodMap() {
  /* Only what the user actually chose is recorded. A new account starts with a
     completely empty calendar — no demo days, no auto-logged "today" — so the
     first mood they pick is the first square that appears. */
  const map = {};
  if (App.user) DB.moodsOf(App.user.id).forEach(x => { map[x.d] = x.m; });
  return map;
}
function viewRecap() {
  return `<div class="pagetitle"><div><h1>${t('recap_t')}</h1><p>${t('recap_sub')}</p></div>
    <button class="btn sm ghost" id="recapShare">${icon('share')} ${t('recap_share')}</button></div>
  <div class="card"><div class="stats">
    <div><b id="s1">0</b><span>${t('recap_day')}</span></div>
    <div><b id="s2">0</b><span>${t('recap_streak')}</span></div>
    <div><div id="s3" style="width:44px;height:44px;margin:0 auto"></div><span>${t('recap_top')}</span></div>
  </div></div>
  <div class="card" style="margin-top:12px">
    <div class="calhead">
      <button class="calnav" id="calPrev" aria-label="${t('recap_prev')}" title="${t('recap_prev')}">${icon('back')}</button>
      <b id="calTitle" style="font-size:1rem"></b>
      <button class="calnav" id="calNext" aria-label="${t('recap_next')}" title="${t('recap_next')}">${icon('arrow')}</button>
    </div>
    <div class="cal" id="cal"></div><div id="calEmpty"></div>
  </div>
  <div class="card" id="barsCard" style="margin-top:12px"><b style="font-size:.95rem">${t('recap_t')}</b><div class="bars" id="bars"></div></div>`;
}
/* The month the recap calendar is showing. `App.recapOffset` counts months
   back from today (0 = this month) and is clamped so the calendar never shows
   a future month. */
function recapMonth() {
  const now = new Date();
  const offset = Math.min(0, App.recapOffset || 0);
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const y = first.getFullYear(), mo = first.getMonth();
  const map = moodMap();
  const prefix = `${y}-${String(mo + 1).padStart(2, '0')}-`;
  const monthMap = {};
  Object.keys(map).forEach(k => { if (k.indexOf(prefix) === 0) monthMap[k] = map[k]; });
  const BLN = MONTHS_I18N[App.lang] || MONTHS_I18N.id;
  return {
    now, offset, y, mo, map, monthMap, isNow: offset === 0,
    dim: new Date(y, mo + 1, 0).getDate(),
    off: (new Date(y, mo, 1).getDay() + 6) % 7,
    label: `${BLN[mo]} ${y}`,
  };
}

function renderRecap() {
  const M = recapMonth(), now = M.now, y = M.y, mo = M.mo;
  const dim = M.dim, off = M.off, monthMap = M.monthMap, isNow = M.isNow;
  const keys = Object.keys(monthMap);
  const empty = keys.length === 0;
  $('#s1').textContent = keys.length;

  /* streak: consecutive logged days. For this month it ends today (unchanged
     behaviour); for a past month it ends at the latest day logged in it, so an
     old month still shows something meaningful instead of a flat zero. */
  let streak = 0, cur = null;
  if (isNow) cur = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  else {
    const last = keys.slice().sort().pop();
    if (last) { const p = last.split('-').map(Number); cur = new Date(p[0], p[1] - 1, p[2]); }
  }
  while (cur && monthMap[iso(cur.getFullYear(), cur.getMonth(), cur.getDate())]) { streak++; cur.setDate(cur.getDate() - 1); }
  $('#s2').textContent = streak;

  const cnt = {}; Object.values(monthMap).forEach(k => cnt[k] = (cnt[k] || 0) + 1);
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  $('#s3').innerHTML = top ? cimo(top[0], 40) : `<span style="display:grid;place-items:center;height:44px;color:var(--mu);font:700 1.2rem Fredoka">—</span>`;

  const WD = WD_I18N[App.lang] || WD_I18N.id;
  $('#calTitle').textContent = M.label;
  /* can't walk into the future */
  const nx = $('#calNext');
  if (nx) { nx.disabled = isNow; nx.setAttribute('aria-disabled', isNow ? 'true' : 'false'); }

  let h = WD.map(d => `<div class="wd">${d}</div>`).join('') + '<div></div>'.repeat(off);
  for (let d = 1; d <= dim; d++) {
    const k = monthMap[iso(y, mo, d)], today = isNow && d === now.getDate();
    h += `<div class="cd ${today ? 'today' : ''} ${k ? 'has' : ''}" title="${k ? esc(mLabel(k)) : '—'}"><span>${d}</span>${k ? `<div class="mini">${cimo(k, 30)}</div>` : ''}</div>`;
  }
  $('#cal').innerHTML = h;

  const ce = $('#calEmpty');
  if (ce) {
    ce.innerHTML = empty ? (isNow ? `<div class="calempty">
      <div class="ce-face">${cimo('def', 84, false, App.costum)}</div>
      <b>${t('recap_empty_t')}</b>
      <p>${t('recap_empty_s')}</p>
      <button class="btn sm plum" data-go="home">${t('recap_empty_cta')}</button>
    </div>` : `<div class="calempty">
      <div class="ce-face">${cimo('def', 84, false, App.costum)}</div>
      <b>${t('recap_empty_past_t')}</b>
      <p>${t('recap_empty_past_s')}</p>
      <button class="btn sm plum" id="calBackNow">${t('recap_back_now')}</button>
    </div>`) : '';
  }
  /* an all-zero bar chart is noise on an empty month — hide the whole card
     until there is at least one mood to compare */
  const bc = $('#barsCard');
  if (bc) bc.style.display = empty ? 'none' : '';
  const mx = Math.max(1, ...Object.values(cnt));
  $('#bars').innerHTML = MOODS.map(m => {
    const v = cnt[m.k] || 0;
    return `<div class="bar"><span style="width:96px;display:flex;align-items:center;gap:6px"><span style="width:22px;height:22px;flex:none">${cimo(m.face, 20)}</span>${mL(m)}</span>
      <div class="tr"><i style="width:${(v / mx) * 100}%;background:${m.c}"></i></div><b style="width:26px;text-align:right;font-size:.72rem">${v}</b></div>`;
  }).join('');
}

/* ---------- profile ---------- */
function viewProfile() {
  const s = App.settings;
  const isV = isVip();
  const map = moodMap();
  const moodDays = Object.keys(map).length;
  let streak = 0, cur = new Date();
  while (map[iso(cur.getFullYear(), cur.getMonth(), cur.getDate())]) { streak++; cur.setDate(cur.getDate() - 1); }
  const menuCount = Object.keys(App.cart).length;
  const lvl = myLevel();
  return `<div class="pagetitle"><div><h1>${t('prof_t')}</h1><p>${t('tagline')}</p></div></div>

  <div class="profhero">
    <div class="avatar-lg">${cimo('def', 82, false, App.costum)}</div>
    <h3>${esc(App.user ? App.user.name : t('guest'))}</h3>
    <small class="muted">${t('prof_hunter')} · ${t('prof_level')} ${lvl.lv}</small>
    <div class="row" style="justify-content:center;margin-top:10px">
      ${isV ? `<span class="tag gold">✦ ${t('vip_badge')}</span>` : `<span class="tag pink">${t('plan_free')}</span>`}
      ${App.user && App.user.umkm ? `<span class="tag mint">UMKM</span>` : ''}
      <span class="tag">${mL(MOODS.find(m => m.k === App.mood) || MOODS[0])}</span>
    </div>
  </div>

  <div class="vipplan ${isV ? 'on' : ''}">
    <div class="between">
      <div>
        <b>${isV ? t('vip_active') : t('plan_free')}</b>
        <small>${isV ? t('vip_sub') : t('plan_free_sub')}</small>
      </div>
      <button class="btn sm ${isV ? 'ghost' : 'plum'}" data-go="vip">${isV ? t('vip_t') : t('vip_start')}</button>
    </div>
  </div>

  <div class="profstats">
    <div><b>${moodDays}</b><span>${t('stat_mood')}</span></div>
    <div><b>${menuCount}</b><span>${t('stat_menu')}</span></div>
    <div><b>${streak}</b><span>${t('stat_streak')}</span></div>
  </div>

  <div class="card lvlcard">
    <div class="between">
      <div><b style="font:700 .98rem Fredoka">${t('lvl_t')} ${lvl.lv}</b>
        <div class="hint" style="margin-top:2px">${t('lvl_orders').replace('{n}', lvl.days)}</div></div>
      <span class="tag ${lvl.lv > 1 ? 'mint' : 'pink'}">${lvl.next === null ? t('lvl_max') : lvl.days + '/' + lvl.next}</span>
    </div>
    <div class="lvlbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lvl.pct}"><i style="width:${lvl.pct}%"></i></div>
    <p class="hint" style="margin:7px 0 0">${lvl.next === null
      ? t('lvl_max_sub')
      : t('lvl_next').replace('{n}', lvl.need).replace('{lv}', lvl.lv + 1)}</p>
    <p class="hint" style="margin:4px 0 0;opacity:.85">${t('lvl_rule')}</p>
  </div>

  ${PLAT.standalone ? '' : `<div class="card" style="margin-top:12px">
    <div class="between"><b style="font-size:.95rem">${IL().title}</b></div>
    <p class="hint" style="margin:5px 0 0">${IL().sub}</p>
    <button class="btn block" data-install style="margin-top:10px">${icon('down')} ${IL().install}</button>
  </div>`}

  <div class="card" style="margin-top:12px">
    <div class="between"><b style="font-size:.95rem">${t('prof_lang')}</b>
      <span class="langnow" style="margin:0">${esc((LANGS.find(l => l.k === App.lang) || LANGS[0]).label)}</span></div>
    <div class="langs" style="margin-top:8px">
      ${LANGS.map(l => `<button class="langopt ${l.k === App.lang ? 'on' : ''}" data-lang="${l.k}" title="${esc(l.label)}" aria-label="${esc(l.label)}"><i>${l.short}</i></button>`).join('')}
    </div>
  </div>

  <div class="card voiceone" style="margin-top:12px">
    <div class="vhead">
      <div class="vava">${cimo(App.mood, 46)}<i class="vwave"><b></b><b></b><b></b><b></b></i></div>
      <div style="flex:1;min-width:0">
        <b>${t('prof_voice')}</b>
        <small>${t('voice_one_sub')}</small>
      </div>
      <span class="tag mint">${t('voice_one_badge')}</span>
    </div>
    <div class="setrow"><div class="lbl"><b>${t('voice_vol')}</b><small id="volV">${Math.round(s.vol * 100)}%</small></div>
      <input type="range" id="vol" min="0" max="1" step="0.05" value="${s.vol}"></div>
    <button class="btn block sm" id="testVoice" style="margin-top:12px">${icon('volume')} ${t('voice_test')}</button>
  </div>

  <div class="card" style="margin-top:12px">
    <div class="setrow"><div class="lbl"><b>${t('prof_sound')}</b><small>${t('prof_sound_sub')}</small></div>
      <label class="switch"><input type="checkbox" id="soundSw" ${s.sound ? 'checked' : ''}><span></span></label></div>
    <div class="setrow"><div class="lbl"><b>${t('settings_auto_voice')}</b><small>${t('prof_voice')}</small></div>
      <label class="switch"><input type="checkbox" id="speakSw" ${s.speak ? 'checked' : ''}><span></span></label></div>
    <div class="setrow"><div class="lbl"><b>${t('settings_dark')}</b><small>${t('prof_t')}</small></div>
      <label class="switch"><input type="checkbox" id="darkSw" ${s.theme === 'dark' ? 'checked' : ''}><span></span></label></div>
  </div>

  <div class="card" style="margin-top:12px">
    <div class="between"><b style="font-size:.95rem">${t('settings_account')}</b>
      <span class="tag">${esc(App.user ? App.user.name : t('guest'))}</span></div>
    <div class="row" style="margin-top:10px">
      <button class="btn sm ghost" id="logoutBtn">${icon('back')} ${t('prof_logout')}</button>
    </div>
  </div>`;
}

/* ---------- VIP ---------- */
function isVip() { return App.user && (App.user.vip || DB.isVip(App.user.id)); }

function viewVip() {
  const features = (VIP_FEATURES_I18N[App.lang] || VIP_FEATURES_I18N.id);
  const isV = isVip();
  return `
  <div class="pagetitle" style="align-items:center">
    <div style="display:flex;align-items:center;gap:12px">
      <button class="iconbtn" data-go="profile" aria-label="back">${icon('back')}</button>
      <div><h1>${t('vip_t')}</h1><p>${t('vip_sub')}</p></div>
    </div>
    ${isV ? `<span class="tag gold">✦ ${t('vip_active')}</span>` : ''}</div>

  <div class="vipcard">
    <div class="viphead">
      <div>${cimo('def', 90, false, isV ? App.costum : '')}</div>
      <div>
        <h2>${t('vip_t')}</h2>
        <p>${t('vip_sub')}</p>
        ${isV ? `<span class="tag gold">${t('vip_active')}</span>` : `<span class="tag pink">${t('vip_price')}</span>`}
      </div>
    </div>
    <div class="vipfeatures">
      ${features.map(f => `<div><span class="xck">✓</span>${f}</div>`).join('')}
    </div>
    ${isV ? '' : `<button class="btn block" id="startVip">${t('vip_start')}</button>`}
  </div>

  <div class="card coscard" style="margin-top:14px">
    <div class="between">
      <div><b style="font:700 .98rem Fredoka">${t('prof_design')}</b>
        <div class="hint" style="margin-top:2px">${isV ? t('costume_hint_vip') : t('costume_hint_lock')}</div></div>
      <span class="tag ${isV ? 'mint' : 'gold'}">${isV ? '✓' : 'VIP'}</span>
    </div>
    <div class="cosgrid">
      ${COSTUMES.map(c => {
        const locked = !isV;
        const on = App.costum === c.id;
        return `<button class="cosopt ${on ? 'on' : ''} ${locked ? 'lock' : ''}" data-costum="${c.id}">
          <span class="cosface">${cimo(App.mood, 56, false, c.id)}</span>
          <b>${(c.nameI18n && c.nameI18n[App.lang]) || c.name}</b>
          ${locked ? `<span class="coslock">🔒</span>` : (on ? `<span class="coson">✓</span>` : '')}
        </button>`;
      }).join('')}
    </div>
  </div>

  <div class="card vipstudio" style="margin-top:14px">
    <div class="between"><div><b style="font:700 .98rem Fredoka">${t('vip_studio_t')}</b>
      <div class="hint" style="margin-top:2px">${isV ? t('vip_studio_sub') : t('costume_hint_lock')}</div></div>
      <span class="tag ${isV ? 'mint' : 'gold'}">${isV ? '✓' : 'VIP'}</span></div>
    <div class="vipstudioprev">${cimo(App.mood, 96)}</div>
    <div class="studiolabel">${t('vip_color_t')}</div>
    <div class="clrrow">
      ${CIMO_COLORS.map(c => `<button class="clrsw ${App.cimoColor.toLowerCase() === c.hex.toLowerCase() ? 'on' : ''}" data-cimo-color="${c.hex}" style="--sw:${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}" ${isV ? '' : 'disabled'}></button>`).join('')}
      <label class="clrcustom ${isV ? '' : 'lock'}" title="${t('vip_color_custom')}">
        <input type="color" id="cimoColorCustom" value="${App.cimoColor || '#ff7aa8'}" ${isV ? '' : 'disabled'}>
        <span>＋</span>
      </label>
    </div>
    <div class="studiolabel" style="margin-top:10px">${t('vip_acc_t')}</div>
    <div class="accgrid">
      ${CIMO_ACC_LIST.map(a => {
        const on = (App.cimoAcc || []).indexOf(a.id) > -1;
        return `<button class="accchip ${on ? 'on' : ''}" data-acc="${a.id}" aria-pressed="${on}" ${isV ? '' : 'disabled'}>
          <span>${a.icon}</span><b>${esc((a.nameI18n && a.nameI18n[App.lang]) || a.name)}</b></button>`;
      }).join('')}
    </div>
    <button class="btn sm ghost block" id="cimoReset" style="margin-top:12px" ${isV ? '' : 'disabled'}>${t('vip_reset')}</button>
  </div>

  <div class="umkmcard">
    <div style="position:relative">
      <div>${cimo('senang', 80, false, 'koki')}</div>
      <div>
        <span class="tag mint">UMKM</span>
        <h3>${t('umkm_sub')}</h3>
        <p>${t('umkm_desc')}</p>
      </div>
    </div>
    <button class="btn block" data-go="umkm">${t('umkm_t')} →</button>
  </div>`;
}

/* ---------- UMKM ---------- */
function viewUmkm() {
  const umkm = App.user ? DB.getUmkm(App.user.id) : null;
  if (umkm && umkm.status === 'approved') {
    return `
    <div class="pagetitle"><div><h1>${t('umkm_dash')}</h1><p>${esc(umkm.name)}</p></div></div>
    <div class="card" style="text-align:center">
      <div style="width:80px;height:80px;margin:0 auto">${cimo('senang', 76, false, 'koki')}</div>
      <h3>${esc(umkm.name)}</h3>
      <span class="tag mint">${t('umkm_approved')}</span>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="stats">
        <div><b>${umkm.views || 0}</b><span>${t('umkm_views')}</span></div>
        <div><b>${umkm.clicks || 0}</b><span>${t('umkm_clicks')}</span></div>
        <div><b>${(umkm.rating || 0).toFixed(1)}</b><span>${t('umkm_rating')}</span></div>
      </div>
    </div>
    <div class="card" style="margin-top:12px">
      <b>${t('umkm_menu')}</b>
      <div style="margin-top:10px">
        ${(umkm.menus || []).length ? (umkm.menus || []).map(m => `<div class="cartitem"><div class="inf"><b>${esc(m.name)}</b><small>${esc(m.cat || '')}</small></div></div>`).join('')
          : `<p class="hint">${t('umkm_menu_empty')}</p>`}
      </div>
      <button class="btn sm ghost block" style="margin-top:10px">${t('umkm_add_menu')}</button>
    </div>`;
  }

  if (umkm && umkm.status === 'pending') {
    return `
    <div class="pagetitle"><div><h1>${t('umkm_t')}</h1><p>${esc(umkm.name)}</p></div></div>
    <div class="card" style="text-align:center">
      <div style="width:90px;height:90px;margin:0 auto">${cimo('bingung', 86)}</div>
      <h3>${t('umkm_pending')}</h3>
      <p class="hint">${t('umkm_pending_note')}</p>
    </div>`;
  }

  return `
  <div class="pagetitle"><div><h1>${t('umkm_t')}</h1><p>${t('umkm_desc')}</p></div></div>
  <div class="card">
    <div style="text-align:center;margin-bottom:16px">
      <div style="width:100px;height:100px;margin:0 auto">${cimo('senang', 96, false, 'koki')}</div>
      <div class="bub" style="display:inline-block;margin-top:8px">${t('umkm_bubble')}</div>
    </div>
    <div class="field"><label>${t('umkm_name')}</label><input id="umkmName" placeholder="${t('umkm_name_ph')}"></div>
    <div class="field"><label>${t('umkm_owner')}</label><input id="umkmOwner" placeholder="${t('umkm_owner_ph')}"></div>
    <div class="field"><label>${t('umkm_wa')}</label><input id="umkmWa" placeholder="${t('umkm_wa_ph')}"></div>
    <div class="field"><label>${t('umkm_addr')}</label><input id="umkmAddr" placeholder="${t('umkm_addr_ph')}"></div>
    <div class="field"><label>${t('umkm_type')}</label>
      <div class="chips" id="umkmCats">
        ${UMKM_CATS.map(c => `<button class="chip" data-umkm-cat="${c}">${cL(c)}</button>`).join('')}
      </div>
    </div>
    <div class="field"><label>${t('umkm_mood')}</label>
      <div class="chips" id="umkmMoods">
        ${MOODS.map(m => `<button class="chip" data-umkm-mood="${m.k}">${mL(m)}</button>`).join('')}
      </div>
    </div>
    <div class="err" id="umkmErr"></div>
    <button class="btn block" id="umkmSubmit">${t('umkm_send')}</button>
  </div>`;
}

async function submitUmkm() {
  const name = $('#umkmName').value.trim();
  const owner = $('#umkmOwner').value.trim();
  const wa = $('#umkmWa').value.trim();
  const addr = $('#umkmAddr').value.trim();
  const cats = $$('#umkmCats .chip.on').map(b => b.dataset.umkmCat);
  const moods = $$('#umkmMoods .chip.on').map(b => b.dataset.umkmMood);
  if (!name || !owner || !wa || !addr || !cats.length || !moods.length) {
    $('#umkmErr').textContent = t('umkm_err_fields');
    SFX.play('error'); return;
  }
  $('#umkmSubmit').disabled = true;
  try {
    const r = await DB.registerUmkm(App.user.id, { name, owner, wa, addr, cats, moods });
    if (r.ok) {
      SFX.play('success'); toast(t('umkm_sent'));
      App.user.umkm = r.umkm.id;
      go('umkm');
    } else { $('#umkmErr').textContent = r.error || t('umkm_generic_fail'); }
  } catch (e) { $('#umkmErr').textContent = t('umkm_send_fail'); }
  $('#umkmSubmit').disabled = false;
}

/* ---------- share ---------- */
function shareCaption(items) {
  const moodObj = MOODS.find(m => m.k === App.mood) || MOODS[0];
  const name = App.user ? App.user.name : '';
  const list = items.map(i => '• ' + i).join('\n');
  const L = {
    id: `${name ? name + ' lagi ' : 'Lagi '}${mL(moodObj).toLowerCase()} hari ini ${moodObj.k === 'senang' ? '✨' : moodObj.k === 'sedih' ? '🌧️' : moodObj.k === 'marah' ? '🔥' : '🍡'}\n\nCimo pilihin buatku:\n${list}\n\nLagi mood apa hari ini? Cobain CraveMood 🍡\n#CraveMood #Makassar #MakanSesuaiMood`,
    en: `${name ? name + ' is ' : 'Feeling '}${mL(moodObj).toLowerCase()} today.\n\nCimo picked for me:\n${list}\n\nWhat is your mood? Try CraveMood 🍡\n#CraveMood #Makassar #FoodForMood`,
    zh: `今天心情：${mL(moodObj)}\n\nCimo 帮我选了：\n${list}\n\n你今天心情怎么样？来试试 CraveMood 🍡\n#CraveMood #Makassar`,
    hi: `आज मूड: ${mL(moodObj)}\n\nCimo ने चुना:\n${list}\n\nआज आपका मूड कैसा है? CraveMood आज़माएं 🍡\n#CraveMood #Makassar`,
  };
  return L[App.lang] || L.id;
}

function svgDataUrl(mood, size) {
  /* kartu bagikan dipetakan dari SVG statis: pakai wajah default emosi,
     bukan mulut bicara yang hanya dikendalikan CSS di dalam aplikasi */
  let s = cimo(mood, size, false, '', true);
  const m = s.match(/<svg[^>]*>/);
  if (m && m[0].indexOf('xmlns') === -1) s = s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  s = s.replace(`width="${size}"`, `width="${size}" height="${Math.round(size * 185 / 200)}"`);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}

async function buildShareCard() {
  const W = 1000, H = 1300;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const moodObj = MOODS.find(m => m.k === App.mood) || MOODS[0];
  const c0 = MOODC[moodObj.face] || MOODC.def;

  /* soft dotted backdrop */
  x.fillStyle = '#fdf4f8'; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 16; i < W; i += 30) for (let j = 16; j < H; j += 30) { x.beginPath(); x.arc(i, j, 2.2, 0, 7); x.fill(); }

  /* mood-tinted card (mockup story card) */
  const CX = 64, CY = 56, CW = W - 128, CH = H - 112, R = 56;
  const g = x.createLinearGradient(0, CY, 0, CY + CH);
  g.addColorStop(0, c0[0]); g.addColorStop(0.58, c0[1]); g.addColorStop(1, '#ffd9e8');
  roundRect(x, CX, CY, CW, CH, R); x.fillStyle = g; x.fill();
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 5; x.stroke();

  /* brand (real logo) + mood */
  x.textAlign = 'center';
  try {
    /* kartu bagikan memakai logo versi baru (tanpa tagline), lebih pas di atas mood */
    const logo = await loadImgSafe('cravemood-share-logo.png');
    const lw = 250, lh = Math.round(lw * logo.height / logo.width);
    x.drawImage(logo, W / 2 - lw / 2, CY + 24, lw, lh);
  } catch (e) {
    x.fillStyle = '#3a2142';
    x.font = '700 48px Fredoka, Nunito, sans-serif';
    x.fillText('CraveMood', W / 2, CY + 122);
  }

  x.fillStyle = 'rgba(58,33,66,.55)';
  x.font = '700 30px Nunito, sans-serif';
  x.fillText(t('share_mood_today'), W / 2, CY + 184);

  x.fillStyle = '#3a2142';
  x.font = '700 80px Fredoka, Nunito, sans-serif';
  x.fillText(mL(moodObj), W / 2, CY + 278);

  /* mascot */
  try {
    const img = await loadImg(svgDataUrl(moodObj.face, 440));
    x.drawImage(img, W / 2 - 220, CY + 282, 440, 407);
  } catch (e) {}

  /* recommendation card */
  const rx = 168, ry = CY + 700, rw = W - 336, rh = 214;
  x.fillStyle = 'rgba(255,255,255,.95)';
  roundRect(x, rx, ry, rw, rh, 34); x.fill();

  x.fillStyle = 'rgba(58,33,66,.5)';
  x.font = '700 28px Nunito, sans-serif';
  x.fillText(t('share_rec'), W / 2, ry + 58);

  const cartIds = Object.keys(App.cart);
  let pick = cartIds.length ? MENU.find(m => m.id === cartIds[0]) : null;
  if (!pick) pick = recList()[0] || MENU.find(m => m.moods.indexOf(App.mood) > -1) || MENU[0];

  x.fillStyle = '#3a2142';
  x.font = '700 48px Fredoka, Nunito, sans-serif';
  const pn = pick ? pick.name : 'Coto Makassar';
  x.fillText(pn.length > 20 ? pn.slice(0, 19) + '…' : pn, W / 2, ry + 120);

  x.fillStyle = 'rgba(58,33,66,.6)';
  x.font = '700 26px Nunito, sans-serif';
  const sub = pick ? `${pick.stall} · ${distOf(pick).toFixed(1).replace('.', ',')} km` : 'Coto Daeng Tata · 1,2 km';
  x.fillText(sub.length > 34 ? sub.slice(0, 33) + '…' : sub, W / 2, ry + 168);

  /* footer */
  x.fillStyle = 'rgba(58,33,66,.45)';
  x.font = '700 26px Nunito, sans-serif';
  x.fillText('cravemood.id', W / 2, CY + CH - 52);

  const dataUrl = cv.toDataURL('image/jpeg', 0.92);
  const blob = await canvasToBlob(cv);
  return { blob, dataUrl };
}

/* ---------- recap share card (4:5 — feed & story friendly) ----------
   The calendar is the whole point of a recap, so the card is the calendar:
   every logged day keeps its mood face, and the stats sit right under it. */
async function buildRecapCard() {
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  /* the card always follows the month the calendar is showing, so sharing
     while browsing an old month produces that month's card */
  const M = recapMonth();
  const now = M.now, y = M.y, mo = M.mo, isNow = M.isNow;
  const map = M.monthMap;
  const dim = M.dim, off = M.off;
  const cnt = {}; Object.values(map).forEach(k => cnt[k] = (cnt[k] || 0) + 1);
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  const days = Object.keys(map).length;
  let streak = 0, cur = null;
  if (isNow) cur = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  else {
    const last = Object.keys(map).slice().sort().pop();
    if (last) { const p = last.split('-').map(Number); cur = new Date(p[0], p[1] - 1, p[2]); }
  }
  while (cur && map[iso(cur.getFullYear(), cur.getMonth(), cur.getDate())]) { streak++; cur.setDate(cur.getDate() - 1); }

  /* backdrop: same pink→peach wash as the app */
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#ffe6f0'); bg.addColorStop(.55, '#fff0f4'); bg.addColorStop(1, '#fff4e8');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = 18; i < W; i += 34) for (let j = 18; j < H; j += 34) { x.beginPath(); x.arc(i, j, 2, 0, 7); x.fill(); }

  /* panel */
  const P = 44;
  x.save();
  x.shadowColor = 'rgba(122,42,85,.18)'; x.shadowBlur = 40; x.shadowOffsetY = 14;
  roundRect(x, P, P, W - P * 2, H - P * 2, 54);
  x.fillStyle = 'rgba(255,255,255,.84)'; x.fill();
  x.restore();
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3;
  roundRect(x, P, P, W - P * 2, H - P * 2, 54); x.stroke();

  const cx = W / 2;
  x.textAlign = 'center';

  /* brand */
  try {
    const logo = await loadImgSafe('cravemood-share-logo.png');
    const lw = 208, lh = Math.round(lw * logo.height / logo.width);
    x.drawImage(logo, cx - lw / 2, P + 26, lw, lh);
  } catch (e) {
    x.fillStyle = '#3a2142'; x.font = '700 44px Fredoka, Nunito, sans-serif';
    x.fillText('CraveMood', cx, P + 92);
  }

  /* month + line */
  const BLN = MONTHS_I18N[App.lang] || MONTHS_I18N.id;
  x.fillStyle = '#3a2142';
  x.font = '700 60px Fredoka, Nunito, sans-serif';
  x.fillText(`${BLN[mo]} ${y}`, cx, P + 234);
  x.fillStyle = 'rgba(58,33,66,.48)';
  x.font = '700 25px Nunito, sans-serif';
  x.fillText(t('recap_sub'), cx, P + 274);

  /* calendar */
  const gx = 150, gap = 10, gy = P + 318;
  const cell = Math.min((W - gx * 2 - gap * 6) / 7, 92);
  const gridW = cell * 7 + gap * 6;
  const sx0 = (W - gridW) / 2;
  const WD = WD_I18N[App.lang] || WD_I18N.id;
  x.font = '700 19px Fredoka, Nunito, sans-serif';
  x.fillStyle = 'rgba(58,33,66,.42)';
  WD.forEach((d, i) => x.fillText(d, sx0 + cell / 2 + i * (cell + gap), gy));

  /* faces are loaded once, then reused for every logged day */
  const faces = {};
  await Promise.all(MOODS.map(async m => {
    try { faces[m.k] = await loadImg(svgDataUrl(m.face, 120)); } catch (e) {}
  }));

  const rows = Math.ceil((dim + off) / 7);
  /* centre the grid in the space between the weekday row and the stats */
  const gridH = rows * (cell + gap) - gap;
  const top0 = gy + 24 + Math.max(0, (1056 - 24 - (gy + 24) - gridH) / 2);
  for (let d = 1; d <= dim; d++) {
    const idx = off + d - 1, col = idx % 7, row = Math.floor(idx / 7);
    const bx = sx0 + col * (cell + gap), by = top0 + row * (cell + gap);
    const k = map[iso(y, mo, d)], today = isNow && d === now.getDate();
    roundRect(x, bx, by, cell, cell, 16);
    /* empty days stay quiet — the month should read as the moods that are
       there, not as a wall of boxes, but the grid still has to be legible */
    x.fillStyle = k ? 'rgba(255,182,208,.66)' : 'rgba(255,255,255,.72)';
    x.fill();
    if (today) {
      x.strokeStyle = '#ff5f98'; x.lineWidth = 3;
      roundRect(x, bx, by, cell, cell, 16); x.stroke();
    }
    x.fillStyle = k ? 'rgba(58,33,66,.52)' : 'rgba(58,33,66,.22)';
    x.font = '700 16px Nunito, sans-serif'; x.textAlign = 'left';
    x.fillText(String(d), bx + 8, by + 20);
    x.textAlign = 'center';
    if (k && faces[k]) {
      const fw = cell * .6, fh = fw * 185 / 200;
      x.drawImage(faces[k], bx + (cell - fw) / 2, by + cell * .34, fw, fh);
    }
  }

  /* stats strip — fixed anchor so 5- and 6-row months both look right */
  const sy = 1056, sw = (W - sx0 * 2 - 24) / 3, sh = 122;
  [{ n: days, l: t('recap_day') }, { n: streak, l: t('recap_streak') }].forEach((s, i) => {
    const bx = sx0 + i * (sw + 12);
    roundRect(x, bx, sy, sw, sh, 28);
    x.fillStyle = 'rgba(255,240,246,.96)'; x.fill();
    x.fillStyle = '#ff5f98'; x.font = '700 52px Fredoka, Nunito, sans-serif';
    x.fillText(String(s.n), bx + sw / 2, sy + 64);
    x.fillStyle = 'rgba(58,33,66,.52)'; x.font = '700 19px Nunito, sans-serif';
    x.fillText(s.l, bx + sw / 2, sy + 100);
  });
  const bx3 = sx0 + 2 * (sw + 12);
  roundRect(x, bx3, sy, sw, sh, 28);
  x.fillStyle = 'rgba(255,240,246,.96)'; x.fill();
  if (top && faces[top[0]]) {
    const fw = 58, fh = fw * 185 / 200;
    x.drawImage(faces[top[0]], bx3 + sw / 2 - fw / 2, sy + 10, fw, fh);
  }
  x.fillStyle = 'rgba(58,33,66,.52)'; x.font = '700 19px Nunito, sans-serif';
  x.fillText(t('recap_top'), bx3 + sw / 2, sy + 100);

  /* footer */
  x.fillStyle = 'rgba(58,33,66,.4)';
  x.font = '700 23px Nunito, sans-serif';
  x.fillText('cravemood.my.id', cx, H - P - 38);

  const dataUrl = cv.toDataURL('image/jpeg', 0.92);
  const blob = await canvasToBlob(cv);
  return { blob, dataUrl };
}

/* caption for the recap card — the numbers are the message */
function recapCaption() {
  /* follows the calendar month being viewed, not always "this month" */
  const M = recapMonth();
  const keys = Object.keys(M.monthMap);
  const days = keys.length;
  const cnt = {}; Object.values(M.monthMap).forEach(k => cnt[k] = (cnt[k] || 0) + 1);
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  const moodObj = top ? (MOODS.find(m => m.k === top[0]) || MOODS[0]) : MOODS[0];
  const who = (App.user && App.user.name)
    || (App.lang === 'en' ? 'I' : App.lang === 'zh' ? '我' : App.lang === 'hi' ? 'मैंने' : 'Aku');
  const tail = {
    id: 'Lagi mood apa hari ini? Cobain CraveMood 🍡',
    en: 'What is your mood today? Try CraveMood 🍡',
    zh: '你今天心情怎么样？来试试 CraveMood 🍡',
    hi: 'आज आपका मूड कैसा है? CraveMood आज़माएं 🍡',
  };
  return t('share_recap_cap')
    .replace('{name}', who)
    .replace('{days}', String(days))
    .replace('{month}', M.label)
    .replace('{mood}', mL(moodObj))
    + '\n\n' + (tail[App.lang] || tail.id) + '\n#CraveMood #MoodRecap';
}

/* toBlob can silently never fire (or OOM on huge PNGs) — fall back to the data URL bytes */
function canvasToBlob(cv) {
  return new Promise(resolve => {
    let done = false;
    const finish = b => { if (!done) { done = true; resolve(b); } };
    try { cv.toBlob(b => finish(b), 'image/jpeg', 0.92); } catch (e) {}
    setTimeout(() => {
      if (done) return;
      try {
        const url = cv.toDataURL('image/jpeg', 0.92);
        const bin = atob(url.split(',')[1]);
        const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        finish(new Blob([u8], { type: 'image/jpeg' }));
      } catch (e) { finish(null); }
    }, 2200);
  });
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function loadImg(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    const to = setTimeout(() => rej(new Error('img timeout')), 1200);
    i.onload = () => { clearTimeout(to); res(i); };
    i.onerror = () => { clearTimeout(to); rej(new Error('img error')); };
    i.src = src;
  });
}
/* Canvas-safe image: a blob URL never taints the canvas, even on file:// */
const INLINE_LOGO = '/*__LOGO__*/';
const INLINE_SHARE_LOGO = '/*__SHARE_LOGO__*/';
async function loadImgSafe(src) {
  const inline = src === 'cravemood-logo.png' ? INLINE_LOGO
               : src === 'cravemood-share-logo.png' ? INLINE_SHARE_LOGO : '';
  if (inline.indexOf('data:image') === 0) {
    try { return await loadImg(inline); } catch (e) {}
  }
  if (/^https?:$/.test(location.protocol)) {
    try {
      const r = await fetch(src, { cache: 'force-cache' });
      if (r.ok) return await loadImg(URL.createObjectURL(await r.blob()));
    } catch (e) {}
  }
  return loadImg(src);
}

let vipPkg = null, vipStep = 'pkg';

function openVipModal() {
  const modal = $('#vipModal');
  modal.classList.add('on');
  vipStep = 'pkg'; vipPkg = null;
  renderVipModal();
}

function renderVipModal() {
  const features = (VIP_FEATURES_I18N[App.lang] || VIP_FEATURES_I18N.id);
  const L = I18N[App.lang] || I18N.id;
  const body = $('#vipBody');

  if (vipStep === 'pkg') {
    body.innerHTML = `
      <div style="text-align:center;margin-bottom:14px">
        <div style="width:80px;height:80px;margin:0 auto">${cimo('def', 76, false, 'crown')}</div>
        <h3 style="margin-top:6px;font-size:1.1rem">${t('vip_t')}</h3>
        <p class="hint" style="font-size:.8rem">${t('vip_sub')}</p>
      </div>
      <div class="vipfeatures" style="margin-bottom:14px;font-size:.88rem">
        ${features.map(f => `<div><span class="xck">✓</span>${f}</div>`).join('')}
      </div>
      <div style="font:700 .8rem Fredoka;margin-bottom:8px">${t('pay_pkg')}</div>
      <div class="pkggrid">
        ${VIP_PACKAGES.map(p => {
          const lbl = (p.labelI18n && p.labelI18n[App.lang]) || p.label;
          const tag = p.popular ? `<span class="tag gold">${t('pay_popular')}</span>` : p.best ? `<span class="tag mint">${t('pay_best')}</span>` : '';
          return `<button class="pkgcard ${vipPkg === p.id ? 'on' : ''}" data-pkg="${p.id}">
            <div class="pkgtop"><b>${lbl}</b>${tag}</div>
            <div class="pkgprice">Rp ${String(p.price).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}</div>
            <div class="pkghint">${p.months} ${t('pay_month')}</div>
          </button>`;
        }).join('')}
      </div>
      <button class="btn block" id="vipNextPkg" style="margin-top:14px" disabled>${t('pay_confirm')}</button>
    `;
    $$('#vipBody .pkgcard').forEach(b => b.onclick = () => {
      vipPkg = b.dataset.pkg;
      $$('#vipBody .pkgcard').forEach(x => x.classList.toggle('on', x.dataset.pkg === vipPkg));
      $('#vipNextPkg').disabled = false;
      SFX.play('tap');
    });
    $('#vipNextPkg').onclick = () => { if (vipPkg) { vipStep = 'pay'; renderVipModal(); } };
  }

  if (vipStep === 'pay') {
    const pkg = VIP_PACKAGES.find(p => p.id === vipPkg);
    const q = PAYMENT_ACCOUNT.qris;
    const rp = n => 'Rp ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const pkgLabel = esc((pkg.labelI18n && pkg.labelI18n[App.lang]) || pkg.label);
    const amount = rp(pkg.price);

    /* QRIS is a static code (no amount embedded) — the buyer types the exact
       nominal, so the amount is the loudest thing in the panel. */
    const qrisPanel = `
      <div class="qris-card">
        <div class="qris-head">
          <img src="${q.logo}" alt="QRIS" width="176" height="28">
          <span class="qris-amtchip">${pkgLabel}</span>
        </div>
        <div class="qris-frame">
          <span class="qf tl"></span><span class="qf tr"></span><span class="qf bl"></span><span class="qf br"></span>
          <img src="${q.image}" alt="QRIS ${q.merchant}" width="440" height="440">
        </div>
        <div class="qris-scan">
          <b>${q.merchant}</b>
          <small>${t('pay_qris_all')}</small>
        </div>
        <div class="qris-meta">
          <button class="qris-nmid" id="copyNmid" title="${t('pay_qris_nmid')}">
            ${t('pay_qris_nmid')} ${q.nmid}
          </button>
        </div>
        <div class="qris-amount">
          <div class="qalabel">${t('pay_qris_typo')}</div>
          <div class="qarow">
            <span class="qaval">${amount}</span>
            <button class="btn sm" id="copyAmt" style="padding:6px 12px;font-size:.72rem">${t('pay_copy')}</button>
          </div>
          <p>${t('pay_qris_note')}</p>
        </div>
        <ol class="qris-steps">
          <li><span class="qn">1</span><b>${t('pay_qris_s1')}</b><small>${t('pay_qris_s1s')}</small></li>
          <li><span class="qn">2</span><b>${t('pay_qris_s2')}</b><small>${t('pay_qris_s2s')}</small></li>
          <li><span class="qn">3</span><b>${t('pay_qris_s3')}</b><small>${t('pay_qris_s3s')}</small></li>
        </ol>
        <button class="qris-save" id="saveQr">${t('pay_qris_save')}</button>
        <p class="qris-tip">${t('pay_qris_tip')}</p>
      </div>`;

    const waPanel = `<div class="card" style="padding:14px;background:var(--bg);border-style:dashed;text-align:center">
        <div style="font:700 .9rem Fredoka;margin-bottom:8px">${t('pay_wa')}</div>
        <div class="hint" style="font-size:.75rem;margin-bottom:10px">${t('pay_wa_sub')}</div>
        <a href="${PAYMENT_ACCOUNT.whatsapp}" target="_blank" rel="noopener" class="btn block" style="text-decoration:none">${t('pay_wa_open')}</a>
      </div>`;

    body.innerHTML = `
      <div style="display:flex;align-items:center;gap:9px;margin-bottom:10px">
        <div style="width:52px;height:52px;flex:none">${cimo(App.mood, 50, false, 'crown')}</div>
        <h3 style="font-size:1.02rem">${t('pay_t')}</h3>
      </div>
      <div class="card pay-summary" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px">
        <div style="min-width:0">
          <div class="muted" style="font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em">${t('pay_pkg')}</div>
          <b style="font-size:.92rem">${pkgLabel}</b>
        </div>
        <div style="text-align:right">
          <div class="muted" style="font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em">${t('pay_total')}</div>
          <b style="font-size:1.12rem;color:var(--pk2)">${amount}</b>
        </div>
      </div>
      <div style="font:700 .78rem Fredoka;margin-bottom:7px">${t('pay_method')}</div>
      <div class="paymethods">
        <button class="paybtn on" data-pay="qris">
          <span class="payico" style="font:800 .62rem Fredoka;letter-spacing:.02em;background:var(--pk2);color:#fff;border-radius:9px;padding:7px 5px;width:36px;line-height:1">QRIS</span>
          <div><b>${t('pay_qris')}</b><small>${t('pay_qris_sub')}</small></div>
        </button>
        <button class="paybtn" data-pay="wa">
          <span class="payico">💬</span>
          <div><b>${t('pay_wa')}</b><small>${t('pay_wa_sub')}</small></div>
        </button>
      </div>
      <div id="payDetail" style="margin-top:12px">${qrisPanel}</div>
      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn ghost" style="flex:1" id="vipBack">‹ ${t('pay_back')}</button>
        <button class="btn" style="flex:2" id="vipConfirmPay">${t('pay_qris_done')}</button>
      </div>
    `;

    const bindQris = () => {
      const cn = $('#copyNmid');
      if (cn) cn.onclick = () => { copyText(q.nmid); toast(t('pay_qris_nmid_ok')); SFX.play('pop'); };
      const ca = $('#copyAmt');
      if (ca) ca.onclick = () => { copyText(String(pkg.price)); toast(t('pay_copied')); SFX.play('pop'); };
      const sq = $('#saveQr');
      if (sq) sq.onclick = saveQrisImage;
    };
    bindQris();

    $$('#vipBody .paybtn').forEach(b => b.onclick = () => {
      $$('#vipBody .paybtn').forEach(x => x.classList.toggle('on', x === b));
      const isQris = b.dataset.pay === 'qris';
      $('#payDetail').innerHTML = isQris ? qrisPanel : waPanel;
      $('#vipConfirmPay').textContent = isQris ? t('pay_qris_done') : t('pay_confirm');
      bindQris();
      SFX.play('tap');
    });
    $('#vipBack').onclick = () => { vipStep = 'pkg'; renderVipModal(); };
    $('#vipConfirmPay').onclick = () => submitVipPayment(pkg);
  }

  if (vipStep === 'pending') {
    body.innerHTML = `
      <div style="text-align:center;padding:20px 0">
        <div style="width:90px;height:90px;margin:0 auto">${cimo('bingung', 86)}</div>
        <h3 style="margin-top:10px">${t('pay_pending')}</h3>
        <p class="hint" style="margin:8px 0 16px">${t('vip_pending_note')}</p>
        <button class="btn" id="vipClosePending">${t('vip_ok')}</button>
      </div>
    `;
    $('#vipClosePending').onclick = () => { $('#vipModal').classList.remove('on'); render(); };
  }
}

async function submitVipPayment(pkg) {
  if (!App.user) { toast(t('vip_login_first')); return; }
  const btn = $('#vipConfirmPay');
  if (btn) { btn.disabled = true; btn.textContent = t('vip_processing'); }
  try {
    const orderId = 'VIP-' + App.user.id.slice(-6) + '-' + Date.now().toString(36).toUpperCase();
    const r = await DB.createTransaction(App.user.id, {
      type: 'vip', pkg: pkg.id, months: pkg.months, amount: pkg.price,
      order_id: orderId, gateway: 'qris',
    });
    if (r.ok) {
      SFX.play('success');
      /* catat klaim ke sheet supaya pemilik melihatnya sebagai "Menunggu" —
         status VIP sendiri baru aktif setelah pemilik menyetujui.
         Webhook v3 hanya menerima tulisan lewat POST no-cors. */
      sheetPost({
        action: 'bayar',
        user_id: App.user.id,
        nama_lengkap: App.user.name || '',
        nomor_wa: App.user.contact || '',
        paket_langganan: pkg.label,
        pendapatan_langganan_rp: pkg.price,
        metode_pembayaran: 'QRIS',
        titik_putus_terakhir: 'klaim_bayar ' + orderId,
      }, () => {});
      vipStep = 'pending'; renderVipModal();
    } else { toast(t('vip_tx_fail')); }
  } catch (e) { toast(t('vip_pay_fail')); }
  if (btn) { btn.disabled = false; btn.textContent = t('pay_confirm'); }
}

/* the QR is the only thing a second device has to see, so let people save it */
async function saveQrisImage() {
  const src = PAYMENT_ACCOUNT.qris.image;
  try {
    const res = await fetch(src, { cache: 'force-cache' });
    if (!res.ok) throw new Error('http ' + res.status);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'QRIS-CraveMood.png';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast(t('pay_qris_saved')); SFX.play('pop');
  } catch (e) {
    /* in-app browsers often block downloads — open the image instead */
    window.open(src, '_blank', 'noopener');
    toast(t('pay_qris_saved'));
  }
}

/* kind: 'cart' (default) or 'recap'
   mode: only for recap — 'cal' (month calendar) or 'mood' (today's mood card).
   Both cards stay available: the mood card is the same one the cart shares, the
   calendar card is the month currently open in the recap page. */
async function openShare(kind, mode) {
  const recap = kind === 'recap';
  const m = mode || (recap ? 'cal' : 'mood');
  const isCal = recap && m === 'cal';

  /* a calendar card with no logged days would be a blank white sheet — nudge
     the user to another month (or to pick a mood) instead */
  if (isCal && !Object.keys(recapMonth().monthMap).length) {
    toast(App.recapOffset ? t('recap_empty_past_t') : t('recap_empty_t'));
    return;
  }

  let items = Object.keys(App.cart).map(id => (MENU.find(m2 => m2.id === id) || {}).name).filter(Boolean);
  if (!items.length) items = MENU.filter(m2 => m2.moods.indexOf(App.mood) > -1).slice(0, 3).map(m2 => m2.name);

  const modal = $('#shareModal');
  const head = modal.querySelector('.mhead h3');
  /* the title follows the card on screen, not the page it was opened from */
  if (head) head.textContent = isCal ? t('share_recap_t') : t('modal_share');
  modal.classList.add('on');

  const tabs = recap ? `<div class="sharetabs" role="tablist" aria-label="${esc(t('share_pick_t'))}">
      <button class="stab ${isCal ? '' : 'on'}" data-smode="mood" role="tab" aria-selected="${!isCal}">${icon('heart')}<span>${t('share_tab_mood')}</span></button>
      <button class="stab ${isCal ? 'on' : ''}" data-smode="cal" role="tab" aria-selected="${isCal}">${icon('recap')}<span>${t('share_tab_cal')}</span></button>
    </div>` : '';

  const paint = html => { $('#shareBody').innerHTML = tabs + html; bindTabs(); };
  const bindTabs = () => {
    $$('#shareBody [data-smode]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.smode === m) return;
        SFX.play('tap');
        openShare('recap', b.dataset.smode);
      };
    });
  };

  paint(`<div class="empty"><p>${t('share_preparing')}</p></div>`);

  // fonts can hang when the network is slow — never block the card on them
  await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]).catch(() => {});
  let card;
  try {
    card = await Promise.race([
      isCal ? buildRecapCard() : buildShareCard(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 9000)),
    ]);
  } catch (e) {
    console.error('share card failed:', e && e.message);
    paint(`<div class="empty"><div class="big">${cimo('bingung', 90)}</div>
      <p>${t('share_failed')}</p>
      <button class="btn sm" id="retryShare" style="margin-top:10px">${t('retry')}</button></div>`);
    const rb = $('#retryShare'); if (rb) rb.onclick = () => openShare(kind, m);
    return;
  }
  const blob = card && card.blob;
  App.shareBlob = blob;
  if (!blob) {
    paint(`<div class="empty"><p>${t('share_empty')}</p>
      <button class="btn sm" id="retryShare" style="margin-top:10px">${t('retry')}</button></div>`);
    const rb = $('#retryShare'); if (rb) rb.onclick = () => openShare(kind, m);
    return;
  }
  // data URL for the preview: blob URLs can fail to decode large images on low-memory devices
  const url = card.dataUrl;
  const caption = isCal ? recapCaption() : shareCaption(items);
  const nm = (App.user && App.user.name) || (App.lang === 'en' ? 'you' : App.lang === 'zh' ? '你' : App.lang === 'hi' ? 'तुम' : 'kamu');
  const headline = isCal ? t('share_recap_done') : t('share_done').replace('{name}', nm);
  const hint = isCal ? t('share_recap_hint') : t('share_hint');
  paint(`
    <div class="sharehero"><h3>${esc(headline)}</h3></div>
    <img class="sharepreview" src="${url}" alt="CraveMood card">
    <div class="sharebtns">
      <button class="sharebtn ig" data-soc="ig" aria-label="Instagram"><svg viewBox="0 0 24 24">${SOC.ig[1]}</svg></button>
      <button class="sharebtn wa" data-soc="wa" aria-label="WhatsApp"><svg viewBox="0 0 24 24">${SOC.wa[1]}</svg></button>
      <button class="sharebtn dl" id="dlCard" aria-label="Download"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg></button>
      <button class="sharebtn more" id="nativeShare" aria-label="More"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.7" fill="#fff" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="#fff" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="#fff" stroke="none"/></svg></button>
    </div>
    <div class="sharelabels"><span>Instagram</span><span>WhatsApp</span><span>${t('share_dl')}</span><span>${t('share_more')}</span></div>
    <p class="sharetip">${hint}</p>`);

  const shareUrl = appLink();
  $('#nativeShare').onclick = async () => {
    const file = new File([blob], 'cravemood.jpg', { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: caption, title: 'CraveMood' }); SFX.play('success'); }
      catch (e) { downloadBlob(blob); }
    } else { downloadBlob(blob); copyText(caption); toast(t('copied')); }
  };
  $('#dlCard').onclick = () => { downloadBlob(blob); SFX.play('pop'); };

  $$('#shareBody [data-soc]').forEach(b => b.onclick = () => shareTo(b.dataset.soc, blob, caption, shareUrl));
}

async function shareTo(k, blob, caption, url) {
  SFX.play('tap');
  const text = encodeURIComponent(caption);
  const u = encodeURIComponent(url);
  if (k === 'ig') {
    const file = new File([blob], 'cravemood.jpg', { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: caption, title: 'CraveMood' }); return; }
      catch (e) { /* user cancelled */ }
    }
    downloadBlob(blob); copyText(caption);
    toast(t('share_ig_toast'));
    return;
  }
  const links = {
    wa: 'https://wa.me/?text=' + encodeURIComponent(caption + '\n' + url),
    tg: 'https://t.me/share/url?url=' + u + '&text=' + text,
    x: 'https://twitter.com/intent/tweet?text=' + text + '&url=' + u,
    fb: 'https://www.facebook.com/sharer/sharer.php?u=' + u,
  };
  window.open(links[k], '_blank', 'noopener,width=620,height=620');
}
function downloadBlob(blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cravemood-' + App.mood + '-' + Date.now() + '.jpg';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function copyText(txt) {
  if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => fallbackCopy(txt));
  else fallbackCopy(txt);
}
function fallbackCopy(txt) {
  const ta = document.createElement('textarea');
  ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  ta.remove();
}

/* ---------- admin ---------- */
/* ---------- onboarding ---------- */
let obStep = 0, obLang = 'id', obMode = 'login', obMeetSel = 'def';
function showOnboard() {
  const o = $('#onboard');
  o.classList.remove('hide');
  obLang = App.lang || 'id';
  obStep = 0;
  obRender();
}

function obRender() {
  const o = $('#onboard');

  /* ---- 0. splash ---- */
  if (obStep === 0) {
    o.className = 'onboard splashwrap ob0';
    o.innerHTML = `<div class="splash">
      <div class="doodle d1">${cimo('senang', 54)}</div>
      <div class="doodle d2">${cimo('bingung', 46)}</div>
      <div class="doodle d3">${cimo('kecewa', 44)}</div>
      <div class="doodle d4">${cimo('sedih', 52)}</div>
      <div class="hero-cimo">${cimo('def', 238)}</div>
      <img class="cm-logo splash" src="cravemood-ob-logo.png" alt="CraveMood">
      <img class="cm-logo splash darklogo" src="cravemood-ob-logo-dark.png" alt="CraveMood">
      <div class="tagline">${t('splash_tag')}</div>
      <button class="startbtn" id="obStart">${t('on_go')} →</button>
      <div class="dots"><i class="on"></i><i></i><i></i><i></i></div>
    </div>`;
    $('#obStart').onclick = () => { SFX.init(); SFX.play('tap'); obStep = 1; obRender(); };
    return;
  }

  o.className = 'onboard ob'+obStep+(obStep===3?(obMode==='login'?' login':' reg'):'');

  /* ---- 1. how it works ---- */
  if (obStep === 1) {
    o.innerHTML = `<div class="box">
      <div class="cimo">${cimo('def', 150, true)}</div>
      <div class="sheetbox">
        <div class="how">
          <div style="text-align:center"><span class="bubble-say">${t('how_sub')}</span></div>
          <h2>${t('how_t')}</h2>
          <div class="howsteps">
            <div class="howstep s1"><span class="num">1</span><span class="ico">${cimo('senang', 44)}</span>
              <div><b>${t('how_1t')}</b><small>${t('how_1s')}</small></div></div>
            <div class="howstep s2"><span class="num">2</span><span class="ico">${cimo('bingung', 44)}</span>
              <div><b>${t('how_2t')}</b><small>${t('how_2s')}</small></div></div>
            <div class="howstep s3"><span class="num">3</span><span class="ico">${cimo('senang', 44)}</span>
              <div><b>${t('how_3t')}</b><small>${t('how_3s')}</small></div></div>
          </div>
          <button class="btn block" id="obHowNext" style="margin-top:16px">${t('how_next')}</button>
        </div>
      </div>
    </div>`;
    $('#obHowNext').onclick = () => { SFX.play('tap'); obStep = 2; obRender(); };
    return;
  }

  /* ---- 2. kenalan (name) ---- */
  if (obStep === 2) {
    o.innerHTML = `<div class="box">
      <div class="cimo">${cimo('def', 168, true)}</div>
      <div class="sheetbox">
        <h2 style="font-size:1.3rem;line-height:1.25">${t('kenalan_t')}</h2>
        <div class="field" style="margin-top:14px"><label>${t('reg_name')}</label>
          <input id="obName" maxlength="20" placeholder="${t('on_name_ph')}" value="${esc(App.tmpName || '')}"></div>
        <div class="field"><label>${t('on_lang')}</label>
          <div class="langs">${LANGS.map(l => `<button class="langopt ${l.k === obLang ? 'on' : ''}" data-obl="${l.k}" title="${esc(l.label)}" aria-label="${esc(l.label)}"><i>${l.short}</i></button>`).join('')}</div>
          <div class="langnow">${esc((LANGS.find(l => l.k === obLang) || LANGS[0]).label)}</div>
        </div>
        <div class="err" id="obErr"></div>
        <button class="btn block" id="obNext">${t('kenalan_btn')}</button>
        <p class="obnote">${t('kenalan_note')}</p>
      </div>
    </div>`;
    $$('#onboard [data-obl]').forEach(b => b.onclick = () => {
      obLang = b.dataset.obl; App.lang = obLang;
      Voice.set('lang', obLang); App.settings.voiceLang = obLang;
      SFX.play('tap');
      obRender();
    });
    $('#obNext').onclick = () => {
      const v = $('#obName').value.trim();
      if (!v) { $('#obErr').textContent = t('on_need_name'); SFX.play('error'); return; }
      App.tmpName = v; SFX.play('tap'); obStep = 3; obMode = 'register'; obRender();
    };
    return;
  }

  /* ---- 4. pengenalan maskot Cimo ---- */
  if (obStep === 4) {
    const CM = ['def','senang','sedih','marah','bingung'];
    o.innerHTML = `<div class="box">
      <div class="cimo" id="meetHero">${cimo(obMeetSel, 132, true)}</div>
      <div class="sheetbox">
        <h2 style="font-size:1.3rem;line-height:1.25">${t('meet_t')}</h2>
        <p class="sub">${t('meet_sub')}</p>
        <div class="meetgrid">
          ${CM.map(m => `<div class="meetitem ${m === obMeetSel ? 'on' : ''}" data-meet="${m}" role="button" tabindex="0" aria-label="${esc(t('meet_'+m))}">${cimo(m, 52)}<b>${t('meet_'+m)}</b></div>`).join('')}
        </div>
        <div class="meetdesc" id="meetDesc"><b>${esc(t('meet_'+obMeetSel))}</b> ${esc(t('meet_desc_'+obMeetSel))}</div>
        <button class="btn block" id="obMeetStart" style="margin-top:14px">${t('meet_btn')}</button>
      </div>
    </div>`;
    $$('#onboard [data-meet]').forEach(el => {
      const pick = () => {
        obMeetSel = el.dataset.meet;
        SFX.play('tap');
        $$('#onboard .meetitem').forEach(n => n.classList.toggle('on', n === el));
        const d = $('#meetDesc');
        if (d) d.innerHTML = `<b>${esc(t('meet_'+obMeetSel))}</b> ${esc(t('meet_desc_'+obMeetSel))}`;
        const hero = $('#meetHero');
        if (hero) hero.innerHTML = cimo(obMeetSel, 132, true);
      };
      el.onclick = pick;
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
    });
    $('#obMeetStart').onclick = () => { SFX.play('tap'); enterApp(); };
    return;
  }

  /* ---- 3. masuk / daftar ---- */
  const isLogin = obMode === 'login';
  o.innerHTML = `<div class="box">
    <div class="cimo">${cimo('def', 138, true)}</div>
    <div class="sheetbox">
      <div class="obtabs">
        <button data-obmode="login" class="${isLogin ? 'on' : ''}">${t('tab_masuk')}</button>
        <button data-obmode="register" class="${!isLogin ? 'on' : ''}">${t('tab_daftar')}</button>
      </div>
      <div class="obwelcome">${isLogin ? t('login_welcome') : t('reg_t')}</div>

      ${isLogin ? `
        ${GOOGLE_CLIENT_ID ? `<button class="obbtn" id="obGoogle"><span class="gicon">G</span>${t('login_google')}</button>
        <div class="obor">${t('login_or')}</div>` : ''}
        <div class="field"><label>${t('login_wa')}</label><input id="obContact" type="text" placeholder="+62 812 3456 7890"></div>
        <div class="field"><label>${t('on_pass')}</label><input id="obPass" type="password" placeholder="••••••••"></div>
        <div class="err" id="obErr"></div>
        <button class="obbtn primary" id="obSubmit">${t('tab_masuk')}</button>
        <div class="obor">${t('login_or')}</div>
        <button class="obbtn ghostline" id="obSkip">${t('login_guest')}</button>
        <p class="obnote">${t('login_terms')}</p>
      ` : `
        <div class="field"><label>${t('reg_name')}</label><input id="obName2" maxlength="20" value="${esc(App.tmpName || '')}" placeholder="${t('on_name_ph')}"></div>
        <div class="field"><label>${t('login_wa')}</label><input id="obContact" type="text" placeholder="+62 812 3456 7890"></div>
        <div class="field"><label>${t('on_pass')}</label><input id="obPass" type="password" placeholder="••••••••"></div>
        <label class="obterms"><input type="checkbox" id="obTerms"> <span>${t('reg_terms')}</span></label>
        <div class="err" id="obErr"></div>
        <button class="obbtn primary" id="obSubmit">${t('reg_btn')}</button>
        ${GOOGLE_CLIENT_ID ? `<div class="obor">${t('login_or')}</div>
        <button class="obbtn" id="obGoogle"><span class="gicon">G</span>${t('reg_google')}</button>` : ''}
        <button class="obbtn ghostline" id="obSkip" style="margin-top:9px">${t('on_guest')}</button>
      `}
    </div>
  </div>`;

  $$('#onboard [data-obmode]').forEach(b => b.onclick = () => {
    obMode = b.dataset.obmode; SFX.play('tap'); obRender();
  });
  const g = $('#obGoogle');
  if (g) g.onclick = googleSignIn;
  $('#obSkip').onclick = () => doRegister(true);
  $('#obSubmit').onclick = async () => {
    const nameEl = $('#obName2');
    const nm = nameEl ? nameEl.value.trim() : (App.tmpName || '');
    const c = $('#obContact').value.trim(), p = $('#obPass').value;
    if (nameEl && !nm) { $('#obErr').textContent = t('on_need_name'); SFX.play('error'); return; }
    if (!c || !p) { $('#obErr').textContent = t('on_need_cred'); SFX.play('error'); return; }
    const terms = $('#obTerms');
    if (terms && !terms.checked) { $('#obErr').textContent = t('reg_terms'); SFX.play('error'); return; }
    $('#obSubmit').disabled = true;
    let r;
    if (isLogin) {
      r = await DB.login({ contact: c, password: p });
      if (!r.ok) { $('#obErr').textContent = t('login_bad'); SFX.play('error'); $('#obSubmit').disabled = false; return; }
      SFX.play('success'); toast(t('login_ok'));
      reportToSheet('masuk', r.user);
    } else {
      App.tmpName = nm;
      r = await DB.register({ name: nm, contact: c, password: p, lang: obLang });
      if (!r.ok) { $('#obErr').textContent = r.error === 'exists' ? t('reg_exists') : t('reg_fail'); SFX.play('error'); $('#obSubmit').disabled = false; return; }
      SFX.play('success'); toast(t('reg_ok'));
      reportToSheet('daftar', r.user);
    }
    App.user = r.user; DB.setSetting('session', r.user.id);
    finishOnboard();
  };
}
async function doRegister(guest) {
  const r = await DB.register({ name: App.tmpName || t('guest'), contact: '', password: '', lang: obLang, guest: true });
  App.user = r.user; DB.setSetting('session', App.user.id);
  reportToSheet('kunjungan', App.user);
  finishOnboard();
}
/* ---------- Google Sign-In (Google Identity Services) ---------- */
function gisLoad() {
  return new Promise((res, rej) => {
    if (window.google && google.accounts && google.accounts.oauth2) return res();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.defer = true;
    s.onload = () => res();
    s.onerror = () => rej(new Error('gis'));
    document.head.appendChild(s);
  });
}

function googleSignIn() {
  SFX.play('tap');
  if (!GOOGLE_CLIENT_ID) { toast(t('google_soon')); return; }
  const err = $('#obErr');
  gisLoad().then(() => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile',
      prompt: 'select_account',
      callback: resp => {
        if (!resp || resp.error || !resp.access_token) {
          if (err) err.textContent = t('google_fail');
          return;
        }
        fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: 'Bearer ' + resp.access_token }
        }).then(r => r.json()).then(g => {
          if (!g || !g.email) throw new Error('no-email');
          return finishGoogle(g);
        }).catch(() => { if (err) err.textContent = t('google_fail'); });
      }
    });
    client.requestAccessToken();
  }).catch(() => { if (err) err.textContent = t('google_fail'); });
}

async function finishGoogle(g) {
  const err = $('#obErr');
  let r = await DB.loginGoogle(g.email);
  if (!r.ok) {
    r = await DB.register({
      name: g.name || String(g.email).split('@')[0],
      contact: '', password: '', lang: obLang, email: g.email, google: true
    });
    if (!r.ok) { if (err) err.textContent = r.error === 'exists' ? t('reg_exists') : t('reg_fail'); return; }
    reportToSheet('daftar', r.user);
  } else {
    reportToSheet('masuk', r.user);
  }
  App.user = r.user; DB.setSetting('session', r.user.id);
  SFX.play('success');
  finishOnboard();
}

function finishOnboard() {
  App.lang = App.user.lang || obLang;
  /* Cimo's voice always follows the UI language — there is no separate control */
  App.settings.voiceLang = App.lang;
  applyStaticI18n();
  Voice.set('lang', App.lang);
  ChatEngine.setLang(App.lang);
  ChatEngine.setName(App.user.name);
  savePrefs(); saveSettings();
  /* perkenalkan maskot sebelum masuk ke aplikasi */
  obMeetSel = 'def';
  obStep = 4;
  obRender();
}
function enterApp() {
  $('#onboard').classList.add('hide');
  boot2();
  if (App.settings.speak) setTimeout(() => {
    /* never talk over a line that already started (mood greeting / chat reply) */
    if (!Voice.speaking) Voice.speakFixed('intro', I18N[App.lang].on_sub, { lang: App.lang });
  }, 600);
}

/* ---------- pet ---------- */
function mountPet() {
  const p = $('#pet');
  p.innerHTML = cimo(App.mood, 66) + '<div class="bubble" id="petBubble"></div><div class="hintdot"></div>';
  if (App.pet) { p.style.left = App.pet.x + 'px'; p.style.top = App.pet.y + 'px'; p.style.right = 'auto'; p.style.bottom = 'auto'; }
  let drag = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
  p.addEventListener('pointerdown', e => {
    drag = true; moved = false;
    const r = p.getBoundingClientRect();
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    p.setPointerCapture(e.pointerId); p.classList.add('drag');
  });
  p.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    const nx = Math.max(6, Math.min(window.innerWidth - 76, ox + dx));
    const ny = Math.max(6, Math.min(window.innerHeight - 76, oy + dy));
    p.style.left = nx + 'px'; p.style.top = ny + 'px'; p.style.right = 'auto'; p.style.bottom = 'auto';
  });
  p.addEventListener('pointerup', e => {
    if (!drag) return;
    drag = false; p.classList.remove('drag');
    if (moved) {
      const r = p.getBoundingClientRect();
      App.pet = { x: Math.round(r.left), y: Math.round(r.top) };
      savePrefs();
    } else {
      go('chat'); SFX.play('pop');
    }
  });
  p.addEventListener('dblclick', () => {
    App.pet = null; p.style.left = ''; p.style.top = ''; p.style.right = ''; p.style.bottom = '';
    savePrefs(); toast(t('pet_reset'));
  });
  updatePetFace();
}
function updatePetFace() {
  const p = $('#pet');
  if (!p) return;
  p.innerHTML = cimo(App.mood, 66) + '<div class="bubble" id="petBubble"></div><div class="hintdot"></div>';
}
function petSay(txt) {
  const b = $('#petBubble'); if (!b) return;
  b.textContent = txt; b.classList.add('on');
  clearTimeout(petSay._t);
  petSay._t = setTimeout(() => b.classList.remove('on'), 2300);
}

/* ---------- install / download (PWA) ---------- */
const PLAT = (() => {
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  return { ios, android, standalone, mobile: ios || android };
})();
const PLAT_ICON = {
  android: '<path d="M6 10.6h12v6.4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M6.7 9.9a5.3 5.3 0 0 1 10.6 0z"/><path d="M8.4 6.3L7.1 4.4l1.5-.9 1.3 2zM15.6 6.3l1.3-1.9-1.5-.9-1.3 2z"/><circle cx="9.8" cy="7.4" r=".8" fill="#fff"/><circle cx="14.2" cy="7.4" r=".8" fill="#fff"/>',
  ios: '<path d="M16.4 12.9c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.1.8-.6 0-1.6-.8-2.7-.7-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.2 1 8.2.7 1 1.6 2.1 2.7 2 1.1 0 1.5-.7 2.8-.7s1.6.7 2.7.7c1.1 0 1.9-1 2.6-2 .8-1.2 1.2-2.3 1.2-2.4-.1 0-2.4-.9-2.4-3.1zM14.5 6.3c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.6 1.3-.6.6-1.1 1.7-.9 2.6 1 .1 2-.5 2.6-1.2z"/>',
  desktop: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><rect x="4.8" y="6.2" width="14.4" height="8.6" rx="1" fill="#fff"/><rect x="8" y="18" width="8" height="1.8" rx=".9"/>',
};
let installEvt = null;
const IL = () => INSTALL_I18N[App.lang] || INSTALL_I18N.id;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvt = e;
  if (PLAT.mobile) setTimeout(maybeShowBanner, 1600);
});
window.addEventListener('appinstalled', () => {
  installEvt = null;
  SFX.play('success');
  toast(t('install_done'));
  if (App.user) DB.logChat(App.user.id, 'system', 'app_installed').catch(() => {});
  if (currentView === 'profile') render();
});

function maybeShowBanner() {
  if (PLAT.standalone) return;
  if (sessionStorage.getItem('cm_install_bar') === '1') return;
  const b = $('#installbanner');
  if (!b) return;
  const L = IL();
  b.innerHTML = `
    <img src="icon-192.png" alt="CraveMood" style="width:44px;height:44px;border-radius:12px;flex:none;box-shadow:0 3px 10px rgba(122,42,85,.2)">
    <div style="flex:1;min-width:0"><b>${L.banner}</b><small>${L.banner_sub}</small></div>
    <div class="act">
      <button class="go" id="barInstall">${L.install}</button>
      <button class="no" id="barLater">${L.later}</button>
    </div>`;
  b.classList.add('on');
  $('#barLater').onclick = () => { b.classList.remove('on'); sessionStorage.setItem('cm_install_bar', '1'); };
  $('#barInstall').onclick = () => { b.classList.remove('on'); sessionStorage.setItem('cm_install_bar', '1'); openInstall(); };
}

function openInstall() {
  $('#installModal').classList.add('on');
  renderInstall();
}

/* install steps only — the full-link card was removed; sharing still uses the canonical URL */
function renderInstall() {
  const L = IL();
  const platform = PLAT.ios ? 'ios' : PLAT.android ? 'android' : 'desktop';
  const steps = platform === 'ios' ? L.stepsI : platform === 'android' ? L.stepsA : L.stepsD;
  const canPrompt = platform === 'android' && !!installEvt && !PLAT.standalone;
  const link = appLink();

  $('#installBody').innerHTML = `
    <div class="dlhero">
      <img src="icon-192.png" alt="CraveMood">
      <div class="dlinfo">
        <b>CraveMood</b>
        <small>${L.version} 2.0 · ${L.light}</small>
        <div class="dltags">
          <span class="tag mint">${L.free}</span>
          <span class="tag">${platform === 'ios' ? L.dl_ios : platform === 'android' ? L.dl_android : L.dl_desktop}</span>
        </div>
      </div>
      ${PLAT.standalone ? `<span class="tag gold">✓ ${L.installed}</span>` : ''}
    </div>

    ${PLAT.standalone
      ? `<div class="dlok">${cimo(App.mood, 54)}<span>${L.off}</span></div>`
      : canPrompt
        ? `<button class="btn block dlmain" id="pwaGo">${icon('down')} ${L.install}</button>`
        : platform !== 'desktop'
          ? `<button class="btn block dlmain" id="shareTop">${icon('share')} ${L.share}</button>`
          : ''}

    <div class="dlsteps">
      <b>${L.howto}</b>
      <ol class="isteps">
        ${steps.map(s => `<li class="istep"><em></em><span>${s}</span></li>`).join('')}
      </ol>
    </div>

    ${platform === 'desktop' ? `
    <div class="dlqr">
      <img id="qrImg" src="${assetUrl('qr-app.png')}" alt="QR code" width="128" height="128"
           onerror="this.parentNode.style.display='none'">
      <div><b>${L.qr_t}</b><small>${L.qr_s}</small></div>
    </div>` : ''}

  `;

  const go = $('#pwaGo');
  if (go) go.onclick = doPwaInstall;
  const st = $('#shareTop');
  if (st) st.onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'CraveMood', text: t('share_text'), url: link });
      else { copyText(link); toast(L.copied); }
    } catch (e) { copyText(link); toast(L.copied); }
  };
}

async function doPwaInstall() {
  if (!installEvt) return;
  const L = IL();
  const btn = $('#pwaGo');
  if (btn) { btn.disabled = true; btn.textContent = L.installing; }
  try {
    installEvt.prompt();
    const res = await installEvt.userChoice;
    installEvt = null;
    if (res && res.outcome === 'accepted') { SFX.play('success'); toast(t('install_done')); }
    else { SFX.play('tap'); toast(L.notnow); }
  } catch (e) { /* prompt already used */ }
  renderInstall();
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ---------- router ---------- */
const RENDER = { home: viewHome, spin: viewSpin, chat: viewChat, cart: viewCart, ordersent: viewOrderSent, recap: viewRecap, vip: viewVip, umkm: viewUmkm, profile: viewProfile };

function go(v) {
  if (!RENDER[v]) v = 'home';
  Voice.stop();          /* leaving a screen silences Cimo */
  currentView = v;
  location.hash = '#/' + v;
  render();
}
function render(opts) {
  const keepScroll = !!(opts && opts.keepScroll);
  const savedY = keepScroll ? window.scrollY : 0;
  const v = currentView;
  document.body.dataset.view = v;
  applyMoodBg();
  $('#view').innerHTML = RENDER[v]();
  $$('#navlist .navbtn, #tabbar button').forEach(b => b.classList.toggle('on', b.dataset.go === v));
  if (v === 'home') { renderRecs(); }
  if (v === 'spin') {
    if (App.lastSpin) renderSpinResult(App.lastSpin);
    else {
      $('#spinResult').innerHTML = `<p class="hint" style="margin-top:14px">${t('spin_hint1')} <b>${t('spin_go')}</b> ${t('spin_hint2')}</p>`;
      renderSpinHist();
    }
  }
  if (v === 'chat') {
    if (!App.messages.length) {
      ChatEngine.setName(App.user ? App.user.name : '');
      App.messages.push({ role: 'cimo', text: ChatEngine.greet(App.user ? App.user.name : ''), mood: App.mood });
    }
    renderMessages(); renderChips();
    const vt = $('#voiceToggle'); if (vt) vt.style.color = App.settings.speak ? 'var(--pk2)' : 'var(--mu)';
  }
  if (v === 'cart') { renderCart(); }
  if (v === 'ordersent') {
    const os = $('#osShare'); if (os) os.onclick = () => openShare();
  }
  if (v === 'recap') { renderRecap(); }
  if (v === 'vip') { /* vip rendered statically */ }
  if (v === 'umkm') { bindUmkm(); }
  const pet = $('#pet');
  if (pet) pet.classList.toggle('hide', v === 'chat');
  updateCartBar();
  if (keepScroll) {
    window.scrollTo({ top: savedY, behavior: 'auto' });
    requestAnimationFrame(() => window.scrollTo({ top: savedY, behavior: 'auto' }));
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function bindUmkm() {
  const cats = $('#umkmCats'); if (cats) {
    cats.querySelectorAll('.chip').forEach(b => b.onclick = () => {
      b.classList.toggle('on'); SFX.play('tap');
    });
  }
  const moods = $('#umkmMoods'); if (moods) {
    moods.querySelectorAll('.chip').forEach(b => b.onclick = () => {
      b.classList.toggle('on'); SFX.play('tap');
    });
  }
  const sub = $('#umkmSubmit'); if (sub) sub.onclick = submitUmkm;
}

/* ---------- global events ---------- */
function bindGlobal() {
  document.addEventListener('click', e => {
    SFX.init();
    /* kartu menu: buka pemilih platform, BUKAN link + openPlatform sekaligus */
    const ml = e.target.closest('[data-menu-link]');
    if (ml) { e.preventDefault(); openLinkChooser(ml.dataset.menuLink, ml.dataset.plink); return; }
    const g = e.target.closest('[data-go]');
    if (g) { SFX.play('tap'); go(g.dataset.go); return; }

    const ins = e.target.closest('[data-install]');
    if (ins) { SFX.play('tap'); openInstall(ins.dataset.install); return; }

    const add = e.target.closest('[data-add]');
    if (add) { addToCart(add.dataset.add); flyToCart(add); return; }
    const inc = e.target.closest('[data-inc]');
    if (inc) { addToCart(inc.dataset.inc, true); return; }
    const dec = e.target.closest('[data-dec]');
    if (dec) { decCart(dec.dataset.dec); return; }
    const mood = e.target.closest('[data-mood]');
    if (mood) {
      const firstPick = !App.moodPicked;
      App.mood = mood.dataset.mood;
      App.moodPicked = true;
      ChatEngine.setMood(App.mood);
      SFX.play('pop');
      savePrefs();
      if (firstPick) {
        /* reveal the whole recommendation block for the first time */
        render();
        updatePetFace();
      } else {
        applyMoodBg();
        const hc = $('#heroCimo');
        if (hc) { hc.innerHTML = cimo(App.mood, 40, false, App.costum); hc.classList.add('hop'); setTimeout(() => hc.classList.remove('hop'), 650); }
        const sc = $('#sayCimo');
        if (sc) { sc.innerHTML = cimo(App.mood, 208, false, App.costum); sc.classList.add('hop'); setTimeout(() => sc.classList.remove('hop'), 650); }
        $$('#moods .mpill').forEach(b => b.classList.toggle('on', b.dataset.mood === App.mood));
        renderRecs();
        updatePetFace();
      }
      if (App.user) DB.addMood(App.user.id, App.mood).catch(() => {});
      const mo = MOODS.find(m => m.k === App.mood);
      if (mo) {
        const top = recList()[0];
        const line = mSay(mo);
        const sayEl = $('#say');
        if (sayEl) {
          sayEl.textContent = line;
          sayEl.style.animation = 'none'; void sayEl.offsetWidth; sayEl.style.animation = '';
        }
        const tagEl = $('#moodTag'); if (tagEl) tagEl.textContent = mS(mo);
        /* on Beranda the speech bubble already says it — don't cover the CTA with the pet bubble */
        if (currentView !== 'home') petSay(line.length > 62 ? line.slice(0, 60) + '…' : line);
        if (App.settings.speak) {
          if (sayEl) sayEl.classList.add('talking');
          const pr = Voice.speakMood(mo.k, top ? top.id : '', line);
          if (pr && pr.then) pr.then(() => { const e2 = $('#say'); if (e2) e2.classList.remove('talking'); });
        }
      }
      return;
    }
    const cat = e.target.closest('[data-cat]');
    if (cat) { App.cat = cat.dataset.cat; SFX.play('tap'); $$('#cats .chip').forEach(b => b.classList.toggle('on', b.dataset.cat === App.cat)); renderRecs(); return; }
    const plat = e.target.closest('[data-plat]');
    if (plat) { openPlatform(plat.dataset.plat); return; }
    const shop = e.target.closest('[data-shop]');
    if (shop) { try { window.open(shop.dataset.shop, '_blank', 'noopener'); } catch (err) {} return; }
    const cos = e.target.closest('[data-costum]');
    if (cos) {
      if (!isVip()) { toast(t('vip_only')); SFX.play('error'); return; }
      App.costum = cos.dataset.costum || '';
      savePrefs(); SFX.play('pop'); render({ keepScroll: true }); toast(t('prof_saved'));
      return;
    }
    const clr = e.target.closest('[data-cimo-color]');
    if (clr) {
      if (!isVip()) { toast(t('vip_only')); SFX.play('error'); return; }
      App.cimoColor = clr.dataset.cimoColor || '';
      savePrefs(); SFX.play('pop'); render({ keepScroll: true }); toast(t('vip_saved'));
      return;
    }
    const acc = e.target.closest('[data-acc]');
    if (acc) {
      if (!isVip()) { toast(t('vip_only')); SFX.play('error'); return; }
      const id = acc.dataset.acc, list = (App.cimoAcc || []).slice();
      const at = list.indexOf(id);
      if (at > -1) list.splice(at, 1); else list.push(id);
      App.cimoAcc = list;
      savePrefs(); SFX.play('pop'); render({ keepScroll: true }); toast(t('vip_saved'));
      return;
    }
    if (e.target.closest('#cimoReset')) {
      if (!isVip()) { toast(t('vip_only')); SFX.play('error'); return; }
      App.cimoColor = ''; App.cimoAcc = []; App.costum = '';
      savePrefs(); SFX.play('pop'); render({ keepScroll: true }); toast(t('vip_saved'));
      return;
    }
    const lang = e.target.closest('[data-lang]');
    if (lang) { setLang(lang.dataset.lang); return; }
    const chip = e.target.closest('[data-chip]');
    if (chip) { sendChat(chip.dataset.chip); return; }
    const soc = e.target.closest('[data-soc]');
    if (soc) { return; }
  });

  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'streetSel') {
      App.street = e.target.value; savePrefs(); SFX.play('tap');
      renderRecs();
      const sf = $('#sidefoot'); if (sf) renderNav();
      toast(t('loc_prefix') + ' ' + curStreet().name);
    }
    if (id === 'soundSw') { App.settings.sound = e.target.checked; SFX.enabled = e.target.checked; saveSettings(); if (e.target.checked) SFX.play('add'); }
    if (id === 'speakSw') { App.settings.speak = e.target.checked; Voice.set('enabled', e.target.checked); saveSettings(); if (e.target.checked) Voice.preview(); }
    if (id === 'darkSw') { App.settings.theme = e.target.checked ? 'dark' : 'light'; saveSettings(); applyTheme(); }
    if (id === 'cimoColorCustom') {
      if (!isVip()) { toast(t('vip_only')); e.target.value = App.cimoColor || '#ff7aa8'; return; }
      App.cimoColor = /^#[0-9a-f]{6}$/i.test(e.target.value) ? e.target.value : '';
      savePrefs(); SFX.play('pop'); render({ keepScroll: true }); toast(t('vip_saved'));
    }
  });

  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'vol') { App.settings.vol = +e.target.value; $('#volV').textContent = Math.round(e.target.value * 100) + '%'; Voice.set('volume', App.settings.vol); saveSettings(); }
    if (id === 'chatInput') {
      const el = e.target;
      el.style.height = 'auto'; el.style.height = Math.min(110, el.scrollHeight) + 'px';
      $('#sendBtn').disabled = !el.value.trim();
    }
  });

  document.addEventListener('keydown', e => {
    if (e.target.id === 'chatInput' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const v = e.target.value.trim(); if (v) sendChat(v);
    }
    if (e.target.matches && e.target.matches('[data-plink-pick]') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault(); linkPickKey = e.target.dataset.plinkPick; SFX.play('tap'); renderLinkChooser(); return;
    }
    const goEl = e.target.closest ? e.target.closest('[data-go][role="button"]') : null;
    if (goEl && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault(); SFX.play('tap'); go(goEl.dataset.go); return;
    }
    if (e.key === 'Escape') { $$('.modal.on').forEach(m => m.classList.remove('on')); }
  });

  // delegated handlers for dynamically rendered blocks (target may be a child svg/path)
  document.addEventListener('click', e => {
    const hit = sel => e.target.closest(sel);
    /* pemilih platform: tombol di dalam row dicek lebih dulu */
    const cp = hit('[data-plink-copy]');
    if (cp) {
      const p = ORDER_PLATFORMS.find(x => x.k === cp.dataset.plinkCopy);
      if (p && linkPickMenu && linkPickMenu.ln[p.k]) { copyText(linkPickMenu.ln[p.k]); toast(t('link_copied')); }
      return;
    }
    const op = hit('[data-plink-open]');
    if (op) {
      const p = ORDER_PLATFORMS.find(x => x.k === op.dataset.plinkOpen);
      if (p && linkPickMenu && linkPickMenu.ln[p.k]) openOrderLink(linkPickMenu.ln[p.k], p.full, linkPickMenu.id);
      return;
    }
    const pk = hit('[data-plink-pick]');
    if (pk) { linkPickKey = pk.dataset.plinkPick; SFX.play('tap'); renderLinkChooser(); return; }
    if (hit('#shuffleBtn')) { openSpinPop(); return; }
    if (hit('#spinBtn')) { doSpin(); return; }
    if (hit('#spinAgain')) { doSpin(); return; }
    if (hit('#openShare')) { openShare(); return; }
    if (hit('#recapShare')) { openShare('recap'); return; }
    /* month-by-month browsing in the recap calendar */
    if (hit('#calPrev')) { App.recapOffset = Math.min(0, (App.recapOffset || 0) - 1); SFX.play('tap'); renderRecap(); return; }
    if (hit('#calNext')) { if ((App.recapOffset || 0) < 0) { App.recapOffset = Math.min(0, App.recapOffset + 1); SFX.play('tap'); renderRecap(); } return; }
    if (hit('#calBackNow')) { App.recapOffset = 0; SFX.play('tap'); renderRecap(); return; }
    if (hit('#testVoice')) { Voice.preview(); return; }
    if (hit('#startVip')) { openVipModal(); return; }
    if (hit('#logoutBtn')) { DB.setSetting('session', null); location.reload(); return; }
    if (hit('#chatReset')) {
      App.messages = []; ChatEngine.reset();
      const g = ChatEngine.greet(App.user ? App.user.name : '');
      App.messages.push({ role: 'cimo', text: g, mood: App.mood });
      renderMessages(); renderChips(); toast(t('chat_reset_done')); return;
    }
    if (hit('#voiceToggle')) {
      App.settings.speak = !App.settings.speak; saveSettings();
      toast(t(App.settings.speak ? 'voice_on' : 'voice_off'));
      hit('#voiceToggle').style.color = App.settings.speak ? 'var(--pk2)' : 'var(--mu)';
      if (App.settings.speak) Voice.preview();
      return;
    }
    if (hit('#sendBtn')) { const v = $('#chatInput').value.trim(); if (v) sendChat(v); return; }
    if (hit('#micBtn')) { startMic(); return; }
    if (e.target.closest('#vipModal .closebtn') || e.target.id === 'vipModal') { $('#vipModal').classList.remove('on'); return; }
    if (e.target.closest('#shareModal .closebtn') || e.target.id === 'shareModal') { $('#shareModal').classList.remove('on'); return; }
    if (e.target.closest('#installModal .closebtn') || e.target.id === 'installModal') { $('#installModal').classList.remove('on'); return; }
    if (e.target.closest('#spinModal .closebtn') || e.target.id === 'spinModal') { $('#spinModal').classList.remove('on'); SFX.stopTicks(); return; }
    if (e.target.closest('#linkModal .closebtn') || e.target.id === 'linkModal') { $('#linkModal').classList.remove('on'); return; }
  });

  window.addEventListener('hashchange', () => {
    const v = (location.hash || '#/home').replace('#/', '');
    if (RENDER[v] && v !== currentView) { currentView = v; render(); }
  });
  window.addEventListener('resize', () => {
    const p = $('#pet');
    if (p && p.style.left) {
      const r = p.getBoundingClientRect();
      const nx = Math.min(r.left, window.innerWidth - 76), ny = Math.min(r.top, window.innerHeight - 76);
      p.style.left = nx + 'px'; p.style.top = ny + 'px';
    }
  });
}

function flyToCart(btn) {
  const target = $('#cartbar');
  if (!target) return;
  const r = btn.getBoundingClientRect();
  const s = document.createElement('span');
  s.textContent = '🍡';
  s.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;font-size:22px;pointer-events:none;z-index:70;transition:all .7s cubic-bezier(.3,-0.2,.6,1)`;
  document.body.appendChild(s);
  const tr = target.getBoundingClientRect();
  requestAnimationFrame(() => {
    s.style.left = (tr.left + tr.width / 2) + 'px';
    s.style.top = (tr.top + 10) + 'px';
    s.style.transform = 'scale(.4) rotate(30deg)';
    s.style.opacity = '0';
  });
  setTimeout(() => s.remove(), 750);
}

/* ---------- mic ---------- */
let recog = null, micOn = false;
function startMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $('#micBtn');
  if (!SR) { toast(t('mic_unsupported')); return; }
  if (micOn && recog) { recog.stop(); return; }
  recog = new SR();
  recog.lang = { id: 'id-ID', en: 'en-US', zh: 'zh-CN', hi: 'hi-IN' }[App.settings.voiceLang || App.lang] || 'id-ID';
  recog.interimResults = false; recog.maxAlternatives = 1;
  recog.onstart = () => { micOn = true; btn.classList.add('on'); $('#chatStatus').textContent = t('chat_listening'); };
  recog.onend = () => { micOn = false; btn.classList.remove('on'); $('#chatStatus').textContent = t('chat_on'); };
  recog.onerror = () => { micOn = false; btn.classList.remove('on'); toast(t('mic_nothing')); };
  recog.onresult = ev => {
    const txt = ev.results[0][0].transcript;
    if (txt) sendChat(txt);
  };
  try { recog.start(); } catch (e) { toast(t('mic_start_fail')); }
}

/* ---------- language ---------- */
function setLang(l) {
  if (!I18N[l]) return;
  App.lang = l; App.settings.voiceLang = l;
  applyStaticI18n();
  Voice.set('lang', l); ChatEngine.setLang(l);
  savePrefs(); saveSettings();
  renderNav(); render();
  SFX.play('pop');
  toast(I18N[l].tagline);
  /* say it out loud, in the new language: the fastest way to hear that Cimo
     really switched, instead of wondering whether she did */
  if (App.settings.speak) { try { Voice.speakFixed('langok'); } catch (e) {} }
}

/* ---------- boot ---------- */
async function boot() {
  checkBuild();   /* refresh stale tabs immediately, before onboarding/session checks */
  await DB.init();
  loadPrefs(); loadCart(); applyTheme();
  SFX.enabled = App.settings.sound;

  const sid = DB.getSetting('session', null);
  if (sid) {
    try { App.user = await DB.me(sid); } catch (e) { App.user = null; }
  }
  if (App.user) {
    App.lang = App.user.lang || App.lang;
    App.settings.voiceLang = App.lang;   /* suara selalu ikut bahasa UI */
    applyStaticI18n();
    ChatEngine.setLang(App.lang); ChatEngine.setName(App.user.name);
    Voice.set('lang', App.lang);
    $('#onboard').classList.add('hide');
    boot2();
  } else {
    obLang = App.lang;
    showOnboard();
  }
}

/* ---------- a soft click on every tappable ---------- */
function initClickSound() {
  if (window.__clickInit) return;
  window.__clickInit = true;
  const SEL = 'button, [role="button"], .chip, .mpill, .langopt, .cosopt, .plat, .fadd, .iconbtn, .tabbar button, .step button, .card, .pickcard, a[data-plat], select';
  /* Do NOT silence Cimo on every tap — that choppy stop-start was the main
     reason the voice felt robotic. Only navigation explicitly stops it (go()),
     and a new spoken line replaces the old one inside Voice.speak(). */
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest(SEL);
    if (!el || el.disabled) return;
    if (el.hasAttribute('data-add') || el.hasAttribute('data-dec') || el.hasAttribute('data-inc')) return;
    SFX.init();
    SFX.play('tap');
  }, { passive: true, capture: true });
}

/* ---------- Cimo looks at your finger / cursor ---------- */
function initEyeTracking() {
  if (window.__eyeInit) return;
  window.__eyeInit = true;
  let raf = 0, px = 0, py = 0, has = false;
  const SEL = '.bigcimo .ceye, .avatar-lg .ceye, .pet .ceye, .splash .hero-cimo .ceye, .cosopt .ceye';

  function apply() {
    raf = 0;
    if (!has) return;
    const eyes = document.querySelectorAll(SEL);
    for (const g of eyes) {
      const svg = g.ownerSVGElement;
      if (!svg) continue;
      const r = svg.getBoundingClientRect();
      if (r.width < 20) continue;
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.42;
      const dx = px - cx, dy = py - cy;
      const d = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, d / Math.max(120, r.width * 0.9));
      const ox = (dx / d) * 5 * reach;
      const oy = (dy / d) * 4 * reach;
      g.setAttribute('transform', `translate(${ox.toFixed(2)} ${oy.toFixed(2)})`);
    }
  }
  function onMove(e) {
    const t = e.touches && e.touches[0] ? e.touches[0] : e;
    if (t.clientX == null) return;
    px = t.clientX; py = t.clientY; has = true;
    if (!raf) raf = requestAnimationFrame(apply);
  }
  window.addEventListener('mousemove', onMove, { passive: true });
  window.addEventListener('touchstart', onMove, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: true });
  window.addEventListener('scroll', () => { if (has && !raf) raf = requestAnimationFrame(apply); }, { passive: true });
}

/* ---------- self-update: an already-open app refreshes after a new deploy ---------- */
function checkBuild() {
  try {
    const m = document.querySelector('meta[name="build"]');
    if (!m || !m.content) return;
    fetch('build.json?t=' + Date.now(), { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (!j || !j.v || j.v === m.content) return;
        const u = new URL(location.href);
        if (u.searchParams.get('v') === j.v) return;   // already tried this build
        u.searchParams.set('v', j.v);
        location.replace(u.toString());
      })
      .catch(() => {});
  } catch (e) {}
}

function boot2() {
  checkBuild();
  applyStaticI18n();
  $('#app').classList.remove('hide');
  renderNav();
  mountPet();
  registerSW();
  initEyeTracking();
  initClickSound();
  Voice.set('name', (App.user && App.user.name) || '');
  /* sinkronisasi bibir maskot dengan audio Cimo */
  if (!window.__cmLipWatch) {
    window.__cmLipWatch = setInterval(() => {
      document.body.classList.toggle('voice-talking', !!Voice.speaking);
    }, 100);
  }
  /* guests never get VIP styling. Registered users wait for refreshVip()
     below before clearing, because their status is only known after the sheet
     answers — clearing here would wipe a real VIP's saved look on every load. */
  if ((!App.user || App.user.guest) && (App.costum || App.cimoColor || (App.cimoAcc || []).length)) {
    App.costum = ''; App.cimoColor = ''; App.cimoAcc = []; savePrefs();
  }
  /* system voices arrive asynchronously, refresh the picker once they do */
  if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
    let refreshed = false;
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      if (refreshed) return;
      refreshed = true;
      if (currentView === 'profile') render();
    });
  }
  const hash = (location.hash || '#/home').replace('#/', '');
  currentView = RENDER[hash] ? hash : 'home';
  render();
  /* VIP ditentukan sheet: cek tanpa menahan tampilan, render ulang kalau berubah
     (mis. owner baru menyetujui pembayaran di spreadsheet) */
  if (App.user && !App.user.guest) {
    refreshVip((changed, on) => {
      if (on === false && (App.costum || App.cimoColor || (App.cimoAcc || []).length)) {
        App.costum = ''; App.cimoColor = ''; App.cimoAcc = []; savePrefs();
      }
      if (changed) { try { render(); } catch (e) {} }
    });
  }
  updateCartBar();
  if (App.user) DB.touch(App.user.id).catch(() => {});
  /* no mood is logged on boot: the recap calendar must stay empty until the
     user actually taps a mood (see the mood pick handler) */
  if (PLAT.mobile && !PLAT.standalone) setTimeout(maybeShowBanner, 5200);
}

document.addEventListener('DOMContentLoaded', () => {
  bindGlobal();
  boot();
});
