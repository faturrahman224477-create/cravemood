/* Language voice-pack check.
   Usage: node tools/check-voice-lang.mjs [url]

   Verifies that Cimo speaks the language the UI is in:
     · each language loads its own pack from audio/cimo/<lang>/
     · every manifest line resolves to a clip that really exists (HTTP 200)
     · a line containing the user's name still finds its name-free recording
     · Indonesian behaviour is unchanged (same pack, same keys)

   Read-only against the server: it never registers a user. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
for (const p of [process.env.PW_PATH, 'playwright'].filter(Boolean)) {
  try { ({ chromium } = require(p)); break; } catch (e) {}
}
if (!chromium) {
  console.error('playwright not found — set PW_PATH to its install dir');
  process.exit(2);
}

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const URL = process.argv[2] || 'http://127.0.0.1:8140/';
const LANGS = ['id', 'en', 'zh', 'hi'];

/* ---- same normalisation as packKey()/keyOf() in src/voice.js ------------- */
const packKey = t => String(t).toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function keyOf(text, name) {
  const k = packKey(text);
  if (!name) return k;
  const n = packKey(name);
  if (!n) return k;
  return k.replace(new RegExp('(^|\\s)' + escRe(n) + '(?=\\s|$)', 'g'), ' ').replace(/\s+/g, ' ').trim();
}
/* same as speakable() in tools/gen-voice-edge.py */
const SENT = '。.!?！？।॥', COMMA = ',，、;；:：';
function speakable(text) {
  let s = String(text);
  s = s.replace(new RegExp('^\\s*\\{name\\}\\s*[' + SENT + COMMA + ']*\\s*'), '');
  s = s.replace(new RegExp('\\s*[' + COMMA + ']\\s*\\{name\\}'), '');
  s = s.replace(new RegExp('\\{name\\}\\s*[' + COMMA + ']\\s*'), '');
  s = s.replace(new RegExp('\\s*\\{name\\}\\s*(?=[' + SENT + '])'), '');
  s = s.replace(/\{name\}/g, '');
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

const packDir = lang => (lang === 'id' ? '' : lang + '/');
const readJson = p => JSON.parse(readFileSync(p, 'utf8'));

/* bank templates per language, straight from the source of truth */
function bankBlock(lang) {
  const src = readFileSync(join(ROOT, 'src', 'chat.js'), 'utf8');
  const a = src.indexOf('const BANK = {');
  const starts = {};
  for (const L of LANGS) {
    const i = src.indexOf('\n  ' + L + ': {', a);
    if (i > -1) starts[L] = i;
  }
  const start = starts[lang];
  if (start === undefined) return '';
  const later = Object.values(starts).filter(v => v > start);
  const end = later.length ? Math.min(...later) : src.indexOf('\n};', start);
  return src.slice(start, end);
}
function bankTemplates(lang) {
  const out = [];
  for (const raw of bankBlock(lang).match(/'((?:[^'\\]|\\.)*)'/g) || []) {
    const s = raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.includes('{name}') && !s.includes('{topic}')) out.push(s);
  }
  return out;
}

const browser = await chromium.launch({ args: ['--mute-audio', '--no-proxy-server'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('response', r => { if (r.status() >= 400 && /audio\/cimo/.test(r.url())) errors.push('http ' + r.status() + ' ' + r.url()); });

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

let failures = 0;
const fail = (m) => { failures++; console.log('  FAIL ' + m); };

for (const lang of LANGS) {
  const dir = packDir(lang);
  const lines = readJson(join(ROOT, 'audio', 'cimo', dir, 'lines.json'));
  const manifest = readJson(join(ROOT, 'audio', 'cimo', dir, 'manifest.json'));

  /* switch the UI language exactly like the settings screen does */
  await page.evaluate(async (l) => {
    Voice.set('name', 'Budi');
    Voice.set('lang', l);
    await Voice._packFor(l);
  }, lang);
  await page.waitForTimeout(150);

  const state = await page.evaluate(() => ({ lang: Voice.lang, hasPack: Voice.hasPack }));
  if (state.lang !== lang) fail(`${lang}: Voice.lang is ${state.lang}`);
  if (!state.hasPack) fail(`${lang}: pack did not load (hasPack false)`);

  /* 1. every manifest line resolves to its own clip */
  const keys = Object.keys(manifest);
  const resolved = await page.evaluate(ks => ks.map(k => Voice._lookup(k)), keys);
  let badLookup = 0;
  resolved.forEach((got, i) => { if (got !== manifest[keys[i]]) { if (badLookup++ < 2) fail(`${lang}: lookup "${keys[i].slice(0, 40)}" -> ${got} (want ${manifest[keys[i]]})`); } });
  if (badLookup) fail(`${lang}: ${badLookup}/${keys.length} manifest lines did not resolve`);

  /* 2. the clips really exist on the server */
  const urls = [
    ...Object.values(manifest),
    ...Object.values(lines.fixed),
    ...Object.values(lines.dishes),
    ...Object.values(lines.moods).flatMap(s => Object.values(s)),
  ].map(f => 'audio/cimo/' + dir + f);
  const statuses = await page.evaluate(async (list) => {
    const out = new Array(list.length).fill(-1);
    let i = 0;
    const worker = async () => {
      while (i < list.length) {
        const at = i++;
        try { const r = await fetch(list[at]); out[at] = r.ok ? 0 : r.status; } catch (e) { out[at] = -1; }
      }
    };
    await Promise.all(Array.from({ length: 10 }, worker));
    return out;
  }, urls);
  const dead = urls.filter((u, i) => statuses[i] !== 0);
  if (dead.length) fail(`${lang}: ${dead.length} clips unreachable, e.g. ${dead[0]}`);

  /* 3. a personalised line still finds its name-free recording */
  let named = 0, namedBad = 0;
  for (const tpl of bankTemplates(lang)) {
    const personal = tpl.replace(/\{name\}/g, 'Budi');
    const want = manifest[keyOf(speakable(tpl), '')];
    if (!want) continue;                       /* this line was never rendered */
    named++;
    const got = await page.evaluate(t => Voice._lookup(t), personal);
    if (got !== want) { if (namedBad++ < 2) fail(`${lang}: "${personal.slice(0, 44)}" -> ${got} (want ${want})`); }
  }
  if (namedBad) fail(`${lang}: ${namedBad}/${named} named lines did not resolve`);
  if (!named) fail(`${lang}: no {name} lines exercised`);

  /* 3b. end to end: speaking a line must fetch the clip from THIS folder */
  const sample = keys[0];
  const fetched = await page.evaluate(async (text) => {
    const seen = [];
    const orig = window.fetch;
    window.fetch = function (u) { try { seen.push(String(u)); } catch (e) {} return orig.apply(this, arguments); };
    try { Voice.speak(text, { lang: Voice.lang }); } catch (e) {}
    await new Promise(r => setTimeout(r, 900));
    window.fetch = orig;
    return seen.filter(u => /audio\/cimo/.test(u));
  }, sample);
  const want = 'audio/cimo/' + dir + manifest[sample];
  if (!fetched.some(u => u.indexOf(want) > -1)) {
    fail(`${lang}: speak() fetched ${JSON.stringify(fetched)} — want ${want}`);
  }

  /* 4. dish names are rendered by the pack's own voice: one sentence must not
     change timbre halfway through, so the files live inside the pack */
  const dishPaths = Object.values(lines.dishes);
  if (!dishPaths.length) fail(`${lang}: no dish clips linked`);
  if (dishPaths.some(p => p.indexOf('/') > -1)) fail(`${lang}: dish clips must be bare filenames inside the pack`);
  if (lang !== 'id') {
    const voices = new Set([lines.voice, lines.dishVoice && lines.dishVoice.voice].filter(Boolean));
    if (voices.size > 1) fail(`${lang}: dish voice differs from the sentence voice (${[...voices].join(' / ')})`);
  }

  /* 4b. switching language says one line in the new language */
  const langok = await page.evaluate(async () => {
    const seen = [];
    const orig = window.fetch;
    window.fetch = function (u) { try { seen.push(String(u)); } catch (e) {} return orig.apply(this, arguments); };
    try { Voice.speakFixed('langok'); } catch (e) {}
    await new Promise(r => setTimeout(r, 700));
    window.fetch = orig;
    return seen.filter(u => /audio\/cimo/.test(u));
  });
  const wantOk = 'audio/cimo/' + dir + (lines.fixed.langok || 'f_langok.mp3');
  if (!lines.fixed.langok) fail(`${lang}: lines.json has no langok line`);
  if (!langok.some(u => u.indexOf(wantOk) > -1)) fail(`${lang}: langok played ${JSON.stringify(langok)} — want ${wantOk}`);

  console.log(`${lang.padEnd(2)}  lines.json=${lines.voice}  chat=${keys.length}  fixed=${Object.keys(lines.fixed).length}  named=${named}  ok=${keys.length - badLookup}/${keys.length}`);
}

/* 5. Indonesian behaviour must be untouched: same pack, same keys */
await page.evaluate(async () => { Voice.set('lang', 'id'); await Voice._packFor('id'); });
const idManifest = readJson(join(ROOT, 'audio', 'cimo', 'manifest.json'));
const idMiss = await page.evaluate(ks => ks.filter(k => !Voice._lookup(k)).length, Object.keys(idManifest));
if (idMiss) fail(`id: ${idMiss} original lines no longer resolve`);

/* 6. the real settings path — setLang() — must swap the pack too */
for (const lang of ['en', 'zh', 'hi', 'id']) {
  const got = await page.evaluate(async (l) => {
    setLang(l);
    await new Promise(r => setTimeout(r, 450));
    return { app: App.lang, voice: Voice.lang, pack: Voice.hasPack };
  }, lang);
  if (got.app !== lang || got.voice !== lang) fail(`setLang(${lang}) -> app=${got.app} voice=${got.voice}`);
  if (!got.pack) fail(`setLang(${lang}) -> pack did not load`);
}

if (errors.length) { failures++; console.log('  FAIL page errors: ' + errors.slice(0, 4).join(' | ')); }
console.log(failures ? `\n${failures} problem(s)` : '\nall language packs OK');
await browser.close();
process.exit(failures ? 1 : 0);
