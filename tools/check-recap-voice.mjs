/* Recap + language-voice regression:
   - new account starts with an empty calendar, first mood fills it
   - no Snack / Heavy Meal category chips on Home
   - recap share card renders 1080x1350 with working share targets
   - an empty recap refuses to produce a blank card
   - Cimo speaks the pack of the selected language (id/en/zh/hi)
   Usage: node tools/check-recap-voice.mjs http://127.0.0.1:8787/ */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH);
const BASE = process.argv[2] || 'http://127.0.0.1:8787/';

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? 'PASS ' : 'FAIL ') + m); };

const b = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 420, height: 900 } });
const errors = [];
p.on('pageerror', e => errors.push(e.message));
let audioReqs = [];   /* cumulative — clips already decoded never re-request */
p.on('request', r => {
  const u = r.url();
  if (/\/audio\/cimo\/.*\.mp3/.test(u)) audioReqs.push(u.replace(/^https?:\/\/[^/]+\//, ''));
});
await p.goto(BASE, { waitUntil: 'networkidle' });
await p.waitForTimeout(900);

/* ---------- register a brand-new user ---------- */
await p.evaluate(() => { App.tmpName = 'Budi'; return doRegister(true); });
await p.waitForTimeout(400);
await p.evaluate(() => enterApp());
await p.waitForTimeout(1400);

/* ---------- 3a. calendar empty right after registering ---------- */
await p.evaluate(() => go('recap'));
await p.waitForTimeout(700);
const fresh = await p.evaluate(() => ({
  logged: document.querySelectorAll('#cal .cd .mini').length,
  days: document.querySelectorAll('#cal .cd').length,
  s1: document.querySelector('#s1')?.textContent,
  s2: document.querySelector('#s2')?.textContent,
  emptyBox: !!document.querySelector('.calempty'),
  text: (document.querySelector('.calempty') || {}).innerText || '',
}));
ok(fresh.logged === 0, `new account: calendar has no mood faces (${fresh.logged} in ${fresh.days} cells)`);
ok(fresh.s1 === '0' && fresh.s2 === '0', `stats start at 0 (days ${fresh.s1}, streak ${fresh.s2})`);
ok(fresh.emptyBox, `empty state visible: "${fresh.text.replace(/\s+/g, ' ').trim().slice(0, 70)}"`);
await p.screenshot({ path: '/tmp/v4-empty.png' });

/* sharing an empty recap must not produce a blank card */
await p.click('#recapShare');
await p.waitForTimeout(900);
const guard = await p.evaluate(() => ({
  modalOpen: document.querySelector('#shareModal').classList.contains('on'),
  route: location.hash,
}));
ok(!guard.modalOpen, 'empty recap does not open the share sheet');
/* the user stays on the recap page: with month navigation they may simply want
   to look at another month rather than being thrown back to Home */
ok(guard.route === '#/recap', `empty recap keeps the user on the recap page (${guard.route})`);
await p.waitForTimeout(400);

/* ---------- pick the first mood ---------- */
await p.evaluate(() => go('home'));
await p.waitForTimeout(600);
const pill = await p.$('.mpill[data-mood="senang"]');
ok(!!pill, 'mood pills are present on home');
if (pill) await pill.click();
await p.waitForTimeout(1300);

/* ---------- 2. no Snack / Heavy Meal chips ---------- */
const chips = await p.evaluate(() => ({
  n: document.querySelectorAll('#cats .chip').length,
  all: [...document.querySelectorAll('.chip')].map(e => e.textContent.trim()),
  recs: document.querySelectorAll('#recs > *').length,
  badge: (document.querySelector('#recs .fc-badge') || {}).textContent || '',
}));
ok(chips.n === 0, `no category chip row (${chips.n} chips, all=[${chips.all.join(', ')}])`);
ok(!chips.all.some(t => /snack|heavy/i.test(t)), 'no "Snack" / "Heavy Meal" label left on home');
ok(chips.recs > 0, `recommendations render after picking (${chips.recs} cards, badge "${chips.badge}")`);

/* ---------- 3b. picked mood shows up ---------- */
await p.evaluate(() => go('recap'));
await p.waitForTimeout(700);
const after = await p.evaluate(() => ({
  logged: document.querySelectorAll('#cal .cd .mini').length,
  s1: document.querySelector('#s1')?.textContent,
  s2: document.querySelector('#s2')?.textContent,
  emptyBox: !!document.querySelector('.calempty'),
}));
ok(after.logged === 1, `after picking, exactly one day appears (${after.logged})`);
ok(after.s1 === '1', `days logged is 1 (got ${after.s1})`);
ok(!after.emptyBox, 'empty state disappears once a mood is logged');

/* ---------- 4. recap share card ---------- */
await p.click('#recapShare');
await p.waitForTimeout(4000);
const share = await p.evaluate(() => {
  const img = document.querySelector('#shareBody img.sharepreview');
  return {
    hasImg: !!img,
    w: img ? img.naturalWidth : 0,
    h: img ? img.naturalHeight : 0,
    btns: document.querySelectorAll('#shareBody .sharebtn').length,
    labels: [...document.querySelectorAll('#shareBody .sharelabels span')].map(e => e.textContent.trim()),
    head: (document.querySelector('#shareModal .mhead h3') || {}).textContent || '',
    tip: (document.querySelector('#shareBody .sharetip') || {}).textContent || '',
  };
});
ok(share.hasImg, 'recap share card image rendered');
ok(share.w === 1080 && share.h === 1350, `card is 1080x1350 (got ${share.w}x${share.h})`);
ok(share.btns >= 4, `share buttons present (${share.btns}: ${share.labels.join('/')})`);
ok(/Recap|回顾|रिकैप/i.test(share.head), `modal title is the recap title: "${share.head}"`);
await p.screenshot({ path: '/tmp/v4-share.png' });
const dataUrl = await p.evaluate(() => {
  const img = document.querySelector('#shareBody img.sharepreview');
  return img ? img.getAttribute('src') : '';
});
if (dataUrl.startsWith('data:image')) {
  const fs = await import('node:fs');
  fs.writeFileSync('/tmp/v4-card.jpg', Buffer.from(dataUrl.split(',')[1], 'base64'));
}
/* the caption must describe the recap, not the cart */
const cap = await p.evaluate(() => (typeof recapCaption === 'function' ? recapCaption() : ''));
ok(/mood|心情|मूड/i.test(cap), `recap caption: "${cap.slice(0, 100)}"`);

/* ---------- 1. voice follows the language ---------- */
const packs = {};
for (const lang of ['id', 'en', 'zh', 'hi']) {
  await p.evaluate(async l => {
    setLang(l);
    await Voice._packFor(l);
    Voice.enabled = true;
  }, lang);
  await p.waitForTimeout(400);

  const mark = audioReqs.length;
  const greet = await p.evaluate(async l => {
    const lines = await fetch('audio/cimo/' + (l === 'id' ? '' : l + '/') + 'lines.json').then(x => x.json());
    const man = await fetch('audio/cimo/' + (l === 'id' ? '' : l + '/') + 'manifest.json').then(x => x.json());
    const keys = Object.keys(man);
    return { miss: keys.filter(k => !Voice._lookup(k)).length, n: keys.length, greet: lines.fixed.greet,
      dishMiss: MENU.filter(m => !lines.dishes || !lines.dishes[m.id]).map(m => m.id),
      dishN: MENU.length };
  }, lang);
  await p.evaluate(l => Voice.speakFixed('greet', null, { lang: l }), lang);
  await p.waitForTimeout(900);
  const greetPlayed = audioReqs.slice(mark);

  const mark2 = audioReqs.length;
  /* take the dish from the live menu, not a hardcoded id: if a menu edit
     forgets to render a clip, this must fail instead of silently going quiet */
  const dish = await p.evaluate(() => (MENU.find(m => m.moods.includes('senang')) || MENU[0]).id);
  await p.evaluate(([l, id]) => Voice.speakMood('senang', id, null, { lang: l }), [lang, dish]);
  await p.waitForTimeout(1400);
  const moodPlayed = audioReqs.slice(mark2);

  const dir = lang === 'id' ? 'audio/cimo/' : `audio/cimo/${lang}/`;
  packs[lang] = { greetPlayed, moodPlayed };
  ok(greet.miss === 0, `${lang}: all ${greet.n} chat lines resolve to a clip`);
  ok(greet.dishMiss.length === 0,
    `${lang}: all ${greet.dishN} menu dishes have a spoken name${greet.dishMiss.length ? ' — missing ' + greet.dishMiss.join(',') : ''}`);
  /* the Indonesian greeting already played during boot, so its clip is in the
     decode cache and will not hit the network again — accept that */
  const greetOk = greetPlayed[0] === dir + greet.greet ||
    (lang === 'id' && audioReqs.indexOf(dir + greet.greet) > -1);
  ok(greetOk, `${lang}: greeting uses ${dir}${greet.greet}${greetPlayed.length ? '' : ' (cached from boot)'}`);
  /* Indonesian lead-in sudah diputar saat boot → masuk decode cache dan tidak
     meminta jaringan lagi, jadi hanya klip post yang terlihat di sini */
  const min = lang === 'id' ? 1 : 2;
  ok(moodPlayed.length >= min && moodPlayed.length <= 2,
    `${lang}: mood sentence plays ${moodPlayed.length} clip(s), no dish name (${moodPlayed.join(' + ') || 'none'})`);
  ok(moodPlayed.every(u => u.startsWith(dir)), `${lang}: every mood clip comes from ${dir}`);
  ok(moodPlayed.every(u => u.includes('/m_')), `${lang}: no dish-name clip is inserted into the mood sentence`);
}
const distinct = new Set(['id', 'en', 'zh', 'hi'].map(l => (packs[l].greetPlayed[0] || l)));
ok(distinct.size === 4, `each language plays its own pack (${[...distinct].join(' | ')})`);

ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);

await b.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
process.exit(fails.length ? 1 : 0);
