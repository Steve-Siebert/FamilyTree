/**
 * Export Image Module
 * Menghasilkan dan mengunduh gambar pohon keluarga (PNG berkualitas tinggi) menggunakan html2canvas.
 *
 * Cara kerja (agar hasil tidak terpotong & garis penghubung ikut tergambar):
 *  1. Hitung batas seluruh kartu dalam koordinat pohon (tidak terpengaruh pan/zoom kanvas).
 *  2. Salin layer garis (SVG) dan layer kartu ke "panggung" tersembunyi seukuran pohon, tanpa transform.
 *  3. Garis SVG diberi atribut stroke langsung (style dari CSS tidak ikut saat SVG dirasterisasi).
 *  4. Panggung itulah yang difoto oleh html2canvas, lalu diunduh sebagai PNG.
 */

const EXPORT_PADDING = 48;       // ruang kosong di sekeliling pohon (px)
const EXPORT_MAX_SIDE = 16000;   // batas sisi kanvas browser (px)
const EXPORT_MAX_PIXELS = 40e6;  // batas total piksel agar aman di perangkat mobile

async function downloadTreeImage(containerElement, filenamePrefix = 'pohon-keluarga') {
  if (!containerElement) {
    alert('Area pohon keluarga tidak ditemukan!');
    return;
  }

  if (typeof html2canvas === 'undefined') {
    alert('Library html2canvas belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
    return;
  }

  // Hanya kartu/pasangan tingkat atas di layer node
  const items = Array.from(containerElement.children)
    .filter(el => el.matches('.person-card, .couple-group'));
  if (items.length === 0) {
    alert('Pohon keluarga masih kosong.');
    return;
  }

  const toast = showExportLoadingToast('Menyiapkan gambar pohon...');
  let stage = null;

  try {
    // 1. Batas seluruh pohon (koordinat layout asli, bukan koordinat layar)
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    items.forEach(el => {
      minX = Math.min(minX, el.offsetLeft);
      minY = Math.min(minY, el.offsetTop);
      maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth);
      maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
    });
    minX -= EXPORT_PADDING;
    minY -= EXPORT_PADDING;
    maxX += EXPORT_PADDING;
    maxY += EXPORT_PADDING;
    const width = Math.ceil(maxX - minX);
    const height = Math.ceil(maxY - minY);

    // 2. Panggung tersembunyi (di luar layar) tanpa transform pan/zoom
    stage = document.createElement('div');
    stage.className = 'export-stage';
    stage.style.cssText = [
      'position:absolute',
      'left:-100000px',
      'top:0',
      `width:${width}px`,
      `height:${height}px`,
      'overflow:hidden',
      'background:#f8fafc',
      'pointer-events:none'
    ].join(';');

    // Matikan animasi (mis. detak hati) agar hasil foto konsisten
    const styleEl = document.createElement('style');
    styleEl.textContent = '.export-stage *{animation:none !important;transition:none !important;}';
    stage.appendChild(styleEl);

    // 2a. Garis penghubung (SVG) dengan viewBox yang menutupi seluruh pohon
    const svgLayer = document.getElementById('tree-svg-layer');
    if (svgLayer) {
      const svg = svgLayer.cloneNode(true);
      svg.removeAttribute('id');
      svg.removeAttribute('class');
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svg.setAttribute('width', width);
      svg.setAttribute('height', height);
      svg.setAttribute('viewBox', `${minX} ${minY} ${width} ${height}`);
      svg.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;overflow:hidden;`;

      // Gaya garis ditulis langsung sebagai atribut (CSS .tree-path tidak ikut saat SVG dirasterisasi)
      svg.querySelectorAll('line, path').forEach(el => {
        el.setAttribute('stroke', '#94a3b8');
        el.setAttribute('stroke-width', '3.5');
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('stroke-linejoin', 'round');
        el.setAttribute('fill', 'none');
      });
      stage.appendChild(svg);
    }

    // 2b. Kartu anggota, digeser agar pojok kiri-atas pohon berada di (0, 0)
    const nodesClone = containerElement.cloneNode(true);
    nodesClone.removeAttribute('id');
    nodesClone.style.cssText = `position:absolute;left:${-minX}px;top:${-minY}px;width:0;height:0;overflow:visible;`;
    nodesClone.querySelectorAll('.selected, .dragging').forEach(el => el.classList.remove('selected', 'dragging'));
    stage.appendChild(nodesClone);

    document.body.appendChild(stage);

    // Pastikan font sudah siap sebelum difoto
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    // 3. Skala resolusi (2x), dibatasi agar tidak melebihi batas kanvas browser
    let scale = 2;
    scale = Math.min(scale, EXPORT_MAX_SIDE / Math.max(width, height));
    scale = Math.min(scale, Math.sqrt(EXPORT_MAX_PIXELS / (width * height)));
    scale = Math.max(0.25, scale);

    const canvas = await html2canvas(stage, {
      scale,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#f8fafc',
      logging: false,
      width,
      height,
      windowWidth: width,
      windowHeight: height,
      scrollX: 0,
      scrollY: 0
    });

    // 4. Unduh sebagai file PNG
    const blob = await new Promise((resolve, reject) => {
      try {
        canvas.toBlob(
          b => (b ? resolve(b) : reject(new Error('Gagal membuat file gambar (pohon terlalu besar).'))),
          'image/png'
        );
      } catch (err) {
        reject(err);
      }
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${filenamePrefix}-${dateStr}.png`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    showToast('🎉 Gambar pohon berhasil diunduh!');
  } catch (err) {
    console.error('Gagal mengunduh gambar:', err);
    const tainted = err && (err.name === 'SecurityError' || /tainted/i.test(err.message || ''));
    if (tainted) {
      alert(
        'Browser memblokir pembuatan gambar karena halaman dibuka langsung dari file (file://).\n\n' +
        'Jalankan lewat server lokal, mis. di folder proyek: "npx serve" atau "python -m http.server 8000", ' +
        'lalu buka alamat http://localhost-nya.'
      );
    } else {
      alert('Gagal mengunduh gambar pohon: ' + (err && err.message ? err.message : err));
    }
  } finally {
    if (stage) stage.remove();
    toast.remove();
  }
}

function showExportLoadingToast(text) {
  const container = document.getElementById('toast-container') || document.body;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span>⏳</span><span>${text}</span>`;
  container.appendChild(toast);
  return toast;
}

function showToast(text, duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = text;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

window.ExportImageModule = {
  downloadTreeImage,
  showToast
};
