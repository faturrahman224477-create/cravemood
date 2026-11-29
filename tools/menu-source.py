# -*- coding: utf-8 -*-
"""The curated MENU table, and the only place the store coordinates live.

`DATASET (1).xlsx` has no distance column — just a free-text `Alamat`. Each
address was mapped once to an approximate Makassar coordinate below; the app
computes the real distance from the user's chosen street at runtime, so the
number on a card moves when the street changes.

Prices are the valid ones from the dataset: 34 rows carried an Excel row number
instead of a price, so those blocks take the price from a sibling platform row,
or the min/max range where the platforms genuinely differ.

Run it to print the `MENU` block, then paste the result into src/data.js.
    python tools/menu-source.py > tools/_menu.generated.js
"""
from collections import Counter
D = [
 ("espijo","Es Pisang Ijo","Warung Gerobak HIJAU",-5.1512,119.4520,30000,32000,"dessert",2,["senang"],
  "Pisang raja, tepung beras, santan, dan gula pasir.",
  "https://gofood.link/a/EiCWkaN","https://app.grab.com/s/glBAVFMf","https://spf.shopee.co.id/BUruosVaV"),
 ("saladbuah","Salad Buah","Asinan Buah ADR",-5.1465,119.4472,27000,27000,"fruit",1,["senang"],
  "Pepaya, melon, semangka, apel, pir, dengan keju dan mayones.",
  "https://gofood.link/a/BVjyXao","https://app.grab.com/s/eFXVRzKf","https://spf.shopee.co.id/20xOfqyHXD"),
 ("lumpia","Lumpia Sayur","Risolta",-5.1765,119.4392,9000,10500,"snack",0,["bingung"],
  "Lumpia goreng isi kol, wortel, tauge, daun bawang, dan ayam suir.",
  "https://gofood.link/a/Pw1zhyq","https://app.grab.com/s/6U24Ea5g","https://spf.shopee.co.id/7VILEovG0T"),
 ("martabak","Martabak Telur","Martabak Candu 02",-5.1585,119.4405,30000,30000,"snack",5,["senang"],
  "Telur, daun bawang, bawang bombay, dan daging ayam, dibalut kulit lumpia.",
  "https://gofood.link/a/VfjBreE","https://app.grab.com/s/e32dyM5g","https://spf.shopee.co.id/2gD5fiwNXd"),
 ("rujakbuah","Rujak Buah","Rumah Buah Mumtazah",-5.1502,119.4408,35000,49000,"fruit",5,["bingung"],
  "Aneka buah dengan bumbu kacang manis, pedas, gurih.",
  "https://gofood.link/a/NEAQv6J","https://app.grab.com/s/PgFc8AJO","https://spf.shopee.co.id/gRumMggS0"),
 ("gadogado","Gado-gado","Soto Ayam Lamongan Adhyaksa",-5.1592,119.4392,18000,18000,"salad",2,["sedih"],
  "Sayur rebus dengan siraman bumbu kacang.",
  "https://gofood.link/a/yE8Y6MW","https://app.grab.com/s/J67wIovz","https://spf.shopee.co.id/60TXSmw3dO"),
 ("pecel","Pecel Sayur","Arrumy Cathering Topaz",-5.1572,119.4425,11400,11400,"salad",3,["sedih"],
  "Sayur, telur, dan kerupuk dengan bumbu pecel.",
  "https://gofood.link/a/VfkcFdh",None,"https://spf.shopee.co.id/8fUIeOLXTn"),
 ("ikanbakar","Ikan Bakar + Lalapan","Ikan Nila Goreng Sulawesi",-5.1608,119.4342,26600,35000,"grill",4,["sedih"],
  "Nasi ikan bolu bakar, sambal, kecap, jeruk nipis, tahu tempe, dan timun.",
  "https://gofood.link/a/VfkNC9Q","https://app.grab.com/s/fHIrdmTd","https://spf.shopee.co.id/7Kyv7MBvJU"),
 ("ayambakar","Nasi Ayam Bakar","Ayam Geprek & Ayam Bakar Mba Cici",-5.1655,119.4380,29600,29600,"rice",0,["senang"],
  "Nasi ayam bakar, tempe, timun, dan kol lalapan.",
  "https://gofood.link/a/VfkNC9Q","https://app.grab.com/s/X2Vm8AEd","https://spf.shopee.co.id/6L6Nv2vtHI"),
 ("saladsayur","Salad Sayur","Dekuks Makanan Sehat Batua",-5.1580,119.4485,33000,42500,"salad",2,["sedih"],
  "Selada, timun, wortel, jagung, ayam, dan telur dengan dressing wijen.",
  "https://gofood.link/a/Qm9dhH3","https://app.grab.com/s/x8ShWr6l","https://spf.shopee.co.id/5VXGwvv8ee"),
 ("buahpotong","Buah Potong","Buah Habibi Fresh",-5.1552,119.4285,22500,26000,"fruit",3,["senang"],
  "Buah potong segar, mis. nanas mengkal 650 ml.",
  "https://gofood.link/a/L5vzXzA","https://app.grab.com/s/IB1sotA5","https://spf.shopee.co.id/2gD5uFKLSc"),
 ("dimsum","Dimsum","Dimsum Badass",-5.1548,119.4378,31350,34000,"dumpling",0,["bingung"],
  "Olahan ayam dengan saus mentai dan topping parsley, isi 6 pcs.",
  "https://gofood.link/a/UYVPtrA",None,"https://spf.shopee.co.id/2qWVnKpCu0"),
 ("tahuisi","Tahu Isi","Raja Pisang Kipas & Ubi Goreng JK",-5.1508,119.4548,23741,30000,"snack",1,["sedih"],
  "Tahu boom pedas isi sosis, isi 5.",
  "https://gofood.link/a/L5vzXzA",None,"https://spf.shopee.co.id/5qA7S99BIe"),
 ("coto","Coto Makassar","Warung H. Fuad Dg Lewa",-5.1642,119.4372,20000,30000,"soup",4,["marah"],
  "Daging lembut dengan bumbu rempah khas, rasa gurih menggoda selera.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/CsSbdaTF","https://spf.shopee.co.id/5fqhBTrDkY"),
 ("saudara","Sop Saudara Daging Sapi","Sop Saudara Tamalate",-5.1702,119.4378,25000,30000,"soup",0,["marah"],
  "Kuah bening isi lengkap, rasa gurih khas.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/zOzP6t4A","https://spf.shopee.co.id/1CKRbhK4d"),
 ("sopubi","Sop Ubi Ayam Suwir","Pisang Peppe MU",-5.1530,119.4438,38500,38500,"soup",3,["sedih"],
  "Sop ubi dengan ayam suwir.",
  None,"https://app.grab.com/s/Mv2JbLF0","https://spf.shopee.co.id/BVke4OtqE"),
 ("nasgormerah","Nasi Goreng Merah Spesial","Soto Ayam Lamongan Adhyaksa",-5.1592,119.4392,22000,25000,"rice",1,["marah"],
  "Nasi goreng pakai sosis, bakso, ayam suwir, dan telur ceplok.",
  "https://gofood.link/a/DrH5MU5","https://app.grab.com/s/IQcJHvQ3","https://spf.shopee.co.id/6VPoCFveFR"),
 ("naskuning","Nasi Kuning Ayam Telur","Nai Kuning Alauddin",-5.1722,119.4352,13600,20500,"rice",0,["marah"],
  "Nasi kuning ayam, tahu tempe, acar, dan lombok.",
  "https://gofood.link/a/VfpBCqC","https://app.grab.com/s/tkxtCnpo","https://spf.shopee.co.id/AAJ6keQ00L"),
 ("nasgorparu","Nasi Goreng Paru","Nasi Goreng Paru Rappocini",-5.1678,119.4362,20000,20000,"rice",4,["marah"],
  "Nasi goreng dengan paru sapi.",
  None,None,"https://spf.shopee.co.id/9V3PxWC5b9"),
 ("barongko","Barongko Pisang Kukus","Jalangkote Parumnas",-5.1690,119.4372,8400,8400,"dessert",2,["senang"],
  "Pisang kukus yang dibalut daun pisang.",
  "https://gofood.link/a/VfmYteW",None,"https://spf.shopee.co.id/8pnj0LvHZ6"),
 ("katirisala","Kue Katirisala Gula Aren","Jalangkote Parumnas",-5.1690,119.4372,7500,10000,"dessert",0,["senang"],
  "Kue tradisional dari gula merah, santan, dan beras ketan.",
  None,"https://app.grab.com/s/j3bkjBZ4","https://spf.shopee.co.id/6L6O1r7OVo"),
 ("tahucrispy","Tahu Crispy","Tahu Crispy Pandawa",-5.1698,119.4372,12750,12750,"snack",3,["bingung"],
  "Tahu crispy goreng, renyah di luar lembut di dalam.",
  None,"https://app.grab.com/s/ZK1jBU2W","https://spf.shopee.co.id/1qdypZKrlT"),
 ("asinan","Asinan Buah","Rujak Dapoer Nasera Syech Yusuf",-5.1562,119.4392,35000,35000,"fruit",2,["bingung"],
  "Pepaya, nanas, bengkoang, salak, mangga sesuai yang ready.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/csPL2b2P","https://spf.shopee.co.id/1W18HSQsKl"),
 ("mietiti","Mie Titi Ayam","Bakso Mas Anto Panakkukang",-5.1448,119.4498,19800,19800,"noodle",0,["bingung"],
  "Mie titi kering dengan ayam, khas Makassar.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/CNIg6Apm","https://spf.shopee.co.id/70M4z8oafs"),
 ("kapurung","Kapurung Ayam","Warung Kapurung Pugalu Sungguminasa",-5.2050,119.4600,32000,32000,"soup",2,["sedih"],
  "Kapurung dengan ayam, kuah sayur khas Luwu.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/WJ3eiDEL","https://spf.shopee.co.id/gS1BZhFwE"),
 ("nasdarcrispy","Nasi Telur Dadar Crispy","Ayam Geprek Hello Kitty Tamalate",-5.1730,119.4358,19000,20000,"rice",5,["bingung"],
  "Nasi, telur dadar crispy, sayur, dan lombok ijo.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/HKnG097N","https://spf.shopee.co.id/3VmCYjxBcb"),
 ("baksokakar","Bakso Bakar Bumbu Kacang","Warung 4 Tusuk",-5.1600,119.4420,8000,8000,"grill",5,["bingung"],
  "Bakso bakar dengan bumbu kacang.",
  "https://gofood.link/a/VfmYteW","https://app.grab.com/s/qeBGhvnx","https://spf.shopee.co.id/2gD5pCwa0s"),
 ("palekko","Ayam Palekko","Warung Nugroho",-5.1418,119.4425,13000,16000,"grill",4,["marah"],
  "Ayam palekko khas Bugis, pedas asam.",
  None,"https://app.grab.com/s/5VzKozff","https://spf.shopee.co.id/114rqAgo0o"),
]
def q(s): return "'" + s.replace("\\","\\\\").replace("'","\\'") + "'"
lines=[]
for (i,name,stall,lat,lng,lo,hi,art,tone,moods,desc,go,grab,spf) in D:
    ln=[]
    if go: ln.append("go:"+q(go))
    if grab: ln.append("grab:"+q(grab))
    if spf: ln.append("spf:"+q(spf))
    lines.append("  {id:%s, name:%s, stall:%s, lat:%s, lng:%s, lo:%d, hi:%d, art:%s, tone:%d, moods:[%s], d:%s, ln:{%s}},"
      % (q(i),q(name),q(stall),lat,lng,lo,hi,q(art),tone,",".join(q(m) for m in moods),q(desc),", ".join(ln)))
print("const MENU = [\n"+"\n".join(lines)+"\n];")
print("menus:",len(D))
print("moods:",dict(Counter(m for x in D for m in x[9])))
print("go:",sum(1 for x in D if x[11]),"grab:",sum(1 for x in D if x[12]),"spf:",sum(1 for x in D if x[13]))
