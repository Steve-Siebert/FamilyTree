/*
 * Correct the layout geometry to match the rendered CSS cards and center each
 * parent unit on the actual child card(s), including a sole married child.
 * Loaded after tree.js and before app.js.
 */
(() => {
  const CARD_WIDTH = 180;
  const CARD_HEIGHT = 185;
  const COUPLE_GAP = 44; // 12px heart margins + 32px heart
  const COUPLE_CARD_OFFSET = 16; // 14px padding + 2px border
  const COUPLE_WIDTH = CARD_WIDTH * 2 + COUPLE_GAP + 32; // Includes borders
  const COUPLE_HEIGHT = CARD_HEIGHT + 24; // Includes vertical padding and border
  const originalCalculateLayout = window.FamilyTree.prototype.calculateLayout;

  // Keep the existing stylesheet, but make all cards uniform and keep the
  // longest zodiac/element label (Kambing Logam) on one line.
  const style = document.createElement('style');
  style.textContent = `
    .person-card { width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; min-height: ${CARD_HEIGHT}px; flex: 0 0 ${CARD_WIDTH}px; }
    .shio-badge { max-width: none; white-space: nowrap; flex-shrink: 0; font-size: 11px; gap: 4px; padding-left: 7px; padding-right: 7px; }
  `;
  document.head.appendChild(style);

  function syncUnitPositions(layout, unit) {
    unit.x = unit.centerX - unit.width / 2;

    if (!unit.isCouple) {
      const person = unit.persons[0];
      const position = layout.nodePositions.get(person.id);
      if (position) {
        position.x = unit.x;
        position.centerX = unit.centerX;
        position.width = CARD_WIDTH;
      }
      return;
    }

    const [first, second] = unit.persons;
    const firstX = unit.x + COUPLE_CARD_OFFSET;
    const secondX = firstX + CARD_WIDTH + COUPLE_GAP;
    [[first, firstX], [second, secondX]].forEach(([person, x]) => {
      const position = layout.nodePositions.get(person.id);
      if (position) {
        position.x = x;
        position.centerX = x + CARD_WIDTH / 2;
        position.width = CARD_WIDTH;
      }
    });

    const couplePosition = layout.couplePositions.get([first.id, second.id].sort().join('_'));
    if (couplePosition) {
      couplePosition.x = unit.x;
      couplePosition.width = COUPLE_WIDTH;
      couplePosition.centerX = unit.centerX;
      couplePosition.height = COUPLE_HEIGHT;
    }
  }

  window.FamilyTree.prototype.calculateLayout = function (...args) {
    const layout = originalCalculateLayout.apply(this, args);
    if (!layout || !layout.units || layout.units.length === 0) return layout;

    // Correct the unit dimensions and horizontal geometry to match the DOM.
    layout.units.forEach(unit => {
      if (!unit.isCouple) {
        unit.width = CARD_WIDTH;
        unit.height = CARD_HEIGHT;
        return;
      }
      unit.width = COUPLE_WIDTH;
      unit.height = COUPLE_HEIGHT;
      unit.subtreeWidth = Math.max(unit.subtreeWidth, COUPLE_WIDTH);
    });

    // Work bottom-up. A married child's unit center is the heart, not the
    // center of its biological child's card, so resolve the actual child node.
    const maxLevel = Math.max(...layout.units.map(unit => unit.level));
    for (let level = maxLevel - 1; level >= 0; level--) {
      layout.units
        .filter(unit => unit.level === level && unit.childrenUnits.length)
        .forEach(parent => {
          const parentIds = new Set(parent.persons.map(person => person.id));
          const targetCenters = parent.childrenUnits.map(childUnit => {
            const biologicalChild = childUnit.persons.find(person =>
              person.parentIds.some(parentId => parentIds.has(parentId))
            );
            const target = biologicalChild && layout.nodePositions.get(biologicalChild.id);
            return target ? target.centerX : childUnit.centerX;
          });

          parent.centerX = (Math.min(...targetCenters) + Math.max(...targetCenters)) / 2;
          syncUnitPositions(layout, parent);
        });
    }

    // Ensure every couple position also reflects the corrected box geometry.
    layout.units.filter(unit => unit.isCouple).forEach(unit => syncUnitPositions(layout, unit));
    return layout;
  };
})();
