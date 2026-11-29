import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH);

const URL = process.argv[2];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 400, height: 900 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
p.on('response', r => { if (r.status() >= 400) errs.push('http ' + r.status() + ' ' + r.url().slice(0, 110)); });

await p.goto(URL, { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);

const state = await p.evaluate(() => ({
  onboardHidden: document.querySelector('#onboard')?.classList.contains('hide'),
  appVisible: !document.querySelector('#app')?.classList.contains('hide'),
  hasRefreshVip: typeof refreshVip === 'function',
  sheetVer: typeof _sheetVer === 'undefined' ? 'n/a' : _sheetVer,
}));
console.log('state', JSON.stringify(state));

/* daftar sebagai tamu supaya boot2 jalan penuh */
await p.evaluate(() => { try { App.tmpName = 'Uji VIP'; } catch (e) {} });
await p.evaluate(() => { App.tmpName = 'Uji VIP'; return doRegister(true); });
await p.waitForTimeout(600);
await p.evaluate(() => enterApp());
await p.waitForTimeout(3500);

const after = await p.evaluate(() => ({
  appVisible: !document.querySelector('#app')?.classList.contains('hide'),
  sheetVer: typeof _sheetVer === 'undefined' ? 'n/a' : _sheetVer,
  user: App.user ? { id: App.user.id, guest: App.user.guest, vip: !!App.user.vip } : null,
  view: typeof currentView === 'string' ? currentView : '?',
}));
console.log('afterGuest', JSON.stringify(after));
const vip = await p.evaluate(async () => {
  const seen = [];
  const orig = window.sheetCall;
  const stub = (ver, payload) => (params, cb) => {
    seen.push(params.action || 'hello');
    if (!params.action) return cb({ status: 'ok', ver });
    cb(payload);
  };
  window.sheetCall = stub(1, null); _sheetVer = 0;
  await new Promise(r => refreshVip(() => r()));
  const oldServer = { calls: seen.slice(), vip: !!App.user.vip };
  seen.length = 0;
  window.sheetCall = stub(2, { status: 'success', vip: true, paket: '3 Bulan', sampai: '2027-02-20', menunggu: false });
  _sheetVer = 0;
  let changed = null;
  await new Promise(r => refreshVip(c => { changed = c; r(); }));
  const newServer = { calls: seen.slice(), changed, vip: !!App.user.vip, expiry: App.user.vip_expiry, isVip: isVip() };
  window.sheetCall = orig; _sheetVer = 0;
  return { oldServer, newServer };
});
console.log('vipTest', JSON.stringify(vip));
console.log('errors', errs.length ? JSON.stringify(errs.slice(0, 6), null, 1) : 'none');
await b.close();
