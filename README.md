# FamTree — Pohon Keluarga Shio Ceria 🌳

Aplikasi web keluarga yang ramah anak untuk membuat dan melihat silsilah keluarga secara offline. Setiap anggota mendapat avatar hewan shio Tiongkok dan elemen berdasarkan tanggal lahir.

Seluruh antarmuka dan pesan aplikasi ditulis dalam bahasa Indonesia.

## Fitur

- Tambah, edit, dan hapus anggota keluarga
- Tambah pasangan, anak, dan orang tua dari kartu anggota
- Penentuan hewan shio dan elemen otomatis dari tanggal lahir lengkap
- Pergantian shio pada Januari/Februari dideteksi otomatis berdasarkan tanggal Tahun Baru Imlek
- Tampilan silsilah otomatis yang tidak saling bertabrakan, dengan induk dipusatkan tepat di atas kartu anak
- Pan, zoom, dan tombol pusatkan; di desktop pohon otomatis disesuaikan agar muat di layar setiap kali digambar ulang
- Geser kartu dengan efek karet: setelah dilepas, kartu melenting kembali ke posisi semula (posisi tidak disimpan)
- Ramah ponsel (layar ≤ 768px): geser satu jari untuk pan, cubit dua jari untuk zoom, bar **Fokus ke:** (dropdown per generasi) untuk langsung menuju anggota tertentu, menu anggota berbentuk bottom sheet, dan form isian dari bawah layar
- Statistik jumlah anggota menurut shio dan elemen
- Penyimpanan otomatis di `localStorage` browser
- Ekspor dan impor data keluarga dalam format JSON
- Unduh pohon keluarga sebagai gambar PNG
- Penyimpanan 100% lokal; tidak memerlukan akun atau server backend

## Menjalankan Aplikasi

Tidak diperlukan proses build atau instalasi package. Karena aplikasi menggunakan beberapa berkas JavaScript dan aset lokal, disarankan menjalankannya melalui server HTTP lokal.

### Menggunakan Python

```bash
cd FamTree
python -m http.server 8000
```

Buka `http://localhost:8000` di browser.

### Menggunakan Node.js

```bash
npx serve
```

Kemudian buka alamat yang ditampilkan oleh `serve`.

> Membuka `index.html` langsung melalui `file://` dapat digunakan untuk hampir semua fitur, kecuali **Unduh Gambar**. Browser dapat memblokir ekspor canvas karena aset lokal dianggap lintas asal.

## Penggunaan

1. Buka aplikasi di browser.
2. Gunakan **Tambah Anggota** untuk menambahkan anggota pertama.
3. Isi nama, jenis kelamin, dan tanggal lahir.
4. Klik kartu anggota untuk membuka menu pasangan, anak, orang tua, edit, atau hapus.
5. Gunakan zoom atau geser tampilan untuk menjelajahi pohon. Di desktop, kartu yang digeser akan kembali ke tempatnya saat dilepas.
6. Gunakan tombol 🎯 untuk memusatkan tampilan: di desktop seluruh pohon disesuaikan agar muat di layar, di ponsel tampilan kembali ke anggota yang sedang difokuskan dengan zoom yang nyaman dibaca.
7. Gunakan **Statistik** untuk melihat tabel jumlah anggota menurut shio dan elemen.

### Di Ponsel (layar ≤ 768px)

- Pohon **tidak** disesuaikan agar muat di layar (kartu jadi terlalu kecil). Tampilan awal berada di anggota pertama (akar pohon) dengan zoom 0,85.
- Geser satu jari untuk menggeser kanvas, cubit dua jari untuk zoom (hingga 0,2×). Kartu tidak bisa digeser lewat sentuhan; mengetuk kartu membuka menu.
- Pilih anggota pada bar **Fokus ke:** (dikelompokkan per generasi) untuk memusatkan tampilan ke anggota itu dengan sorotan singkat. Memilih ulang anggota yang sama tidak memicu apa-apa; gunakan tombol 🎯 untuk kembali ke anggota yang difokuskan.
- Setelah menambah, mengubah, atau menghapus anggota, tampilan otomatis berpindah ke anggota terkait.
- Tombol header (Statistik, Tambah Anggota, Simpan, Buka, Unduh Gambar) berada di menu burger (☰) di kanan atas; menu menutup saat memilih aksi, mengetuk di luar, atau menekan Escape.

### Menyimpan dan Membuka Data

- **Simpan Data** mengekspor semua data keluarga ke berkas JSON.
- **Buka Data** mengimpor berkas JSON yang sebelumnya diekspor.
- Data juga disimpan otomatis ke `localStorage` browser dengan kunci `famtree_data_v1`.

Menghapus data browser dapat menghapus pohon yang tersimpan secara otomatis. Gunakan fitur **Simpan Data** sebagai cadangan.

### Mengunduh Gambar

Klik **Unduh Gambar** untuk mengunduh pohon sebagai berkas PNG bernama `pohon-keluarga-<tanggal>.png`. Ekspor gambar memerlukan koneksi internet karena pustaka `html2canvas` dimuat dari CDN. Di iOS Safari, gambar dapat terbuka di tab baru alih-alih langsung terunduh; tekan lama pada gambar untuk menyimpannya.

## Struktur Proyek

| Berkas | Keterangan |
| --- | --- |
| `index.html` | Struktur aplikasi, toolbar, kanvas, modal, menu, dan pemuatan modul JavaScript |
| `css/style.css` | Tema pastel ramah anak, kartu, modal, animasi, dan responsivitas |
| `js/shio.js` | Perhitungan shio, elemen, tanggal lahir, sprite, dan deteksi Imlek |
| `js/tree.js` | Model pohon keluarga, relasi, generasi, dan perhitungan tata letak dasar |
| `js/layout-centering.js` | Membungkus `calculateLayout` untuk menyelaraskan ukuran dengan CSS dan memusatkan induk di atas kartu anak |
| `js/storage.js` | Penyimpanan `localStorage`, impor/ekspor JSON, dan data contoh |
| `js/export-image.js` | Ekspor pohon sebagai PNG dan notifikasi toast |
| `js/statistics.js` | Modal statistik shio × elemen |
| `js/app.js` | Pengendali antarmuka, rendering, drag, pan, zoom, dan interaksi |
| `slice.js` | Skrip Node.js/PowerShell satu kali untuk memotong sprite `shio.png` |
| `images/` | Aset avatar hewan shio |
| `CONTEXT.md` | Catatan arsitektur untuk pengembang/asisten AI |

Urutan skrip pada `index.html` penting karena modul diekspos sebagai objek global `window`.

## Model Data

Setiap person memiliki struktur berikut:

```json
{
  "id": "p_xxx",
  "name": "Budi",
  "gender": "male",
  "birthDate": "1990-04-12",
  "birthYear": 1990,
  "birthMonth": 4,
  "shio": {
    "animalIndex": 6,
    "elementIndex": 3,
    "animalName": "Kuda",
    "elementName": "Logam",
    "year": 1990
  },
  "spouseId": "p_yyy",
  "parentIds": [],
  "childrenIds": []
}
```

- `birthDate` adalah sumber kebenaran utama.
- `birthYear` dan `birthMonth` tersedia untuk kompatibilitas data lama.
- Data lama yang hanya menyimpan tahun dan bulan tetap dapat dibuka.
- Relasi disimpan melalui `spouseId`, `parentIds`, dan `childrenIds`.

## Perhitungan Shio

- Indeks hewan: `((tahun Cina - 4) mod 12 + 12) mod 12`.
- Urutan hewan dari 0–11 adalah Tikus, Kerbau, Macan, Kelinci, Naga, Ular, Kuda, Kambing, Monyet, Ayam, Anjing, dan Babi.
- Elemen ditentukan dari digit terakhir tahun Cina:
  - 4/5: Kayu
  - 6/7: Api
  - 8/9: Tanah
  - 0/1: Logam
  - 2/3: Air
- Tahun shio Cina dimulai pada Tahun Baru Imlek, bukan tanggal 1 Januari.

Pada kelahiran Januari atau Februari, aplikasi menghitung tanggal Imlek tahun itu (memakai kalender Tionghoa bawaan browser, `Intl`) dan menentukan shio secara otomatis: lahir sebelum Imlek memakai shio tahun sebelumnya, pada/sesudah Imlek memakai shio tahun berjalan. Keterangan tanggal Imlek ditampilkan di form, dengan pengingat jika tanggal lahir berdekatan (±1 hari) dengan Imlek. Dua kartu pilihan manual (sebelum/sesudah Imlek) hanya muncul untuk data lama yang belum punya tanggal lengkap, atau jika browser tidak dapat menghitung Imlek.

## Teknologi

- HTML5
- CSS3
- JavaScript vanilla
- SVG untuk garis penghubung silsilah
- `localStorage` untuk penyimpanan otomatis
- `html2canvas` untuk ekspor PNG

Tidak ada framework frontend, bundler, atau backend yang diperlukan.

## Batasan Saat Ini

- Gestur sentuh hanya untuk pan dan zoom; kartu tidak dapat digeser lewat sentuhan
- Belum tersedia undo/redo
- Pencarian hanya berupa dropdown fokus (khusus ponsel); belum ada pencarian teks
- Ekspor gambar memerlukan koneksi internet
- Tabel penentuan Imlek dapat berbeda satu hari pada beberapa tahun yang sangat jarang

## Lisensi

Belum ada lisensi yang ditambahkan pada repositori ini. Hubungi pemilik repositori sebelum penggunaan atau distribusi di luar keperluan pribadi.
