/* Fit the complete family tree into the canvas when the reset control is used. */
document.addEventListener('DOMContentLoaded', () => {
  const resetButton = document.getElementById('btn-zoom-reset');
  const canvas = document.getElementById('canvas-container');
  const nodesLayer = document.getElementById('tree-nodes-layer');
  const viewport = document.getElementById('tree-viewport');

  if (!resetButton || !canvas || !nodesLayer || !viewport) return;

  function fitTreeToCanvas() {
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

  // app.js also handles this button; run after its normal reset handler.
  resetButton.addEventListener('click', () => requestAnimationFrame(fitTreeToCanvas));
});
