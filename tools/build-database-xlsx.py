"""Bangun ulang 'Database Pengunjung & Langganan CraveMood.xlsx'.

Hasilnya cermin dari AppsScript_CraveMood.gs:
  • Data_Pengunjung  29 kolom + sisa_hari, dropdown, warna otomatis
  • Daftar_Paket     master paket (Free / 1 / 3 / 12 bulan) + harga
  • Dashboard        KPI + rincian per paket

Jalankan: python tools/build-database-xlsx.py
"""
from datetime import date
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule

OUT = 'Database Pengunjung & Langganan CraveMood.xlsx'

INK = '3A2142'
CREAM = 'FFF8EF'
PINK = 'FFD9E7'
GOLD = 'FFE9B8'
MINT = 'D9F5EA'
RED = 'FFD6D6'
GREY = 'ECECF2'
AMBER = 'FFE8C2'

HEADERS = [
    'session_id', 'user_id', 'nama_lengkap', 'nomor_wa', 'email_gmail', 'tanggal',
    'waktu_akses', 'sumber_trafik', 'perangkat', 'bahasa_pilihan', 'mode_interaksi',
    'kategori_mood', 'filter_preferensi', 'jumlah_interaksi', 'durasi_sesi_detik',
    'menu_direkomendasikan', 'merchant_tujuan', 'klik_order', 'platform_tujuan',
    'status_langganan', 'paket_langganan', 'tgl_mulai_langganan', 'tgl_berakhir_langganan',
    'metode_pembayaran', 'status_perpanjangan', 'pendapatan_langganan_rp',
    'estimasi_komisi_afiliasi_rp', 'biaya_api_sesi_rp', 'titik_putus_terakhir',
    'sisa_hari',
]

PAKET = [
    ('Free', 'Free', 0, 0, 0, 'Tanpa langganan — akses dasar'),
    ('1 Bulan', '1 Bulan', 1, 30, 19000, 'Paket bulanan'),
    ('3 Bulan', '3 Bulan', 3, 90, 49000, 'Paling populer'),
    ('12 Bulan', '12 Bulan', 12, 365, 169000, 'Paling hemat'),
]

# session, nama, wa, tanggal, jam, trafik, device, lang, mode, mood, filter,
# interaksi, durasi, menu, merchant, klik, platform, status, paket, mulai, akhir,
# metode, perpanjang, pendapatan, komisi, biaya, titik
ROWS = [
    ('SES-20261125-0001', 'Andi Pratama', '6281212345678', 'andi.pratama@gmail.com', '2026-11-25', '09:14',
     'Instagram', 'Mobile', 'id', 'chat', 'senang', 'pedas', 14, 326, 'Coto Makassar', 'Coto Makassar HN',
     'Ya', 'ShopeeFood', 'Aktif', '12 Bulan', date(2026, 11, 1), date(2027, 11, 1), 'QRIS', 'Manual', 169000, 2950, 480, 'checkout_pembayaran'),
    ('SES-20261125-0002', 'Nurul Aini', '6281312345678', 'nurul.aini@gmail.com', '2026-11-25', '11:42',
     'TikTok', 'Mobile', 'id', 'chat', 'bingung', 'murah', 9, 214, 'Pisang Epe', 'Pisang Kembung HN',
     'Tidak', '-', 'Aktif', 'Free', None, None, '-', '-', 0, 0, 320, 'pilih_mood'),
    ('SES-20261126-0003', 'Rizky Mahendra', '6281812345678', 'rizky.mahendra@gmail.com', '2026-11-26', '13:05',
     'Google', 'Desktop', 'en', 'rekomendasi', 'lapar', 'manis', 21, 512, 'Konro Bakar', 'Konro Bakar Lao Para',
     'Ya', 'GrabFood', 'Aktif', '3 Bulan', date(2026, 11, 20), date(2027, 2, 20), 'QRIS', 'Manual', 49000, 2950, 520, '-'),
    ('SES-20261126-0004', 'Siti Rahma', '6282112345678', 'siti.rahma@gmail.com', '2026-11-26', '16:20',
     'WhatsApp', 'Mobile', 'id', 'chat', 'sedih', 'hangat', 12, 288, 'Sop Konro', 'Sop Konro Ratna',
     'Tidak', '-', 'Aktif', '1 Bulan', date(2026, 11, 26), date(2026, 12, 26), 'QRIS', 'Manual', 19000, 0, 260, 'chat_selesai'),
    ('SES-20261127-0005', 'Budi Santoso', '6285712345678', 'budi.santoso@gmail.com', '2026-11-27', '08:03',
     'Instagram', 'Mobile', 'id', 'spin', 'lapar', 'pedas', 7, 156, 'Jalangkote', 'Jalangkote Hj. Hasnah',
     'Ya', 'GoFood', 'Aktif', '1 Bulan', date(2026, 11, 5), date(2026, 12, 5), 'QRIS', 'Otomatis', 19000, 1480, 190, 'checkout_pembayaran'),
    ('SES-20261127-0006', 'Dewi Lestari', '6289912345678', 'dewi.lestari@gmail.com', '2026-11-27', '10:47',
     'Google', 'Mobile', 'id', 'chat', 'marah', 'segar', 5, 132, 'Es Pisang Ijo', 'Es Pisang Ijo Dg. Naba',
     'Tidak', '-', 'Kadaluarsa', '1 Bulan', date(2026, 10, 10), date(2026, 11, 10), 'QRIS', 'Manual', 19000, 0, 140, 'pilih_mood'),
    ('SES-20261128-0007', 'Fajar Nugroho', '6287812345678', 'fajar.nugroho@gmail.com', '2026-11-28', '14:11',
     'Direct', 'Desktop', 'en', 'rekomendasi', 'def', 'murah', 18, 401, 'Pallubasa', 'Pallubasa Serigala',
     'Ya', 'GrabFood', 'Nonaktif', '3 Bulan', date(2026, 8, 1), date(2026, 11, 1), 'Transfer Bank', 'Manual', 49000, 2210, 380, '-'),
    ('SES-20261128-0008', 'Ayu Wulandari', '6281912345678', 'ayu.wulandari@gmail.com', '2026-11-28', '19:35',
     'TikTok', 'Mobile', 'id', 'chat', 'senang', 'manis', 11, 245, 'Nasu Meti', 'Nasu Meti Bu Tini',
     'Tidak', '-', 'Aktif', 'Free', None, None, '-', '-', 0, 0, 210, 'chat_selesai'),
    ('SES-20261129-0009', 'Hendra Wijaya', '6281212398765', 'hendra.wijaya@gmail.com', '2026-11-29', '07:52',
     'Google', 'Mobile', 'id', 'chat', 'lapar', 'hangat', 16, 372, 'Coto Makassar', 'Coto Makassar HN',
     'Ya', 'ShopeeFood', 'Aktif', '12 Bulan', date(2026, 1, 15), date(2027, 1, 15), 'QRIS', 'Otomatis', 169000, 3120, 450, 'checkout_pembayaran'),
    ('SES-20261129-0010', 'Maya Sari', '6281345678912', 'maya.sari@gmail.com', '2026-11-29', '09:10',
     'WhatsApp', 'Mobile', 'id', 'spin', 'bingung', 'pedas', 8, 178, 'Ayam Palekko', 'Ayam Palekko Pak Harto',
     'Ya', 'GoFood', 'Aktif', '3 Bulan', date(2026, 9, 1), date(2026, 12, 1), 'QRIS', 'Manual', 49000, 960, 230, 'checkout_pembayaran'),
]


def style_header(ws, ncol, height=34):
    ws.row_dimensions[1].height = height
    for c in range(1, ncol + 1):
        cell = ws.cell(row=1, column=c)
        cell.font = Font(bold=True, color='FFFFFF', size=10)
        cell.fill = PatternFill('solid', fgColor=INK)
        cell.alignment = Alignment(vertical='center', wrap_text=True, horizontal='center')


thin = Side(style='thin', color=PINK)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)

wb = Workbook()

# ---------------------------------------------------------------- Data_Pengunjung
ws = wb.active
ws.title = 'Data_Pengunjung'
ws.append(HEADERS)
style_header(ws, len(HEADERS))

for i, r in enumerate(ROWS, start=2):
    (sid, nama, wa, mail, tgl, jam, trafik, dev, lang, mode, mood, filt,
     inter, durasi, menu, merchant, klik, plat, status, paket, mulai, akhir,
     metode, perpanjang, pendapatan, komisi, biaya, titik) = r
    uid = 'USR-%04d' % (i - 1)
    ws.append([
        sid, uid, nama, wa, mail, tgl, jam + ' WITA', trafik, dev, lang, mode, mood, filt,
        inter, durasi, menu, merchant, klik, plat, status, paket, mulai, akhir,
        metode, perpanjang, pendapatan, komisi, biaya, titik,
        f'=IF(OR($U{i}="",$U{i}="Free",$W{i}=""),"",$W{i}-TODAY())',
    ])

last_row = len(ROWS) + 1
LIMIT = 2000

# format angka & tanggal
for row in range(2, last_row + 1):
    for col in (22, 23):
        ws.cell(row=row, column=col).number_format = 'yyyy-mm-dd'
        ws.cell(row=row, column=col).alignment = Alignment(horizontal='center')
    for col in (26, 27, 28):
        ws.cell(row=row, column=col).number_format = '"Rp" #,##0'
    for col in range(1, len(HEADERS) + 1):
        ws.cell(row=row, column=col).border = BOX
        ws.cell(row=row, column=col).font = Font(size=10, color=INK)
    ws.cell(row=row, column=30).alignment = Alignment(horizontal='center')
    ws.cell(row=row, column=30).number_format = '0'

widths = {
    'A': 20, 'B': 10, 'C': 18, 'D': 15, 'E': 26, 'F': 12, 'G': 12, 'H': 12,
    'I': 10, 'J': 8, 'K': 12, 'L': 11, 'M': 11, 'N': 10, 'O': 10, 'P': 18,
    'Q': 22, 'R': 9, 'S': 13, 'T': 14, 'U': 11, 'V': 12, 'W': 12, 'X': 13,
    'Y': 13, 'Z': 14, 'AA': 15, 'AB': 13, 'AC': 20, 'AD': 10,
}
for col, w in widths.items():
    ws.column_dimensions[col].width = w

ws.freeze_panes = 'C2'
ws.auto_filter.ref = 'A1:AD%d' % LIMIT

# ---------------------------------------------------------------- dropdown
def add_dv(formula, cells, title, prompt):
    dv = DataValidation(type='list', formula1=formula, allow_blank=True,
                        showErrorMessage=True, errorStyle='stop',
                        errorTitle='Nilai tidak valid', error=prompt,
                        promptTitle=title, prompt=prompt, showInputMessage=True)
    ws.add_data_validation(dv)
    dv.add(cells)
    return dv


add_dv("'Daftar_Paket'!$A$2:$A$5", 'U2:U%d' % LIMIT, 'Paket langganan',
       'Pilih: Free / 1 Bulan / 3 Bulan / 12 Bulan')
add_dv('"Aktif,Menunggu,Kadaluarsa,Nonaktif,Trial"', 'T2:T%d' % LIMIT, 'Status langganan',
       'Aktif = berjalan, Menunggu = klaim bayar belum disetujui')
add_dv('"Ya,Tidak"', 'R2:R%d' % LIMIT, 'Klik order', 'Apakah user klik tombol order?')
add_dv('"ShopeeFood,GrabFood,GoFood,-"', 'S2:S%d' % LIMIT, 'Platform', 'Platform order tujuan')
add_dv('"QRIS,GoPay,OVO,DANA,ShopeePay,Transfer Bank,-"', 'X2:X%d' % LIMIT,
       'Metode bayar', 'Metode pembayaran langganan')
add_dv('"Otomatis,Manual,-"', 'Y2:Y%d' % LIMIT, 'Perpanjangan', 'Otomatis atau manual')

# ---------------------------------------------------------------- warna otomatis
def rule_text(rng, text, bg, fg):
    ws.conditional_formatting.add(rng, CellIsRule(
        operator='equal', formula=['"%s"' % text],
        fill=PatternFill('solid', fgColor=bg), font=Font(color=fg, bold=True)))


rule_text('T2:T%d' % LIMIT, 'Aktif', MINT, '145C43')
rule_text('T2:T%d' % LIMIT, 'Menunggu', AMBER, '7A4B00')
rule_text('T2:T%d' % LIMIT, 'Kadaluarsa', RED, '8A1F2D')
rule_text('T2:T%d' % LIMIT, 'Nonaktif', GREY, '6B6478')
rule_text('T2:T%d' % LIMIT, 'Trial', AMBER, '7A4B00')

rule_text('U2:U%d' % LIMIT, 'Free', GREY, '6B6478')
for p in ('1 Bulan', '3 Bulan', '12 Bulan'):
    rule_text('U2:U%d' % LIMIT, p, GOLD, '6B4700')

# akan berakhir <= 7 hari
ws.conditional_formatting.add('W2:W%d' % LIMIT, FormulaRule(
    formula=['AND($W2<>"",$W2>=TODAY(),$W2-TODAY()<=7)'],
    fill=PatternFill('solid', fgColor=AMBER), font=Font(color='7A4B00', bold=True)))

# sisa hari menipis
ws.conditional_formatting.add('AD2:AD%d' % LIMIT, FormulaRule(
    formula=['AND($AD2<>"",$AD2>=0,$AD2<=7)'],
    fill=PatternFill('solid', fgColor=AMBER), font=Font(color='7A4B00', bold=True)))
ws.conditional_formatting.add('AD2:AD%d' % LIMIT, FormulaRule(
    formula=['AND($AD2<>"",$AD2<0)'],
    fill=PatternFill('solid', fgColor=RED), font=Font(color='8A1F2D')))

# nominal tidak cocok dengan harga paket
ws.conditional_formatting.add('Z2:Z%d' % LIMIT, FormulaRule(
    formula=['AND($U2<>"",$U2<>"Free",$Z2<>IFERROR(VLOOKUP($U2,Daftar_Paket!$A$2:$E$5,5,FALSE),$Z2))'],
    fill=PatternFill('solid', fgColor=RED), font=Font(color='8A1F2D', bold=True)))

# ---------------------------------------------------------------- Daftar_Paket
pk = wb.create_sheet('Daftar_Paket')
pk.append(['Kode', 'Nama Paket', 'Durasi (bulan)', 'Durasi (hari)', 'Harga (Rp)', 'Catatan'])
style_header(pk, 6, height=30)
for r in PAKET:
    pk.append(list(r))
for row in range(2, 2 + len(PAKET)):
    pk.cell(row=row, column=1).font = Font(bold=True, color=INK, size=10)
    pk.cell(row=row, column=5).number_format = '"Rp" #,##0'
    for c in range(1, 7):
        pk.cell(row=row, column=c).border = BOX
        pk.cell(row=row, column=c).font = Font(size=10, color=INK,
                                              bold=(c == 1))
    if pk.cell(row=row, column=1).value == 'Free':
        for c in range(1, 7):
            pk.cell(row=row, column=c).fill = PatternFill('solid', fgColor=GREY)
    else:
        pk.cell(row=row, column=5).fill = PatternFill('solid', fgColor=GOLD)

for col, w in {'A': 12, 'B': 14, 'C': 15, 'D': 14, 'E': 13, 'F': 34}.items():
    pk.column_dimensions[col].width = w
pk.freeze_panes = 'A2'
pk.sheet_view.showGridLines = False

pk['A8'] = 'Ubah harga di kolom E. Dropdown di Data_Pengunjung dan dashboard '
pk['A8'].font = Font(italic=True, size=9, color='7D6683')
pk['A9'] = 'otomatis mengikuti — tidak perlu menyentuh rumus.'
pk['A9'].font = Font(italic=True, size=9, color='7D6683')

# ---------------------------------------------------------------- Dashboard
d = wb.create_sheet('Dashboard_Ringkasan')
d.sheet_view.showGridLines = False
D = "'Data_Pengunjung'!"


def rng(col):
    return '%s$%s$2:$%s$%d' % (D, col, col, LIMIT)


d.merge_cells('A1:D1')
d['A1'] = 'Dashboard Ringkasan — CraveMood'
d['A1'].font = Font(bold=True, size=15, color='FFFFFF')
d['A1'].fill = PatternFill('solid', fgColor=INK)
d['A1'].alignment = Alignment(vertical='center', indent=1)
d.row_dimensions[1].height = 40

d['A2'] = 'Diperbarui'
d['A2'].font = Font(bold=True, color=INK)
d['B2'] = '=TEXT(NOW(),"dd/mm/yyyy hh:mm")'
d['B2'].font = Font(color=INK)

d['A4'] = 'Ringkasan'
d['A4'].font = Font(bold=True, size=12, color=INK)

d['A5'], d['B5'] = 'Metrik', 'Nilai'
for c in ('A5', 'B5'):
    d[c].font = Font(bold=True, color='FFFFFF')
    d[c].fill = PatternFill('solid', fgColor=INK)

metrics = [
    ('Total Sesi Kunjungan', '=COUNTA(%s)' % rng('A'), '#,##0'),
    # COUNTUNIQUE hanya ada di Google Sheets; versi portabel ini jalan di Excel juga
    ('Total Pengguna Unik Terdaftar',
     '=SUMPRODUCT((%s<>"")/COUNTIF(%s,%s&""))' % (rng('B'), rng('B'), rng('B')), '#,##0'),
    ('Conversion Rate Klik Order', '=IFERROR(COUNTIF(%s,"Ya")/COUNTA(%s),0)' % (rng('R'), rng('A')), '0.00%'),
    ('Pelanggan Berbayar Aktif', '=COUNTIFS(%s,"Aktif",%s,"<>Free",%s,"<>")' % (rng('T'), rng('U'), rng('U')), '#,##0'),
    ('Pelanggan Free Aktif', '=COUNTIFS(%s,"Aktif",%s,"Free")' % (rng('T'), rng('U')), '#,##0'),
    ('Akan Berakhir ≤ 7 Hari', '=COUNTIFS(%s,"Aktif",%s,">="&TODAY(),%s,"<="&TODAY()+7)' % (rng('T'), rng('W'), rng('W')), '#,##0'),
    ('Total Pendapatan Langganan', '=SUM(%s)' % rng('Z'), '"Rp" #,##0'),
    ('Total Estimasi Komisi Afiliasi', '=SUM(%s)' % rng('AA'), '"Rp" #,##0'),
    ('Total Biaya API Variabel', '=SUM(%s)' % rng('AB'), '"Rp" #,##0'),
    ('Laba Kotor Operasional', '=SUM(%s)+SUM(%s)-SUM(%s)' % (rng('Z'), rng('AA'), rng('AB')), '"Rp" #,##0'),
]
row = 6
for label, formula, fmt in metrics:
    d.cell(row=row, column=1, value=label).font = Font(size=10, color=INK)
    c = d.cell(row=row, column=2, value=formula)
    c.number_format = fmt
    c.font = Font(size=10, bold=True, color=INK)
    c.alignment = Alignment(horizontal='right')
    for col in (1, 2):
        d.cell(row=row, column=col).border = BOX
    if row % 2 == 1:
        for col in (1, 2):
            d.cell(row=row, column=col).fill = PatternFill('solid', fgColor=CREAM)
    row += 1

row += 1
d.cell(row=row, column=1, value='Rincian per Paket').font = Font(bold=True, size=12, color=INK)
row += 1
for col, val in ((1, 'Paket'), (2, 'Pelanggan Aktif'), (3, 'Pendapatan')):
    c = d.cell(row=row, column=col, value=val)
    c.font = Font(bold=True, color='FFFFFF')
    c.fill = PatternFill('solid', fgColor=INK)
    c.border = BOX
first = row + 1
for kode, _nama, _b, _h, harga, _c in PAKET:
    row += 1
    d.cell(row=row, column=1, value=kode).font = Font(bold=True, color=INK, size=10)
    c2 = d.cell(row=row, column=2,
                value='=COUNTIFS(%s,"%s",%s,"Aktif")' % (rng('U'), kode, rng('T')))
    c2.number_format = '#,##0'
    c2.alignment = Alignment(horizontal='right')
    c3 = d.cell(row=row, column=3,
                value='=SUMIF(%s,"%s",%s)' % (rng('U'), kode, rng('Z')))
    c3.number_format = '"Rp" #,##0'
    c3.alignment = Alignment(horizontal='right')
    if kode == 'Free':
        for col in (1, 2, 3):
            d.cell(row=row, column=col).fill = PatternFill('solid', fgColor=GREY)
    for col in (1, 2, 3):
        d.cell(row=row, column=col).border = BOX

row += 1
d.cell(row=row, column=1, value='Total').font = Font(bold=True, color=INK)
d.cell(row=row, column=2, value='=SUM(B%d:B%d)' % (first, row - 1)).number_format = '#,##0'
d.cell(row=row, column=3, value='=SUM(C%d:C%d)' % (first, row - 1)).number_format = '"Rp" #,##0'
for col in (1, 2, 3):
    d.cell(row=row, column=col).font = Font(bold=True, color=INK)
    d.cell(row=row, column=col).fill = PatternFill('solid', fgColor=GOLD)
    d.cell(row=row, column=col).border = BOX
d.cell(row=row, column=2).alignment = Alignment(horizontal='right')
d.cell(row=row, column=3).alignment = Alignment(horizontal='right')

d.column_dimensions['A'].width = 34
d.column_dimensions['B'].width = 18
d.column_dimensions['C'].width = 18
d.column_dimensions['D'].width = 4
d.freeze_panes = 'A3'

wb.active = 0
wb.save(OUT)
print('saved', OUT, '| rows', last_row, '| sheets', wb.sheetnames)
