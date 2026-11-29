/* Month navigation in the recap calendar + two shareable cards. */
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

/* seed moods across three months so navigation has something to show */
await p.evaluate(() => {
  const now = new Date();
  /* use the app's own local-date helper — toISOString() would shift the day
     back one in UTC+7 and push the 1st of this month into last month */
  const put = (back, day, mood) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, day);
    DB.addMood(App.user.id, mood, iso(d.getFullYear(), d.getMonth(), d.getDate()));
  };
  /* this month: three days */
  [1, 2, 3].forEach(d => put(0, d, 'senang'));
  /* last month: four days */
  [4, 5, 6, 7].forEach(d => put(1, d, 'sedih'));
  /* two months back: two days */
  [10, 11].forEach(d => put(2, d, 'marah'));
});

await p.evaluate(() => { App.recapOffset = 0; go('recap'); });
await p.waitForTimeout(700);

const titleNow = await p.evaluate(() => document.querySelector('#calTitle').textContent);
ok(/\d{4}/.test(titleNow), `calendar title shows a month + year: "${titleNow}"`);

/* ---- navigation controls exist and behave ---- */
const nav = await p.evaluate(() => ({
  prev: !!document.querySelector('#calPrev'),
  next: !!document.querySelector('#calNext'),
  nextDisabled: document.querySelector('#calNext').disabled,
}));
ok(nav.prev && nav.next, 'prev / next month buttons rendered');
ok(nav.nextDisabled, 'next is disabled on the current month (no future browsing)');

const s1Now = await p.evaluate(() => Number(document.querySelector('#s1').textContent));

await p.click('#calPrev');
await p.waitForTimeout(500);
const prev1 = await p.evaluate(() => ({
  title: document.querySelector('#calTitle').textContent,
  s1: Number(document.querySelector('#s1').textContent),
  faces: document.querySelectorAll('#cal .cd .mini').length,
  nextDisabled: document.querySelector('#calNext').disabled,
  offset: App.recapOffset,
}));
ok(prev1.title !== titleNow, `prev goes to an earlier month: "${prev1.title}"`);
ok(prev1.offset === -1, `offset moved back one month (${prev1.offset})`);
ok(prev1.faces === 4, `previous month shows its own 4 logged days (got ${prev1.faces})`);
ok(prev1.s1 === 4, `days-logged stat follows the month (${prev1.s1})`);
ok(!prev1.nextDisabled, 'next re-enables once you are in the past');

await p.click('#calPrev');
await p.waitForTimeout(500);
const prev2 = await p.evaluate(() => ({
  title: document.querySelector('#calTitle').textContent,
  faces: document.querySelectorAll('#cal .cd .mini').length,
}));
ok(prev2.faces === 2, `two months back shows 2 logged days (got ${prev2.faces})`);
await p.screenshot({ path: '/tmp/m-past.png' });

/* a month with no data shows the past-month empty state */
await p.click('#calPrev');
await p.waitForTimeout(500);
const blank = await p.evaluate(() => ({
  faces: document.querySelectorAll('#cal .cd .mini').length,
  empty: !!document.querySelector('.calempty'),
  text: (document.querySelector('.calempty') || {}).innerText || '',
  backBtn: !!document.querySelector('#calBackNow'),
}));
ok(blank.faces === 0, 'a month without data renders an empty grid');
ok(blank.empty && blank.backBtn, `past-month empty state offers a way back: "${blank.text.replace(/\s+/g, ' ').slice(0, 60)}"`);

await p.click('#calBackNow');
await p.waitForTimeout(500);
const backNow = await p.evaluate(() => ({ offset: App.recapOffset, title: document.querySelector('#calTitle').textContent }));
ok(backNow.offset === 0 && backNow.title === titleNow, 'the empty-state button jumps back to this month');

/* ---- two shareable cards ---- */
await p.click('#recapShare');
await p.waitForTimeout(4000);
const tabs = await p.evaluate(() => ({
  n: document.querySelectorAll('.sharetabs .stab').length,
  labels: [...document.querySelectorAll('.sharetabs .stab')].map(e => e.textContent.trim()),
  on: (document.querySelector('.stab.on') || {}).textContent?.trim(),
  w: (document.querySelector('#shareBody img.sharepreview') || {}).naturalWidth,
  h: (document.querySelector('#shareBody img.sharepreview') || {}).naturalHeight,
  head: (document.querySelector('#shareBody .sharehero h3') || {}).textContent,
}));
ok(tabs.n === 2, `share sheet offers two cards (${tabs.n}: ${tabs.labels.join(' / ')})`);
ok(/Kalender|Calendar|日历|कैलेंडर/i.test(tabs.on || ''), `calendar tab is active by default: "${tabs.on}"`);
ok(tabs.w === 1080 && tabs.h === 1350, `calendar card is 1080x1350 (${tabs.w}x${tabs.h})`);
await p.screenshot({ path: '/tmp/m-share-cal.png' });

/* switch to the mood card */
await p.evaluate(() => {
  const b = [...document.querySelectorAll('.stab')].find(x => x.dataset.smode === 'mood');
  b.click();
});
await p.waitForTimeout(4000);
const moodTab = await p.evaluate(() => ({
  on: (document.querySelector('.stab.on') || {}).textContent?.trim(),
  w: (document.querySelector('#shareBody img.sharepreview') || {}).naturalWidth,
  h: (document.querySelector('#shareBody img.sharepreview') || {}).naturalHeight,
  head: (document.querySelector('#shareBody .sharehero h3') || {}).textContent,
  btns: document.querySelectorAll('#shareBody .sharebtn').length,
}));
ok(/Emosi|mood|心情|मूड/i.test(moodTab.on || ''), `mood tab activates on switch: "${moodTab.on}"`);
ok(moodTab.w > 0 && moodTab.h > 0, `mood card renders (${moodTab.w}x${moodTab.h})`);
ok(moodTab.w !== tabs.w, 'the two cards are different images');
ok(moodTab.btns === 4, `share targets still bound after switching (${moodTab.btns})`);
await p.screenshot({ path: '/tmp/m-share-mood.png' });

/* sharing a past month produces that month's card */
await p.evaluate(() => { document.querySelector('#shareModal').classList.remove('on'); App.recapOffset = -1; go('recap'); });
await p.waitForTimeout(600);
await p.click('#recapShare');
await p.waitForTimeout(4000);
const past = await p.evaluate(() => ({
  cap: recapCaption(),
  title: document.querySelector('#calTitle').textContent,
  w: (document.querySelector('#shareBody img.sharepreview') || {}).naturalWidth,
}));
ok(past.w === 1080, 'past-month calendar card renders');
ok(past.cap.includes(past.title.split(' ')[0]), `caption names the month being shared ("${past.title}")`);

ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);

await b.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
process.exit(fails.length ? 1 : 0);
