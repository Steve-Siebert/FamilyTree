/**
 * Family Tree Data & Layout Module
 * Mengelola struktur hubungan keluarga, relasi orang tua-anak, pasangan ♂ ♀,
 * serta algoritma tata letak silsilah pohon hierarkis anti-tabrakan (smart auto-arrange).
 */

class FamilyTree {
  constructor(initialPersons = []) {
    this.persons = new Map();
    this.customPositions = new Map(); // Untuk menyimpan posisi custom drag-and-drop
    this.load(initialPersons);
  }

  load(personsArray) {
    this.persons.clear();
    this.customPositions.clear();
    if (Array.isArray(personsArray)) {
      personsArray.forEach(p => {
        // Tanggal lahir lengkap (data lama hanya punya birthYear & birthMonth)
        const pd = window.ShioModule.parseISODate(p.birthDate);
        const birthYear = pd ? pd.year : (parseInt(p.birthYear, 10) || 2000);
        const birthMonth = pd ? pd.month : (parseInt(p.birthMonth, 10) || 1);

        const animalIdx = (p.shio && p.shio.animalIndex !== undefined) ? p.shio.animalIndex : null;
        const elementIdx = (p.shio && p.shio.elementIndex !== undefined) ? p.shio.elementIndex : null;
        let shio;
        if (animalIdx === null && pd) {
          const byDate = window.ShioModule.getShioForDate(p.birthDate);
          shio = byDate ? byDate.shio : window.ShioModule.getShioInfo(birthYear);
        } else {
          shio = window.ShioModule.getShioInfo(birthYear, animalIdx, elementIdx);
        }

        this.persons.set(p.id, {
          id: p.id,
          name: p.name || 'Tanpa Nama',
          gender: p.gender === 'female' ? 'female' : 'male',
          birthDate: pd ? p.birthDate : null,
          birthYear: birthYear,
          birthMonth: birthMonth,
          shio: shio,
          spouseId: p.spouseId || null,
          parentIds: Array.isArray(p.parentIds) ? p.parentIds : [],
          childrenIds: Array.isArray(p.childrenIds) ? p.childrenIds : []
        });

        // Posisi hasil drag lama (customX/customY) sengaja diabaikan:
        // kartu yang di-drag selalu kembali ke tata letak otomatis.
      });
    }
  }

  getAll() {
    return Array.from(this.persons.values()).map(p => {
      const custom = this.customPositions.get(p.id);
      return {
        ...p,
        customX: custom ? custom.x : undefined,
        customY: custom ? custom.y : undefined
      };
    });
  }

  get(id) {
    return this.persons.get(id);
  }

  generateId() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 5);
  }

  addPerson(data) {
    const id = data.id || this.generateId();
    const pd = window.ShioModule.parseISODate(data.birthDate);
    const birthYear = pd ? pd.year : (parseInt(data.birthYear, 10) || new Date().getFullYear());
    const birthMonth = pd ? pd.month : (parseInt(data.birthMonth, 10) || 1);
    let shio = data.shio;
    if (!shio) {
      const byDate = pd ? window.ShioModule.getShioForDate(data.birthDate) : null;
      shio = byDate
        ? byDate.shio
        : window.ShioModule.getShioInfo(birthYear, data.manualAnimal, data.manualElement);
    }
    const person = {
      id,
      name: data.name.trim() || 'Anggota Baru',
      gender: data.gender === 'female' ? 'female' : 'male',
      birthDate: pd ? data.birthDate : null,
      birthYear: birthYear,
      birthMonth: birthMonth,
      shio: shio,
      spouseId: data.spouseId || null,
      parentIds: Array.isArray(data.parentIds) ? data.parentIds : [],
      childrenIds: Array.isArray(data.childrenIds) ? data.childrenIds : []
    };
    this.persons.set(id, person);
    return person;
  }

  updatePerson(id, updates) {
    const person = this.persons.get(id);
    if (!person) return null;

    if (updates.name !== undefined) person.name = updates.name.trim();
    if (updates.gender !== undefined) person.gender = updates.gender === 'female' ? 'female' : 'male';
    if (updates.birthYear !== undefined) person.birthYear = parseInt(updates.birthYear, 10);
    if (updates.birthMonth !== undefined) person.birthMonth = parseInt(updates.birthMonth, 10);
    if (updates.birthDate !== undefined) {
      const pd = window.ShioModule.parseISODate(updates.birthDate);
      person.birthDate = pd ? updates.birthDate : null;
      if (pd) {
        person.birthYear = pd.year;
        person.birthMonth = pd.month;
      }
    }
    if (updates.shio !== undefined) {
      person.shio = updates.shio;
    } else if (updates.birthDate !== undefined && person.birthDate) {
      const byDate = window.ShioModule.getShioForDate(person.birthDate);
      person.shio = byDate ? byDate.shio : window.ShioModule.getShioInfo(person.birthYear);
    } else if (updates.birthYear !== undefined) {
      person.shio = window.ShioModule.getShioInfo(person.birthYear);
    }

    return person;
  }

  deletePerson(id) {
    const person = this.persons.get(id);
    if (!person) return false;

    // Hapus relasi dari pasangan
    if (person.spouseId) {
      const spouse = this.persons.get(person.spouseId);
      if (spouse && spouse.spouseId === id) {
        spouse.spouseId = null;
      }
    }

    // Hapus relasi dari orang tua
    person.parentIds.forEach(pId => {
      const parent = this.persons.get(pId);
      if (parent) {
        parent.childrenIds = parent.childrenIds.filter(cId => cId !== id);
      }
    });

    // Hapus relasi dari anak
    person.childrenIds.forEach(cId => {
      const child = this.persons.get(cId);
      if (child) {
        child.parentIds = child.parentIds.filter(pId => pId !== id);
      }
    });

    this.customPositions.delete(id);
    this.persons.delete(id);
    return true;
  }

  setCustomPosition(id, x, y) {
    this.customPositions.set(id, { x, y });
  }

  clearCustomPositions() {
    this.customPositions.clear();
  }

  /**
   * Menambah Pasangan untuk target
   */
  addSpouse(targetId, spouseData) {
    const target = this.persons.get(targetId);
    if (!target) return null;

    const spouseGender = spouseData.gender || (target.gender === 'male' ? 'female' : 'male');
    const newSpouse = this.addPerson({
      ...spouseData,
      gender: spouseGender,
      spouseId: target.id,
      childrenIds: [...target.childrenIds]
    });

    target.spouseId = newSpouse.id;

    target.childrenIds.forEach(cId => {
      const child = this.persons.get(cId);
      if (child && !child.parentIds.includes(newSpouse.id)) {
        child.parentIds.push(newSpouse.id);
      }
    });

    return newSpouse;
  }

  /**
   * Menambah Anak untuk target
   */
  addChild(targetParentId, childData) {
    const parent = this.persons.get(targetParentId);
    if (!parent) return null;

    const parentIds = [parent.id];
    if (parent.spouseId && this.persons.has(parent.spouseId)) {
      parentIds.push(parent.spouseId);
    }

    const newChild = this.addPerson({
      ...childData,
      parentIds: parentIds
    });

    if (!parent.childrenIds.includes(newChild.id)) {
      parent.childrenIds.push(newChild.id);
    }

    if (parent.spouseId) {
      const spouse = this.persons.get(parent.spouseId);
      if (spouse && !spouse.childrenIds.includes(newChild.id)) {
        spouse.childrenIds.push(newChild.id);
      }
    }

    return newChild;
  }

  /**
   * Menambah Orang Tua untuk target
   */
  addParent(targetChildId, parentData) {
    const child = this.persons.get(targetChildId);
    if (!child) return null;

    let parentGender = parentData.gender;
    if (!parentGender && child.parentIds.length === 1) {
      const existingParent = this.persons.get(child.parentIds[0]);
      if (existingParent) {
        parentGender = existingParent.gender === 'male' ? 'female' : 'male';
      }
    }

    const newParent = this.addPerson({
      ...parentData,
      gender: parentGender || 'male',
      childrenIds: [child.id]
    });

    if (!child.parentIds.includes(newParent.id)) {
      child.parentIds.push(newParent.id);
    }

    if (child.parentIds.length === 2) {
      const otherParentId = child.parentIds.find(id => id !== newParent.id);
      const otherParent = this.persons.get(otherParentId);
      if (otherParent && !otherParent.spouseId && !newParent.spouseId) {
        otherParent.spouseId = newParent.id;
        newParent.spouseId = otherParent.id;
        
        const combinedChildren = Array.from(new Set([...otherParent.childrenIds, ...newParent.childrenIds]));
        otherParent.childrenIds = combinedChildren;
        newParent.childrenIds = combinedChildren;
      }
    }

    return newParent;
  }

  /**
   * Menghitung tingkatan generasi
   */
  calculateGenerations() {
    const levels = new Map();

    const roots = [];
    this.persons.forEach(p => {
      const validParents = p.parentIds.filter(pid => this.persons.has(pid));
      if (validParents.length === 0) {
        roots.push(p);
      }
    });

    roots.forEach(r => {
      levels.set(r.id, 0);
      if (r.spouseId && this.persons.has(r.spouseId)) {
        levels.set(r.spouseId, 0);
      }
    });

    let changed = true;
    let iterations = 0;
    while (changed && iterations < 50) {
      changed = false;
      iterations++;

      this.persons.forEach(p => {
        const validParents = p.parentIds.filter(pid => this.persons.has(pid));
        if (validParents.length > 0) {
          let maxParentLevel = -1;
          validParents.forEach(pid => {
            if (levels.has(pid)) {
              maxParentLevel = Math.max(maxParentLevel, levels.get(pid));
            }
          });

          if (maxParentLevel >= 0) {
            const expectedLevel = maxParentLevel + 1;
            if (levels.get(p.id) !== expectedLevel) {
              levels.set(p.id, expectedLevel);
              changed = true;
            }
          }
        }

        if (p.spouseId && this.persons.has(p.spouseId)) {
          const myLevel = levels.get(p.id);
          const spouseLevel = levels.get(p.spouseId);
          if (myLevel !== undefined && spouseLevel === undefined) {
            levels.set(p.spouseId, myLevel);
            changed = true;
          } else if (spouseLevel !== undefined && myLevel === undefined) {
            levels.set(p.id, spouseLevel);
            changed = true;
          } else if (myLevel !== undefined && spouseLevel !== undefined && myLevel !== spouseLevel) {
            const commonLevel = Math.max(myLevel, spouseLevel);
            levels.set(p.id, commonLevel);
            levels.set(p.spouseId, commonLevel);
            changed = true;
          }
        }
      });
    }

    this.persons.forEach(p => {
      if (!levels.has(p.id)) {
        levels.set(p.id, 0);
      }
    });

    return levels;
  }

  /**
   * ALGORITMA TATA LETAK SILSILAH POHON HIERARKIS ANTI-TABRAKAN
   * Mengatur posisi anak tepat di bawah orang tua dan memberi jarak otomatis
   * pada orang tua jika cabang anak/sepupu (cousins) hampir bertabrakan.
   */
  calculateLayout() {
    const CARD_WIDTH = 180;
    const CARD_HEIGHT = 185;
    const COUPLE_GAP = 44; // 32px heart + 12px margin
    const COUPLE_WIDTH = (CARD_WIDTH * 2) + COUPLE_GAP + 28; // 28 padding & border (432px)
    const ROW_GAP = 120;
    const SIBLING_GAP = 36;
    const COUSIN_GAP = 60; // Jarak aman antar sepupu/keluarga lain agar tidak tabrakan

    const allPersons = this.getAll();
    if (allPersons.length === 0) {
      return { units: [], nodePositions: new Map(), couplePositions: new Map() };
    }

    const genLevels = this.calculateGenerations();

    // 1. Bentuk Unit (Pasangan atau Lajang)
    const processed = new Set();
    const unitsMap = new Map(); // unitId -> Unit object
    const personToUnit = new Map(); // personId -> Unit

    allPersons.forEach(p => {
      if (processed.has(p.id)) return;

      const lvl = genLevels.get(p.id) || 0;
      let unit;

      if (p.spouseId && this.persons.has(p.spouseId)) {
        const spouse = this.persons.get(p.spouseId);
        const unitId = 'u_' + [p.id, spouse.id].sort().join('_');
        
        // Pria di kiri, wanita di kanan (atau urutan alami)
        const persons = (p.gender === 'male' || spouse.gender === 'female')
          ? [p, spouse]
          : [spouse, p];

        unit = {
          id: unitId,
          isCouple: true,
          persons: persons,
          level: lvl,
          width: COUPLE_WIDTH,
          height: CARD_HEIGHT + 20,
          childrenUnits: [],
          parentUnits: [],
          subtreeWidth: COUPLE_WIDTH,
          x: 0,
          y: 80 + lvl * (CARD_HEIGHT + ROW_GAP),
          centerX: 0
        };

        processed.add(p.id);
        processed.add(spouse.id);
        personToUnit.set(p.id, unit);
        personToUnit.set(spouse.id, unit);
      } else {
        const unitId = 'u_' + p.id;
        unit = {
          id: unitId,
          isCouple: false,
          persons: [p],
          level: lvl,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          childrenUnits: [],
          parentUnits: [],
          subtreeWidth: CARD_WIDTH,
          x: 0,
          y: 80 + lvl * (CARD_HEIGHT + ROW_GAP),
          centerX: 0
        };

        processed.add(p.id);
        personToUnit.set(p.id, unit);
      }

      unitsMap.set(unit.id, unit);
    });

    const units = Array.from(unitsMap.values());

    // 2. Hubungkan Parent Unit -> Children Units
    units.forEach(u => {
      const childUnitIds = new Set();
      u.persons.forEach(p => {
        p.childrenIds.forEach(cId => {
          const cUnit = personToUnit.get(cId);
          if (cUnit && cUnit.id !== u.id && !childUnitIds.has(cUnit.id)) {
            childUnitIds.add(cUnit.id);
            u.childrenUnits.push(cUnit);
            if (!cUnit.parentUnits.includes(u)) {
              cUnit.parentUnits.push(u);
            }
          }
        });
      });
    });

    // 3. Hitung Subtree Width Secara Bottom-Up (dari generasi terdalam ke atas)
    const maxLevel = Math.max(...units.map(u => u.level), 0);

    for (let lvl = maxLevel; lvl >= 0; lvl--) {
      const levelUnits = units.filter(u => u.level === lvl);
      levelUnits.forEach(u => {
        if (u.childrenUnits.length === 0) {
          u.subtreeWidth = u.width;
        } else {
          // Total lebar anak-anak
          const childrenTotalWidth = u.childrenUnits.reduce((sum, cu) => sum + cu.subtreeWidth, 0)
            + (u.childrenUnits.length - 1) * SIBLING_GAP;
          
          // Subtree width adalah nilai terbesar antara lebar unit sendiri dan anak-anaknya
          u.subtreeWidth = Math.max(u.width, childrenTotalWidth);
        }
      });
    }

    // 4. Posisi Awal Top-Down & Pencegahan Tabrakan Sepupu (Cousin Collision Prevention)
    // Kelompokkan per level
    const byLevel = new Map();
    for (let lvl = 0; lvl <= maxLevel; lvl++) {
      byLevel.set(lvl, units.filter(u => u.level === lvl));
    }

    // 4a. Posisikan Root Units (Level 0) secara berdampingan
    const rootUnits = byLevel.get(0) || [];
    let currentRootX = 0;
    rootUnits.forEach((u, idx) => {
      if (idx > 0) {
        const prev = rootUnits[idx - 1];
        currentRootX += (prev.subtreeWidth / 2) + COUSIN_GAP + (u.subtreeWidth / 2);
      }
      u.centerX = currentRootX;
    });

    // Pusatkan seluruh level 0 terhadap titik 0
    if (rootUnits.length > 0) {
      const firstX = rootUnits[0].centerX;
      const lastX = rootUnits[rootUnits.length - 1].centerX;
      const mid = (firstX + lastX) / 2;
      rootUnits.forEach(u => { u.centerX -= mid; });
    }

    // 4b. Propagasi posisi ke bawah: letakkan anak-anak tepat di bawah orang tua
    for (let lvl = 0; lvl < maxLevel; lvl++) {
      const parentsAtLvl = byLevel.get(lvl) || [];

      parentsAtLvl.forEach(parentUnit => {
        if (parentUnit.childrenUnits.length === 0) return;

        const k = parentUnit.childrenUnits.length;
        const totalChildrenWidth = parentUnit.childrenUnits.reduce((s, c) => s + c.subtreeWidth, 0)
          + (k - 1) * SIBLING_GAP;

        let startChildX = parentUnit.centerX - (totalChildrenWidth / 2);

        parentUnit.childrenUnits.forEach(childUnit => {
          childUnit.centerX = startChildX + (childUnit.subtreeWidth / 2);
          startChildX += childUnit.subtreeWidth + SIBLING_GAP;
        });
      });

      // 4c. PENCEGAHAN TABRAKAN PADA LEVEL ANAK (Relaxation Pass)
      // Jika ada anak/sepupu yang bertabrakan di level berikutnya, dorong mereka ke kanan
      const nextLevelUnits = byLevel.get(lvl + 1) || [];
      if (nextLevelUnits.length > 1) {
        nextLevelUnits.sort((a, b) => a.centerX - b.centerX);

        for (let i = 1; i < nextLevelUnits.length; i++) {
          const prev = nextLevelUnits[i - 1];
          const curr = nextLevelUnits[i];

          // Cek apakah mereka bersaudara kandung (share same parent)
          const shareParent = prev.parentUnits.some(pu => curr.parentUnits.includes(pu));
          const minGap = shareParent ? SIBLING_GAP : COUSIN_GAP;

          const requiredDistance = (prev.width / 2) + minGap + (curr.width / 2);
          const currentDistance = curr.centerX - prev.centerX;

          if (currentDistance < requiredDistance) {
            const shift = requiredDistance - currentDistance;
            // Geser unit saat ini dan semua unit di kanannya
            for (let j = i; j < nextLevelUnits.length; j++) {
              nextLevelUnits[j].centerX += shift;
            }
          }
        }

        // 4d. SESUAIKAN KEMBALI POSISI ORANG TUA AGAR MELEBAR JIKA ANAK BERGESER
        // "if the cousins almost collide, give more distance to the parents node"
        parentsAtLvl.forEach(parentUnit => {
          if (parentUnit.childrenUnits.length > 0) {
            const firstChild = parentUnit.childrenUnits[0];
            const lastChild = parentUnit.childrenUnits[parentUnit.childrenUnits.length - 1];
            const newCenter = (firstChild.centerX + lastChild.centerX) / 2;
            parentUnit.centerX = newCenter;
          }
        });

        // Pastikan orang tua sendiri tidak bertumpuk setelah disesuaikan
        parentsAtLvl.sort((a, b) => a.centerX - b.centerX);
        for (let i = 1; i < parentsAtLvl.length; i++) {
          const prev = parentsAtLvl[i - 1];
          const curr = parentsAtLvl[i];
          const reqDist = (prev.width / 2) + COUSIN_GAP + (curr.width / 2);
          if (curr.centerX - prev.centerX < reqDist) {
            const shift = reqDist - (curr.centerX - prev.centerX);
            for (let j = i; j < parentsAtLvl.length; j++) {
              parentsAtLvl[j].centerX += shift;
              // Geser juga anak-anak dari parent yang tergeser
              shiftSubtree(parentsAtLvl[j], shift);
            }
          }
        }
      }
    }

    function shiftSubtree(unit, dx) {
      unit.childrenUnits.forEach(c => {
        c.centerX += dx;
        shiftSubtree(c, dx);
      });
    }

    // 5. Hitung Koordinat Final Kartu dan Konektor
    const nodePositions = new Map();
    const couplePositions = new Map();

    units.forEach(u => {
      // Periksa apakah ada posisi manual custom dari drag-and-drop
      const firstPerson = u.persons[0];
      const customPos = this.customPositions.get(firstPerson.id);

      if (customPos) {
        // Jika ada posisi custom, gunakan posisi manual
        u.x = customPos.x;
        u.y = customPos.y;
        u.centerX = u.x + (u.width / 2);
      } else {
        u.x = u.centerX - (u.width / 2);
      }

      if (u.isCouple) {
        const [p1, p2] = u.persons;
        const p1X = u.x + 14;
        const p2X = u.x + 14 + CARD_WIDTH + COUPLE_GAP;
        const cardY = u.y + 10;

        nodePositions.set(p1.id, {
          x: p1X,
          y: cardY,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          centerX: p1X + CARD_WIDTH / 2,
          topY: cardY,
          bottomY: cardY + CARD_HEIGHT,
          unitId: u.id
        });

        nodePositions.set(p2.id, {
          x: p2X,
          y: cardY,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          centerX: p2X + CARD_WIDTH / 2,
          topY: cardY,
          bottomY: cardY + CARD_HEIGHT,
          unitId: u.id
        });

        const coupleKey = [p1.id, p2.id].sort().join('_');
        couplePositions.set(coupleKey, {
          x: u.x,
          y: u.y,
          width: u.width,
          height: u.height,
          centerX: u.centerX,
          bottomY: u.y + u.height,
          topY: u.y,
          unitId: u.id
        });
      } else {
        const p = u.persons[0];
        nodePositions.set(p.id, {
          x: u.x,
          y: u.y,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          centerX: u.centerX,
          topY: u.y,
          bottomY: u.y + CARD_HEIGHT,
          unitId: u.id
        });
      }
    });

    return {
      units,
      nodePositions,
      couplePositions,
      rowGap: ROW_GAP
    };
  }
}

window.FamilyTree = FamilyTree;
