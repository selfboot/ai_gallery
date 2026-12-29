import ClipperLib from "clipper-lib";
import { shapePattern } from "../shapePatterns";

const { Clipper, ClipType, PolyType } = ClipperLib;
const path = points => points.map(([x, y]) => ({ X: Math.round(x), Y: Math.round(y) }));

function distance([x, y], [a, b], [u, v]) {
  const dx = u - a;
  const dy = v - b;
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a - t * dx, y - b - t * dy);
}

// Intersect actual neighbouring paths, including the concave scallop and
// paver. A convex hull test would report false overlaps on their shoulders.
function checkNeighbours({ dx, dy, tiles }, gap) {
  let nearest = Infinity;
  let overlap = 0;
  for (const a of tiles) {
    for (const b of tiles) {
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          if (!i && !j && a === b) continue;
          const neighbour = b.points.map(([x, y]) => [x + dx * i, y + dy * j]);
          const clipper = new Clipper();
          const result = [];
          clipper.AddPath(path(a.points), PolyType.ptSubject, true);
          clipper.AddPath(path(neighbour), PolyType.ptClip, true);
          clipper.Execute(ClipType.ctIntersection, result);
          for (const p of result) overlap += Math.abs(Clipper.Area(p));
          for (const point of a.points) {
            neighbour.forEach((edge, k) => {
              nearest = Math.min(nearest, distance(point, edge, neighbour[(k + 1) % neighbour.length]));
            });
          }
        }
      }
    }
  }
  expect(overlap).toBe(0);
  expect(nearest).toBeCloseTo(gap, 6);
}

test.each([
  ["hexagon", 230000, 200000], ["triangle", 200000, 173200], ["diamond", 180000, 300000],
  ["octagon", 300000, 300000], ["scale", 150000, 150000], ["picket", 300000, 75000],
  ["interlock", 200000, 120000], ["interlock", 120000, 200000], ["scale", 120000, 165000],
])("%s %i × %i covers a repeat exactly and respects grout clearance", (id, w, h) => {
  for (const gap of [0, 3175]) {
    const cell = shapePattern(id, w, h, gap);
    const { tiles, dx, dy } = cell;
    let area = 0;
    for (const { points, secondary } of tiles) {
      const polygon = points.map(([X, Y]) => ({ X, Y }));
      const box = Clipper.GetBounds([polygon]);
      if (!secondary) {
        expect(box.right - box.left).toBeCloseTo(w, 6);
        expect(box.bottom - box.top).toBeCloseTo(h, 6);
      }
      expect(Clipper.Area(polygon)).toBeGreaterThan(0);
      area += Clipper.Area(polygon);
    }
    if (gap === 0) expect(area / (dx * dy)).toBeCloseTo(1, 12);
    else expect(area).toBeLessThan(dx * dy);
    checkNeighbours(cell, gap);
  }
});

test("regular octagons leave a square insert of equal side length when dry laid", () => {
  const { tiles: [main, dot] } = shapePattern("octagon", 300000, 300000, 0);
  expect(main.points).toHaveLength(8);
  expect(dot.secondary).toBe(true);
  expect(dot.points).toHaveLength(4);
  for (const { points } of [main, dot]) {
    points.forEach(([x, y], i) => {
      const [u, v] = points[(i + 1) % points.length];
      expect(Math.hypot(x - u, y - v)).toBeCloseTo(300000 * (Math.SQRT2 - 1), 6);
    });
  }
});

test("rejects collapsed or invalid shapes rather than drawing inverted polygons", () => {
  for (const id of ["octagon", "scale", "interlock", "unknown"]) {
    expect(shapePattern(id, 10000, 10000, 9000)).toEqual({ error: "badPattern" });
  }
  expect(shapePattern("triangle", NaN, 100, 1)).toEqual({ error: "badPattern" });
  expect(shapePattern("diamond", 20, 10, -2)).toEqual({ error: "badPattern" });
});
