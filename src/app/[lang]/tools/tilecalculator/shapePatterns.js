// A repeat may extend beyond its pitch. Keep the first tile's bounding box
// at (0, 0) and delay rounding until the tile is placed on the floor.
const shift = (points, x, y) => points.map(([a, b]) => [a + x, b + y]);
const invalid = { error: "badPattern" };

function pair(points, dx, dy) {
  return { dx, dy, tiles: [{ points }, { points: shift(points, dx / 2, dy / 2) }] };
}

function diamond(w, h, gap) {
  // Distance between parallel faces, not between bounding boxes.
  const k = 1 + gap * Math.hypot(1 / w, 1 / h);
  return pair([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], w * k, h * k);
}

function triangle(w, h, gap) {
  const dx = w + 2 * gap * Math.hypot(1, w / (2 * h));
  const dy = 2 * (h + gap);
  const up = [[0, h], [w / 2, 0], [w, h]];
  const down = [[0, 0], [w, 0], [w / 2, h]];
  return { dx, dy, tiles: [
    { points: up }, { points: shift(down, dx / 2, 0) },
    { points: shift(down, 0, dy / 2) }, { points: shift(up, dx / 2, dy / 2) },
  ] };
}

function hexagon(w, h, gap, picket) {
  const tip = picket ? Math.min(w / 5, h / 2) : w / 4;
  const dx = 2 * (w - tip + gap * (Math.hypot(1, 2 * tip / h) - tip / h));
  return pair([
    [tip, 0], [w - tip, 0], [w, h / 2], [w - tip, h], [tip, h], [0, h / 2],
  ], dx, h + gap);
}

function octagon(w, h, gap) {
  const corner = Math.min(w, h) / (2 + Math.SQRT2);
  const dx = w + gap;
  const dy = h + gap;
  // A square at 45° fills the space between four chamfers. Its diagonal
  // decreases as the joints grow because the main tiles move apart axially.
  const r = corner - (Math.SQRT2 - 1) * gap;
  if (r <= 0) return invalid;
  const main = [
    [corner, 0], [w - corner, 0], [w, corner], [w, h - corner],
    [w - corner, h], [corner, h], [0, h - corner], [0, corner],
  ];
  const square = shift([[0, -r], [r, 0], [0, r], [-r, 0]], w + gap / 2, h + gap / 2);
  return { dx, dy, tiles: [{ points: main }, { points: square, secondary: true }] };
}

function interlock(w, h, gap) {
  // Dog-bone pavers. A half-pitch shift fits the heads of one row into
  // the waist of the next. Shorten each shoulder for clearance on the slopes.
  const depth = 0.18 * h;
  const ramp = Math.min(w / 10, h / 5);
  const slope = depth / ramp;
  const dx = w + gap;
  const shoulder = (w - dx / 2 - ramp - gap * (Math.hypot(1, slope) - 1) / slope) / 2;
  if (shoulder <= 0) return invalid;
  const top = [
    [0, 0], [shoulder, 0], [shoulder + ramp, depth],
    [w - shoulder - ramp, depth], [w - shoulder, 0], [w, 0],
  ];
  const bottom = top.map(([x, y]) => [w - x, h - y]);
  return pair([...top, ...bottom], dx, 2 * (h - depth + gap));
}

// Offset each joint centreline towards the tile by half a joint. The
// intersection of two shifted edges lies on their normals' angle bisector.
function inset(points, distance) {
  const normals = points.map(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    const length = Math.hypot(u - x, v - y);
    return [(y - v) / length, (u - x) / length];
  });
  return points.map(([x, y], i) => {
    const [a, b] = normals[(i + points.length - 1) % points.length];
    const [c, d] = normals[i];
    const k = distance / (1 + a * c + b * d);
    return [x + k * (a + c), y + k * (b + d)];
  });
}

function fishScale(w, h, gap) {
  // The two concave shoulders repeat on the convex lower edge. Sample a
  // parabola with end slopes 0 and 2h/w, so the inset's bounding box is w × h.
  const half = gap / 2;
  const tip = half * Math.hypot(1, 2 * h / w);
  const dy = h + tip + half;
  const dx = w * (dy / h);
  const left = (dx - w) / 2;
  const n = gap ? Math.min(12, Math.floor(dx / (2 * (left + half)))) : 12;
  if (n < 3) return invalid;
  const arc = Array.from({ length: n + 1 }, (_, i) => [
    dx * i / (2 * n), dy / 2 * (1 - i * (i - 1) / (n * (n - 1))),
  ]);
  const reverse = arc.slice(1).reverse();
  const outline = [
    ...arc.slice(0, n),
    ...reverse.map(([x, y]) => [dx - x, y]),
    ...reverse.map(([x, y]) => [dx / 2 + x, dy / 2 + y]),
    ...arc.slice(0, n).map(([x, y]) => [dx / 2 - x, dy / 2 + y]),
  ];
  const points = shift(inset(outline, half), -left, -tip);
  // Oversized joints can collapse individual chords on extreme aspect ratios.
  for (let i = 1; i <= 2 * n; i++) {
    const j = (i + 2 * n) % points.length;
    if (points[i][0] <= points[i - 1][0] || points[i + 2 * n - 1][0] <= points[j][0]) return invalid;
  }
  return pair(points, dx, dy);
}

export function shapePattern(id, w, h, gap = 0) {
  if (![w, h, gap].every(Number.isFinite) || gap < 0 || Math.min(w, h) <= gap) return invalid;
  if (id === "diamond") return diamond(w, h, gap);
  if (id === "triangle") return triangle(w, h, gap);
  if (id === "octagon") return octagon(w, h, gap);
  if (id === "scale") return fishScale(w, h, gap);
  if (!["hexagon", "picket", "interlock"].includes(id)) return invalid;
  const [long, short] = [Math.max(w, h), Math.min(w, h)];
  const cell = id === "interlock" ? interlock(long, short, gap) : hexagon(long, short, gap, id === "picket");
  if (w >= h || cell.error) return cell;
  return {
    dx: cell.dy, dy: cell.dx,
    tiles: cell.tiles.map(({ points }) => ({ points: points.map(([x, y]) => [y, x]).reverse() })),
  };
}
