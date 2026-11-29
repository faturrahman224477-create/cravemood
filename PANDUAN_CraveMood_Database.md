# Sheet "DATABASE PENGGUNA CRAVEMOOD" — STATUS: SUDAH TERHUBUNG

Sheet: <https://docs.google.com/spreadsheets/d/1_np192gRgODOvtFTkgYZiZS6t8pe1H_ms7DyZRjBcwY/edit>

Website: <https://faturrahman224477-create.github.io/cravemood/>

## Yang sudah jalan (terverifikasi 26 Nov 2026)

Webhook Apps Script sudah dipasang di `src/app.js`:

```
SHEET_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbyc.../exec'
```

Sudah diuji end-to-end (bukan simulasi):

- pendaftaran dari browser sungguhan → baris masuk ke `Data_Pengunjung`
- `waktu_akses` diisi **server** dalam WITA (contoh: `11:53 WITA`), bukan dari jam HP pengunjung
- nomor WA `08…` dinormalisasi otomatis jadi `628…`
- daftar ulang dengan WA yang sama → ditolak ("sudah terdaftar")

## Kapan baris ditulis

| Aksi di website     | Nilai kolom `status_langganan` | Catatan            |
| ------------------- | ------------------------------ | ------------------ |
| Daftar akun baru    | `Aktif`                        | + anti-duplikat WA |
| Masuk (login)       | `Nonaktif`                     | sesi baru          |
| Lanjut sebagai tamu | `Nonaktif`                     | nama `Tamu`        |

## Sisa 1 langkah opsional (±10 detik): tab Dashboard

Tab `Data_Pengunjung` dibuat otomatis oleh webhook. Tab `Dashboard_Ringkasan`  
(8 metrik) hanya dibuat oleh fungsi `setupSpreadsheet`.

Kalau tab `Dashboard_Ringkasan` **belum ada** di sheet kamu:

1. Buka sheet → **Extensions → Apps Script**
2. Di dropdown fungsi, pilih **`setupSpreadsheet`** → klik **Run**  
   (sudah pernah authorize, jadi langsung jalan tanpa dialog izin)
3. Selesai. Tab `Dashboard_Ringkasan` muncul dengan 8 metrik live.

Fungsi ini idempoten — header `Data_Pengunjung` ditulis ulang dengan isi yang sama,  
data pengunjung tidak tersentuh.

## Paket langganan: dropdown + isi otomatis

Kolom `paket_langganan` dan `status_langganan` sekarang **dropdown**, bukan  
ketikan bebas. Memilih paket langsung mengisi tanggal berakhir, status, dan  
pendapatan.

### Cara memasang (sekali saja, ±1 menit)

1. Buka sheet → **Extensions → Apps Script**
2. Hapus seluruh isi `Code.gs`, tempel isi `AppsScript_CraveMood.gs` dari repo → **Save**
3. Di dropdown fungsi pilih **`upgradeSpreadsheet`** → **Run**
4. Reload spreadsheet

Tidak perlu deploy ulang — webhook yang sudah jalan tidak tersentuh.

### Isi dropdown

| Kolom                     | Pilihan                                                   |
| ------------------------- | --------------------------------------------------------- |
| `paket_langganan` (U)     | Free · 1 Bulan · 3 Bulan · 12 Bulan                       |
| `status_langganan` (T)    | Aktif · Nonaktif · Kadaluarsa · Trial                     |
| `platform_tujuan` (S)     | ShopeeFood · GrabFood · GoFood · -                        |
| `metode_pembayaran` (X)   | QRIS · GoPay · OVO · DANA · ShopeePay · Transfer Bank · - |
| `status_perpanjangan` (Y) | Otomatis · Manual · -                                     |
| `klik_order` (R)          | Ya · Tidak                                                |

Daftar paket & harga ada di tab **`Daftar_Paket`**. Mengubah harga di sana  
otomatis mengubah validasi "nominal salah" dan angka dashboard — tidak ada  
rumus yang perlu diedit.

### Yang terjadi saat kamu pilih paket

| Aksi             | Hasil                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------- |
| Pilih `1 Bulan`  | `tgl_mulai` = hari ini (kalau kosong), `tgl_berakhir` = +1 bulan, `pendapatan` = 19.000, `status` = Aktif |
| Pilih `3 Bulan`  | +3 bulan, 49.000                                                                                          |
| Pilih `12 Bulan` | +12 bulan, 169.000                                                                                        |
| Pilih `Free`     | `tgl_berakhir` dikosongkan, `pendapatan` = 0                                                              |
| Ubah `tgl_mulai` | `tgl_berakhir` dan `status` dihitung ulang                                                                |

Tanggal dihitung seperti `EDATE`: 31 Jan + 1 bulan = 28/29 Feb (di-clamp ke  
akhir bulan, bukan melewati bulan).

### Warna otomatis

- `status` Aktif → hijau, Kadaluarsa → merah, Nonaktif → abu-abu, Trial → kuning
- `paket` Free → abu-abu, paket berbayar → emas
- `tgl_berakhir` ≤ 7 hari lagi → kuning
- `pendapatan` tidak sama dengan harga paket → merah (salah ketik nominal)
- kolom `sisa_hari` (AD) menghitung sendiri tiap hari

### Menu CraveMood

Setelah reload, muncul menu **CraveMood** di toolbar:

| Menu                          | Fungsi                                                             |
| ----------------------------- | ------------------------------------------------------------------ |
| Perbarui dropdown & dashboard | jalankan ulang `upgradeSpreadsheet`                                |
| Perbarui status dari tanggal  | yang sudah lewat jadi `Kadaluarsa` (Nonaktif/Trial tidak disentuh) |
| Rapikan paket lama            | `Premium` → `1 Bulan`                                              |
| Cek data                      | laporan baris bermasalah, tanpa mengubah apa pun                   |

### Kalau ingin menambah paket (mis. 6 Bulan)

Tambah satu baris di `const PAKET` dalam `AppsScript_CraveMood.gs`, Save, lalu  
jalankan **CraveMood → Perbarui dropdown & dashboard**. Dropdown, dashboard, dan  
aturan nominal ikut menyesuaikan.

## Menyetujui VIP setelah pembeli bayar

Status VIP **ditentukan di sheet**, bukan di HP pembeli. Aplikasi membaca  
`status_langganan` + `tgl_berakhir_langganan` setiap kali dibuka.

### Alur lengkapnya

| # | Siapa    | Yang terjadi                                                                                          |
| - | -------- | ----------------------------------------------------------------------------------------------------- |
| 1 | Pembeli  | Bayar QRIS, lalu tekan **"Saya sudah bayar"** → baris baru masuk dengan status `Menunggu` (kuning)    |
| 2 | Kamu     | Buka sheet, cari baris kuning itu, isi kolom `paket_langganan` → 1 Bulan / 3 Bulan / 12 Bulan         |
| 3 | Kamu     | Klik baris itu → menu **CraveMood → Setujui VIP baris terpilih**                                      |
| 4 | Otomatis | `tgl_mulai` = hari ini, `tgl_berakhir` = +1/+3/+12 bulan, nominal terisi, status jadi `Aktif` (hijau) |
| 5 | Pembeli  | Buka / reload aplikasi → VIP langsung aktif                                                           |

Langkah 3 juga bisa dilakukan manual: ubah `status_langganan` jadi `Aktif`.  
Begitu status diubah, tanggal dan nominal yang masih kosong ikut terisi.

**Mencabut VIP:** ubah `status_langganan` di baris persetujuan itu jadi  
`Nonaktif`. Jangan menambah baris baru — cukup ubah baris yang sama.

### Kenapa ada satu langkah manual

QRIS yang dipakai adalah **QRIS statis** — tidak ada tag nominal dan tidak ada  
notifikasi ke siapa pun saat uang masuk. Jadi sistem tidak bisa tahu sendiri  
kapan seseorang membayar; hanya kamu (atau bank) yang bisa melihat mutasi.

Kalau nanti mau benar-benar 0 langkah manual, perlu payment gateway yang punya  
webhook (Midtrans / Xendit / Duitku). Saat itu terjadi, tinggal ganti isi  
`action=bayar` supaya status langsung `Aktif` dari callback gateway — sisa  
alurnya (aplikasi membaca sheet) tidak perlu diubah.

### Kalau pembeli bilang sudah bayar tapi barisnya tidak muncul

- Pastikan dia menekan tombol **"Saya sudah bayar"**, bukan menutup aplikasi  
  setelah scan.
- Cek menu **CraveMood → Cek data**.
- Klaim hanya tercatat kalau webhook sudah versi 2 (lihat `SCRIPT_VER` di  
  `AppsScript_CraveMood.gs`). Versi 1 tidak mengenal aksi `bayar`.

## Catatan penting

- **Jangan menghapus header `email_gmail`.** Kalau sel E1 dihapus (Delete cells  
  → shift left), seluruh header bergeser satu kolom sementara data di bawahnya  
  tidak ikut — akibatnya kolom `paket_langganan` terbaca sebagai `Aktif`.  
  `upgradeSpreadsheet` akan mengembalikan urutan header yang benar, tapi lebih  
  aman tidak menyentuh baris 1.
- Sheet kamu punya tab kosong pertama (mis. `Sheet1`). Data masuk ke tab  
  **`Data_Pengunjung`**, bukan tab pertama itu. Hapus tab kosongnya kalau mengganggu.
- Baris 2–4 berisi data uji saya (`Tes Webhook Cimo`, `Tes Browser Cimo`, `Tes Live Cimo`).  
  Silakan hapus ketiganya — itu bukti bahwa penulisan benar-benar berhasil.
- Onboarding CraveMood mengumpulkan **nama + nomor WA + password**, bukan email.  
  Karena itu `email_gmail` boleh kosong; kalau diisi tetap wajib `@gmail.com`.

## Kenapa pakai JSONP, bukan fetch biasa

Apps Script tidak mengirim header CORS, sehingga `fetch()` tidak bisa membaca balasannya.  
Website memakai `<script>` (JSONP) ke `doGet` yang sudah mendukung `callback`.  
Keuntungannya: penulisan tetap terjadi **dan** browser bisa memastikan balasan  
`{"status":"success"}` — jadi kegagalan tidak lewat diam-diam (ada 2× retry otomatis).
