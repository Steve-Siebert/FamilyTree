/*
 * Final centering pass for the automatic family-tree layout.
 * Loaded after tree.js and before app.js.
 */
(() => {
  const originalCalculateLayout = window.FamilyTree.prototype.calculateLayout;

  window.FamilyTree.prototype.calculateLayout = function (...args) {
    const layout = originalCalculateLayout.apply(this, args);
    if (!layout || !layout.units || layout.units.length === 0) return layout;

    const CARD_WIDTH = 180;
    const COUPLE_GAP = 44;
    const COUPLE_CARD_OFFSET = 14;
    const maxLevel = Math.max(...layout.units.map(unit => unit.level));

    // Work from the deepest generation up so each parent is centered on the
    // final positions of its children, including any centering below it.
    for (let level = maxLevel - 1; level >= 0; level--) {
      layout.units
        .filter(unit => unit.level === level && unit.childrenUnits.length > 0)
        .forEach(unit => {
          const childCenters = unit.childrenUnits.map(child => child.centerX);
          const left = Math.min(...childCenters);
          const right = Math.max(...childCenters);
          unit.centerX = (left + right) / 2;
          unit.x = unit.centerX - unit.width / 2;

          if (unit.isCouple) {
            const [first, second] = unit.persons;
            const firstX = unit.x + COUPLE_CARD_OFFSET;
            const secondX = firstX + CARD_WIDTH + COUPLE_GAP;
            const firstPosition = layout.nodePositions.get(first.id);
            const secondPosition = layout.nodePositions.get(second.id);

            if (firstPosition) {
              firstPosition.x = firstX;
              firstPosition.centerX = firstX + CARD_WIDTH / 2;
            }
            if (secondPosition) {
              secondPosition.x = secondX;
              secondPosition.centerX = secondX + CARD_WIDTH / 2;
            }

            const coupleKey = [first.id, second.id].sort().join('_');
            const couplePosition = layout.couplePositions.get(coupleKey);
            if (couplePosition) {
              couplePosition.x = unit.x;
              couplePosition.centerX = unit.centerX;
            }
          } else {
            const position = layout.nodePositions.get(unit.persons[0].id);
            if (position) {
              position.x = unit.x;
              position.centerX = unit.centerX;
            }
          }
        });
    }

    return layout;
  };
})();
