/* ===== food illustrations =====
   The dataset has no photo column — its `url_tujuan` links are deep-links into
   ShopeeFood/Grab/GoFood, not images. So every dish gets a drawn tile instead:
   flat shapes on a pastel field, one palette per dish, ten base shapes.
   No network, no image files, a couple of KB of markup per card. */

const FOOD_TONES = [
  { bg: '#FFE8C6', a: '#F5C377', b: '#D9903F', c: '#B96F2C' },
  { bg: '#FFDCE8', a: '#FFAECB', b: '#EE6F99', c: '#D14E78' },
  { bg: '#D8F1E2', a: '#9FD9B6', b: '#55B185', c: '#338A60' },
  /* the two cool fields keep their cool background but take warm food — a blue
     tahu or a purple fish reads as "wrong dish", not as a style */
  { bg: '#DBE9FF', a: '#FFD79A', b: '#F0B25C', c: '#C8862F' },
  { bg: '#EADFFF', a: '#F0BFA8', b: '#CE8A6A', c: '#A2604A' },
  { bg: '#FFE7D2', a: '#FFCB9C', b: '#E1955F', c: '#C06F3B' },
];

const SHADOW = '<ellipse cx="100" cy="168" rx="56" ry="9" fill="rgba(58,33,66,.10)"/>';

const FOOD_SHAPES = {
  /* bowl of broth with chunks floating and a little steam */
  soup(t) {
    return SHADOW + `
      <path d="M44 106h112c0 34-25 58-56 58s-56-24-56-58z" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <path d="M44 106h112c0 34-25 58-56 58s-56-24-56-58z" fill="${t.a}" opacity=".55"/>
      <ellipse cx="100" cy="106" rx="56" ry="15" fill="${t.b}"/>
      <ellipse cx="100" cy="106" rx="47" ry="11" fill="${t.c}" opacity=".40"/>
      <rect x="68" y="99" width="21" height="14" rx="6" fill="#fff" opacity=".88"/>
      <rect x="99" y="97" width="24" height="15" rx="7" fill="${t.a}"/>
      <circle cx="90" cy="110" r="4" fill="#fff" opacity=".7"/>
      <path d="M84 84c5-6-4-10 1-16M106 82c5-6-4-10 1-16" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" opacity=".8"/>`;
  },
  /* noodle bowl with an egg and a pair of chopsticks */
  noodle(t) {
    return SHADOW + `
      <rect x="118" y="44" width="5" height="72" rx="2.5" fill="#C98A5A" transform="rotate(14 120 80)"/>
      <rect x="131" y="42" width="5" height="72" rx="2.5" fill="#B9794B" transform="rotate(14 133 78)"/>
      <path d="M46 108h108c0 32-24 56-54 56s-54-24-54-56z" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <ellipse cx="100" cy="108" rx="54" ry="14" fill="${t.b}"/>
      <ellipse cx="100" cy="108" rx="46" ry="10" fill="${t.c}" opacity=".32"/>
      <path d="M62 108c8-6 18 6 26 0s18-6 26 0 16 6 22 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".92"/>
      <path d="M64 117c8-5 18 5 26 0s18-5 26 0 15 5 21 0" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".7"/>
      <circle cx="119" cy="99" r="12" fill="#fff"/>
      <circle cx="119" cy="99" r="5.5" fill="#FFC84D"/>`;
  },
  /* plate of rice with toppings and cucumber */
  rice(t) {
    return SHADOW + `
      <ellipse cx="100" cy="133" rx="62" ry="24" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <ellipse cx="100" cy="131" rx="56" ry="20" fill="${t.a}" opacity=".32"/>
      <path d="M66 128c0-20 15-34 34-34s34 14 34 34z" fill="#fff"/>
      <path d="M74 126c0-14 11-24 26-24s26 10 26 24z" fill="#FFF8E8"/>
      <rect x="78" y="104" width="23" height="15" rx="6" fill="${t.b}"/>
      <rect x="103" y="109" width="18" height="12" rx="5" fill="${t.c}" opacity=".85"/>
      <circle cx="96" cy="97" r="5" fill="${t.b}"/>
      <circle cx="128" cy="120" r="8" fill="#9FDCB4"/>
      <circle cx="128" cy="120" r="3.6" fill="#D9F5E4"/>`;
  },
  /* grilled piece with char lines, sambal and a lime wedge */
  grill(t) {
    return SHADOW + `
      <ellipse cx="100" cy="136" rx="58" ry="22" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <rect x="60" y="98" width="62" height="35" rx="13" fill="${t.c}"/>
      <rect x="60" y="98" width="62" height="35" rx="13" fill="${t.b}" opacity=".45"/>
      <path d="M69 104l9 23M83 102l9 25M97 102l9 25" stroke="#7A4A2A" stroke-width="3" opacity=".32" stroke-linecap="round"/>
      <ellipse cx="141" cy="128" rx="16" ry="9" fill="#F2705E"/>
      <ellipse cx="141" cy="126" rx="11" ry="6" fill="#FF8C74"/>
      <path d="M49 128a13 13 0 0 1 17 0 13 13 0 0 1-17 0z" fill="#8FD86E"/>`;
  },
  /* bowl of leaves, tomato and dressing */
  salad(t) {
    return SHADOW + `
      <path d="M48 110h104c0 32-23 54-52 54s-52-22-52-54z" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <ellipse cx="100" cy="110" rx="52" ry="14" fill="${t.a}" opacity=".5"/>
      <circle cx="79" cy="104" r="14" fill="#7FD3A2"/>
      <circle cx="103" cy="97" r="16" fill="#98E0B6"/>
      <circle cx="122" cy="108" r="12" fill="#6FC894"/>
      <circle cx="94" cy="113" r="6" fill="#F2705E"/>
      <circle cx="112" cy="117" r="5" fill="#FFD166"/>
      <path d="M85 96c6-4 12 2 18-2" stroke="#FFF3D6" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  },
  /* bowl of cut fruit with ice */
  fruit(t) {
    return SHADOW + `
      <path d="M50 112h100c0 30-22 52-50 52s-50-22-50-52z" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <ellipse cx="100" cy="112" rx="50" ry="13" fill="${t.a}" opacity=".45"/>
      <path d="M71 108a15 15 0 0 1 30 0z" fill="#FF9F5A"/>
      <path d="M102 104a14 14 0 0 1 28 0z" fill="#F2705E"/>
      <path d="M84 119a12 12 0 0 1 24 0z" fill="#FFD166"/>
      <circle cx="119" cy="121" r="7" fill="#A8E06A"/>
      <rect x="62" y="99" width="10" height="10" rx="3" fill="#fff" opacity=".75" transform="rotate(-14 67 104)"/>`;
  },
  /* paper wrap of fried snacks with a chilli */
  snack(t) {
    return SHADOW + `
      <path d="M56 120h88l-8 44H64z" fill="#fff"/>
      <path d="M56 120h88l-8 44H64z" fill="${t.a}" opacity=".30"/>
      <path d="M56 120h88l6-11H50z" fill="#FFF6E6"/>
      <rect x="70" y="96" width="26" height="18" rx="9" fill="${t.b}" transform="rotate(-8 83 105)"/>
      <rect x="98" y="92" width="28" height="19" rx="9" fill="${t.c}" transform="rotate(7 112 101)"/>
      <rect x="86" y="81" width="24" height="16" rx="8" fill="${t.b}" opacity=".85"/>
      <path d="M129 82c8 2 11 10 6 16" stroke="#E0533F" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  },
  /* layered sweet slice on a plate */
  dessert(t) {
    return SHADOW + `
      <ellipse cx="100" cy="140" rx="56" ry="18" fill="#fff" stroke="rgba(58,33,66,.10)" stroke-width="1.6"/>
      <path d="M70 132l14-52h32l14 52z" fill="${t.a}"/>
      <path d="M74 118h52l2 14H72z" fill="#fff" opacity=".85"/>
      <path d="M76 104h48l2 12H74z" fill="${t.b}" opacity=".8"/>
      <path d="M78 95c8-6 14 4 22-2s14 4 20-2" stroke="#FFF6E0" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="100" cy="70" r="6" fill="#F2705E"/>`;
  },
  /* tall glass with ice and a straw */
  drink(t) {
    return '<ellipse cx="100" cy="172" rx="34" ry="7" fill="rgba(58,33,66,.10)"/>' + `
      <rect x="112" y="42" width="6" height="62" rx="3" fill="#F2708F" transform="rotate(12 115 73)"/>
      <path d="M74 64h52l-7 102a10 10 0 0 1-10 9H91a10 10 0 0 1-10-9z" fill="#fff"/>
      <path d="M78 90h44l-5 76a10 10 0 0 1-10 9H93a10 10 0 0 1-10-9z" fill="${t.a}"/>
      <path d="M78 90h44l-2 26H80z" fill="${t.b}" opacity=".5"/>
      <rect x="86" y="104" width="12" height="12" rx="3" fill="#fff" opacity=".8" transform="rotate(-14 92 110)"/>
      <rect x="102" y="120" width="11" height="11" rx="3" fill="#fff" opacity=".6" transform="rotate(10 107 125)"/>`;
  },
  /* bamboo steamer with dumplings */
  dumpling(t) {
    return SHADOW + `
      <path d="M46 112h108l-8 46H54z" fill="#E8C79A"/>
      <path d="M46 112h108l-4 12H50z" fill="#F3DAB8"/>
      <path d="M58 130h84M56 144h88" stroke="#D2AE7E" stroke-width="3" stroke-linecap="round"/>
      <circle cx="78" cy="101" r="17" fill="#fff"/>
      <circle cx="102" cy="97" r="18" fill="#FFF6E8"/>
      <circle cx="124" cy="104" r="15" fill="#fff"/>
      <path d="M70 95c4-6 12-6 16 0M94 91c4-6 12-6 16 0" stroke="#E8D9C6" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  },
};

function foodArt(kind, tone, label) {
  const t = FOOD_TONES[(tone || 0) % FOOD_TONES.length];
  const shape = FOOD_SHAPES[kind] || FOOD_SHAPES.rice;
  const safe = String(label || '').replace(/[<>&"]/g, '');
  /* the card shows a wide banner, so the square drawing is scaled into the
     band that survives the crop (roughly y 52–148 of the 200×200 canvas) */
  return `<svg class="fc-art" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${safe}">
    <rect width="200" height="200" rx="26" fill="${t.bg}"/>
    <circle cx="164" cy="34" r="30" fill="#fff" opacity=".38"/>
    <circle cx="34" cy="176" r="24" fill="#fff" opacity=".22"/>
    <g transform="translate(100 15) scale(.85) translate(-100 -15)">${shape(t)}</g>
  </svg>`;
}
