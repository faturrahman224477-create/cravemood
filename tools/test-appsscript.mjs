import fs from 'node:fs';

/* ---------- mock Google Sheets API (cukup untuk menjalankan script) ---------- */
const A1 = s => {
  const m = String(s).replace(/\$/g, '').match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  if (!m) throw new Error('bad A1 ' + s);
  const col = l => { let n = 0; for (const ch of l) n = n * 26 + (ch.charCodeAt(0) - 64); return n; };
  return { r1: +m[2], c1: col(m[1]), r2: m[4] ? +m[4] : +m[2], c2: m[3] ? col(m[3]) : col(m[1]) };
};

class Range {
  constructor(sheet, r, c, nr, nc) {
    this.s = sheet; this.r = r; this.c = c; this.nr = nr; this.nc = nc;
  }
  getSheet() { return this.s; }
  getRow() { return this.r; }
  getColumn() { return this.c; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
  _cell(r, c) {
    while (this.s.cells.length < r) this.s.cells.push([]);
    const row = this.s.cells[r - 1];
    return row;
  }
  setValue(v) { const row = this._cell(this.r); row[this.c - 1] = v; return this; }
  setValues(vals) {
    if (vals.length !== this.nr) throw new Error(`setValues rows ${vals.length} != ${this.nr} @${this.r},${this.c}`);
    vals.forEach((row, i) => {
      if (row.length !== this.nc) throw new Error(`setValues cols ${row.length} != ${this.nc} @row ${this.r + i}`);
      const R = this._cell(this.r + i);
      row.forEach((v, j) => { R[this.c - 1 + j] = v; });
    });
    return this;
  }
  getValue() { const row = this.s.cells[this.r - 1] || []; return row[this.c - 1] ?? ''; }
  getDisplayValue() { return String(this.getValue() ?? ''); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.s.cells[this.r - 1 + i] || [];
      const line = [];
      for (let j = 0; j < this.nc; j++) line.push(row[this.c - 1 + j] ?? '');
      out.push(line);
    }
    return out;
  }
  setFormula(f) { return this.setValue(f); }
  setNumberFormat() { return this; }
  setFontWeight() { return this; }
  setFontColor() { return this; }
  setFontSize() { return this; }
  setBackground() { return this; }
  setVerticalAlignment() { return this; }
  setHorizontalAlignment() { return this; }
  setWrap() { return this; }
  setBorder() { this.s.borders.push([this.r, this.nr]); return this; }
  merge() { this.s.merged.push(`${this.r}:${this.c}`); return this; }
  breakApart() { return this; }
  setDataValidation(dv) { this.s.dv.push({ r: this.r, c: this.c, nr: this.nr, dv }); return this; }
}

class Sheet {
  constructor(name, id) {
    this.name = name; this.id = id; this.cells = []; this.dv = []; this.cf = [];
    this.merged = []; this.borders = []; this.frozenRows = 0; this.frozenCols = 0; this.widths = {};
  }
  getName() { return this.name; }
  getSheetId() { return this.id; }
  getLastRow() {
    let last = 0;
    this.cells.forEach((row, i) => { if ((row || []).some(v => v !== '' && v != null)) last = i + 1; });
    return last;
  }
  getLastColumn() {
    let m = 0;
    this.cells.forEach(row => (row || []).forEach((v, c) => { if (v !== '' && v != null) m = Math.max(m, c + 1); }));
    return m;
  }
  getMaxRows() { return Math.max(this.cells.length, 1000); }
  getMaxColumns() { return 30; }
  getRange(a, b, c, d) {
    if (typeof a === 'string') { const p = A1(a); return new Range(this, p.r1, p.c1, p.r2 - p.r1 + 1, p.c2 - p.c1 + 1); }
    return new Range(this, a, b, c ?? 1, d ?? 1);
  }
  appendRow(row) {
    const r = this.getLastRow() + 1;
    while (this.cells.length < r) this.cells.push([]);
    this.cells[r - 1] = row.slice();
  }
  clear() { this.cells = []; this.merged = []; }
  clearConditionalFormatRules() { this.cf = []; }
  setConditionalFormatRules(rules) { this.cf = rules; }
  setFrozenRows(n) { this.frozenRows = n; }
  setFrozenColumns(n) { this.frozenCols = n; }
  setColumnWidth(c, w) { this.widths[c] = w; }
  setRowHeight() {}
}

class SS {
  constructor() { this.sheets = []; this.id = 1; this.active = null; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  insertSheet(n) { const s = new Sheet(n, this.id++); this.sheets.push(s); if (!this.active) this.active = s; return s; }
  getActiveSheet() { return this.active || this.sheets[0]; }
  setActiveSheet(s) { this.active = s; }
  toast() {}
}

const ss = new SS();
const data = ss.insertSheet('Data_Pengunjung');
data.getRange(1, 1, 1, 29).setValues([[
  'session_id', 'user_id', 'nama_lengkap', 'nomor_wa', 'email_gmail', 'tanggal',
  'waktu_akses', 'sumber_trafik', 'perangkat', 'bahasa_pilihan', 'mode_interaksi',
  'kategori_mood', 'filter_preferensi', 'jumlah_interaksi', 'durasi_sesi_detik',
  'menu_direkomendasikan', 'merchant_tujuan', 'klik_order', 'platform_tujuan',
  'status_langganan', 'paket_langganan', 'tgl_mulai_langganan', 'tgl_berakhir_langganan',
  'metode_pembayaran', 'status_perpanjangan', 'pendapatan_langganan_rp',
  'estimasi_komisi_afiliasi_rp', 'biaya_api_sesi_rp', 'titik_putus_terakhir'
]]);

/* data contoh: 1 baris premium lama, 2 free, 1 paket 3 bulan */
const rows = [
  ['SES-1', 'USR-1', 'Andi', '628111', '', '2026-11-25', '09:14 WITA', 'Instagram', 'Mobile', 'id', 'chat', 'senang', 'pedas', 14, 326, 'Coto Makassar', 'Coto HN', 'Ya', 'ShopeeFood', 'Nonaktif', 'Premium', new Date(2026, 10, 1), new Date(2026, 11, 1), 'GoPay', 'Otomatis', 59000, 2950, 480, '-'],
  ['SES-2', 'USR-2', 'Nurul', '628122', '', '2026-11-25', '11:42 WITA', 'TikTok', 'Mobile', 'id', 'chat', 'bingung', 'murah', 9, 214, 'Pisang Epe', 'Pisang HN', 'Tidak', '-', 'Aktif', 'Free', '', '', '-', '-', 0, 0, 320, '-'],
  ['SES-3', 'USR-3', 'Rizky', '628133', '', '2026-11-26', '13:05 WITA', 'Google', 'Desktop', 'en', 'rekomendasi', 'lapar', 'manis', 21, 512, 'Konro Bakar', 'Konro HN', 'Ya', 'GrabFood', 'Aktif', '3 Bulan', new Date(2026, 10, 20), new Date(2027, 1, 20), 'QRIS', 'Manual', 49000, 2950, 520, '-'],
];
rows.forEach(r => data.appendRow(r));
// satu baris kosong di tengah (seperti sheet asli: baris uji yang dihapus)
data.getRange(7, 1, 1, 29).setValues([['SES-4', 'USR-4', 'Piddal', '628144', '', '2026-11-29', '01:07 WITA', 'Direct', 'Mobile', 'id', 'chat', 'senang', '', 0, 0, '', '', 'Tidak', '-', 'Aktif', 'Free', '', '', '-', '-', 0, 0, 0, '-']]);

const SpreadsheetApp = {
  getActiveSpreadsheet: () => ss,
  newDataValidation: () => {
    const o = {
      requireValueInList: () => o, requireValueInRange: () => o,
      setAllowInvalid: () => o, setHelpText: () => o,
      build: () => ({ built: true })
    };
    return o;
  },
  newConditionalFormatRule: () => {
    const o = {
      whenTextEqualTo: () => o, whenFormulaSatisfied: () => o,
      setBackground: () => o, setFontColor: () => o, setRanges: () => o,
      build: () => ({ built: true })
    };
    return o;
  },
  BorderStyle: { SOLID: 1 },
  getUi: () => { throw new Error('no ui in mock'); }
};
const Utilities = { formatDate: (d, tz, f) => {
  const p = n => String(n).padStart(2, '0');
  if (f === 'yyyy-MM-dd') return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (f === 'HH:mm') return `${p(d.getHours())}:${p(d.getMinutes())}`;
  return d.toISOString();
} };

/* ---------- load script ---------- */
const src = fs.readFileSync('AppsScript_CraveMood.gs', 'utf8');
const api = new Function('SpreadsheetApp', 'Utilities', 'console',
  src + '\nreturn { setupSpreadsheet, upgradeSpreadsheet, onEdit, auditSheet, refreshStatus, migrasiPaketLama, cols_, addMonthsClamped_, letter_, paketCfg_, applyPaket_, migratePremium_, cekVip_, handle_, writeRow_, PAKET };'
)(SpreadsheetApp, Utilities, console);

/* ---------- run ---------- */
console.log('=== upgradeSpreadsheet() ===');
console.log(api.upgradeSpreadsheet());

const d = ss.getSheetByName('Data_Pengunjung');
const c = api.cols_(d);
console.log('\ncolumns ->', JSON.stringify(c));

console.log('\n=== dropdowns ===');
d.dv.forEach(x => console.log(' col', x.c, 'rows', x.nr));

console.log('\n=== conditional formats:', d.cf.length, 'rules ===');
console.log('=== border blocks (row, jumlah baris) ===');
console.log(' ', JSON.stringify(d.borders));

console.log('\n=== sisa_hari formula (AD2) ===');
console.log(String(d.getRange(2, c.sisa).getValue()).slice(0, 120) + '…');

const dash = ss.getSheetByName('Dashboard_Ringkasan');
console.log('\n=== dashboard ===');
for (let r = 1; r <= dash.getLastRow(); r++) {
  const line = dash.getRange(r, 1, 1, 3).getValues()[0]
    .map(v => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)));
  if (line.some(Boolean)) console.log(String(r).padStart(2), '|', line.join(' | ').slice(0, 150));
}

console.log('\n=== onEdit: ganti paket baris 2 -> "12 Bulan" ===');
const before = d.getRange(2, c.paket).getValue();
d.getRange(2, c.paket).setValue('12 Bulan');
api.onEdit({ source: ss, range: d.getRange(2, c.paket) });
const fmt = v => (v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}` : String(v));
console.log(' paket   ', before, '->', d.getRange(2, c.paket).getValue());
console.log(' mulai   ', fmt(d.getRange(2, c.mulai).getValue()));
console.log(' berakhir', fmt(d.getRange(2, c.akhir).getValue()), '(harus +12 bulan, clamp akhir bulan)');
console.log(' status  ', d.getRange(2, c.status).getValue());
console.log(' nominal ', d.getRange(2, c.pendapatan).getValue(), '(harus 169000)');

console.log('\n=== onEdit: paket baris 3 -> Free (harus kosongkan tanggal) ===');
d.getRange(3, c.paket).setValue('Free');
api.onEdit({ source: ss, range: d.getRange(3, c.paket) });
console.log(' berakhir', JSON.stringify(d.getRange(3, c.akhir).getValue()));
console.log(' nominal ', d.getRange(3, c.pendapatan).getValue());
console.log(' status  ', d.getRange(3, c.status).getValue());

console.log('\n=== clamp test ===');
[[new Date(2026, 0, 31), 1], [new Date(2026, 10, 30), 3], [new Date(2026, 1, 29), 12]].forEach(([dt, m]) => {
  console.log(' ', dt.toISOString().slice(0, 10), '+', m, 'bln =', api.addMonthsClamped_(dt, m).toISOString().slice(0, 10));
});

d.getRange(4, c.akhir).setValue(new Date(2026, 0, 15));
d.getRange(4, c.status).setValue('Aktif');
console.log('\n=== refreshStatus (baris 4 dipaksa kadaluarsa 15 Jan 2026) ===');
console.log(api.refreshStatus());
console.log(' status baris 2:', d.getRange(2, c.status).getValue(), '| baris 4:', d.getRange(4, c.status).getValue(), '(harus Kadaluarsa)');

console.log('\n=== cekVip ===');
// baris 4 = USR-3 (Rizky): jadikan 3 Bulan aktif
d.getRange(4, c.paket).setValue('3 Bulan');
d.getRange(4, c.mulai).setValue(new Date(2026, 10, 20));
api.onEdit({ source: ss, range: d.getRange(4, c.paket) });
console.log(' setelah setujui   :', JSON.stringify(api.cekVip_({ user_id: 'USR-3' })));
// login lagi -> baris baru Nonaktif/Free di bawahnya
data.appendRow(['SES-9', 'USR-3', 'Rizky', '628133', '', '2026-11-29', '10:00 WITA', 'Direct', 'Mobile', 'id', 'chat', 'def', '', 0, 0, '', '', 'Tidak', '-', 'Nonaktif', 'Free', '', '', '-', '-', 0, 0, 0, '-']);
console.log(' setelah login lagi:', JSON.stringify(api.cekVip_({ user_id: 'USR-3' })));
console.log(' user lain         :', JSON.stringify(api.cekVip_({ user_id: 'USR-2' })));
// klaim bayar -> Menunggu
data.appendRow(['SES-10', 'USR-2', 'Nurul', '628122', '', '2026-11-29', '10:05 WITA', 'Direct', 'Mobile', 'id', 'chat', 'def', '', 0, 0, '', '', 'Tidak', '-', 'Menunggu', '1 Bulan', '', '', 'QRIS', '-', 19000, 0, 0, 'klaim_bayar X']);
console.log(' klaim menunggu    :', JSON.stringify(api.cekVip_({ user_id: 'USR-2' })));
// cabut persetujuan
const lastRow = d.getLastRow();
d.getRange(4, c.status).setValue('Nonaktif');
console.log(' setelah dicabut   :', JSON.stringify(api.cekVip_({ user_id: 'USR-3' })));

console.log('\n=== handle_ ===');
const rowBefore = d.getLastRow();
const r1 = api.handle_({ action: 'bayar', user_id: 'USR-9', nama_lengkap: 'Tes Bayar', nomor_wa: 'bukan-nomor', paket_langganan: '1 Bulan', pendapatan_langganan_rp: '19000' });
const afterPay = d.getLastRow();
console.log(' bayar  :', r1.status, '|', r1.message, '| baris', rowBefore, '->', afterPay);
const lr = d.getRange(afterPay, 1, 1, 29).getValues()[0];
console.log('          status =', lr[c.status - 1], '| paket =', lr[c.paket - 1], '| nominal =', lr[c.pendapatan - 1], '| metode =', lr[c.metode - 1]);
const r2 = api.handle_({ action: 'aksi_ngawur', user_id: 'USR-9' });
console.log(' ngawur :', r2.status, '|', r2.message, '| baris tetap', d.getLastRow());

console.log('\n=== writeRow_ pada sheet yang kolomnya diacak ===');
const alt = ss.insertSheet('Alt');
alt.getRange(1, 1, 1, 5).setValues([['nama_lengkap', 'Gmail', 'nomor_wa', 'session_id', 'tanggal']]);
api.writeRow_(alt, { session_id: 'S1', nama_lengkap: 'Tes', nomor_wa: '628111', email_gmail: 'x@gmail.com', tanggal: '2026-11-29' });
console.log(' header :', JSON.stringify(alt.getRange(1, 1, 1, 5).getValues()[0]));
console.log(' baris 2:', JSON.stringify(alt.getRange(2, 1, 1, 5).getValues()[0]));
console.log(' (email tidak punya kolom -> dibuang; wa & tanggal tetap di kolomnya)');

console.log('\n=== audit ===');
console.log(api.auditSheet());
