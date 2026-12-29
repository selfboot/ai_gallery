function rectangle(x, y, w, h) {
  return { points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] };
}

// Swap the direction of an entire motif, including its lattice. Keep the
// winding order, so the same polygon fill rule works for either orientation.
function transpose({ dx, dy, tiles }) {
  return {
    dx: dy,
    dy: dx,
    tiles: tiles.map(({ points }) => ({ points: points.map(([x, y]) => [y, x]).reverse() })),
  };
}

function herringbone(long, short, g) {
  const a = long + g;
  const b = short + g;
  // Before rotation the two planks meet at a right angle. Their lattice
  // vectors (b, -b) and (a, a) become axis-aligned after rotating by 45°.
  const planks = [rectangle(0, 0, long, short), rectangle(a, 0, short, long)];
  return {
    dx: b * Math.SQRT2,
    dy: a * Math.SQRT2,
    tiles: planks.map(({ points }) => ({
      points: points.map(([x, y]) => [(x - y) / Math.SQRT2, (x + y) / Math.SQRT2]),
    })),
  };
}

function chevron(long, short, g) {
  // 'long' is the length of a sloping edge. 'short' is the perpendicular
  // plank width, so the vertical mitered ends are longer by a factor of √2.
  const x = long / Math.SQRT2;
  const y = short * Math.SQRT2;
  const left = [[0, 0], [x, x], [x, x + y], [0, y]];
  const right = left.map(([px, py]) => [2 * x + g - px, py]).reverse();
  return { dx: 2 * (x + g), dy: (short + g) * Math.SQRT2, tiles: [{ points: left }, { points: right }] };
}

function pinwheel(w, h, g) {
  // One large square and its small neighbour to the right. Project the
  // lattice (a, b), (-b, a) onto orthogonal repeat axes. Rotate the whole
  // repeated layout back by 'angle' to align the large tile with the walls.
  const a = w + g;
  const b = h + g;
  const pitch = Math.hypot(a, b);
  const square = (start, size) => rectangle(start, 0, size, size).points.map(([x, y]) =>
    [(x * a + y * b) / pitch, (y * a - x * b) / pitch]);
  return {
    dx: pitch,
    dy: pitch,
    angle: Math.atan2(b, a) * 180 / Math.PI,
    tiles: [{ points: square(0, w) }, { points: square(a, h), secondary: true }],
  };
}

function basket(long, short, g) {
  const pitch = long + g;
  const step = short + g;
  const tiles = [];
  for (const offset of [0, step]) {
    tiles.push(rectangle(0, offset, long, short), rectangle(pitch, pitch + offset, long, short));
    tiles.push(rectangle(pitch + offset, 0, short, long), rectangle(offset, pitch, short, long));
  }
  return { dx: 2 * pitch, dy: 2 * pitch, tiles };
}

/**
 * Physical tile outlines in micrometres, with a vertex at the origin.
 * Translate each polygon by integer multiples of dx, dy, then rotate the
 * entire plane about (0, 0) by angle degrees (positive x towards positive y).
 * Outlines can extend beyond the repeat box. Grout is empty space between
 * neighbours. For pinwheels w and h are the two separate square side lengths.
 */
export function bondPattern(id, w, h, g) {
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const invalid = { error: "badPattern" };
  if (![w, h, g].every(Number.isFinite) || g < 0 || g >= short) return invalid;
  if (id === "pinwheel") return w > h ? pinwheel(w, h, g) : invalid;
  if (id === "herringbone" || id === "chevron" || id === "basket") {
    if (w === h || (id === "basket" && long !== 2 * short + g)) return invalid;
    const build = { herringbone, chevron, basket }[id];
    const motif = build(long, short, g);
    return w > h ? motif : transpose(motif);
  }
  const rows = { straight: 1, half: 2, third: 3, diagonal: 1 }[id];
  if (!Number.isInteger(rows)) return invalid;
  const dx = w + g;
  const dy = h + g;
  const tiles = Array.from({ length: rows }, (_, row) => rectangle(dx * row / rows, dy * row, w, h));
  return { dx, dy: rows * dy, tiles, ...(id === "diagonal" ? { angle: 45 } : {}) };
}
