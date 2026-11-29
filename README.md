# CraveMood 🍡

**Makan sesuai moodmu.** Cimo — maskot bulat pink — bantu kamu memilih makanan khas Makassar
berdasarkan perasaan hari ini. Satu file `index.html` yang benar-benar berfungsi: spinner acak,
live chat curhat, suara 5 pilihan, keranjang, dan bagikan ke sosial media.

Desain diambil 1:1 dari dokumen mockup (`CraveMood – Mockup Desain (Done).html`): palet, maskot Cimo
(SVG), tipografi Fredoka + Nunito, pola titik, dan seluruh komponen kartu.

**Live:** https://cravemood.apps.workbuddy.host/?sharecode=NG6DCXKIRE
**Developer console:** https://cravemood.apps.workbuddy.host/dev.html
**Repo:** https://github.com/faturrahman224477-create/cravemood

---

## Dua aplikasi, satu database

| File | Untuk siapa | Isi |
|---|---|---|
| `index.html` | **Pengguna umum** | Pengalaman penuh: mood, spinner, chat, keranjang, share, install PWA. Tidak ada setting developer, tidak ada API key. |
| `dev.html` | **Kamu (developer)** | Console: ringkasan statistik, tabel pengguna/mood/pesanan/chat/spinner, ekspor JSON & CSV, pengaturan Otak Cimo (AI), status server. |

Keduanya membaca database yang sama. Kunci AI **tidak pernah** dikirim ke browser pengguna:
`dev.html` menyimpannya ke server (`/api/ai/config`), dan aplikasi publik memanggil
`/api/ai` sebagai proxy. Kalau kunci kosong, chat tetap jalan dengan mesin lokal Cimo.

Masuk ke console dengan kunci admin — default **`cimo2026`** (ubah lewat env `ADMIN_KEY`).
`dev.html` juga diberi `noindex` supaya tidak muncul di mesin pencari.

---

## 1. Fitur yang diminta → sudah jalan

| # | Permintaan | Implementasi |
|---|---|---|
| 1 | Beranda, Spinner, Chat di dashboard berbeda | Router hash 6 halaman terpisah (`#/beranda`, `#/spinner`, `#/chat`, `#/pesanan`, `#/recap`, `#/profil`). Hanya satu view di DOM → tidak memanjang ke bawah. |
| 2 | Suara Cimo lebih natural, 5 opsi, intonasi, bahasa Mandarin/Inggris/Hindi | 5 profil suara (Lembut, Ceria, Tenang, Energik, Hangat), slider kecepatan + intonasi + volume, bahasa suara ID/EN/中文/हिन्दी. Ucapan dipecah per frasa dengan jeda & variasi pitch. **Intonasi ikut mood yang ditekan** — sedih/capek lebih pelan & rendah, senang lebih cepat & tinggi. |
| 3 | Bunyi klik saat menambah makanan | `SFX` Web Audio API — bunyi *pop* sintetis (tanpa file audio), plus tick saat roda berputar dan chime saat berhasil. Bisa dimatikan di Profil. |
| 4 | Chat relevan & nyambung, seperti sahabat | Engine NLU lokal: normalisasi slang → analisis sentimen → deteksi emosi → 8 topik → skoring 40+ intent → memori percakapan (topik, tren mood, pertanyaan tertunda). Bisa di-upgrade ke LLM asli dengan API key. |
| 5 | Bagikan ke Instagram & sosial media benar-benar berfungsi | Kartu dibuat di `<canvas>` (1080×1350 PNG), lalu Web Share API (files) → panel bagikan HP berisi Instagram, atau unduh + salin caption. WhatsApp/Telegram/X/Facebook memakai intent URL asli. |
| 6 | Lokasi 7 jalan | Jalan Raya Pendidikan, Mapala, Yusuf Daeng Ngawing, Hertasning, Tidung Mariolo, Monumen Emmy Saelan, Tidung Raya — dengan koordinat asli Makassar untuk hitung jarak. |
| F1 | Cimo Spinner Acak | Roda 8 segmen `conic-gradient`, animasi 4,6 s, hasil + riwayat putaran + langsung tambah ke keranjang. |
| F2 | Cimo interaktif bisa dipindah | Maskot melayang yang bisa di-drag ke mana saja (pointer events, posisi tersimpan), klik = buka chat, dobel klik = reset posisi. |
| F3 | Bahasa Indonesia, Inggris, Mandarin, Hindi | 4 bahasa untuk seluruh UI + balasan chat + suara. |
| F4 | Cimo Live Chat ala Siri | Chat layar penuh, indikator mengetik, quick reply, mikrofon (Web Speech API), tombol speaker, balasan dibacakan. |
| F5 | Recap mood yang jujur + bisa dibagikan | Kalender mulai **kosong** untuk akun baru — tidak ada data demo, tidak ada mood yang dicatat otomatis saat buka aplikasi. Hari baru muncul setelah user menekan mood. Panah **‹ ›** di atas kalender menelusuri bulan-bulan sebelumnya (tidak bisa ke masa depan); statistik, grafik batang, dan kartu share ikut bulan yang sedang dibuka. Tombol *Bagikan recap* membuka dua pilihan kartu 4:5 (1080×1350): **Emosi hari ini** (mood + rekomendasi) dan **Kalender** (bulan yang sedang dilihat). |
| F6 | Masukkan makanan asli + link, gambar, toko, jarak, harga | 28 menu dari `DATASET (1).xlsx`, dipetakan ke mood-nya: senang 7, bingung 8, sedih 7, marah 6. Tiap kartu menampilkan **foto produk asli** (28/28 menu), nama toko + area, perkiraan jarak, dan rentang harga. Tombol pesan memakai **link persis dari dataset** — termasuk ShopeeFood, karena tautan itu sumber komisi afiliasi. Platform yang memang tidak punya link di dataset tampil redup. Jarak dihitung dari koordinat toko, jadi berubah saat jalan di dropdown diganti. |

---

## 2. Struktur

```
index.html            ← build publik, siap deploy (semua CSS+JS inline)
dev.html              ← build developer console
src/
  template.html       shell aplikasi publik
  dev-template.html   shell developer console
  style.css           design system dari mockup
  mascot.js           Cimo SVG (7 mood + kostum) & ilustrasi makanan
  food.js             ilustrasi makanan: 6 palet × 10 bentuk, digambar sebagai SVG
  photos.js           peta id menu → img/menu/<id>.jpg (dibuat otomatis, jangan diedit)
  links.js            peta id menu → link pesan yang sudah diperiksa (dibuat otomatis)
  data.js             7 jalan, 28 menu, 6 mood, i18n 4 bahasa, kalimat per mood
  db.js               lapisan database (remote API / localStorage)
  voice.js            5 profil suara + prosodi per mood + Web Audio SFX
  chat.js             mesin percakapan (NLU, sentimen, memori, AI opsional)
  app.js              router, view, keranjang, spinner, share, install PWA
  dev.js              console: tabel database, statistik, konfigurasi AI
build.mjs             gabungkan src/* → index.html + dev.html
img/menu/*.jpg        foto produk asli 720×405 (diambil dari link pesanan)
server/server.js      API + database + proxy AI (Node, tanpa dependensi)
db/schema.sql         skema PostgreSQL/Supabase
db/seed.json          contoh isi database
db/snapshot-live.json ekspor database terakhir
db/csv/*.csv          users / moods / orders / chats / spins
```

Build ulang setelah mengubah `src/`:

```bash
node build.mjs
```

---

## 3. Menjalankan

**Cara tercepat** — buka `index.html` di browser. Semua fitur jalan, data tersimpan di
localStorage perangkat (mode statis, cocok untuk GitHub Pages).

**Mode database penuh** (data pendaftar terpusat):

```bash
node server/server.js
# → http://localhost:8787
```

Server menyajikan `index.html` sekaligus API. Frontend otomatis mendeteksi `/api/health`;
kalau ada, semua tulisan masuk ke `server/data/db.json`. Kalau tidak, jatuh ke localStorage.

| Endpoint | Fungsi |
|---|---|
| `GET  /api/health` | status + jumlah pendaftar |
| `POST /api/register` | daftar (nama, kontak, password, bahasa) |
| `POST /api/login` | masuk |
| `GET  /api/users` | daftar pendaftar (butuh `X-Admin-Key`) |
| `POST /api/mood` · `/api/order` · `/api/chat` · `/api/spin` | aktivitas |
| `GET  /api/export` | dump database (butuh admin key) |

Ganti kunci admin: `ADMIN_KEY=rahasia node server/server.js`.

---

## 4. Database & siapa saja yang mendaftar

**Semua data ada di `dev.html`** — buka console, masukkan kunci admin **`cimo2026`**.
Isinya: ringkasan statistik, tabel pengguna (nama, kontak, bahasa, tanggal daftar, jumlah
mood/order/chat/spin), catatan mood, pesanan, transkrip chat, riwayat spinner, plus ekspor
**JSON** dan **CSV** per tabel. Aplikasi publik (`index.html`) tidak menampilkan data siapa pun.

Dua mode:

1. **Statis (GitHub Pages)** — tabel disimpan di localStorage browser. Panel admin menampilkan
   pendaftar **di perangkat itu**. Ini batasan platform statis, bukan bug.
2. **Server** — jalankan `server/server.js`, semua pendaftar dari semua perangkat masuk ke satu
   database (`server/data/db.json`) dan panel admin menampilkan semuanya.

Skema relasional lengkap ada di `db/schema.sql` (users, moods, orders, chats, spins, view
`v_registrants`) untuk dipakai di Supabase/Postgres. Contoh data: `db/seed.json`.

Password disimpan sebagai hash: scrypt di server, SHA-256 + salt di browser.

---

## 5. Deploy

**Live sekarang:** https://cravemood.apps.workbuddy.host/?sharecode=NG6DCXKIRE
(dijalankan sebagai layanan HTTP Node, jadi `/api/*` aktif dan database-nya terpusat.)

**GitHub Pages.** Repo `faturrahman224477-create/cravemood` sudah ada, tetapi integrasi GitHub
di sesi ini hanya punya izin baca — jadi commit terakhir belum terdorong. Semua file sudah
di-commit di folder ini; tinggal satu perintah (kredensial GitHub kamu akan dipakai otomatis):

```bash
git push origin main
```

Setelah itu workflow `.github/workflows/pages.yml` membangun `index.html` dari `src/` dan
menerbitkannya. URL: `https://faturrahman224477-create.github.io/cravemood/`.
Manual: **Settings → Pages → Source: GitHub Actions**.

Untuk GitHub Pages (statis, tanpa server) aplikasi otomatis jatuh ke mode database lokal —
semua fitur tetap jalan, hanya daftar pendaftar tersimpan per perangkat. Ingin database
terpusat di GitHub Pages? Deploy `server/server.js` ke Railway/Render/Fly, lalu di `index.html`
set `window.CRAVEMOOD_API = 'https://api-kamu.example.com'` sebelum script utama.

---

## 6. Catatan teknis

**Foto menu.** `DATASET (1).xlsx` tidak punya kolom gambar — `url_tujuan`-nya deep-link ke
aplikasi pesan. Jadi foto diambil dari halaman yang dituju link itu:

| Sumber | Yang didapat |
|---|---|
| `gofood.link/a/…` | `<meta og:image>` = foto **produk** itu sendiri, plus `og:title` |
| `app.grab.com/s/…` | `og_image` di query redirect = foto toko |
| `spf.shopee.co.id/…` | tidak ada — halaman Shopee murni JavaScript |

Jebakannya: 12 menu memakai link GoFood yang sama (`VfmYteW` dipakai 8 menu). Kalau asal ambil,
delapan menu akan menampilkan satu foto yang sama. Karena itu satu URL hanya diberikan ke menu
yang namanya cocok dengan `og:title`; sisanya jatuh ke foto toko Grab. Foto yang kembar (sha1
sama) ditolak. Hasilnya 26/28 menu punya foto; **Nasi Goreng Paru** dan **Barongko Pisang Kukus**
tetap memakai ilustrasi karena link-nya hanya ShopeeFood.

```bash
node tools/fetch-menu-photos.mjs          # unduh + kompres ke img/menu/
node tools/fetch-menu-photos.mjs --force  # ambil ulang semua
```

Foto disimpan lokal (bukan hotlink ke CDN mereka) supaya tidak mati kalau URL berubah, dan
`<img onerror="this.remove()">` membuat ilustrasi SVG di belakangnya muncul lagi kalau file hilang
atau perangkat offline.

**Link pesanan = komisi afiliasi.** Semua URL dipakai **persis apa adanya** dari `DATASET (1).xlsx`,
termasuk 28 tautan `spf.shopee.co.id/*` yang menjadi sumber komisi. Tidak ada filter, rewrite, atau
penggantian dengan link pencarian. Hasil audit 29 Nov 2026:

- 28 menu unik (dataset punya 29 blok — "Lumpia Sayur" diduplikat dengan harga GoFood berbeda).
- 28 × 3 = 84 slot link; **0 perbedaan** antara `src/data.js` dan dataset (termasuk yang kosong).
- 28 ShopeeFood, 23 GoFood, 23 GrabFood; 8 sel kosong dan 1 sel bertanda `-` sengaja tidak dipasang.
- Baris 39 dataset bertanda `grabfood` tapi isinya URL GoFood — tetap dibaca sebagai GoFood agar
  tombol GrabFood tidak membuka halaman GoFood.

Catatan: membuka `spf.shopee.co.id/*` di **browser desktop** bisa menampilkan halaman 404 Shopee
karena halaman menu web-nya sudah dicabut; tautan afiliasinya sendiri sengaja dipertahankan.

**Harga.** Rentang dihitung dari semua harga valid di dataset per menu. 34 sel berisi nomor urut
baris Excel (11, 12, 17, 48, 90…), dua `0`, dan satu teks `"22.00"` dibuang sebagai sampah data.

**Suara.** Cimo memakai klip yang sudah dirender (bukan `SpeechSynthesis`), supaya suaranya
sama di semua perangkat. Setiap bahasa punya paketnya sendiri:

```
audio/cimo/            Indonesia  — en-US-EmmaMultilingualNeural, +20%, +60Hz
audio/cimo/en/         English    — en-US-EmmaMultilingualNeural, +18%, +55Hz
audio/cimo/zh/         中文        — zh-CN-XiaoxiaoNeural,        +12%, +25Hz
audio/cimo/hi/         हिन्दी       — hi-IN-SwaraNeural,           +12%, +20Hz
```

Tiap folder berisi `lines.json` (mood + baris tetap), `manifest.json` (balasan chat, kunci =
teks yang dinormalkan) dan klipnya. Saat bahasa UI diganti, `Voice.set('lang', …)` memuat paket
bahasa itu, dan Cimo langsung mengucapkan satu kalimat konfirmasi (`f_langok.mp3`) dalam bahasa
baru — jadi pergantiannya terdengar, bukan cuma terlihat di teks.

Klip nama makanan (`d_*.mp3`) masih disimpan per bahasa, tapi **tidak lagi disisipkan ke kalimat
mood**: bubble dan suaranya sekarang berakhir di "Ada menu buat kamu di bawah", karena kartu di
bawahnya sudah menampilkan nama + foto menu itu. `speakMood()` memainkan dua klip (`m_*_pre` +
`m_*_post`) dengan jeda satu kalimat, bukan tiga klip.

Pengecualiannya paket Indonesia: klip nama makanan tetap dibaca `ms-MY-YasminNeural` (lihat
`dishVoice` di `lines.json`), karena pelafalan nama Bugis–Makassar paling tepat di suara Melayu.
Generator memakai `DISH_VOICE`/`DISH_RATE`/`DISH_PITCH` untuk setiap entri `d_*.mp3`, jadi
menjalankan ulang paket Indonesia tidak akan menimpanya dengan suara Emma.

Paket yang gagal dimuat tidak di-cache: `getPack()` mencoba sekali lagi dengan cache-buster, dan
kalau tetap kosong entri itu dibuang supaya baris berikutnya mencoba lagi (deploy yang belum
selesai dulu bisa membuat Cimo diam sampai aplikasi di-reload).

Regenerasi:

```bash
python tools/gen-voice-edge.py              # Indonesia
CIMO_LANG=en python tools/gen-voice-edge.py # English
CIMO_LANG=zh python tools/gen-voice-edge.py # 中文
CIMO_LANG=hi python tools/gen-voice-edge.py # हिन्दी
node tools/check-voice-lang.mjs http://127.0.0.1:8787/   # cek semua paket
node tools/check-recap-voice.mjs http://127.0.0.1:8787/  # kalender + share + suara per bahasa
node tools/check-menu.mjs http://127.0.0.1:8787/         # data menu, ilustrasi, link, jarak
node tools/check-recap-months.mjs http://127.0.0.1:8787/ # navigasi bulan + dua kartu share
```

Saat menu berubah, `render-list.txt` dan `lines.json` harus ikut berubah — kalau tidak, Cimo
menyebut nama menu yang sudah tidak ada dan diam untuk menu baru. Generator sekarang membangun
ulang peta `dishes` dari `src/data.js` setiap kali paket Indonesia dirender, dan
`check-recap-voice.mjs` memastikan keempat bahasa punya klip untuk **semua** menu, bukan satu
menu contoh.

Kalau satu baris tidak punya klip, bahasa Indonesia tetap diam (suara sistem pernah bikin Cimo
terdengar robotik), sedangkan EN/中文/HI memakai suara sistem sebagai cadangan supaya tidak
hening sama sekali.

**Chat.** Tanpa API key, mesin lokal menangani ~40 intent (capek, sedih, marah, cemas, sepi,
patah hati, kerja, kuliah, uang, keluarga, teman, kesehatan, insecure, makan, dll) dengan memori
topik dan pertanyaan lanjutan. Untuk jawaban yang benar-benar bebas, isi kunci di **`dev.html` → Otak Cimo**.
Kunci disimpan di server dan dipakai lewat proxy `/api/ai`, jadi tidak pernah terekspos ke
browser pengguna. Kalau request gagal atau kunci kosong, chat otomatis kembali ke mesin lokal.

Format kompatibel OpenAI: OpenAI, Groq, Together, OpenRouter, atau endpoint lokal (Ollama/LM Studio)
— cukup ganti Base URL dan model.

**Bagikan ke Instagram.** Instagram tidak menerima upload langsung dari web. Tombol Instagram
memanggil Web Share API dengan file PNG — di HP, panel bagikan menampilkan Instagram dan kamu
tinggal pilih Story/Feed. Di desktop (tanpa dukungan file share) gambar diunduh dan caption
disalin, lalu tinggal unggah manual. Ini perilaku paling maksimal yang diizinkan platform.

**Privasi.** Tidak ada data yang dikirim ke mana pun kecuali kamu mengisi API key chat.
Semua tersimpan lokal atau di server milikmu.

---

## 7. Kredit

Desain & maskot: dokumen *CraveMood – Mockup Desain*. Font: Fredoka & Nunito (Google Fonts).
Data harga & jarak adalah perkiraan untuk demo, bukan harga resmi merchant.
