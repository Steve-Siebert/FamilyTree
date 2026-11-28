/**
 * Storage Module
 * Menyimpan data pohon ke LocalStorage, ekspor & impor file JSON, serta data contoh.
 */

const STORAGE_KEY = 'famtree_data_v1';

/**
 * Data contoh keluarga ceria 3 generasi
 */
function getSampleData() {
  return [
    // Generasi 1 (Kakek & Nenek)
    {
      id: 'p_kakek',
      name: 'Kakek Hartono',
      gender: 'male',
      birthDate: '1960-08-17',
      birthYear: 1960,
      birthMonth: 8,
      shio: window.ShioModule.getShioInfo(1960),
      spouseId: 'p_nenek',
      parentIds: [],
      childrenIds: ['p_ayah', 'p_tante']
    },
    {
      id: 'p_nenek',
      name: 'Nenek Kartika',
      gender: 'female',
      birthDate: '1961-05-21',
      birthYear: 1961,
      birthMonth: 5,
      shio: window.ShioModule.getShioInfo(1961),
      spouseId: 'p_kakek',
      parentIds: [],
      childrenIds: ['p_ayah', 'p_tante']
    },
    // Generasi 2 (Ayah, Ibu, dan Tante)
    {
      id: 'p_ayah',
      name: 'Ayah Budi',
      gender: 'male',
      birthDate: '1990-04-12',
      birthYear: 1990,
      birthMonth: 4,
      shio: window.ShioModule.getShioInfo(1990),
      spouseId: 'p_ibu',
      parentIds: ['p_kakek', 'p_nenek'],
      childrenIds: ['p_anak1', 'p_anak2']
    },
    {
      id: 'p_ibu',
      name: 'Ibu Ratna',
      gender: 'female',
      birthDate: '1991-09-03',
      birthYear: 1991,
      birthMonth: 9,
      shio: window.ShioModule.getShioInfo(1991),
      spouseId: 'p_ayah',
      parentIds: [],
      childrenIds: ['p_anak1', 'p_anak2']
    },
    {
      id: 'p_tante',
      name: 'Tante Siska',
      gender: 'female',
      birthDate: '1995-11-09',
      birthYear: 1995,
      birthMonth: 11,
      shio: window.ShioModule.getShioInfo(1995),
      spouseId: null,
      parentIds: ['p_kakek', 'p_nenek'],
      childrenIds: []
    },
    // Generasi 3 (Anak-anak)
    {
      id: 'p_anak1',
      name: 'Kakak Dito',
      gender: 'male',
      birthDate: '2020-07-14',
      birthYear: 2020,
      birthMonth: 7,
      shio: window.ShioModule.getShioInfo(2020),
      spouseId: null,
      parentIds: ['p_ayah', 'p_ibu'],
      childrenIds: []
    },
    {
      id: 'p_anak2',
      name: 'Adik Cia',
      gender: 'female',
      birthDate: '2024-02-20',  // setelah Imlek (10 Feb 2024) = Naga Kayu
      birthYear: 2024,
      birthMonth: 2,
      shio: window.ShioModule.getShioInfo(2024),
      spouseId: null,
      parentIds: ['p_ayah', 'p_ibu'],
      childrenIds: []
    }
  ];
}

/**
 * Menyimpan data ke LocalStorage
 */
function saveToStorage(persons) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persons));
    return true;
  } catch (err) {
    console.error('Gagal menyimpan ke LocalStorage:', err);
    return false;
  }
}

/**
 * Memuat data dari LocalStorage
 */
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.error('Gagal membaca LocalStorage:', err);
    return null;
  }
}

/**
 * Mengunduh data silsilah sebagai file JSON
 */
function exportToJSON(persons) {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(persons, null, 2));
  const downloadAnchor = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `family-tree-${dateStr}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/**
 * Mengimpor data silsilah dari file JSON
 */
function importFromJSON(file, callback) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = JSON.parse(e.target.result);
      if (Array.isArray(data)) {
        callback(null, data);
      } else {
        callback(new Error('Format file JSON tidak sesuai daftar silsilah.'));
      }
    } catch (err) {
      callback(new Error('File tidak valid atau rusak: ' + err.message));
    }
  };
  reader.onerror = function() {
    callback(new Error('Gagal membaca file dari perangkat.'));
  };
  reader.readAsText(file);
}

window.StorageModule = {
  saveToStorage,
  loadFromStorage,
  exportToJSON,
  importFromJSON,
  getSampleData
};
