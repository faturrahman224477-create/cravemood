/**
 * CraveMood — Apps Script (Web App + Database Langganan)
 * =====================================================
 * APA YANG BARU
 *   • Tab "Daftar_Paket" = master paket (Free / 1 / 3 / 12 bulan) + harga.
 *     Ini SATU-SATUNYA tempat mengubah harga & durasi.
 *   • Kolom paket_langganan, status_langganan, platform, metode, dll jadi
 *     DROPDOWN — tinggal pilih, tidak bisa salah ketik.
 *   • Pilih paket + tanggal mulai → tanggal berakhir, status, dan pendapatan
 *     terisi OTOMATIS. Free otomatis tanpa tanggal berakhir.
 *   • Warna otomatis: Free abu-abu, berbayar emas, kadaluarsa merah,
 *     yang habis ≤7 hari kuning.
 *   • Kolom "sisa_hari" dihitung sendiri tiap hari.
 *   • Dashboard dihitung per paket.
 *
 * CARA PASANG (sekali saja)
 *   1. Buka spreadsheet → Extensions → Apps Script
 *   2. Hapus seluruh isi Code.gs, tempel file ini → Save
 *   3. Pilih fungsi `upgradeSpreadsheet` di dropdown → Run → izinkan akses
 *   4. Reload spreadsheet. Selesai.
 *   Webhook (doPost) tetap jalan. Deploy ulang HANYA perlu kalau kamu
 *   mengubah logika webhook, bukan untuk dropdown ini.
 *
 * Webhook menerima (via POST JSON atau form-urlencoded):
 *   action      = "daftar" | "kunjungan"   (default: "kunjungan")
 *   nama_lengkap, nomor_wa, email_gmail
 *   session_id, user_id, sumber_trafik, perangkat, bahasa_pilihan,
 *   mode_interaksi, kategori_mood, filter_preferensi, jumlah_interaksi,
 *   durasi_sesi_detik, menu_direkomendasikan, merchant_tujuan, klik_order,
 *   platform_tujuan, status_langganan, paket_langganan, tgl_mulai_langganan,
 *   tgl_berakhir_langganan, metode_pembayaran, status_perpanjangan,
 *   pendapatan_langganan_rp, estimasi_komisi_afiliasi_rp,
 *   biaya_api_sesi_rp, titik_putus_terakhir
 *
 * Kolom tanggal & waktu_akses DIISI SERVER (WITA / GMT+8), tidak dipercaya dari client.
 */

const SHEET_NAME = 'Data_Pengunjung';
const PAKET_SHEET = 'Daftar_Paket';
const DASH_SHEET = 'Dashboard_Ringkasan';
const TZ = 'Asia/Makassar'; // WITA = GMT+8

/* Naikkan kalau ada aksi webhook baru. Aplikasi mengecek angka ini dulu,
   supaya versi lama tidak menerima aksi yang belum dikenalinya (versi lama
   akan menyimpannya sebagai baris kunjungan biasa). */
const SCRIPT_VER = 2;

// 29 kolom sesuai urutan header di sheet
const HEADERS = [
  'session_id', 'user_id', 'nama_lengkap', 'nomor_wa', 'email_gmail', 'tanggal',
  'waktu_akses', 'sumber_trafik', 'perangkat', 'bahasa_pilihan', 'mode_interaksi',
  'kategori_mood', 'filter_preferensi', 'jumlah_interaksi', 'durasi_sesi_detik',
  'menu_direkomendasikan', 'merchant_tujuan', 'klik_order', 'platform_tujuan',
  'status_langganan', 'paket_langganan', 'tgl_mulai_langganan', 'tgl_berakhir_langganan',
  'metode_pembayaran', 'status_perpanjangan', 'pendapatan_langganan_rp',
  'estimasi_komisi_afiliasi_rp', 'biaya_api_sesi_rp', 'titik_putus_terakhir'
];

/**
 * MASTER PAKET — satu sumber kebenaran.
 * Harga & durasi di sini dipakai untuk dropdown, hitung tanggal berakhir,
 * isi otomatis pendapatan, dan dashboard.
 * Mau tambah paket (mis. 6 Bulan)? Tambah satu baris, lalu jalankan
 * `upgradeSpreadsheet` lagi — dropdown ikut menyesuaikan.
 */
const PAKET = [
  { kode: 'Free', bulan: 0, hari: 0, harga: 0, catatan: 'Tanpa langganan — akses dasar' },
  { kode: '1 Bulan', bulan: 1, hari: 30, harga: 19000, catatan: 'Paket bulanan' },
  { kode: '3 Bulan', bulan: 3, hari: 90, harga: 49000, catatan: 'Paling populer' },
  { kode: '12 Bulan', bulan: 12, hari: 365, harga: 169000, catatan: 'Paling hemat' }
];

const PAKET_HEADERS = ['Kode', 'Nama Paket', 'Durasi (bulan)', 'Durasi (hari)', 'Harga (Rp)', 'Catatan'];
const STATUS_LIST = ['Aktif', 'Menunggu', 'Kadaluarsa', 'Nonaktif', 'Trial'];
const METODE_LIST = ['QRIS', 'GoPay', 'OVO', 'DANA', 'ShopeePay', 'Transfer Bank', '-'];
const PLATFORM_LIST = ['ShopeeFood', 'GrabFood', 'GoFood', '-'];
const YA_TIDAK = ['Ya', 'Tidak'];
const PERPANJANG_LIST = ['Otomatis', 'Manual', '-'];

// Palet warna mengikuti tema CraveMood
const C = {
  ink: '#3a2142', cream: '#fff8ef',
  pink: '#ffd9e7', gold: '#ffe9b8', mint: '#d9f5ea',
  red: '#ffd6d6', grey: '#ececf2', amber: '#ffe8c2'
};

/* =========================================================================
   1. SETUP
   ========================================================================= */

/**
 * SETUP SEKALI JALAN.
 * Membuat tab Data_Pengunjung + Daftar_Paket + Dashboard, lengkap dengan
 * dropdown, warna, dan kolom turunan.
 */
function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  ensureHeaders_(sh);
  upgradeSpreadsheet();
  return 'Setup selesai: ' + HEADERS.length + ' kolom, ' + PAKET.length + ' paket.';
}

/** Menu "CraveMood" di toolbar spreadsheet. */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('CraveMood')
      .addItem('Perbarui dropdown & dashboard', 'upgradeSpreadsheet')
      .addItem('Setujui VIP baris terpilih', 'approveVip')
      .addItem('Perbarui status dari tanggal', 'refreshStatus')
      .addItem('Rapikan paket lama (Premium → 1 Bulan)', 'migrasiPaketLama')
      .addSeparator()
      .addItem('Cek data (tanpa mengubah)', 'auditSheet')
      .addToUi();
  } catch (e) { /* dijalankan dari web app / tanpa UI */ }
}

/**
 * INTI: pasang dropdown, warna, kolom turunan, dan dashboard.
 * Aman dijalankan berulang kali (idempoten).
 */
function upgradeSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = dataSheet_(ss);
  if (!sh) throw new Error('Tab "' + SHEET_NAME + '" tidak ditemukan.');

  ensurePaketSheet_(ss);
  ensureHeaders_(sh);
  const c = cols_(sh);

  /* --- dropdown --- */
  dvRange_(sh, c.paket, ss.getSheetByName(PAKET_SHEET).getRange(2, 1, PAKET.length, 1),
    'Pilih paket langganan. Free = tanpa langganan.');
  dvList_(sh, c.status, STATUS_LIST, 'Aktif = masih berjalan, Kadaluarsa = lewat tanggal.');
  dvList_(sh, c.platform, PLATFORM_LIST, 'Platform order yang dituju.');
  dvList_(sh, c.klik, YA_TIDAK, 'Apakah user klik tombol order?');
  dvList_(sh, c.metode, METODE_LIST, 'Metode pembayaran.');
  dvList_(sh, c.perpanjang, PERPANJANG_LIST, 'Perpanjangan otomatis atau manual.');

  /* --- tampilan --- */
  styleSheet_(sh, c);

  /* --- kolom turunan: sisa_hari --- */
  const sisaCol = c.sisa || (sh.getLastColumn() + 1);
  sh.getRange(1, sisaCol).setValue('sisa_hari')
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(C.ink);
  const U = '$' + letter_(c.paket), W = '$' + letter_(c.akhir), A = '$A';
  sh.getRange(2, sisaCol).setFormula(
    '=ARRAYFORMULA(IF(' + A + '$2:' + A + '="","",' +
    'IFERROR(IF((' + U + '$2:' + U + '="")+(' + U + '$2:' + U + '="Free")+(' + W + '$2:' + W + '=""),"",' +
    W + '$2:' + W + '-TODAY()),"")))'
  );
  sh.setColumnWidth(sisaCol, 96);

  buildDashboard_(ss, sh);
  ss.setActiveSheet(sh);

  const fixed = migratePremium_(sh, c);
  let msg = 'Selesai: dropdown paket, status otomatis, dan dashboard sudah diperbarui.';
  if (fixed) msg += ' ' + fixed + ' baris "Premium" dirapikan jadi "1 Bulan".';
  try { ss.toast(msg, 'CraveMood', 8); } catch (e) {}
  return msg;
}

/** Ubah nilai "Premium" lama jadi "1 Bulan" tanpa mengganggu tanggal/pendapatan. */
function migratePremium_(sh, c) {
  if (!c.paket) return 0;
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const rng = sh.getRange(2, c.paket, last - 1, 1);
  const vals = rng.getValues();
  let n = 0;
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim().toLowerCase() === 'premium') { vals[i][0] = '1 Bulan'; n++; }
  }
  if (n) rng.setValues(vals);
  return n;
}

/**
 * Segarkan kolom status: yang tanggalnya sudah lewat jadi "Kadaluarsa",
 * yang masih berjalan jadi "Aktif". Baris "Nonaktif"/"Trial" tidak disentuh.
 * Paket berbayar yang belum punya tanggal berakhir akan dihitung dari tgl mulai.
 */
function refreshStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = dataSheet_(ss);
  if (!sh) throw new Error('Tab "' + SHEET_NAME + '" tidak ditemukan.');
  const c = cols_(sh);
  const last = sh.getLastRow();
  if (last < 2) return 'Belum ada data.';

  const today = startOfToday_();
  const paket = sh.getRange(2, c.paket, last - 1, 1).getValues();
  const mulai = sh.getRange(2, c.mulai, last - 1, 1).getValues();
  const akhir = sh.getRange(2, c.akhir, last - 1, 1).getValues();
  const status = sh.getRange(2, c.status, last - 1, 1).getValues();

  let n = 0;
  let filled = 0;
  for (let i = 0; i < paket.length; i++) {
    const cfg = paketCfg_(paket[i][0]);
    if (!cfg) continue;
    const cur = String(status[i][0] || '').trim();
    if (cfg.bulan <= 0) continue; // Free: tidak punya masa aktif
    if (cur !== 'Aktif' && cur !== 'Kadaluarsa') continue;

    if (!(akhir[i][0] instanceof Date)) {
      const m = mulai[i][0];
      if (!(m instanceof Date)) continue;
      akhir[i][0] = addMonthsClamped_(m, cfg.bulan);
      filled++;
    }
    const want = akhir[i][0].getTime() >= today.getTime() ? 'Aktif' : 'Kadaluarsa';
    if (cur !== want) { status[i][0] = want; n++; }
  }

  if (filled) {
    sh.getRange(2, c.akhir, last - 1, 1).setValues(akhir).setNumberFormat('yyyy-mm-dd');
  }
  if (n) sh.getRange(2, c.status, last - 1, 1).setValues(status);

  const msg = n + ' status diperbarui, ' + filled + ' tanggal berakhir dilengkapi.';
  try { ss.toast(msg, 'CraveMood', 6); } catch (e) {}
  return msg;
}

/** Konversi nilai "Premium" lama → "1 Bulan" (paket baru tidak pakai Premium). */
function migrasiPaketLama() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = dataSheet_(ss);
  if (!sh) throw new Error('Tab "' + SHEET_NAME + '" tidak ditemukan.');
  const n = migratePremium_(sh, cols_(sh));
  const msg = n
    ? n + ' baris diubah dari "Premium" ke "1 Bulan". Cek tanggal berakhirnya ya.'
    : 'Tidak ada nilai "Premium" yang tersisa.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/** Laporan singkat tanpa mengubah apa pun. */
function auditSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = dataSheet_(ss);
  const c = cols_(sh);
  const last = sh.getLastRow();
  if (last < 2) return 'Belum ada data.';
  const v = sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
  const problems = [];
  const known = PAKET.map(p => p.kode);
  v.forEach((row, i) => {
    const n = i + 2;
    const paket = String(row[c.paket - 1] || '').trim();
    const status = String(row[c.status - 1] || '').trim();
    if (!known.includes(paket) && paket !== '') problems.push('baris ' + n + ': paket "' + paket + '" tidak ada di Daftar_Paket');
    if (paket && paket !== 'Free' && status !== 'Menunggu' && !row[c.mulai - 1]) {
      problems.push('baris ' + n + ': paket berbayar tanpa tgl_mulai');
    }
    if (paket === 'Free' && row[c.akhir - 1]) problems.push('baris ' + n + ': paket Free tapi ada tgl_berakhir');
    if (!STATUS_LIST.includes(status) && status !== '') problems.push('baris ' + n + ': status "' + status + '" tidak dikenal');
  });
  const msg = problems.length
    ? problems.slice(0, 25).join('\n') + (problems.length > 25 ? '\n… dan ' + (problems.length - 25) + ' lagi' : '')
    : 'Semua ' + (last - 1) + ' baris rapi. Tidak ada temuan.';
  try { SpreadsheetApp.getUi().alert('Audit CraveMood\n\n' + msg); } catch (e) {}
  return msg;
}

/* =========================================================================
   2. AUTO-ISI SAAT DROPDOWN DIPILIH
   ========================================================================= */

/**
 * Simple trigger: jalan setiap kali user mengedit sel.
 * Kalau kolom paket atau tgl_mulai diubah → hitung tanggal berakhir,
 * status, dan pendapatan.
 * (appendRow dari webhook TIDAK memicu ini, jadi aman.)
 */
function onEdit(e) {
  try {
    if (!e || !e.range || !e.source) return;
    const sh = e.range.getSheet();
    const data = dataSheet_(e.source);
    if (!data || sh.getSheetId() !== data.getSheetId()) return;

    const c = cols_(sh);
    const col = e.range.getColumn();
    if (col !== c.paket && col !== c.mulai && col !== c.status) return;

    const r1 = e.range.getRow();
    const n = e.range.getNumRows();
    const today = startOfToday_();
    /* edit pada kolom status = owner menyetujui / mencabut, jadi tanggal dan
       nominal yang sudah ada JANGAN ditimpa — hanya yang kosong dilengkapi */
    const fillOnly = (col === c.status);
    for (let i = 0; i < n; i++) {
      const row = r1 + i;
      if (row < 2) continue;
      applyPaket_(sh, row, c, today, fillOnly);
    }
  } catch (err) {
    // jangan pernah mengganggu user karena trigger ini
  }
}

/** Isi tgl_berakhir, status, pendapatan, dan tanggal mulai untuk satu baris.
 *  fillOnly = true → hanya melengkapi sel yang masih kosong (dipakai saat
 *  owner mengubah kolom status, supaya tanggal yang sudah diatur tidak hilang). */
function applyPaket_(sh, row, c, today, fillOnly) {
  const paketRaw = String(sh.getRange(row, c.paket).getDisplayValue()).trim();
  const cfg = paketCfg_(paketRaw);
  if (!cfg) return; // paket tidak dikenal → biarkan apa adanya

  const mulaiCell = sh.getRange(row, c.mulai);
  let mulai = mulaiCell.getValue();
  const hasMulai = (mulai instanceof Date) && !isNaN(mulai.getTime());
  if (!hasMulai) {
    if (fillOnly) return; // tidak ada dasar untuk menghitung
    mulai = new Date(today);
  }
  mulai = new Date(mulai.getFullYear(), mulai.getMonth(), mulai.getDate());
  mulaiCell.setNumberFormat('yyyy-mm-dd');
  if (!hasMulai) mulaiCell.setValue(mulai);

  const akhirCell = sh.getRange(row, c.akhir);
  akhirCell.setNumberFormat('yyyy-mm-dd');
  const curAkhir = akhirCell.getValue();
  const hasAkhir = (curAkhir instanceof Date) && !isNaN(curAkhir.getTime());

  if (cfg.bulan <= 0) {
    // Free: tidak punya masa aktif
    if (!fillOnly || !hasAkhir) akhirCell.setValue('');
    sh.getRange(row, c.pendapatan).setValue(0);
    if (!fillOnly) sh.getRange(row, c.status).setValue('Aktif');
    sh.getRange(row, c.perpanjang).setValue('-');
    return;
  }

  const akhir = hasAkhir && fillOnly ? curAkhir : addMonthsClamped_(mulai, cfg.bulan);
  if (!hasAkhir || !fillOnly) akhirCell.setValue(akhir);
  if (!fillOnly) sh.getRange(row, c.pendapatan).setValue(cfg.harga);
  if (!fillOnly) {
    sh.getRange(row, c.status).setValue(akhir.getTime() >= today.getTime() ? 'Aktif' : 'Kadaluarsa');
  }
  if (!String(sh.getRange(row, c.perpanjang).getDisplayValue()).trim()) {
    sh.getRange(row, c.perpanjang).setValue('Manual');
  }
  if (!String(sh.getRange(row, c.metode).getDisplayValue()).trim()) {
    sh.getRange(row, c.metode).setValue('QRIS');
  }
}

/** Cari konfigurasi paket; "Premium" lama dianggap 1 bulan. */
function paketCfg_(kode) {
  const k = String(kode || '').trim().toLowerCase();
  if (!k) return null;
  if (k === 'premium') return { kode: 'Premium', bulan: 1, hari: 30, harga: 19000 };
  for (let i = 0; i < PAKET.length; i++) {
    if (PAKET[i].kode.toLowerCase() === k) return PAKET[i];
  }
  return null;
}

/* =========================================================================
   3. DASHBOARD
   ========================================================================= */

function buildDashboard_(ss, sh) {
  let d = ss.getSheetByName(DASH_SHEET);
  if (!d) d = ss.insertSheet(DASH_SHEET);
  d.clear();
  d.clearConditionalFormatRules();
  d.getRange(1, 1, d.getMaxRows(), 6).breakApart();

  const c = cols_(sh);
  const L = letter_;
  const D = "'" + sh.getName().replace(/'/g, "''") + "'!";
  const LAST = 5000;
  const R = k => D + '$' + L(c[k]) + '$2:$' + L(c[k]) + '$' + LAST;

  /* judul */
  d.getRange('A1:D1').merge().setValue('Dashboard Ringkasan — CraveMood')
    .setFontSize(15).setFontWeight('bold').setFontColor('#ffffff')
    .setBackground(C.ink).setVerticalAlignment('middle');
  d.setRowHeight(1, 40);
  d.getRange('A2').setValue('Diperbarui').setFontWeight('bold').setFontColor(C.ink);
  d.getRange('B2').setFormula('=TEXT(NOW(),"dd/mm/yyyy hh:mm")').setFontColor(C.ink);

  /* KPI */
  const metrics = [
    ['Total Sesi Kunjungan', '=COUNTA(' + R('session') + ')', '#,##0'],
    ['Total Pengguna Unik Terdaftar', '=COUNTUNIQUE(' + R('uid') + ')', '#,##0'],
    ['Conversion Rate Klik Order', '=IFERROR(COUNTIF(' + R('klik') + ',"Ya")/COUNTA(' + R('session') + '),0)', '0.00%'],
    ['Pelanggan Berbayar Aktif', '=COUNTIFS(' + R('status') + ',"Aktif",' + R('paket') + ',"<>Free",' + R('paket') + ',"<>")', '#,##0'],
    ['Pelanggan Free Aktif', '=COUNTIFS(' + R('status') + ',"Aktif",' + R('paket') + ',"Free")', '#,##0'],
    ['Akan Berakhir ≤ 7 Hari', '=COUNTIFS(' + R('status') + ',"Aktif",' + R('akhir') + ',">="&TODAY(),' + R('akhir') + ',"<="&TODAY()+7)', '#,##0'],
    ['Total Pendapatan Langganan', '=SUM(' + R('pendapatan') + ')', '"Rp" #,##0'],
    ['Total Estimasi Komisi Afiliasi', '=SUM(' + R('komisi') + ')', '"Rp" #,##0'],
    ['Total Biaya API Variabel', '=SUM(' + R('biaya') + ')', '"Rp" #,##0'],
    ['Laba Kotor Operasional', '=SUM(' + R('pendapatan') + ')+SUM(' + R('komisi') + ')-SUM(' + R('biaya') + ')', '"Rp" #,##0']
  ];

  d.getRange('A4').setValue('Ringkasan').setFontWeight('bold').setFontColor(C.ink);
  d.getRange('A5:B5').setValues([['Metrik', 'Nilai']])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(C.ink);
  const rows = metrics.map(m => [m[0], m[1]]);
  d.getRange(6, 1, rows.length, 2).setValues(rows);
  metrics.forEach((m, i) => d.getRange(6 + i, 2).setNumberFormat(m[2]));

  /* rincian per paket */
  const t0 = 6 + metrics.length + 2;
  d.getRange(t0, 1).setValue('Rincian per Paket').setFontWeight('bold').setFontColor(C.ink);
  d.getRange(t0 + 1, 1, 1, 3).setValues([['Paket', 'Pelanggan Aktif', 'Pendapatan']])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(C.ink);
  PAKET.forEach((p, i) => {
    const r = t0 + 2 + i;
    d.getRange(r, 1).setValue(p.kode);
    d.getRange(r, 2).setFormula('=COUNTIFS(' + R('paket') + ',"' + p.kode + '",' + R('status') + ',"Aktif")').setNumberFormat('#,##0');
    d.getRange(r, 3).setFormula('=SUMIF(' + R('paket') + ',"' + p.kode + '",' + R('pendapatan') + ')').setNumberFormat('"Rp" #,##0');
    if (p.kode === 'Free') d.getRange(r, 1, 1, 3).setFontColor('#7d6683');
  });
  const tr = t0 + 2 + PAKET.length;
  d.getRange(tr, 1).setValue('Total').setFontWeight('bold');
  d.getRange(tr, 2).setFormula('=SUM(B' + (t0 + 2) + ':B' + (tr - 1) + ')').setNumberFormat('#,##0').setFontWeight('bold');
  d.getRange(tr, 3).setFormula('=SUM(C' + (t0 + 2) + ':C' + (tr - 1) + ')').setNumberFormat('"Rp" #,##0').setFontWeight('bold');
  d.getRange(tr, 1, 1, 3).setBackground(C.gold);

  d.setColumnWidth(1, 250);
  d.setColumnWidth(2, 150);
  d.setColumnWidth(3, 160);
  d.setFrozenRows(2);
}

/* =========================================================================
   4. TAMPILAN SHEET
   ========================================================================= */

function styleSheet_(sh, c) {
  const last = Math.max(sh.getLastRow(), 2);
  const nCol = sh.getLastColumn();

  sh.setFrozenRows(1);
  sh.setFrozenColumns(2);

  sh.getRange(1, 1, 1, nCol)
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(C.ink)
    .setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(1, 34);

  const widths = {
    session: 168, uid: 96, nama: 170, wa: 128, email: 190, tanggal: 100,
    waktu: 92, trafik: 108, device: 92, bahasa: 78, mode: 104, mood: 96,
    filter: 110, interaksi: 96, durasi: 110, menu: 176, merchant: 176,
    klik: 82, platform: 118, status: 116, paket: 112, mulai: 104, akhir: 104,
    metode: 112, perpanjang: 118, pendapatan: 130, komisi: 140, biaya: 122, titik: 150
  };
  Object.keys(widths).forEach(k => { if (c[k]) sh.setColumnWidth(c[k], widths[k]); });

  /* format angka & tanggal */
  if (c.pendapatan) sh.getRange(2, c.pendapatan, last, 1).setNumberFormat('"Rp" #,##0');
  if (c.komisi) sh.getRange(2, c.komisi, last, 1).setNumberFormat('"Rp" #,##0');
  if (c.biaya) sh.getRange(2, c.biaya, last, 1).setNumberFormat('"Rp" #,##0');
  if (c.mulai) sh.getRange(2, c.mulai, last, 1).setNumberFormat('yyyy-mm-dd');
  if (c.akhir) sh.getRange(2, c.akhir, last, 1).setNumberFormat('yyyy-mm-dd');

  /* garis tipis hanya di baris yang ada isinya — kalau ada baris kosong di
     tengah (mis. sisa baris uji yang dihapus), jangan digambar kotak kosong */
  sh.getRange(1, 1, 1, nCol).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, true, C.pink, SpreadsheetApp.BorderStyle.SOLID);
  borderBlocks_(sh, nCol, last);

  /* warna otomatis */
  const rules = [];
  const ROWS = 5000;
  const rng = k => c[k] ? sh.getRange(2, c[k], ROWS, 1) : null;

  if (c.status) {
    rules.push(cfText_(rng('status'), 'Aktif', C.mint, '#145c43'));
    rules.push(cfText_(rng('status'), 'Menunggu', C.amber, '#7a4b00'));
    rules.push(cfText_(rng('status'), 'Kadaluarsa', C.red, '#8a1f2d'));
    rules.push(cfText_(rng('status'), 'Nonaktif', C.grey, '#6b6478'));
    rules.push(cfText_(rng('status'), 'Trial', C.amber, '#7a4b00'));
  }
  if (c.paket) {
    rules.push(cfText_(rng('paket'), 'Free', C.grey, '#6b6478'));
    rules.push(cfText_(rng('paket'), '1 Bulan', C.gold, '#6b4700'));
    rules.push(cfText_(rng('paket'), '3 Bulan', C.gold, '#6b4700'));
    rules.push(cfText_(rng('paket'), '12 Bulan', C.gold, '#6b4700'));
  }
  if (c.akhir) {
    rules.push(cfFormula_(rng('akhir'),
      '=AND($' + letter_(c.akhir) + '2<>"",$' + letter_(c.akhir) + '2>=TODAY(),$' + letter_(c.akhir) + '2-TODAY()<=7)',
      C.amber, '#7a4b00'));
  }
  if (c.pendapatan && c.paket) {
    /* nominal tidak cocok dengan harga paket → tandai */
    rules.push(cfFormula_(rng('pendapatan'),
      '=AND($' + letter_(c.paket) + '2<>"",$' + letter_(c.paket) + '2<>"Free",' +
      '$' + letter_(c.pendapatan) + '2<>IFERROR(VLOOKUP($' + letter_(c.paket) + '2,' +
      PAKET_SHEET + '!$A$2:$E$' + (PAKET.length + 1) + ',5,FALSE),$' + letter_(c.pendapatan) + '2))',
      C.red, '#8a1f2d'));
  }
  sh.setConditionalFormatRules(rules);
}

/** Gambar border hanya pada blok baris yang berisi data. */
function borderBlocks_(sh, nCol, last) {
  const n = Math.max(last - 1, 1);
  const colA = sh.getRange(2, 1, n, 1).getValues();
  const blocks = [];
  let start = -1;
  for (let i = 0; i < colA.length; i++) {
    const filled = String(colA[i][0]).trim() !== '';
    if (filled && start < 0) start = i + 2;
    if (!filled && start > 0) { blocks.push([start, i + 1]); start = -1; }
  }
  if (start > 0) blocks.push([start, last]);
  blocks.forEach(function (b) {
    sh.getRange(b[0], 1, b[1] - b[0] + 1, nCol)
      .setBorder(true, true, true, true, true, true, C.pink, SpreadsheetApp.BorderStyle.SOLID);
  });
}

function cfText_(range, text, bg, fg) {
  return SpreadsheetApp.newConditionalFormatRule()
    .whenTextEqualTo(text).setBackground(bg).setFontColor(fg)
    .setRanges([range]).build();
}

function cfFormula_(range, formula, bg, fg) {
  return SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(formula).setBackground(bg).setFontColor(fg)
    .setRanges([range]).build();
}

/* =========================================================================
   5. HELPER
   ========================================================================= */

/** Ambil tab data walau namanya sudah diubah user. */
function dataSheet_(ss) {
  const byName = ss.getSheetByName(SHEET_NAME);
  if (byName) return byName;
  const active = ss.getActiveSheet();
  if (active && String(active.getRange(1, 1).getDisplayValue()).trim() === 'session_id') return active;
  return null;
}

function ensureHeaders_(sh) {
  /* Kalau baris 1 sudah punya header data, JANGAN ditulis ulang.
     Menulis ulang akan merusak sheet yang kolomnya sudah disusun ulang user:
     header baru tidak akan sejajar lagi dengan data yang ada di bawahnya. */
  const first = String(sh.getRange(1, 1).getDisplayValue()).trim();
  if (first === HEADERS[0]) return;
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
}

/**
 * Tulis satu baris berdasarkan NAMA kolom, bukan urutan.
 * Dengan begitu user boleh menambah, memindah, atau menghapus kolom tanpa
 * membuat data baru masuk ke kolom yang salah. Kolom yang tidak dikenal
 * (mis. kolom turunan "sisa_hari") dilewati, jadi rumus di dalamnya tidak rusak.
 */
function writeRow_(sh, rec) {
  const width = Math.max(sh.getLastColumn(), 1);
  const head = sh.getRange(1, 1, 1, width).getValues()[0].map(function (v) { return String(v).trim(); });
  const row = sh.getLastRow() + 1;
  for (let i = 0; i < head.length; i++) {
    const key = head[i];
    if (!key || rec[key] === undefined) continue;
    sh.getRange(row, i + 1).setValue(rec[key]);
  }
  return row;
}

function ensurePaketSheet_(ss) {
  let p = ss.getSheetByName(PAKET_SHEET);
  if (!p) p = ss.insertSheet(PAKET_SHEET);
  p.clear();
  p.getRange(1, 1, 1, PAKET_HEADERS.length).setValues([PAKET_HEADERS])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(C.ink);
  const rows = PAKET.map(x => [x.kode, x.kode, x.bulan, x.hari, x.harga, x.catatan]);
  p.getRange(2, 1, rows.length, PAKET_HEADERS.length).setValues(rows);
  p.getRange(2, 5, rows.length, 1).setNumberFormat('"Rp" #,##0');
  p.getRange(2, 1, rows.length, 1).setFontWeight('bold');
  p.setColumnWidth(1, 110);
  p.setColumnWidth(2, 130);
  p.setColumnWidth(3, 120);
  p.setColumnWidth(4, 110);
  p.setColumnWidth(5, 120);
  p.setColumnWidth(6, 260);
  p.setFrozenRows(1);
  p.getRange(2, 1, rows.length, PAKET_HEADERS.length)
    .setBorder(true, true, true, true, true, true, C.pink, SpreadsheetApp.BorderStyle.SOLID);
  return p;
}

/** header → nomor kolom (1-based). 0 kalau tidak ada. */
function cols_(sh) {
  const w = Math.max(sh.getLastColumn(), 1);
  const h = sh.getRange(1, 1, 1, w).getValues()[0].map(v => String(v).trim().toLowerCase());
  const at = n => { const i = h.indexOf(n); return i < 0 ? 0 : i + 1; };
  return {
    session: at('session_id'), uid: at('user_id'), nama: at('nama_lengkap'),
    wa: at('nomor_wa'), email: at('email_gmail'), tanggal: at('tanggal'),
    waktu: at('waktu_akses'), trafik: at('sumber_trafik'), device: at('perangkat'),
    bahasa: at('bahasa_pilihan'), mode: at('mode_interaksi'), mood: at('kategori_mood'),
    filter: at('filter_preferensi'), interaksi: at('jumlah_interaksi'),
    durasi: at('durasi_sesi_detik'), menu: at('menu_direkomendasikan'),
    merchant: at('merchant_tujuan'), klik: at('klik_order'), platform: at('platform_tujuan'),
    status: at('status_langganan'), paket: at('paket_langganan'),
    mulai: at('tgl_mulai_langganan'), akhir: at('tgl_berakhir_langganan'),
    metode: at('metode_pembayaran'), perpanjang: at('status_perpanjangan'),
    pendapatan: at('pendapatan_langganan_rp'), komisi: at('estimasi_komisi_afiliasi_rp'),
    biaya: at('biaya_api_sesi_rp'), titik: at('titik_putus_terakhir'),
    sisa: at('sisa_hari')
  };
}

function dvList_(sh, col, list, help) {
  if (!col) return;
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(list, true).setAllowInvalid(false).setHelpText(help).build();
  sh.getRange(2, col, 5000, 1).setDataValidation(rule);
}

function dvRange_(sh, col, range, help) {
  if (!col) return;
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInRange(range, true).setAllowInvalid(false).setHelpText(help).build();
  sh.getRange(2, col, 5000, 1).setDataValidation(rule);
}

function letter_(n) {
  let s = '';
  let x = n;
  while (x > 0) {
    const m = (x - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

function startOfToday_() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Tambah bulan dengan clamp ke akhir bulan (31 Jan + 1 bln = 28/29 Feb). */
function addMonthsClamped_(d, months) {
  const y = d.getFullYear();
  const m = d.getMonth() + months;
  const day = d.getDate();
  const lastDay = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(day, lastDay));
}

/* =========================================================================
   5b. STATUS VIP — dibaca aplikasi, ditentukan sheet
   ========================================================================= */

/**
 * Dipanggil aplikasi: action=cek_vip&user_id=...
 * VIP aktif kalau ADA minimal satu baris milik user itu dengan
 *   status = Aktif, paket berbayar, dan tgl_berakhir belum lewat.
 *
 * Kenapa "ada minimal satu baris", bukan "baris terakhir": setiap login
 * menambah baris baru (status Nonaktif, paket Free). Kalau memakai baris
 * terakhir, VIP orang akan hilang sendiri begitu dia login lagi.
 * Mencabut VIP = ubah baris persetujuannya jadi Nonaktif, maka tidak ada
 * lagi baris Aktif yang tersisa.
 */
function cekVip_(p) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = dataSheet_(ss);
  const empty = { status: 'success', vip: false, paket: '', sampai: '', menunggu: false };
  if (!sh) return empty;

  const c = cols_(sh);
  const uid = clean_(p.user_id);
  const wa = clean_(p.nomor_wa);
  if (!uid && !wa) return empty;

  const last = sh.getLastRow();
  if (last < 2) return empty;
  const rows = sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
  const today = startOfToday_();
  let best = null;
  let menunggu = false;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowUid = String(row[c.uid - 1] || '').trim();
    const rowWa = String(row[c.wa - 1] || '').trim();
    const mine = (uid && rowUid === uid) || (wa && rowWa === wa);
    if (!mine) continue;

    const status = String(row[c.status - 1] || '').trim();
    if (status === 'Menunggu') { menunggu = true; continue; }
    if (status !== 'Aktif') continue;

    const cfg = paketCfg_(row[c.paket - 1]);
    if (!cfg || cfg.bulan <= 0) continue;
    const akhir = row[c.akhir - 1];
    if (!(akhir instanceof Date) || akhir.getTime() < today.getTime()) continue;

    if (!best || akhir.getTime() > best.akhir.getTime()) {
      best = { paket: cfg.kode, akhir: akhir, mulai: row[c.mulai - 1] };
    }
  }

  return {
    status: 'success',
    vip: !!best,
    paket: best ? best.paket : '',
    sampai: best ? Utilities.formatDate(best.akhir, TZ, 'yyyy-MM-dd') : '',
    mulai: (best && best.mulai instanceof Date) ? Utilities.formatDate(best.mulai, TZ, 'yyyy-MM-dd') : '',
    menunggu: !best && menunggu
  };
}

/**
 * Menu: setujui baris yang sedang dipilih.
 * Pilih paketnya dulu di kolom paket_langganan, lalu jalankan ini —
 * tanggal mulai, tanggal berakhir, nominal, dan status Aktif terisi sekaligus.
 */
function approveVip() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = dataSheet_(ss);
  if (!sh) throw new Error('Tab "' + SHEET_NAME + '" tidak ditemukan.');
  const c = cols_(sh);
  const row = sh.getActiveRange().getRow();
  if (row < 2) throw new Error('Klik dulu salah satu baris data (bukan baris judul).');

  const paket = String(sh.getRange(row, c.paket).getDisplayValue()).trim();
  const cfg = paketCfg_(paket);
  if (!cfg || cfg.bulan <= 0) {
    throw new Error('Baris ' + row + ': paketnya masih "' + (paket || 'kosong') +
      '". Pilih 1 Bulan / 3 Bulan / 12 Bulan dulu di kolom paket_langganan.');
  }

  const today = startOfToday_();
  const mulaiCell = sh.getRange(row, c.mulai);
  if (!(mulaiCell.getValue() instanceof Date)) {
    mulaiCell.setNumberFormat('yyyy-mm-dd');
    mulaiCell.setValue(today);
  }
  applyPaket_(sh, row, c, today, false);
  sh.getRange(row, c.status).setValue('Aktif');

  const nama = String(sh.getRange(row, c.nama).getDisplayValue()).trim();
  const msg = 'Baris ' + row + (nama ? ' (' + nama + ')' : '') + ' disetujui: ' +
    cfg.kode + ', sampai ' + Utilities.formatDate(
      addMonthsClamped_(mulaiCell.getValue(), cfg.bulan), TZ, 'yyyy-MM-dd') + '.';
  try { ss.toast(msg, 'CraveMood', 8); } catch (e) {}
  return msg;
}

/* =========================================================================
   6. WEBHOOK (tidak berubah)
   ========================================================================= */

/** Entry point — terima POST dari form / fetch() */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const p = parsePayload_(e);
    return json_(handle_(p));
  } catch (err) {
    return json_({ status: 'error', message: 'Server error: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Helper: GET dengan dukungan JSONP.
 * Dipakai form browser karena Apps Script tidak mengirim header CORS,
 * sehingga fetch() biasa tidak bisa membaca response JSON-nya.
 * Contoh: WEBAPP_URL?callback=cmCb&action=daftar&nama_lengkap=...&nomor_wa=...&email_gmail=...
 */
function doGet(e) {
  const q = (e && e.parameters) ? e.parameters : {};
  const p = {};
  Object.keys(q).forEach(k => { if (k !== 'callback') p[k] = String(q[k][0]); });
  const result = (p.action || '') ? handle_(p) : { status: 'ok', message: 'CraveMood webhook aktif. Kirim POST atau GET+callback.', ver: SCRIPT_VER };
  const cb = q.callback ? String(q.callback[0]) : '';
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + JSON.stringify(result) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(result);
}

function parsePayload_(e) {
  let raw = {};
  if (e && e.postData && e.postData.contents) {
    const body = String(e.postData.contents).trim();
    if (body.charAt(0) === '{') {
      raw = JSON.parse(body);
    } else if (e.parameters) {
      raw = e.parameters;
    }
  } else if (e && e.parameters) {
    raw = e.parameters;
  }
  // flatten arrays (application/x-www-form-urlencoded → params are arrays)
  const out = {};
  Object.keys(raw).forEach(k => {
    const v = raw[k];
    out[k] = Array.isArray(v) ? String(v[0]) : String(v == null ? '' : v);
  });
  return out;
}

function handle_(p) {
  const action = (p.action || 'kunjungan').toLowerCase();
  if (action === 'cek_vip') return cekVip_(p);
  /* aksi tak dikenal jangan pernah ditulis jadi baris kunjungan */
  if (['daftar', 'cek', 'kunjungan', 'bayar'].indexOf(action) < 0) {
    return { status: 'ok', message: 'Aksi tidak dikenal: ' + action, ver: SCRIPT_VER };
  }
  const isRegister = (action === 'daftar' || action === 'cek');
  const isPay = (action === 'bayar');

  // --- 1. Validasi nama (form dibatasi 3+ karakter, huruf/spasi) ---
  const nama = clean_(p.nama_lengkap);
  if (isRegister && !/^[A-Za-zÀ-ÿ' .]{3,80}$/.test(nama)) {
    return { status: 'error', message: 'Nama lengkap minimal 3 karakter dan hanya boleh huruf/spasi.' };
  }

  // --- 2. Validasi email Gmail (wajib gmail.com JIKA diisi) ---
  // Website CraveMood hanya mengumpulkan nomor WA, jadi email boleh kosong.
  // Kalau email dikirim, tetap divalidasi ketat @gmail.com.
  const email = clean_(p.email_gmail).toLowerCase();
  if (email && !/^[a-z0-9._%+-]+@gmail\.com$/.test(email)) {
    return { status: 'error', message: 'Email wajib berdomain @gmail.com.' };
  }

  // --- 3. Validasi + normalisasi nomor WA Indonesia ---
  const waRaw = clean_(p.nomor_wa);
  // tamu (guest) tidak punya nomor WA → izinkan kosong
  // klaim bayar tidak boleh gagal hanya karena nomor tidak rapi
  const wa = (waRaw && !isPay) ? normalizeWa_(waRaw) : { ok: true, value: waRaw };
  if (!wa.ok) return { status: 'error', message: wa.message };

  // --- 4. Cek duplikat untuk pendaftaran baru ---
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = dataSheet_(ss);
  if (!sh) {
    // sheet belum ada → buat otomatis + header 29 kolom
    sh = ss.insertSheet(SHEET_NAME);
    ensureHeaders_(sh);
  }

  if (isRegister && wa.value && duplicateExists_(sh, wa.value, email)) {
    return { status: 'error', message: 'Nomor WhatsApp atau email sudah terdaftar. Gunakan akun lain.' };
  }

  // --- 5. Timestamp server (WITA) ---
  const now = new Date();
  const tanggal = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const waktu = Utilities.formatDate(now, TZ, 'HH:mm') + ' WITA';

  const id = (p.session_id && String(p.session_id).trim()) || ('SES-' + tanggal.replace(/-/g, '') + '-' + randId_());
  const uid = (p.user_id && String(p.user_id).trim()) || ('USR-' + randId_());

  const rec = {
    session_id: id,
    user_id: uid,
    nama_lengkap: nama || (p.nama_lengkap ? String(p.nama_lengkap) : ''),
    nomor_wa: wa.value,
    email_gmail: email,
    tanggal: tanggal,
    waktu_akses: waktu,
    sumber_trafik: clean_(p.sumber_trafik) || 'Direct',
    perangkat: clean_(p.perangkat) || detectDevice_(),
    bahasa_pilihan: clean_(p.bahasa_pilihan) || 'id',
    mode_interaksi: clean_(p.mode_interaksi) || 'chat',
    kategori_mood: clean_(p.kategori_mood) || 'def',
    filter_preferensi: clean_(p.filter_preferensi),
    jumlah_interaksi: num_(p.jumlah_interaksi),
    durasi_sesi_detik: num_(p.durasi_sesi_detik),
    menu_direkomendasikan: clean_(p.menu_direkomendasikan),
    merchant_tujuan: clean_(p.merchant_tujuan),
    klik_order: clean_(p.klik_order) || 'Tidak',
    platform_tujuan: clean_(p.platform_tujuan) || '-',
    status_langganan: isPay ? 'Menunggu'
      : (clean_(p.status_langganan) || (action === 'daftar' ? 'Aktif' : 'Nonaktif')),
    paket_langganan: clean_(p.paket_langganan) || 'Free',
    tgl_mulai_langganan: clean_(p.tgl_mulai_langganan),
    tgl_berakhir_langganan: clean_(p.tgl_berakhir_langganan),
    metode_pembayaran: clean_(p.metode_pembayaran) || (isPay ? 'QRIS' : '-'),
    status_perpanjangan: clean_(p.status_perpanjangan) || '-',
    pendapatan_langganan_rp: num_(p.pendapatan_langganan_rp),
    estimasi_komisi_afiliasi_rp: num_(p.estimasi_komisi_afiliasi_rp),
    biaya_api_sesi_rp: num_(p.biaya_api_sesi_rp),
    titik_putus_terakhir: clean_(p.titik_putus_terakhir) || '-'
  };

  if (action !== 'cek') writeRow_(sh, rec);

  return {
    status: 'success',
    message: action === 'cek' ? 'Data valid, siap disimpan.'
      : action === 'bayar' ? 'Klaim pembayaran tercatat. Menunggu verifikasi pemilik.'
      : action === 'daftar' ? 'Pendaftaran berhasil. Data tersimpan.'
      : 'Kunjungan tercatat.',
    data: {
      session_id: id, user_id: uid, tanggal: tanggal, waktu_akses: waktu,
      nomor_wa: wa.value, email_gmail: email, row: sh.getLastRow()
    }
  };
}

/** Normalisasi WA: terima 08xx atau 628xx → kembalikan 628xx */
function normalizeWa_(raw) {
  const s = String(raw || '').trim();
  // boleh angka, spasi, strip, titik, kurung, + — tapi TIDAK boleh huruf/simbol lain
  if (/[A-Za-z]/.test(s)) return { ok: false, message: 'Nomor WhatsApp tidak boleh mengandung huruf.' };
  if (/[^0-9+\s().\-]/.test(s)) return { ok: false, message: 'Nomor WhatsApp mengandung simbol tidak valid.' };
  const d = s.replace(/\D/g, ''); // digits only
  // panjang 10–13 digit di input (sebelum normalisasi)
  if (d.length < 10 || d.length > 13) {
    return { ok: false, message: 'Panjang nomor WhatsApp tidak valid (10–13 digit angka).' };
  }
  let out;
  if (/^08/.test(d)) {
    out = '62' + d.slice(1);
  } else if (/^628/.test(d)) {
    out = d;
  } else {
    return { ok: false, message: 'Nomor WhatsApp harus diawali 08 atau 628.' };
  }
  if (!/^628\d{8,11}$/.test(out)) {
    return { ok: false, message: 'Nomor WhatsApp tidak valid setelah dinormalisasi.' };
  }
  return { ok: true, value: out };
}

/** Cek duplikat berdasarkan nomor WA atau email (dicari lewat nama kolom) */
function duplicateExists_(sh, wa, email) {
  const last = sh.getLastRow();
  if (last < 2) return false;
  const c = cols_(sh);
  if (!c.wa && !c.email) return false;
  const width = Math.max(sh.getLastColumn(), 1);
  const range = sh.getRange(2, 1, last - 1, width).getValues();
  for (let i = 0; i < range.length; i++) {
    const rowWa = c.wa ? String(range[i][c.wa - 1] || '').trim() : '';
    const rowMail = c.email ? String(range[i][c.email - 1] || '').trim().toLowerCase() : '';
    if ((wa && rowWa === wa) || (email && rowMail === email)) return true;
  }
  return false;
}

function clean_(v) { return v == null ? '' : String(v).trim(); }
function num_(v) { const n = Number(v); return isFinite(n) && v !== '' ? n : 0; }
function randId_() { return Math.random().toString(36).slice(2, 8).toUpperCase(); }
function detectDevice_() { return 'Mobile'; }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
