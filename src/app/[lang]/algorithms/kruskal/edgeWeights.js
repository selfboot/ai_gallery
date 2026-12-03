// Track occupied canvas space in small cells so placing a weight only checks its immediate area.
const cellSize = 2;
const fractions = [0.5, 0.38, 0.62, 0.25, 0.75];

export function layoutEdgeWeights(edges, nodes, { width, height, radius, fontSize, compact }) {
  if (!edges.length) return [];
  const columns = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const occupied = new Uint16Array(columns * rows);
  const column = x => Math.max(0, Math.min(columns - 1, Math.floor(x / cellSize)));
  const row = y => Math.max(0, Math.min(rows - 1, Math.floor(y / cellSize)));
  const discRadius = radius + (compact ? 0 : 1);
  for (const node of nodes) {
    for (let j = row(node.y - discRadius); j <= row(node.y + discRadius); j++) {
      const dy = (j + 0.5) * cellSize - node.y;
      if (Math.abs(dy) > discRadius) continue;
      const span = Math.sqrt(discRadius ** 2 - dy ** 2);
      occupied.fill(64, j * columns + column(node.x - span), j * columns + column(node.x + span) + 1);
    }
  }

  function overlap({ x, y, width, height }, reserve = false) {
    const margin = compact ? 1 : 0;
    const left = column(x - width / 2 + margin), right = column(x + width / 2 - margin);
    const top = row(y - height / 2 + margin), bottom = row(y + height / 2 - margin);
    let cost = 0;
    for (let j = top; j <= bottom; j++) {
      for (let i = j * columns + left; i <= j * columns + right; i++) {
        cost += occupied[i];
        if (reserve) occupied[i]++;
      }
    }
    return cost;
  }

  const labelHeight = fontSize + (compact ? 2 : 5);
  const inset = radius + labelHeight / 2 + 2;
  const offsets = [0, labelHeight / 2, -labelHeight / 2, inset, -inset];

  function place({ a, b, weight }) {
    const labelWidth = Math.max(labelHeight, Math.ceil(String(weight).length * fontSize * 0.62) + (compact ? 2 : 7));
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const normalX = length ? -dy / length : 0;
    const normalY = length ? dx / length : 1;
    let best, leastOverlap = Infinity;
    for (const offset of offsets) {
      for (const t of fractions) {
        const anchorX = a.x + t * dx, anchorY = a.y + t * dy;
        const x = Math.max(labelWidth / 2, Math.min(width - labelWidth / 2, anchorX + offset * normalX));
        const y = Math.max(labelHeight / 2, Math.min(height - labelHeight / 2, anchorY + offset * normalY));
        const label = { x, y, width: labelWidth, height: labelHeight, anchorX, anchorY };
        const cost = overlap(label);
        if (!cost) return label;
        if (cost < leastOverlap) {
          best = label;
          leastOverlap = cost;
        }
      }
    }
    return best;
  }

  return edges.map(edge => {
    const label = place(edge);
    overlap(label, true);
    return { ...edge, label };
  });
}
