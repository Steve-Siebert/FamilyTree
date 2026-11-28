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
  const selectedShioPreview = document.getElementById('selected-shio-preview');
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
    treeNodesLayer.innerHTML = '';
    treeSvgLayer.innerHTML = '';
    closePopover();

    const allPersons = tree.getAll();
    if (allPersons.length === 0) {
      emptyState.style.display = 'flex';
      return;
    } else {
      emptyState.style.display = 'none';
    }

    // 1. Hitung tata letak hierarkis menggunakan algoritma di tree.js
    currentLayout = tree.calculateLayout();
    const { units, nodePositions, couplePositions } = currentLayout;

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
    fitTreeToCanvas();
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
    const spriteStyle = window.ShioModule.getSpriteStyle(shio.animalIndex, shio.elementIndex, 82);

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
    document.querySelectorAll('.person-card').forEach(c => c.classList.remove('selected'));
    cardElement.classList.add('selected');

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

    // Tombol Pasangan
    const spouseBtn = document.getElementById('pop-add-spouse');
    spouseBtn.style.display = (person.spouseId && tree.get(person.spouseId)) ? 'none' : 'flex';

    // Tombol Orang Tua
    const parentBtn = document.getElementById('pop-add-parent');
    parentBtn.style.display = (person.parentIds && person.parentIds.length >= 2) ? 'none' : 'flex';
  }

  function closePopover() {
    activePersonId = null;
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
    inputName.focus();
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

    const spriteStyle = window.ShioModule.getSpriteStyle(shioInfo.animalIndex, shioInfo.elementIndex, 58);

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
    const spriteStyle = window.ShioModule.getSpriteStyle(shioInfo.animalIndex, shioInfo.elementIndex, 54);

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
        tree.deletePerson(activePersonId);
        window.StorageModule.saveToStorage(tree.getAll());
        renderTree();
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

    // Deliberately allow the scale to become very small for large trees so all
    // cards remain visible instead of imposing the regular zoom-out minimum.
    const scale = Math.min(
      2.5,
      availableWidth / contentWidth,
      availableHeight / contentHeight
    );
    const panX = (canvas.clientWidth - contentWidth * scale) / 2 - bounds.left * scale;
    const panY = (canvas.clientHeight - contentHeight * scale) / 2 - bounds.top * scale;

    viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  }

  canvasContainer.addEventListener('mousedown', (e) => {
    if (e.target.closest('.person-card') || e.target.closest('.couple-group') || e.target.closest('.action-popover')) return;
    isCanvasDragging = true;
    canvasDragStartX = e.clientX - panX;
    canvasDragStartY = e.clientY - panY;
    canvasContainer.classList.add('grabbing');
    closePopover();
  });

  canvasContainer.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.min(2.5, Math.max(0.35, scale * zoomFactor));

    const rect = canvasContainer.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    panX = mouseX - (mouseX - panX) * (newScale / scale);
    panY = mouseY - (mouseY - panY) * (newScale / scale);
    scale = newScale;

    updateViewportTransform();
  }, { passive: false });

  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    scale = Math.min(2.5, scale * 1.2);
    updateViewportTransform();
  });
  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    scale = Math.max(0.35, scale / 1.2);
    updateViewportTransform();
  });
  document.getElementById('btn-zoom-reset').addEventListener('click', () => requestAnimationFrame(fitTreeToCanvas));

  // Tombol Rapikan Otomatis (Auto Arrange)
  function autoArrangeTree() {
    tree.clearCustomPositions();
    window.StorageModule.saveToStorage(tree.getAll());
    renderTree();
    centerTree();
    window.ExportImageModule.showToast('✨ Tata letak pohon berhasil dirapikan otomatis!');
  }

  const btnAutoArrange = document.getElementById('btn-auto-arrange');
  if (btnAutoArrange) {
    btnAutoArrange.addEventListener('click', autoArrangeTree);
  }

  canvasContainer.addEventListener('click', (e) => {
    if (!e.target.closest('.person-card') && !e.target.closest('.couple-group') && !e.target.closest('.action-popover')) {
      closePopover();
    }
  });

  // ==========================================================================
  // Header Actions (Simpan, Buka JSON, Unduh Gambar, Muat Contoh)
  // ==========================================================================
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
        renderTree();
        centerTree();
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
