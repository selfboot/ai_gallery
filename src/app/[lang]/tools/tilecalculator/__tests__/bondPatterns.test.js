import { bondPattern } from "../bondPatterns";

function area({ points }) {
  return points.reduce((sum, [x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    return sum + x * v - y * u;
  }, 0) / 2;
}

// Separating-axis test on the actual convex planks and squares. A nonnegative
// separation excludes overlap, and a positive one also verifies joint width.
function separation(a, b) {
  const normals = points => points.map(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    const length = Math.hypot(x - u, y - v);
    return [(v - y) / length, (x - u) / length];
  });
  return Math.max(...[...normals(a), ...normals(b)].map(([nx, ny]) => {
    const project = ([x, y]) => x * nx + y * ny;
    return Math.min(...a.map(project)) - Math.max(...b.map(project));
  }));
}

function nearestJoint({ tiles, dx, dy }) {
  const points = tiles.flatMap(t => t.points);
  const span = i => Math.max(...points.map(p => p[i])) - Math.min(...points.map(p => p[i]));
  const cols = Math.ceil(span(0) / dx) + 1;
  const rows = Math.ceil(span(1) / dy) + 1;
  let minimum = Infinity;
  for (const a of tiles) {
    for (const b of tiles) {
      for (let i = -cols; i <= cols; i++) {
        for (let j = -rows; j <= rows; j++) {
          if (a === b && i === 0 && j === 0) continue;
          const neighbour = b.points.map(([x, y]) => [x + i * dx, y + j * dy]);
          minimum = Math.min(minimum, separation(a.points, neighbour));
        }
      }
    }
  }
  return minimum;
}

test.each([
  ["straight", 1], ["half", 2], ["third", 3], ["diagonal", 1],
  ["herringbone", 2], ["chevron", 2], ["pinwheel", 2], ["basket", 8],
])("%s repeats without overlap, preserves tile area and leaves the requested joint", (id, count) => {
  for (const g of [0, 3175]) {
    const h = 153000;
    const w = id === "basket" ? 2 * h + g : 568000;
    const { dx, dy, tiles } = bondPattern(id, w, h, g);
    expect(tiles).toHaveLength(count);
    const faceArea = id === "pinwheel" ? w * w + h * h : count * w * h;
    expect(tiles.reduce((sum, t) => sum + area(t), 0) / faceArea).toBeCloseTo(1, 12);
    expect(nearestJoint({ dx, dy, tiles })).toBeCloseTo(g, 6);
    if (g === 0) expect(dx * dy / faceArea).toBeCloseTo(1, 12);
    else expect(dx * dy).toBeGreaterThan(faceArea);
  }
});

test("running bonds offset successive rows by a fraction of the pitch including grout", () => {
  expect(bondPattern("half", 598000, 300000, 2000).tiles[1].points[0]).toEqual([300000, 302000]);
  expect(bondPattern("third", 598000, 300000, 2000).tiles[2].points[0]).toEqual([400000, 604000]);
  expect(bondPattern("diagonal", 600000, 600000, 2000).angle).toBe(45);
});

test("pinwheel distinguishes two products and aligns both squares to the room after rotation", () => {
  const { angle, tiles: [large, small] } = bondPattern("pinwheel", 600000, 200000, 3000);
  expect(large.secondary).toBeFalsy();
  expect(small.secondary).toBe(true);
  const radians = angle * Math.PI / 180;
  const rotate = ([x, y]) => [Math.round(x * Math.cos(radians) - y * Math.sin(radians)),
    Math.round(x * Math.sin(radians) + y * Math.cos(radians))];
  expect(large.points.map(rotate)[2]).toEqual([600000, 600000]);
  expect(small.points.map(rotate)[0]).toEqual([603000, 0]);
  expect(small.points.map(rotate)[2]).toEqual([803000, 200000]);
});

test.each(["herringbone", "chevron", "basket"])("%s also works for vertical planks", id => {
  const horizontal = bondPattern(id, 303000, 150000, 3000);
  const vertical = bondPattern(id, 150000, 303000, 3000);
  expect(vertical.dx).toBe(horizontal.dy);
  expect(vertical.dy).toBe(horizontal.dx);
  expect(nearestJoint(vertical)).toBeCloseTo(3000, 6);
  expect(vertical.tiles.every(t => area(t) > 0)).toBe(true);
});

test("rejects invalid dimensions and incompatible square or modular tile sizes", () => {
  for (const id of ["herringbone", "chevron", "pinwheel", "basket"]) {
    expect(bondPattern(id, 300000, 300000, 3000)).toEqual({ error: "badPattern" });
  }
  expect(bondPattern("basket", 300000, 150000, 3000)).toEqual({ error: "badPattern" });
  expect(bondPattern("pinwheel", 200000, 600000, 3000)).toEqual({ error: "badPattern" });
  expect(bondPattern("straight", 0, 600000, 3000)).toEqual({ error: "badPattern" });
  expect(bondPattern("unknown", 200000, 600000, 3000)).toEqual({ error: "badPattern" });
});
