/**
 * Main Application Controller (app.js)
 * Mengontrol logika rendering pohon hierarkis anti-tabrakan, drag & drop node dan kanvas,
 * garis konektor ortogonal, modal form ceria, serta fungsi ekspor/impor.
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Inisialisasi Data & Pohon
  let savedData = window.StorageModule.loadFromStorage();
  if (!savedData || savedData.length === 0) {
    savedData = window.StorageModule.getSampleData();
    window.StorageModule.saveToStorage(savedData);
  }

  const tree = new window.FamilyTree(savedData);

  // 2. State Aplikasi
  let scale = 1;
  let panX = 0;
  let panY = 0;

  // Tampilan mobile: lebar layar <= 768px. Di mobile pohon TIDAK di-fit ke layar
  // (kartu jadi terlalu kecil); tampilan dipusatkan pada satu orang dengan zoom nyaman dibaca.
  const mobileQuery = window.matchMedia('(max-width: 768px)');
  const MOBILE_INITIAL_SCALE = 0.85;
  let mobileViewInitialized = false;

  function isMobile() {
    return mobileQuery.matches;
  }

  // Batas zoom. Di mobile zoom-out boleh lebih jauh agar pohon besar tetap bisa dilihat utuh secara manual.
  const MAX_SCALE = 2.5;
  function getMinScale() {
    return isMobile() ? 0.2 : 0.35;
  }

  // Waktu sentuhan terakhir: untuk mengabaikan mousedown "tiruan" yang dikirim browser setelah ketukan
  let lastTouchTime = 0;

  // Fokus ke satu anggota (dipakai dropdown fokus & tombol pusatkan di mobile)
  let focusedPersonId = null;
  let viewAnimRaf = null;

  // State Dragging Kanvas
  let isCanvasDragging = false;
  let canvasDragStartX = 0;
  let canvasDragStartY = 0;

  // State Dragging Node
  let isNodeDragging = false;
  let draggedElement = null;
  let draggedUnit = null;
  let nodeDragStartX = 0;
  let nodeDragStartY = 0;
  let unitInitialX = 0;
  let unitInitialY = 0;
  let hasMovedNode = false;

  let activePersonId = null;
  let modalMode = 'add_first'; // 'add_spouse' | 'add_child' | 'add_parent' | 'edit' | 'add_first'
  let targetPersonId = null;
  let currentFormShio = null;

  // Cache Layout Positions untuk Redraw Cepat saat Dragging
  let currentLayout = null;

  // Elemen DOM Utama
  const canvasContainer = document.getElementById('canvas-container');
  const treeViewport = document.getElementById('tree-viewport');
  const treeNodesLayer = document.getElementById('tree-nodes-layer');
  const treeSvgLayer = document.getElementById('tree-svg-layer');
  const emptyState = document.getElementById('empty-state');
  const actionPopover = document.getElementById('action-popover');
  const popoverTitle = document.getElementById('popover-title');
  const focusSelect = document.getElementById('focus-select');

  // Modal DOM
  const personModal = document.getElementById('person-modal');
  const modalTitle = document.getElementById('modal-title');
  const personForm = document.getElementById('person-form');
  const inputName = document.getElementById('input-name');
  const inputBirthDate = document.getElementById('input-birthdate');
  const janFebSubtitle = document.getElementById('jan-feb-subtitle');
  const genderMaleBtn = document.getElementById('gender-male-btn');
  const genderFemaleBtn = document.getElementById('gender-female-btn');
  const janFebBanner = document.getElementById('jan-feb-banner');
  const shioCompareGrid = document.getElementById('shio-compare-grid');
  const previewAvatar = document.getElementById('preview-avatar');
  const previewTitle = document.getElementById('preview-title');
  const previewDesc = document.getElementById('preview-desc');
  let selectedGender = 'male';
  // true = tanggal lahir di form hanya perkiraan (data lama yang baru punya tahun & bulan)
  let dateIsApproximate = false;

  // ==========================================================================
  // Rendering Pohon & Garis Silsilah Hierarkis Anti-Tabrakan
  // ==========================================================================
  function renderTree() {
    cancelViewAnimation();
    treeNodesLayer.innerHTML = '';
    treeSvgLayer.innerHTML = '';
    closePopover();

    const allPersons = tree.getAll();
    if (allPersons.length === 0) {
      emptyState.style.display = 'flex';
      populateFocusSelect();
      return;
    } else {
      emptyState.style.display = 'none';
    }

    // 1. Hitung tata letak hierarkis menggunakan algoritma di tree.js
    currentLayout = tree.calculateLayout();
    const { units } = currentLayout;

    // Simpan posisi asal tiap unit: setelah di-drag, kartu akan kembali ke sini
    units.forEach(u => {
      u.homeX = u.x;
      u.homeY = u.y;
    });

    // 2. Render setiap Unit (Couple atau Single) ke DOM
    units.forEach(u => {
      if (u.isCouple) {
        const [p1, p2] = u.persons;
        const coupleGroup = document.createElement('div');
        coupleGroup.className = 'couple-group';
        coupleGroup.dataset.unitId = u.id;
        coupleGroup.style.left = `${u.x}px`;
        coupleGroup.style.top = `${u.y}px`;

        const card1 = createPersonCard(p1);
        const card2 = createPersonCard(p2);

        const heart = document.createElement('div');
        heart.className = 'couple-heart';
        heart.innerHTML = '❤️';
        heart.title = 'Pasangan Menikah';

        coupleGroup.appendChild(card1);
        coupleGroup.appendChild(heart);
        coupleGroup.appendChild(card2);
        treeNodesLayer.appendChild(coupleGroup);

        // Pasang event drag-and-drop untuk couple unit
        attachDragListener(coupleGroup, u);
      } else {
        const p = u.persons[0];
        const card = createPersonCard(p);
        card.dataset.unitId = u.id;
        card.style.position = 'absolute';
        card.style.left = `${u.x}px`;
        card.style.top = `${u.y}px`;
        treeNodesLayer.appendChild(card);

        // Pasang event drag-and-drop untuk single unit
        attachDragListener(card, u);
      }
    });

    // 3. Kalibrasi koordinat kartu dan hati presisi langsung dari DOM
    updateNodeCoordinatesFromDOM();

    // 4. Render Garis Konektor Ortogonal yang Rapi
    redrawConnectors();
    if (isMobile()) {
      applyMobileView();
    } else {
      fitTreeToCanvas();
    }

    populateFocusSelect();
  }

  /**
   * Kalibrasi posisi piksel tengah kartu dan hati secara akurat dari DOM
   */
  function updateNodeCoordinatesFromDOM() {
    if (!currentLayout) return;

    currentLayout.units.forEach(u => {
      const unitEl = treeNodesLayer.querySelector(`[data-unit-id="${u.id}"]`);
      if (!unitEl) return;

      if (u.isCouple) {
        const cards = unitEl.querySelectorAll('.person-card');
        const heartEl = unitEl.querySelector('.couple-heart');
        const p1 = u.persons[0];
        const p2 = u.persons[1];
        const borderLeft = unitEl.clientLeft || 0;
        const borderTop = unitEl.clientTop || 0;

        if (cards.length >= 2) {
          const c1 = cards[0];
          const c2 = cards[1];

          const p1CenterX = unitEl.offsetLeft + borderLeft + c1.offsetLeft + (c1.offsetWidth / 2);
          const p1TopY = unitEl.offsetTop + borderTop + c1.offsetTop;
          const p1BottomY = p1TopY + c1.offsetHeight;

          const p2CenterX = unitEl.offsetLeft + borderLeft + c2.offsetLeft + (c2.offsetWidth / 2);
          const p2TopY = unitEl.offsetTop + borderTop + c2.offsetTop;
          const p2BottomY = p2TopY + c2.offsetHeight;

          currentLayout.nodePositions.set(p1.id, {
            centerX: p1CenterX,
            topY: p1TopY,
            bottomY: p1BottomY,
            width: c1.offsetWidth,
            height: c1.offsetHeight
          });

          currentLayout.nodePositions.set(p2.id, {
            centerX: p2CenterX,
            topY: p2TopY,
            bottomY: p2BottomY,
            width: c2.offsetWidth,
            height: c2.offsetHeight
          });
        }

        if (heartEl) {
          u.heartCenterX = unitEl.offsetLeft + borderLeft + heartEl.offsetLeft + (heartEl.offsetWidth / 2);
          u.heartCenterY = unitEl.offsetTop + borderTop + heartEl.offsetTop + (heartEl.offsetHeight / 2);
        }
      } else {
        const p = u.persons[0];
        const cCenterX = unitEl.offsetLeft + (unitEl.offsetWidth / 2);
        const cTopY = unitEl.offsetTop;
        const cBottomY = cTopY + unitEl.offsetHeight;

        currentLayout.nodePositions.set(p.id, {
          centerX: cCenterX,
          topY: cTopY,
          bottomY: cBottomY,
          width: unitEl.offsetWidth,
          height: unitEl.offsetHeight
        });
      }
    });
  }

  /**
   * Menggambar garis konektor silsilah pohon ortogonal (Stepped Tree Connectors)
   * Garis keluar tepat dari tengah hati (hati di depan garis) dan masuk tepat di tengah atas kartu anak.
   */
  function redrawConnectors() {
    if (!currentLayout) return;
    treeSvgLayer.innerHTML = '';

    const { units, nodePositions, rowGap } = currentLayout;

    // Petakan anak ke masing-masing parent unit
    units.forEach(parentUnit => {
      if (parentUnit.childrenUnits.length === 0) return;

      // Titik awal garis orang tua: Dari TENGAH HATI jika pasangan
      let parentStartX, parentStartY;

      if (parentUnit.isCouple) {
        parentStartX = parentUnit.heartCenterX || (parentUnit.x + (parentUnit.width / 2));
        parentStartY = parentUnit.heartCenterY || (parentUnit.y + 102.5);
      } else {
        const p = parentUnit.persons[0];
        const pos = nodePositions.get(p.id);
        parentStartX = pos ? pos.centerX : (parentUnit.x + parentUnit.width / 2);
        parentStartY = pos ? pos.bottomY : (parentUnit.y + parentUnit.height);
      }

      const forkY = parentUnit.y + parentUnit.height + (rowGap / 2.5);

      // Kumpulkan titik tujuan atas (TEPAT DI TENGAH KARTU) dari masing-masing anak
      const childTargets = [];

      parentUnit.childrenUnits.forEach(childUnit => {
        let targetX, targetY;

        if (childUnit.isCouple) {
          // Jika anak sudah menikah, arahkan garis tepat ke TENGAH KARTU si anak kandung
          const biologicalChild = childUnit.persons.find(p => 
            p.parentIds.some(pid => parentUnit.persons.some(par => par.id === pid))
          );
          if (biologicalChild && nodePositions.has(biologicalChild.id)) {
            const pos = nodePositions.get(biologicalChild.id);
            targetX = pos.centerX;
            targetY = pos.topY;
          } else {
            const p1 = childUnit.persons[0];
            const pos = nodePositions.get(p1.id);
            targetX = pos ? pos.centerX : (childUnit.x + childUnit.width / 2);
            targetY = pos ? pos.topY : childUnit.y;
          }
        } else {
          const p = childUnit.persons[0];
          const pos = nodePositions.get(p.id);
          targetX = pos ? pos.centerX : (childUnit.x + childUnit.width / 2);
          targetY = pos ? pos.topY : childUnit.y;
        }

        childTargets.push({ x: targetX, y: targetY });
      });

      if (childTargets.length === 0) return;

      // 1. Gambar batang vertikal lurus turun dari TENGAH HATI ke level cabang (forkY)
      drawSvgLine(parentStartX, parentStartY, parentStartX, forkY);

      if (childTargets.length === 1) {
        const child = childTargets[0];
        if (Math.abs(child.x - parentStartX) < 1.5) {
          // Jika anak sejajar, tarik garis lurus langsung dari hati ke tengah kartu anak
          drawSvgLine(parentStartX, parentStartY, parentStartX, child.y);
        } else {
          // Garis bertingkat halus L dari orang tua ke anak
          drawSvgPath(`M ${parentStartX} ${forkY} L ${child.x} ${forkY} L ${child.x} ${child.y}`);
        }
      } else {
        // Banyak anak: Garis horizontal menghubungkan semua anak
        const allX = childTargets.map(c => c.x);
        const minX = Math.min(...allX, parentStartX);
        const maxX = Math.max(...allX, parentStartX);

        // Garis horizontal pembagi
        drawSvgLine(minX, forkY, maxX, forkY);

        // Garis vertikal turun tepat ke tengah atas masing-masing kartu anak
        childTargets.forEach(child => {
          drawSvgLine(child.x, forkY, child.x, child.y);
        });
      }
    });

    treeSvgLayer.setAttribute('width', '100%');
    treeSvgLayer.setAttribute('height', '100%');
  }

  function drawSvgLine(x1, y1, x2, y2) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('class', 'tree-path');
    treeSvgLayer.appendChild(line);
  }

  function drawSvgPath(d) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', 'tree-path');
    treeSvgLayer.appendChild(path);
  }

  // Membuat Elemen Kartu Anggota DOM
  function createPersonCard(person) {
    const card = document.createElement('div');
    card.className = `person-card gender-${person.gender}`;
    card.dataset.id = person.id;

    const shio = person.shio || window.ShioModule.getShioInfo(person.birthYear);
    const spriteStyle = window.ShioModule.getSpriteStyle(shio.animalIndex, shio.elementIndex);

    const genderSymbol = person.gender === 'female' ? '♀' : '♂';
    const genderClass = person.gender;
    const birthText = person.birthDate
      ? window.ShioModule.formatDateID(person.birthDate, true)
      : `Tahun ${person.birthYear}`;

    card.innerHTML = `
      <div class="avatar-frame" style="border-color: ${shio.elementBorder || '#cbd5e1'};">
        <div class="shio-sprite" style="
          background-image: ${spriteStyle.backgroundImage};
          background-size: ${spriteStyle.backgroundSize};
          background-position: ${spriteStyle.backgroundPosition};
          background-repeat: ${spriteStyle.backgroundRepeat};
        "></div>
      </div>
      <div class="person-name-wrap">
        <span class="person-name" title="${escapeHtml(person.name)}">${escapeHtml(person.name)}</span>
      </div>
      <div class="shio-badge" style="background-color: ${shio.elementBg}; color: ${shio.elementColor};">
        <span>${shio.elementIcon}</span>
        <span>${shio.animalName} ${shio.elementName}</span>
        <span class="gender-char ${genderClass}" title="${person.gender === 'female' ? 'Perempuan' : 'Laki-laki'}">${genderSymbol}</span>
      </div>
      <div class="birth-year-text">${birthText}</div>
    `;

    // Klik kartu untuk membuka popover aksi (hanya jika bukan dragging)
    card.addEventListener('click', (e) => {
      if (hasMovedNode) return;
      e.stopPropagation();
      openPopover(person, card);
    });

    return card;
  }

  // ==========================================================================
  // Drag-and-Drop Node Interaktif (Per Unit Pasangan atau Lajang)
  // ==========================================================================
  function attachDragListener(element, unit) {
    element.addEventListener('mousedown', (e) => {
      // Abaikan klik kanan
      if (e.button !== 0) return;
      // Abaikan jika klik tombol menu popover
      if (e.target.closest('.action-popover')) return;
      // Abaikan mousedown "tiruan" setelah ketukan sentuh: kartu tidak bisa di-drag lewat sentuhan
      if (Date.now() - lastTouchTime < 700) return;

      isNodeDragging = true;
      hasMovedNode = false;
      draggedElement = element;
      draggedUnit = unit;

      nodeDragStartX = e.clientX;
      nodeDragStartY = e.clientY;

      // Hentikan animasi kembali jika kartu masih dalam perjalanan pulang
      if (unit.snapRaf) {
        cancelAnimationFrame(unit.snapRaf);
        unit.snapRaf = null;
      }

      unitInitialX = unit.x;
      unitInitialY = unit.y;

      element.classList.add('dragging');
      closePopover();
      e.stopPropagation();
    });
  }

  /**
   * Memindahkan satu unit (pasangan/lajang) ke posisi tertentu, termasuk memperbarui
   * koordinat internal dan menggambar ulang garis konektor.
   */
  function moveUnitTo(unit, element, newX, newY) {
    unit.x = newX;
    unit.y = newY;
    element.style.left = `${newX}px`;
    element.style.top = `${newY}px`;

    if (unit.isCouple) {
      const [p1, p2] = unit.persons;
      const p1Pos = currentLayout.nodePositions.get(p1.id);
      const p2Pos = currentLayout.nodePositions.get(p2.id);
      const cards = element.querySelectorAll('.person-card');
      const heartEl = element.querySelector('.couple-heart');
      const borderLeft = element.clientLeft || 0;
      const borderTop = element.clientTop || 0;

      if (cards.length >= 2) {
        const c1 = cards[0];
        const c2 = cards[1];
        if (p1Pos) {
          p1Pos.x = newX + borderLeft + c1.offsetLeft;
          p1Pos.y = newY + borderTop + c1.offsetTop;
          p1Pos.centerX = p1Pos.x + (c1.offsetWidth / 2);
          p1Pos.topY = p1Pos.y;
          p1Pos.bottomY = p1Pos.topY + c1.offsetHeight;
        }
        if (p2Pos) {
          p2Pos.x = newX + borderLeft + c2.offsetLeft;
          p2Pos.y = newY + borderTop + c2.offsetTop;
          p2Pos.centerX = p2Pos.x + (c2.offsetWidth / 2);
          p2Pos.topY = p2Pos.y;
          p2Pos.bottomY = p2Pos.topY + c2.offsetHeight;
        }
      }
      if (heartEl) {
        unit.heartCenterX = newX + borderLeft + heartEl.offsetLeft + (heartEl.offsetWidth / 2);
        unit.heartCenterY = newY + borderTop + heartEl.offsetTop + (heartEl.offsetHeight / 2);
      }
    } else {
      const p = unit.persons[0];
      const pPos = currentLayout.nodePositions.get(p.id);
      if (pPos) {
        pPos.x = newX;
        pPos.y = newY;
        pPos.centerX = newX + (element.offsetWidth / 2);
        pPos.topY = newY;
        pPos.bottomY = newY + element.offsetHeight;
      }
    }

    redrawConnectors();
  }

  /**
   * Efek karet: setelah dilepas, kartu melenting kembali ke posisi asalnya.
   */
  function snapBack(unit, element) {
    if (unit.snapRaf) cancelAnimationFrame(unit.snapRaf);

    const startX = unit.x;
    const startY = unit.y;
    const homeX = unit.homeX !== undefined ? unit.homeX : startX;
    const homeY = unit.homeY !== undefined ? unit.homeY : startY;
    const dx = homeX - startX;
    const dy = homeY - startY;
    if (Math.hypot(dx, dy) < 0.5) return;

    const DURATION = 500; // ms
    const startTime = performance.now();
    const easeOutElastic = (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    };

    const step = (now) => {
      // Pohon sudah digambar ulang (elemen lama terlepas) -> berhenti
      if (!element.isConnected) {
        unit.snapRaf = null;
        return;
      }
      const t = Math.min(1, (now - startTime) / DURATION);
      const k = easeOutElastic(t);
      moveUnitTo(unit, element, startX + dx * k, startY + dy * k);
      if (t < 1) {
        unit.snapRaf = requestAnimationFrame(step);
      } else {
        unit.snapRaf = null;
        moveUnitTo(unit, element, homeX, homeY);
      }
    };
    unit.snapRaf = requestAnimationFrame(step);
  }

  // Window Mouse Move untuk Dragging Node dan Kanvas
  window.addEventListener('mousemove', (e) => {
    // 1. Dragging Node/Kartu
    if (isNodeDragging && draggedElement && draggedUnit) {
      const dx = (e.clientX - nodeDragStartX) / scale;
      const dy = (e.clientY - nodeDragStartY) / scale;

      if (Math.hypot(dx, dy) > 4) {
        hasMovedNode = true;
      }

      moveUnitTo(draggedUnit, draggedElement, unitInitialX + dx, unitInitialY + dy);
      return;
    }

    // 2. Dragging Kanvas (Pan)
    if (isCanvasDragging) {
      panX = e.clientX - canvasDragStartX;
      panY = e.clientY - canvasDragStartY;
      updateViewportTransform();
    }
  });

  // Window Mouse Up untuk Mengakhiri Dragging
  window.addEventListener('mouseup', () => {
    if (isNodeDragging && draggedElement && draggedUnit) {
      draggedElement.classList.remove('dragging');

      if (hasMovedNode) {
        // Efek karet: kartu otomatis kembali ke tempat semula (posisi tidak disimpan)
        snapBack(draggedUnit, draggedElement);
      }

      isNodeDragging = false;
      draggedElement = null;
      draggedUnit = null;
    }

    if (isCanvasDragging) {
      isCanvasDragging = false;
      canvasContainer.classList.remove('grabbing');
    }
  });

  // ==========================================================================
  // Action Popover Menu (Klik Node)
  // ==========================================================================
  function openPopover(person, cardElement) {
    activePersonId = person.id;
    focusedPersonId = person.id; // anggota yang diketuk menjadi fokus saat ini
    syncFocusSelect();
    document.querySelectorAll('.person-card').forEach(c => c.classList.remove('selected'));
    cardElement.classList.add('selected');

    // Tombol Pasangan
    const spouseBtn = document.getElementById('pop-add-spouse');
    spouseBtn.style.display = (person.spouseId && tree.get(person.spouseId)) ? 'none' : 'flex';

    // Tombol Orang Tua
    const parentBtn = document.getElementById('pop-add-parent');
    parentBtn.style.display = (person.parentIds && person.parentIds.length >= 2) ? 'none' : 'flex';

    // Mobile: bottom sheet di dasar layar. Desktop: popover melayang di samping kartu.
    if (isMobile()) {
      showPopoverAsBottomSheet(person, cardElement);
      return;
    }

    actionPopover.classList.remove('bottom-sheet');
    const rect = cardElement.getBoundingClientRect();
    const canvasRect = canvasContainer.getBoundingClientRect();

    let popoverLeft = rect.right - canvasRect.left + 10;
    let popoverTop = rect.top - canvasRect.top;

    if (popoverLeft + 200 > window.innerWidth) {
      popoverLeft = rect.left - canvasRect.left - 200;
    }

    actionPopover.style.left = `${popoverLeft}px`;
    actionPopover.style.top = `${popoverTop}px`;
    actionPopover.style.display = 'flex';
  }

  /**
   * Mobile: tampilkan menu anggota sebagai bottom sheet (dengan nama anggota sebagai judul).
   * Jika kartu yang diketuk tertutup sheet, tampilan digeser ke atas secukupnya.
   */
  function showPopoverAsBottomSheet(person, cardElement) {
    popoverTitle.textContent = person.name;
    actionPopover.classList.add('bottom-sheet');
    document.body.classList.add('sheet-open'); // menyembunyikan tombol zoom mengambang
    actionPopover.style.left = '';
    actionPopover.style.top = '';
    actionPopover.style.display = 'flex';

    const visibleBottom = window.innerHeight - actionPopover.offsetHeight - 12;
    const cardRect = cardElement.getBoundingClientRect();
    const canvasTop = canvasContainer.getBoundingClientRect().top;

    const overlap = cardRect.bottom - visibleBottom;   // seberapa jauh kartu tertutup sheet
    const room = cardRect.top - canvasTop - 8;         // sisa ruang agar kartu tidak keluar dari atas
    const shift = Math.min(overlap, room);
    if (shift > 0) {
      cancelViewAnimation();
      panY -= shift;
      updateViewportTransform();
    }
  }

  function closePopover() {
    activePersonId = null;
    document.body.classList.remove('sheet-open');
    actionPopover.style.display = 'none';
    document.querySelectorAll('.person-card').forEach(c => c.classList.remove('selected'));
  }

  // ==========================================================================
  // Modal Form & Logika Pemilihan Shio (Termasuk Jan/Feb)
  // ==========================================================================
  function openModal(mode, targetId = null) {
    modalMode = mode;
    targetPersonId = targetId;
    closePopover();

    const targetPerson = targetId ? tree.get(targetId) : null;
    personForm.reset();
    currentFormShio = null;
    dateIsApproximate = false;

    if (mode === 'add_first') {
      modalTitle.innerHTML = '✨ Tambah Anggota Pertama';
      setGender('male');
      inputBirthDate.value = window.ShioModule.toISODate(new Date().getFullYear(), 6, 15);
    } else if (mode === 'add_spouse') {
      modalTitle.innerHTML = `💍 Tambah Pasangan untuk <b>${escapeHtml(targetPerson.name)}</b>`;
      setGender(targetPerson.gender === 'male' ? 'female' : 'male');
      inputBirthDate.value = window.ShioModule.toISODate(targetPerson.birthYear, 6, 15);
    } else if (mode === 'add_child') {
      modalTitle.innerHTML = `👶 Tambah Anak untuk <b>${escapeHtml(targetPerson.name)}</b>`;
      setGender('male');
      inputBirthDate.value = window.ShioModule.toISODate(targetPerson.birthYear + 25, 6, 15);
    } else if (mode === 'add_parent') {
      modalTitle.innerHTML = `👨‍👩‍👧 Tambah Orang Tua untuk <b>${escapeHtml(targetPerson.name)}</b>`;
      if (targetPerson.parentIds.length === 1) {
        const p1 = tree.get(targetPerson.parentIds[0]);
        setGender(p1 && p1.gender === 'male' ? 'female' : 'male');
      } else {
        setGender('male');
      }
      inputBirthDate.value = window.ShioModule.toISODate(Math.max(1940, targetPerson.birthYear - 25), 6, 15);
    } else if (mode === 'edit') {
      modalTitle.innerHTML = `✏️ Edit Data: <b>${escapeHtml(targetPerson.name)}</b>`;
      inputName.value = targetPerson.name;
      if (targetPerson.birthDate) {
        inputBirthDate.value = targetPerson.birthDate;
      } else {
        // Data lama hanya punya tahun & bulan: isi perkiraan tanggal 15 dan tandai sebagai perkiraan
        inputBirthDate.value = window.ShioModule.toISODate(targetPerson.birthYear, targetPerson.birthMonth || 6, 15);
        dateIsApproximate = true;
      }
      setGender(targetPerson.gender);
      currentFormShio = targetPerson.shio;
    }

    updateShioCalculation();
    personModal.classList.add('active');
    // Di mobile jangan langsung memunculkan keyboard (menutupi form); pengguna mengetuk kolom nama sendiri
    if (!isMobile()) inputName.focus();
  }

  function closeModal() {
    personModal.classList.remove('active');
    currentFormShio = null;
  }

  function setGender(gender) {
    selectedGender = gender === 'female' ? 'female' : 'male';
    if (selectedGender === 'male') {
      genderMaleBtn.classList.add('active');
      genderFemaleBtn.classList.remove('active');
    } else {
      genderFemaleBtn.classList.add('active');
      genderMaleBtn.classList.remove('active');
    }
  }

  genderMaleBtn.addEventListener('click', () => setGender('male'));
  genderFemaleBtn.addEventListener('click', () => setGender('female'));

  /**
   * Teks penjelasan Imlek untuk banner Januari/Februari
   */
  function describeImlek(detected) {
    if (dateIsApproximate) {
      return 'Tanggal lahir lengkap belum tercatat. Pilih Shio yang sesuai, atau isi tanggal lahir agar terdeteksi otomatis:';
    }
    if (!detected || !detected.imlek) {
      return 'Browser ini tidak bisa menghitung tanggal Imlek. Pilih Shio yang tepat:';
    }
    const im = detected.imlek;
    const imlekText = window.ShioModule.formatDateID(window.ShioModule.toISODate(im.year, im.month, im.day));
    const s = detected.shio;
    let text = `Imlek ${im.year} jatuh pada ${imlekText}. Lahir ${detected.isBeforeImlek ? 'sebelum' : 'pada/sesudah'} Imlek, jadi Shio-nya ${s.animalName} ${s.elementName}.`;
    if (detected.nearImlek) {
      text += ' Tanggalnya berdekatan dengan Imlek, jadi pastikan tanggal lahirnya benar ya!';
    }
    return text;
  }

  function updateShioCalculation() {
    const pd = window.ShioModule.parseISODate(inputBirthDate.value);

    if (!pd || pd.year < 1800 || pd.year > 2200) {
      janFebBanner.style.display = 'none';
      return;
    }

    // Shio otomatis dari tanggal lahir lengkap (memperhitungkan Tahun Baru Imlek)
    const detected = window.ShioModule.getShioForDate(inputBirthDate.value);

    if (pd.month === 1 || pd.month === 2) {
      janFebBanner.style.display = 'block';
      const options = window.ShioModule.getJanFebShioOptions(pd.year);
      const autoBefore = !!(detected && detected.isBeforeImlek);
      const autoAfter = !!(detected && !detected.isBeforeImlek);

      janFebSubtitle.textContent = describeImlek(detected);
      shioCompareGrid.innerHTML = '';

      // Tanggal sudah jelas -> Shio otomatis, tidak perlu memilih kartu.
      // Kartu pilihan hanya muncul jika perlu konfirmasi manual.
      const needsChoice = dateIsApproximate || !detected;
      shioCompareGrid.style.display = needsChoice ? '' : 'none';
      if (!needsChoice) {
        applySelectedShio(detected.shio);
        return;
      }

      const cardA = createChoiceCard(options.beforeImlek, 'A. Sebelum Imlek' + (autoBefore ? ' ✓' : ''), () => {
        selectShioChoice(options.beforeImlek, cardA);
      });

      const cardB = createChoiceCard(options.afterImlek, 'B. Sesudah Imlek' + (autoAfter ? ' ✓' : ''), () => {
        selectShioChoice(options.afterImlek, cardB);
      });

      shioCompareGrid.appendChild(cardA);
      shioCompareGrid.appendChild(cardB);

      // Pertahankan pilihan yang sudah ada (mis. saat edit atau pilihan manual),
      // jika tidak ada, pakai hasil deteksi otomatis (default: sesudah Imlek)
      let useBefore;
      if (currentFormShio && currentFormShio.animalIndex === options.beforeImlek.animalIndex) {
        useBefore = true;
      } else if (currentFormShio && currentFormShio.animalIndex === options.afterImlek.animalIndex) {
        useBefore = false;
      } else {
        useBefore = autoBefore;
      }

      if (useBefore) {
        selectShioChoice(options.beforeImlek, cardA);
      } else {
        selectShioChoice(options.afterImlek, cardB);
      }
    } else {
      janFebBanner.style.display = 'none';
      applySelectedShio(detected ? detected.shio : window.ShioModule.getShioInfo(pd.year));
    }
  }

  function createChoiceCard(shioInfo, tagLabel, onClick) {
    const card = document.createElement('div');
    card.className = 'shio-choice-card';

    const spriteStyle = window.ShioModule.getSpriteStyle(shioInfo.animalIndex, shioInfo.elementIndex);

    card.innerHTML = `
      <div class="choice-tag">${tagLabel}</div>
      <div class="choice-avatar" style="border-color: ${shioInfo.elementBorder};">
        <div style="
          width: 100%; height: 100%;
          background-image: ${spriteStyle.backgroundImage};
          background-size: ${spriteStyle.backgroundSize};
          background-position: ${spriteStyle.backgroundPosition};
        "></div>
      </div>
      <div class="choice-name">${shioInfo.animalName} ${shioInfo.elementName}</div>
      <div style="font-size: 11px; color: #64748b;">(Tahun ${shioInfo.year})</div>
    `;

    card.addEventListener('click', onClick);
    return card;
  }

  function selectShioChoice(shioInfo, selectedCardElement) {
    document.querySelectorAll('.shio-choice-card').forEach(c => c.classList.remove('selected'));
    if (selectedCardElement) selectedCardElement.classList.add('selected');
    applySelectedShio(shioInfo);
  }

  function applySelectedShio(shioInfo) {
    currentFormShio = shioInfo;
    const spriteStyle = window.ShioModule.getSpriteStyle(shioInfo.animalIndex, shioInfo.elementIndex);

    previewAvatar.style.borderColor = shioInfo.elementBorder;
    previewAvatar.innerHTML = `
      <div style="
        width: 100%; height: 100%;
        background-image: ${spriteStyle.backgroundImage};
        background-size: ${spriteStyle.backgroundSize};
        background-position: ${spriteStyle.backgroundPosition};
      "></div>
    `;

    previewTitle.innerHTML = `${shioInfo.elementIcon} Shio ${shioInfo.animalName} (${shioInfo.elementName})`;
    previewDesc.innerHTML = `Karakter elemen ${shioInfo.elementName} yang ceria & ramah`;
  }

  // Mengubah tanggal lahir = hitung ulang Shio otomatis (pilihan manual sebelumnya dilepas)
  function onBirthDateChange() {
    dateIsApproximate = false;
    currentFormShio = null;
    updateShioCalculation();
  }
  inputBirthDate.addEventListener('input', onBirthDateChange);
  inputBirthDate.addEventListener('change', onBirthDateChange);

  // Submit Form
  personForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = inputName.value.trim() || 'Anggota Baru';
    const pd = window.ShioModule.parseISODate(inputBirthDate.value);
    // Jangan menyimpan tanggal perkiraan (data lama) sebagai tanggal lahir sebenarnya
    const birthDate = (pd && !dateIsApproximate) ? inputBirthDate.value : null;
    const birthYear = pd ? pd.year : new Date().getFullYear();
    const birthMonth = pd ? pd.month : 1;
    const shio = currentFormShio || window.ShioModule.getShioInfo(birthYear);

    const personData = {
      name,
      gender: selectedGender,
      birthDate,
      birthYear,
      birthMonth,
      shio
    };

    // Untuk mengetahui anggota baru yang ditambahkan (dipakai untuk fokus di mobile)
    const idsBefore = new Set(tree.getAll().map(p => p.id));

    if (modalMode === 'add_first') {
      tree.addPerson(personData);
      window.ExportImageModule.showToast('🎉 Anggota pertama berhasil ditambahkan!');
    } else if (modalMode === 'add_spouse') {
      tree.addSpouse(targetPersonId, personData);
      window.ExportImageModule.showToast('💍 Pasangan berhasil ditambahkan!');
    } else if (modalMode === 'add_child') {
      tree.addChild(targetPersonId, personData);
      window.ExportImageModule.showToast('👶 Anak berhasil ditambahkan!');
    } else if (modalMode === 'add_parent') {
      tree.addParent(targetPersonId, personData);
      window.ExportImageModule.showToast('👨‍👩‍👧 Orang tua berhasil ditambahkan!');
    } else if (modalMode === 'edit') {
      tree.updatePerson(targetPersonId, personData);
      window.ExportImageModule.showToast('✏️ Data berhasil diperbarui!');
    }

    window.StorageModule.saveToStorage(tree.getAll());
    closeModal();
    renderTree();

    // Di mobile pohon tidak di-fit ke layar: arahkan tampilan ke anggota yang baru ditambah/diubah
    if (isMobile()) {
      const addedPerson = tree.getAll().find(p => !idsBefore.has(p.id));
      const focusId = modalMode === 'edit' ? targetPersonId : (addedPerson && addedPerson.id);
      if (focusId) focusOnPerson(focusId);
    }
  });

  // Event Tombol Popover
  document.getElementById('pop-add-spouse').addEventListener('click', () => {
    if (activePersonId) openModal('add_spouse', activePersonId);
  });
  document.getElementById('pop-add-child').addEventListener('click', () => {
    if (activePersonId) openModal('add_child', activePersonId);
  });
  document.getElementById('pop-add-parent').addEventListener('click', () => {
    if (activePersonId) openModal('add_parent', activePersonId);
  });
  document.getElementById('pop-edit').addEventListener('click', () => {
    if (activePersonId) openModal('edit', activePersonId);
  });
  document.getElementById('pop-delete').addEventListener('click', () => {
    if (activePersonId) {
      const p = tree.get(activePersonId);
      if (confirm(`Apakah Anda yakin ingin menghapus "${p.name}" dari pohon keluarga?`)) {
        const deletedId = activePersonId;
        // Calon fokus setelah penghapusan: pasangan, orang tua, lalu anak
        const neighbours = [p.spouseId, ...(p.parentIds || []), ...(p.childrenIds || [])];

        tree.deletePerson(deletedId);
        window.StorageModule.saveToStorage(tree.getAll());
        renderTree();
        if (focusedPersonId === deletedId) focusedPersonId = null;
        syncFocusSelect();

        if (isMobile()) {
          const nextId = neighbours.find(id => id && tree.get(id)) || getDefaultFocusId();
          if (nextId) {
            focusOnPerson(nextId);
          } else {
            mobileViewInitialized = false; // pohon kosong: anggota berikutnya akan dipusatkan otomatis
          }
        }
        window.ExportImageModule.showToast('🗑️ Anggota berhasil dihapus');
      }
      closePopover();
    }
  });

  document.getElementById('btn-close-modal').addEventListener('click', closeModal);
  document.getElementById('btn-cancel-modal').addEventListener('click', closeModal);
  personModal.addEventListener('click', (e) => {
    if (e.target === personModal) closeModal();
  });

  // ==========================================================================
  // Pan & Zoom Kanvas
  // ==========================================================================
  function updateViewportTransform() {
    treeViewport.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  }

  /**
   * Memusatkan titik (x, y) koordinat pohon ke tengah kanvas pada skala tertentu (tanpa animasi).
   */
  function centerOnPoint(x, y, targetScale) {
    scale = targetScale;
    panX = canvasContainer.clientWidth / 2 - x * scale;
    panY = canvasContainer.clientHeight / 2 - y * scale;
    updateViewportTransform();
  }

  /**
   * Tampilan awal mobile: pusatkan pada anggota pertama (tanpa orang tua) dengan zoom nyaman.
   * Setelah itu pan/zoom pengguna dipertahankan saat pohon digambar ulang.
   */
  function applyMobileView() {
    if (mobileViewInitialized) return;

    const firstId = getDefaultFocusId();
    const pos = firstId && currentLayout && currentLayout.nodePositions.get(firstId);
    if (!pos) return;

    focusedPersonId = firstId;
    centerOnPoint(pos.centerX, (pos.topY + pos.bottomY) / 2, MOBILE_INITIAL_SCALE);
    mobileViewInitialized = true;
  }

  /**
   * Anggota default untuk fokus: yang pertama tanpa orang tua (akar pohon).
   */
  function getDefaultFocusId() {
    const everyone = tree.getAll();
    const roots = everyone.filter(p => !p.parentIds.some(id => tree.get(id)));
    const first = roots[0] || everyone[0];
    return first ? first.id : null;
  }

  /**
   * Tombol pusatkan di mobile: kembali ke anggota yang sedang difokuskan (atau akar pohon)
   * dengan zoom nyaman baca, bukan fit-to-screen.
   */
  function recenterOnFocus() {
    const id = (focusedPersonId && tree.get(focusedPersonId)) ? focusedPersonId : getDefaultFocusId();
    if (id) focusOnPerson(id, { scale: MOBILE_INITIAL_SCALE });
  }

  /**
   * Mengisi dropdown fokus (bar di mobile): anggota dikelompokkan per generasi
   * dan diurutkan dari kiri ke kanan sesuai posisi di pohon. Label: "Nama (Hewan Elemen)".
   */
  function populateFocusSelect() {
    if (!focusSelect) return;

    focusSelect.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Pilih anggota...';
    focusSelect.appendChild(placeholder);

    if (!currentLayout || tree.getAll().length === 0) return;

    // Kelompokkan anggota per generasi (level unit pada tata letak)
    const byLevel = new Map();
    currentLayout.units.forEach(u => {
      if (!byLevel.has(u.level)) byLevel.set(u.level, []);
      u.persons.forEach(p => {
        const pos = currentLayout.nodePositions.get(p.id);
        byLevel.get(u.level).push({ person: p, x: pos ? pos.centerX : u.centerX });
      });
    });

    Array.from(byLevel.keys()).sort((a, b) => a - b).forEach(level => {
      const group = document.createElement('optgroup');
      group.label = `Generasi ${level + 1}`;

      byLevel.get(level).sort((a, b) => a.x - b.x).forEach(({ person }) => {
        const option = document.createElement('option');
        option.value = person.id;
        option.textContent = person.shio
          ? `${person.name}`
          : person.name;
        group.appendChild(option);
      });

      focusSelect.appendChild(group);
    });

    // Tampilkan anggota yang sedang difokuskan (jika masih ada)
    syncFocusSelect();
  }

  /**
   * Menyamakan pilihan dropdown dengan anggota yang sedang difokuskan.
   */
  function syncFocusSelect() {
    if (!focusSelect) return;
    const valid = focusedPersonId && tree.get(focusedPersonId);
    focusSelect.value = valid ? focusedPersonId : '';
  }

  // Memilih anggota di dropdown = fokus ke anggota itu.
  // (Memilih ulang anggota yang sama tidak memicu 'change'; gunakan tombol 🎯 untuk memusatkan kembali.)
  if (focusSelect) {
    focusSelect.addEventListener('change', () => {
      const id = focusSelect.value;
      if (!id) return;
      closePopover();
      focusOnPerson(id);
    });
  }

  /**
   * Menghentikan animasi perpindahan tampilan yang sedang berjalan
   * (mis. saat pengguna mulai pan/zoom atau pohon digambar ulang).
   */
  function cancelViewAnimation() {
    if (viewAnimRaf) {
      cancelAnimationFrame(viewAnimRaf);
      viewAnimRaf = null;
    }
  }

  /**
   * Fokus ke satu anggota: pusatkan kartunya di kanvas (animasi halus ±350ms)
   * lalu beri sorotan singkat. Mengembalikan true jika anggota ditemukan.
   * options: { scale, animate }
   */
  function focusOnPerson(personId, options = {}) {
    const pos = currentLayout && currentLayout.nodePositions.get(personId);
    if (!pos) return false;

    focusedPersonId = personId;
    syncFocusSelect();
    cancelViewAnimation();

    // Pertahankan zoom saat ini, tetapi tidak lebih kecil dari zoom nyaman baca
    const targetScale = options.scale || Math.max(scale, MOBILE_INITIAL_SCALE);
    const targetX = canvasContainer.clientWidth / 2 - pos.centerX * targetScale;
    const targetY = canvasContainer.clientHeight / 2 - ((pos.topY + pos.bottomY) / 2) * targetScale;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (options.animate === false || reduceMotion) {
      scale = targetScale;
      panX = targetX;
      panY = targetY;
      updateViewportTransform();
      highlightPerson(personId);
      return true;
    }

    const startScale = scale;
    const startX = panX;
    const startY = panY;
    const DURATION = 350; // ms
    const startTime = performance.now();
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / DURATION);
      const k = easeInOutCubic(t);
      scale = startScale + (targetScale - startScale) * k;
      panX = startX + (targetX - startX) * k;
      panY = startY + (targetY - startY) * k;
      updateViewportTransform();

      if (t < 1) {
        viewAnimRaf = requestAnimationFrame(step);
      } else {
        viewAnimRaf = null;
        highlightPerson(personId);
      }
    };
    viewAnimRaf = requestAnimationFrame(step);
    return true;
  }

  /**
   * Sorotan singkat (cincin berdenyut) pada kartu anggota yang sedang difokuskan.
   */
  function highlightPerson(personId) {
    const card = treeNodesLayer.querySelector(`.person-card[data-id="${CSS.escape(personId)}"]`);
    if (!card) return;
    card.classList.remove('focus-pulse');
    void card.offsetWidth; // paksa reflow agar animasi bisa diulang
    card.classList.add('focus-pulse');
    card.addEventListener('animationend', () => card.classList.remove('focus-pulse'), { once: true });
  }

  // Berpindah antara desktop <-> mobile (mis. rotasi layar): hitung ulang tampilan
  function onBreakpointChange() {
    mobileViewInitialized = false;
    setHeaderMenu(false);
    renderTree();
  }
  if (mobileQuery.addEventListener) {
    mobileQuery.addEventListener('change', onBreakpointChange);
  } else if (mobileQuery.addListener) {
    mobileQuery.addListener(onBreakpointChange); // browser lama (Safari < 14)
  }

  function fitTreeToCanvas() {
    const canvas = document.getElementById('canvas-container');
    const nodesLayer = document.getElementById('tree-nodes-layer');
    const viewport = document.getElementById('tree-viewport');

    if (!canvas || !nodesLayer || !viewport) return;
    const nodes = Array.from(nodesLayer.children);
    if (nodes.length === 0) return;

    const bounds = nodes.reduce((result, node) => {
      const left = node.offsetLeft;
      const top = node.offsetTop;
      const right = left + node.offsetWidth;
      const bottom = top + node.offsetHeight;

      result.left = Math.min(result.left, left);
      result.top = Math.min(result.top, top);
      result.right = Math.max(result.right, right);
      result.bottom = Math.max(result.bottom, bottom);
      return result;
    }, {
      left: Infinity,
      top: Infinity,
      right: -Infinity,
      bottom: -Infinity
    });

    const contentWidth = Math.max(1, bounds.right - bounds.left);
    const contentHeight = Math.max(1, bounds.bottom - bounds.top);
    const padding = 32;
    const availableWidth = Math.max(1, canvas.clientWidth - padding * 2);
    const availableHeight = Math.max(1, canvas.clientHeight - padding * 2);

    // Skala boleh sangat kecil untuk pohon besar agar semua kartu tetap terlihat
    // (tidak dibatasi batas zoom-out biasa). Simpan ke state agar pan/zoom berikutnya sinkron.
    scale = Math.min(
      MAX_SCALE,
      availableWidth / contentWidth,
      availableHeight / contentHeight
    );
    panX = (canvas.clientWidth - contentWidth * scale) / 2 - bounds.left * scale;
    panY = (canvas.clientHeight - contentHeight * scale) / 2 - bounds.top * scale;

    updateViewportTransform();
  }

  canvasContainer.addEventListener('mousedown', (e) => {
    if (e.target.closest('.person-card') || e.target.closest('.couple-group') || e.target.closest('.action-popover')) return;
    isCanvasDragging = true;
    cancelViewAnimation();
    canvasDragStartX = e.clientX - panX;
    canvasDragStartY = e.clientY - panY;
    canvasContainer.classList.add('grabbing');
    closePopover();
  });

  canvasContainer.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelViewAnimation();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.min(MAX_SCALE, Math.max(getMinScale(), scale * zoomFactor));

    const rect = canvasContainer.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    panX = mouseX - (mouseX - panX) * (newScale / scale);
    panY = mouseY - (mouseY - panY) * (newScale / scale);
    scale = newScale;

    updateViewportTransform();
  }, { passive: false });

  // ==========================================================================
  // Sentuhan (touch): geser 1 jari = pan kanvas, 2 jari = pinch zoom (+ geser) di sekitar titik tengah jari.
  // Ketukan pada kartu tetap membuka menu (browser mengirim 'click' untuk ketukan tanpa gerakan).
  // Kartu tidak bisa di-drag lewat sentuhan; jari di atas kartu ikut menggeser kanvas.
  // Kode mouse di atas tidak diubah (kecuali mengabaikan mousedown tiruan setelah ketukan).
  // ==========================================================================
  const TOUCH_MOVE_THRESHOLD = 6; // px; gerakan di bawah ini dianggap ketukan
  let touchPanning = false;
  let touchPanMoved = false;
  let touchStartClientX = 0;
  let touchStartClientY = 0;
  let touchPanOffsetX = 0;
  let touchPanOffsetY = 0;

  // State pinch zoom
  let pinching = false;
  let pinchStartDistance = 1;
  let pinchStartScale = 1;
  let pinchAnchorX = 0; // titik pohon yang berada di bawah titik tengah dua jari
  let pinchAnchorY = 0;

  function touchMidpoint(touches) {
    const rect = canvasContainer.getBoundingClientRect();
    return {
      x: (touches[0].clientX + touches[1].clientX) / 2 - rect.left,
      y: (touches[0].clientY + touches[1].clientY) / 2 - rect.top,
      distance: Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      )
    };
  }

  function startPinch(touches) {
    cancelViewAnimation();
    closePopover();
    const mid = touchMidpoint(touches);
    pinching = true;
    touchPanning = false;
    pinchStartDistance = Math.max(1, mid.distance);
    pinchStartScale = scale;
    pinchAnchorX = (mid.x - panX) / scale;
    pinchAnchorY = (mid.y - panY) / scale;
    treeViewport.style.transition = 'none';
  }

  function updatePinch(touches) {
    const mid = touchMidpoint(touches);
    const newScale = pinchStartScale * (mid.distance / pinchStartDistance);
    scale = Math.min(MAX_SCALE, Math.max(getMinScale(), newScale));
    // Titik pohon yang tadi di bawah jari tetap berada di bawah titik tengah (ikut geser dua jari)
    panX = mid.x - pinchAnchorX * scale;
    panY = mid.y - pinchAnchorY * scale;
    updateViewportTransform();
  }

  canvasContainer.addEventListener('touchstart', (e) => {
    lastTouchTime = Date.now();

    if (e.touches.length === 2) {
      startPinch(e.touches);
      return;
    }
    if (e.touches.length !== 1) return; // 3 jari atau lebih: abaikan

    cancelViewAnimation();
    const t = e.touches[0];
    touchPanning = true;
    touchPanMoved = false;
    touchStartClientX = t.clientX;
    touchStartClientY = t.clientY;
    touchPanOffsetX = t.clientX - panX;
    touchPanOffsetY = t.clientY - panY;

    // Ikuti jari tanpa jeda transisi
    treeViewport.style.transition = 'none';
  }, { passive: true });

  canvasContainer.addEventListener('touchmove', (e) => {
    if (pinching) {
      if (e.touches.length === 2) updatePinch(e.touches);
      return;
    }
    if (!touchPanning || e.touches.length !== 1) return;
    const t = e.touches[0];

    if (!touchPanMoved) {
      const moved = Math.hypot(t.clientX - touchStartClientX, t.clientY - touchStartClientY);
      if (moved < TOUCH_MOVE_THRESHOLD) return;
      touchPanMoved = true;
      closePopover();
    }

    panX = t.clientX - touchPanOffsetX;
    panY = t.clientY - touchPanOffsetY;
    updateViewportTransform();
  }, { passive: true });

  function resetTouchGesture() {
    pinching = false;
    touchPanning = false;
    treeViewport.style.transition = ''; // kembalikan transisi bawaan dari CSS
  }

  canvasContainer.addEventListener('touchend', (e) => {
    lastTouchTime = Date.now();

    // Satu jari terangkat saat pinch: lanjutkan pan dengan jari yang tersisa
    if (pinching && e.touches.length === 1) {
      const t = e.touches[0];
      pinching = false;
      touchPanning = true;
      touchPanMoved = true; // sudah bergerak, tidak perlu ambang ketukan lagi
      touchPanOffsetX = t.clientX - panX;
      touchPanOffsetY = t.clientY - panY;
      return;
    }

    if (e.touches.length === 0) resetTouchGesture();
  });
  canvasContainer.addEventListener('touchcancel', resetTouchGesture);

  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    scale = Math.min(MAX_SCALE, scale * 1.2);
    updateViewportTransform();
  });
  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    scale = Math.max(getMinScale(), scale / 1.2);
    updateViewportTransform();
  });
  // Tombol pusatkan: desktop = fit seluruh pohon ke layar; mobile = kembali ke anggota yang difokuskan
  document.getElementById('btn-zoom-reset').addEventListener('click', () => {
    if (isMobile()) {
      recenterOnFocus();
    } else {
      requestAnimationFrame(fitTreeToCanvas);
    }
  });

  canvasContainer.addEventListener('click', (e) => {
    if (!e.target.closest('.person-card') && !e.target.closest('.couple-group') && !e.target.closest('.action-popover')) {
      closePopover();
    }
  });

  // ==========================================================================
  // Header Actions (Simpan, Buka JSON, Unduh Gambar)
  // ==========================================================================

  // Menu burger (mobile): tombol aksi header tampil sebagai dropdown
  const burgerBtn = document.getElementById('btn-burger');
  const headerActions = document.getElementById('header-actions');

  function setHeaderMenu(open) {
    headerActions.classList.toggle('open', open);
    burgerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    burgerBtn.textContent = open ? '✕' : '☰';
  }

  burgerBtn.addEventListener('click', () => {
    setHeaderMenu(!headerActions.classList.contains('open'));
  });

  // Memilih salah satu aksi menutup menu (handler tombol sendiri tetap berjalan lebih dulu)
  headerActions.addEventListener('click', (e) => {
    if (e.target.closest('.btn')) setHeaderMenu(false);
  });

  // Menyentuh/mengklik di luar menu (termasuk kanvas) atau menekan Escape menutup menu
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#header-actions') && !e.target.closest('#btn-burger')) setHeaderMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setHeaderMenu(false);
  });

  document.getElementById('btn-add-root').addEventListener('click', () => {
    openModal('add_first');
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    window.StorageModule.exportToJSON(tree.getAll());
    window.ExportImageModule.showToast('💾 File JSON berhasil diunduh!');
  });

  const fileInput = document.getElementById('file-input-json');
  document.getElementById('btn-import-json').addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    window.StorageModule.importFromJSON(file, (err, data) => {
      if (err) {
        alert(err.message);
        return;
      }
      if (confirm('Impor file akan mengganti data pohon saat ini. Lanjutkan?')) {
        tree.load(data);
        window.StorageModule.saveToStorage(data);
        mobileViewInitialized = false; // data baru: pusatkan ulang tampilan mobile
        renderTree();
        window.ExportImageModule.showToast('📂 Data silsilah berhasil dimuat!');
      }
    });
  });

  document.getElementById('btn-download-image').addEventListener('click', () => {
    window.ExportImageModule.downloadTreeImage(treeNodesLayer);
  });

  document.getElementById('btn-empty-add').addEventListener('click', () => {
    openModal('add_first');
  });

  function escapeHtml(text) {
    if (!text) return '';
    return text.replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  // Mulai render pertama dan pusatkan pohon
  renderTree();
});
