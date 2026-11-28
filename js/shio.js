/**
 * Shio & Element Logic Module
 * Menghitung shio, elemen, koordinat sprite shio.png, dan penanganan Imlek Jan/Feb.
 */

// 12 Hewan Shio (12 Baris pada shio.png)
const SHIO_ANIMALS = [
  { index: 0, name: 'Tikus', emoji: '🐭', icon: 'rat' },
  { index: 1, name: 'Kerbau', emoji: '🐂', icon: 'ox' },
  { index: 2, name: 'Macan', emoji: '🐯', icon: 'tiger' },
  { index: 3, name: 'Kelinci', emoji: '🐰', icon: 'rabbit' },
  { index: 4, name: 'Naga', emoji: '🐲', icon: 'dragon' },
  { index: 5, name: 'Ular', emoji: '🐍', icon: 'snake' },
  { index: 6, name: 'Kuda', emoji: '🐴', icon: 'horse' },
  { index: 7, name: 'Kambing', emoji: '🐐', icon: 'goat' },
  { index: 8, name: 'Monyet', emoji: '🐵', icon: 'monkey' },
  { index: 9, name: 'Ayam', emoji: '🐔', icon: 'rooster' },
  { index: 10, name: 'Anjing', emoji: '🐶', icon: 'dog' },
  { index: 11, name: 'Babi', emoji: '🐷', icon: 'pig' }
];

// 5 Elemen (5 Kolom pada shio.png)
// Sesuai aturan digit terakhir tahun (tahun % 10):
// 0, 1 -> Metal (Logam) -> Kolom 3
// 2, 3 -> Water (Air)   -> Kolom 4
// 4, 5 -> Wood (Kayu)   -> Kolom 0
// 6, 7 -> Fire (Api)    -> Kolom 1
// 8, 9 -> Earth (Tanah) -> Kolom 2
const SHIO_ELEMENTS = {
  WOOD: { index: 0, name: 'Kayu', color: '#16a34a', bg: '#dcfce7', border: '#86efac', icon: '🌱' },
  FIRE: { index: 1, name: 'Api', color: '#dc2626', bg: '#fee2e2', border: '#fca5a5', icon: '🔥' },
  EARTH: { index: 2, name: 'Tanah', color: '#854d0e', bg: '#fef3c7', border: '#fde68a', icon: '⛰️' },
  METAL: { index: 3, name: 'Logam', color: '#d97706', bg: '#fef9c3', border: '#fcd34d', icon: '⚔️' },
  WATER: { index: 4, name: 'Air', color: '#0284c7', bg: '#e0f2fe', border: '#7dd3fc', icon: '💧' }
};

// 1D Map Titik Tengah Y untuk 12 Hewan Shio (Baris 0 - 11 pada shio.png)
const SHIO_Y = [
  53.1,   // 0: Tikus
  138.0,  // 1: Kerbau
  221.5,  // 2: Macan
  304.5,  // 3: Kelinci
  389.6,  // 4: Naga
  473.2,  // 5: Ular
  557.4,  // 6: Kuda
  641.1,  // 7: Kambing
  725.5,  // 8: Monyet
  809.8,  // 9: Ayam
  893.1,  // 10: Anjing
  977.5   // 11: Babi
];

// 1D Map Titik Tengah X untuk 5 Elemen (Kolom 0 - 4 pada shio.png)
const ELEMENT_X = [
  64.4,   // 0: Kayu (Wood)
  175.5,  // 1: Api (Fire)
  289.3,  // 2: Tanah (Earth)
  399.3,  // 3: Logam (Metal)
  511.5   // 4: Air (Water)
];

/**
 * Menghitung Shio Hewan berdasarkan tahun
 * Rumus: ((tahun - 4) % 12 + 12) % 12
 */
function calculateAnimalIndex(year) {
  const y = parseInt(year, 10);
  if (isNaN(y)) return 0;
  return ((y - 4) % 12 + 12) % 12;
}

/**
 * Menghitung Elemen berdasarkan digit terakhir tahun (tahun % 10)
 */
function calculateElement(year) {
  const y = parseInt(year, 10);
  if (isNaN(y)) return SHIO_ELEMENTS.WOOD;
  const d = Math.abs(y) % 10;

  if (d === 0 || d === 1) return SHIO_ELEMENTS.METAL; // Col 3
  if (d === 2 || d === 3) return SHIO_ELEMENTS.WATER; // Col 4
  if (d === 4 || d === 5) return SHIO_ELEMENTS.WOOD;  // Col 0
  if (d === 6 || d === 7) return SHIO_ELEMENTS.FIRE;  // Col 1
  return SHIO_ELEMENTS.EARTH;                         // Col 2 (8 atau 9)
}

/**
 * Menghasilkan informasi lengkap Shio berdasarkan tahun
 */
function getShioInfo(year, manualAnimalIdx = null, manualElementIdx = null) {
  const y = parseInt(year, 10) || new Date().getFullYear();
  
  const animalIdx = manualAnimalIdx !== null && manualAnimalIdx !== undefined
    ? parseInt(manualAnimalIdx, 10)
    : calculateAnimalIndex(y);
    
  const animal = SHIO_ANIMALS[animalIdx] || SHIO_ANIMALS[0];
  
  let element;
  if (manualElementIdx !== null && manualElementIdx !== undefined) {
    const found = Object.values(SHIO_ELEMENTS).find(el => el.index === parseInt(manualElementIdx, 10));
    element = found || SHIO_ELEMENTS.WOOD;
  } else {
    element = calculateElement(y);
  }

  const label = `${animal.name} ${element.name} (${y})`;
  const spriteStyle = getSpriteStyle(animal.index, element.index);

  return {
    year: y,
    animalIndex: animal.index,
    animalName: animal.name,
    animalEmoji: animal.emoji,
    elementIndex: element.index,
    elementName: element.name,
    elementColor: element.color,
    elementBg: element.bg,
    elementBorder: element.border,
    elementIcon: element.icon,
    label: label,
    imageUrl: spriteStyle.imageUrl,
    spriteStyle: spriteStyle
  };
}

/**
 * Mendapatkan style CSS untuk avatar shio
 * Menggunakan file gambar mandiri 100x100 yang telah dipotong rapi (images/shio/shio_R_C.png)
 * Menampilkan seluruh tubuh hewan secara utuh tanpa ada potongan gambar lain di atas/bawahnya.
 */
function getSpriteStyle(animalIndex, elementIndex) {
  const col = Math.min(4, Math.max(0, parseInt(elementIndex, 10) || 0));
  const row = Math.min(11, Math.max(0, parseInt(animalIndex, 10) || 0));
  const imgUrl = `images/shio/shio_${row}_${col}.png`;

  return {
    backgroundImage: `url('${imgUrl}')`,
    backgroundSize: "contain",
    backgroundPosition: "center center",
    backgroundRepeat: "no-repeat",
    imageUrl: imgUrl
  };
}

/**
 * Menghasilkan 2 opsi Shio untuk kelahiran bulan Januari & Februari
 * Pilihan A: Sebelum Imlek (Tahun - 1)
 * Pilihan B: Sesudah Imlek (Tahun berjalan)
 */
function getJanFebShioOptions(year) {
  const y = parseInt(year, 10) || new Date().getFullYear();
  const before = getShioInfo(y - 1);
  const after = getShioInfo(y);

  return {
    year: y,
    beforeImlek: {
      ...before,
      badgeText: "Sebelum Imlek (Tahun Lalu)",
      description: `Lahir sebelum Tahun Baru Imlek ${y}`
    },
    afterImlek: {
      ...after,
      badgeText: "Sesudah Imlek (Tahun Baru)",
      description: `Lahir setelah Tahun Baru Imlek ${y}`
    }
  };
}

// ==========================================================================
// Tanggal Lahir & Deteksi Tahun Baru Imlek
// ==========================================================================

/**
 * Koreksi manual tanggal Imlek untuk tahun di mana pustaka kalender (ICU) meleset 1 hari,
 * karena bulan baru jatuh hanya beberapa menit dari tengah malam waktu Tiongkok.
 * Sumber: Hong Kong Observatory (bulan baru 6 Feb 2027 23:56 & 3 Feb 2030 00:08).
 */
const IMLEK_OVERRIDES = {
  2027: '2027-02-06',
  2030: '2030-02-03'
};

/**
 * Memecah string 'YYYY-MM-DD' (nilai <input type="date">) menjadi angka.
 * Mengembalikan null jika tidak valid.
 */
function parseISODate(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

function toISODate(year, month, day) {
  const p = (n, len) => String(n).padStart(len, '0');
  return `${p(year, 4)}-${p(month, 2)}-${p(day, 2)}`;
}

function dayNumber(d) {
  return Date.UTC(d.year, d.month - 1, d.day) / 86400000;
}

/**
 * Memformat tanggal ke bahasa Indonesia, mis. "10 Februari 2024" (atau "10 Feb 2024" jika short).
 */
function formatDateID(dateStr, short = false) {
  const pd = parseISODate(dateStr);
  if (!pd) return '';
  return new Date(Date.UTC(pd.year, pd.month - 1, pd.day)).toLocaleDateString('id-ID', {
    timeZone: 'UTC',
    day: 'numeric',
    month: short ? 'short' : 'long',
    year: 'numeric'
  });
}

let _chineseFormatter;

/**
 * Formatter kalender Tionghoa bawaan browser (Intl, tanpa library tambahan).
 */
function getChineseFormatter() {
  if (_chineseFormatter === undefined) {
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-chinese', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric'
      });
      _chineseFormatter = f.resolvedOptions().calendar === 'chinese' ? f : null;
    } catch (err) {
      _chineseFormatter = null;
    }
  }
  return _chineseFormatter;
}

/**
 * Mengubah tanggal Masehi menjadi tanggal kalender Tionghoa (month/day berupa string,
 * bulan kabisat bertanda "bis"). Mengembalikan null jika browser tidak mendukung.
 */
function getChineseDate(pd) {
  const fmt = getChineseFormatter();
  if (!fmt) return null;
  // Pukul 12:00 waktu Tiongkok (04:00 UTC) agar tidak terpengaruh batas hari
  const instant = new Date(Date.UTC(pd.year, pd.month - 1, pd.day, 4));
  const parts = {};
  fmt.formatToParts(instant).forEach(p => { parts[p.type] = p.value; });
  if (!parts.month || !parts.day) return null;
  return { month: parts.month, day: parts.day };
}

/**
 * Mencari tanggal Tahun Baru Imlek (1 Masehi: Jan 19 - Feb 22) pada tahun Masehi tertentu.
 * Mengembalikan { year, month, day } atau null jika tidak bisa dihitung.
 */
function getImlekDate(year) {
  if (IMLEK_OVERRIDES[year]) return parseISODate(IMLEK_OVERRIDES[year]);

  for (let i = 0; i <= 35; i++) {
    const dt = new Date(Date.UTC(year, 0, 19 + i));
    const pd = { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
    const c = getChineseDate(pd);
    if (!c) return null;
    if (c.month === '1' && c.day === '1') return pd;
  }
  return null;
}

/**
 * Menentukan Shio dari tanggal lahir lengkap.
 * Mengembalikan:
 *  - shio: info shio (berdasarkan tahun Imlek, bukan tahun Masehi)
 *  - imlek: tanggal Imlek tahun tersebut (hanya untuk lahir Jan/Feb) atau null
 *  - isBeforeImlek: true jika lahir sebelum Imlek tahun itu
 *  - nearImlek: true jika lahir dalam jarak 1 hari dari Imlek (perlu dikonfirmasi manual)
 * Mengembalikan null jika tanggal tidak valid, atau jika Imlek tidak dapat dihitung (Jan/Feb).
 */
function getShioForDate(dateStr) {
  const pd = parseISODate(dateStr);
  if (!pd) return null;

  // Imlek selalu jatuh di Jan/Feb, jadi bulan lain memakai tahun Masehi
  if (pd.month > 2) {
    return { shio: getShioInfo(pd.year), imlek: null, isBeforeImlek: false, nearImlek: false };
  }

  const imlek = getImlekDate(pd.year);
  if (!imlek) return null;

  const diff = dayNumber(pd) - dayNumber(imlek);
  const isBeforeImlek = diff < 0;
  return {
    shio: getShioInfo(isBeforeImlek ? pd.year - 1 : pd.year),
    imlek,
    isBeforeImlek,
    nearImlek: Math.abs(diff) <= 1
  };
}

// Ekspor ke window agar dapat diakses oleh modul lain
window.ShioModule = {
  SHIO_ANIMALS,
  SHIO_ELEMENTS,
  calculateAnimalIndex,
  calculateElement,
  getShioInfo,
  getSpriteStyle,
  getJanFebShioOptions,
  parseISODate,
  toISODate,
  formatDateID,
  getImlekDate,
  getShioForDate
};
