/* dibuat oleh tools/verify-links.mjs — jangan diedit tangan.
   Hanya link yang sudah diperiksa: GoFood yang judulnya cocok dengan menunya,
   dan Grab (link aplikasi). ShopeeFood dibuang karena seluruh deep-link-nya
   berakhir di halaman 404 Shopee. */
const MENU_LINKS = {
  "espijo": {
    "go": "https://gofood.link/a/EiCWkaN",
    "grab": "https://app.grab.com/s/glBAVFMf"
  },
  "saladbuah": {
    "go": "https://gofood.link/a/BVjyXao",
    "grab": "https://app.grab.com/s/eFXVRzKf"
  },
  "lumpia": {
    "go": "https://gofood.link/a/Pw1zhyq",
    "grab": "https://app.grab.com/s/6U24Ea5g"
  },
  "martabak": {
    "grab": "https://app.grab.com/s/e32dyM5g"
  },
  "rujakbuah": {
    "go": "https://gofood.link/a/NEAQv6J",
    "grab": "https://app.grab.com/s/PgFc8AJO"
  },
  "gadogado": {
    "go": "https://gofood.link/a/yE8Y6MW",
    "grab": "https://app.grab.com/s/J67wIovz"
  },
  "pecel": {
    "go": "https://gofood.link/a/VfkcFdh"
  },
  "ikanbakar": {
    "go": "https://gofood.link/a/VfkNC9Q",
    "grab": "https://app.grab.com/s/fHIrdmTd"
  },
  "ayambakar": {
    "grab": "https://app.grab.com/s/X2Vm8AEd"
  },
  "saladsayur": {
    "go": "https://gofood.link/a/Qm9dhH3",
    "grab": "https://app.grab.com/s/x8ShWr6l"
  },
  "buahpotong": {
    "grab": "https://app.grab.com/s/IB1sotA5"
  },
  "dimsum": {
    "go": "https://gofood.link/a/UYVPtrA"
  },
  "tahuisi": {
    "go": "https://gofood.link/a/L5vzXzA"
  },
  "coto": {
    "grab": "https://app.grab.com/s/CsSbdaTF"
  },
  "saudara": {
    "grab": "https://app.grab.com/s/zOzP6t4A"
  },
  "sopubi": {
    "grab": "https://app.grab.com/s/Mv2JbLF0"
  },
  "nasgormerah": {
    "go": "https://gofood.link/a/DrH5MU5",
    "grab": "https://app.grab.com/s/IQcJHvQ3"
  },
  "naskuning": {
    "go": "https://gofood.link/a/VfpBCqC",
    "grab": "https://app.grab.com/s/tkxtCnpo"
  },
  "katirisala": {
    "grab": "https://app.grab.com/s/j3bkjBZ4"
  },
  "tahucrispy": {
    "grab": "https://app.grab.com/s/ZK1jBU2W"
  },
  "asinan": {
    "grab": "https://app.grab.com/s/csPL2b2P"
  },
  "mietiti": {
    "grab": "https://app.grab.com/s/CNIg6Apm"
  },
  "kapurung": {
    "grab": "https://app.grab.com/s/WJ3eiDEL"
  },
  "nasdarcrispy": {
    "grab": "https://app.grab.com/s/HKnG097N"
  },
  "baksokakar": {
    "go": "https://gofood.link/a/VfmYteW",
    "grab": "https://app.grab.com/s/qeBGhvnx"
  },
  "palekko": {
    "grab": "https://app.grab.com/s/5VzKozff"
  }
};
