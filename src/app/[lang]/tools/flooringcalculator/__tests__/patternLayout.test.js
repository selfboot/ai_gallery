import ClipperLib from "clipper-lib";
import { roomGeometry } from "../../tilecalculator/roomGeometry";
import { layoutPattern, patternPitch } from "../patternLayout";

const { Clipper, PolyType, ClipType, PolyFillType } = ClipperLib;
const area = paths => paths.reduce((sum, path) => sum + Clipper.Area(path), 0);
const pieces = result => result.rows.flatMap(row => row.pieces);
const floor = (room = {}, gap = 0) => roomGeometry(room, 3000000, 2300000, gap, 1e6).surface;
const stock = { length: 600000, width: 120000, direction: "vertical", pattern: "herringbone" };
const layouts = [["herringbone", 45], ["chevron", 45], ["chevron", 60]];
const plan = (options = {}) => layoutPattern({ ...stock, surface: floor(), ...options });

function coverage(result, surface) {
  const placed = pieces(result);
  const paths = placed.flatMap(piece => piece.paths);
  const union = new Clipper();
  union.AddPaths(paths, PolyType.ptSubject, true);
  const merged = [];
  union.Execute(ClipType.ctUnion, merged, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  // Both total and union must agree. An overlap could otherwise mask a gap.
  expect(area(merged) / 1e12).toBeCloseTo(area(surface) / 1e12, 5);
  expect(area(paths) / 1e12).toBeCloseTo(area(merged) / 1e12, 5);
  expect(result.area).toBe(area(surface));
  expect(result.used).toBe(placed.length);
  expect(result.usedA).toBe(placed.filter(p => p.hand === "A").length);
  expect(result.usedB).toBe(placed.filter(p => p.hand === "B").length);
  expect(result.usedA + result.usedB).toBe(result.used);
  expect(result.cuts).toBe(placed.filter(p => p.cut).length);
  expect(result.reused).toBe(0);
  expect(placed.every((p, i) => p.source === i + 1 && !p.reused && area(p.paths) > 0)).toBe(true);
}

test.each(layouts)("%s %d° covers both axes of rectangular, notched and sloping rooms with exclusions", (pattern, angle) => {
  const openings = [
    { shape: "circle", x: "1.4", y: "1.2", width: "0.24" },
    { x: "0.2", y: "0.8", width: "0.53", height: "0.32" },
  ];
  const points = [[0, 0], [3, 0.21], [2.81, 2.3], [0, 2]].map(([x, y]) => ({ x, y }));
  for (const direction of ["vertical", "horizontal"]) {
    for (const room of [
      {}, { shape: "l", notchWidth: ".6", notchDepth: ".4" },
      { shape: "u", notchWidth: ".7", notchDepth: ".8", notchOffset: "1.1", openings },
      { shape: "custom", points, closed: true, openings },
    ]) {
      const surface = floor(room, 10000);
      const result = plan({ pattern, angle, surface, direction });
      coverage(result, surface);
      if (!room.openings) expect(area(pieces(result).flatMap(p => p.paths))).toBe(area(surface));
    }
  }
});

test.each(layouts)("%s %d° stock coordinates follow the long edge and reconstruct either hand", (pattern, angle) => {
  const theta = angle * Math.PI / 180;
  const skew = pattern === "chevron" ? 1 / Math.tan(theta) : 0;
  const surface = floor({ shape: "l", notchWidth: "0.7", notchDepth: "0.4" }, 6000);
  const { length, width } = stock;
  for (const direction of ["horizontal", "vertical"]) {
    const all = pieces(plan({ surface, pattern, angle, direction }));
    for (const hand of ["A", "B"]) {
      const whole = all.find(piece => piece.hand === hand && !piece.cut);
      const tip = Math.round(width * skew);
      expect(whole).toMatchObject({ offset: 0, length: length + tip, width });
      expect(whole.localPaths[0]).toEqual(expect.arrayContaining([
        { X: 0, Y: 0 }, { X: length, Y: 0 }, { X: length + tip, Y: width }, { X: tip, Y: width },
      ]));
    }
    for (const p of all) {
      const box = Clipper.GetBounds(p.localPaths);
      const ux = (p.hand === "A" ? 1 : -1) * Math.sin(theta), uy = Math.cos(theta);
      const sign = pattern === "chevron" && p.hand === "A" ? 1 : -1;
      const vx = -sign * uy, vy = sign * ux;
      const first = p.localPaths[0][0];
      const origin = p.paths[0][0];
      // Verify the transform using physical distances, independent of which
      // corner survives a wall cut. Rounding each vertex can cost a few µm.
      const matches = p.localPaths.every((path, k) => path.every(({ X, Y }, j) => {
        const dx = X - first.X, dy = Y - first.Y;
        const point = p.paths[k][j];
        const x = point.X - origin.X, y = point.Y - origin.Y;
        return Math.abs(ux * dx + vx * dy - (direction === "vertical" ? x : y)) < 4 &&
          Math.abs(uy * dx + vy * dy - (direction === "vertical" ? y : x)) < 4 &&
          X >= Math.round(skew * Y) && X <= length + Math.round(skew * Y) && Y >= 0 && Y <= width;
      }));
      expect(matches).toBe(true);
      expect(p.length).toBe(box.right - box.left);
      expect(p.width).toBe(box.bottom - box.top);
      expect(p.offset).toBe(box.left);
    }
  }
});

test.each(layouts)("%s %d° keeps a hole with its original board, including the local outline", (pattern, angle) => {
  const base = plan({ pattern, angle });
  const whole = pieces(base).find(p => !p.cut);
  const center = axis => whole.paths[0].reduce((sum, vertex) => sum + vertex[axis], 0) / 4;
  const surface = floor({ openings: [{
    x: (center("X") - 10000) / 1e6, y: (center("Y") - 10000) / 1e6, width: 0.02, height: 0.02,
  }] });
  const result = plan({ pattern, angle, surface });
  const pierced = pieces(result)[whole.source - 1];
  expect(result.used).toBe(base.used);
  expect(result.cuts).toBe(base.cuts + 1);
  expect(pierced.paths).toHaveLength(2);
  expect(pierced.localPaths).toHaveLength(2);
  expect(Math.abs(area(pierced.localPaths)) / 1e12).toBeCloseTo(0.072 - 0.0004, 5);
});

test.each([45, 60])("a single %d° chevron band creates no phantom edge stock at an exact fit", angle => {
  const width = Math.round(2 * stock.length * Math.sin(angle * Math.PI / 180));
  const surface = roomGeometry({}, width, 3000000, 0, 1e6).surface;
  const result = plan({ pattern: "chevron", angle, surface });
  expect(result.rows).toHaveLength(1);
  expect(result.usedA).toBe(result.usedB);
  expect(pieces(result).every(p => p.length > 2 && p.width > 2)).toBe(true);
  coverage(result, surface);
});

test("edge checks flag only the affected groups without changing the layout or reusing stock", () => {
  const base = plan();
  const checked = plan({ minEnd: 160000, minWidth: 70000, reuse: true });
  expect(checked.used).toBe(base.used);
  expect(checked.rows.some(row => row.short)).toBe(true);
  expect(checked.rows.some(row => row.narrow)).toBe(true);
  expect(checked.rows.every(row => row.short === row.pieces.some(p => p.length < 160000))).toBe(true);
  expect(checked.rows.every(row => row.narrow === row.pieces.some(p => p.width < 70000))).toBe(true);
  expect(checked.reused).toBe(0);
  expect(base.rows.some(row => row.short || row.narrow || row.clash)).toBe(false);
});

test("rejects invalid inputs and bounds work before generating excessive boards", () => {
  expect(plan({ surface: [] })).toEqual({ error: "emptyRoom" });
  expect(plan({ pattern: "chevron", angle: 0 })).toEqual({ error: "badPattern" });
  expect(plan({ width: stock.length })).toEqual({ error: "badPattern" });
  expect(plan({ surface: roomGeometry({}, 1e8, 1e8, 0, 1e6).surface })).toEqual({ error: "largeGrid" });
  const sparse = roomGeometry({ shape: "l", notchWidth: 99.9, notchDepth: 99.9 }, 1e8, 1e8, 0, 1e6);
  expect(plan({ surface: sparse.surface })).toEqual({ error: "largeGrid" });
});

test.each(layouts)("%s %d° repeats exactly after full steps and maps negative shifts into the same band", (pattern, angle) => {
  const settings = { ...stock, pattern, angle };
  const pitch = patternPitch(settings);
  const { pitchAlong, pitchAcross } = pitch;
  const sin = Math.sin(angle * Math.PI / 180);
  expect(pitchAlong).toBe(Math.round(stock.width / sin));
  expect(pitchAcross).toBe(Math.round(2 * stock.length * sin));
  const base = plan(settings);
  expect(base).toMatchObject(pitch);
  expect(plan({ ...settings, along: 2 * pitchAlong, across: -3 * pitchAcross })).toEqual(base);
  const positive = plan({ ...settings, along: pitchAlong * 0.25, across: pitchAcross * 0.75 });
  expect(positive.rows).not.toEqual(base.rows);
  expect(plan({ ...settings, along: -pitchAlong * 0.75, across: -pitchAcross * 0.25 })).toEqual(positive);
});

test.each(layouts)("%s %d° shifts along the V tip and normal without moving the room", (pattern, angle) => {
  const surface = floor({
    shape: "u", notchWidth: "0.7", notchDepth: ".4", notchOffset: "1.03",
    openings: [{ x: "1.2", y: ".95", width: ".3", shape: "circle" }],
  }, 11000);
  const original = JSON.stringify(surface);
  for (const direction of ["horizontal", "vertical"]) {
    const settings = { pattern, angle, direction, surface };
    const base = plan(settings);
    const whole = pieces(base).find(piece => !piece.cut);
    const shifted = plan({ ...settings, along: 1200, across: -2700 });
    const translated = whole.paths[0].map(({ X, Y }) => ({
      X: X + (direction === "vertical" ? -2700 : 1200),
      Y: Y + (direction === "vertical" ? 1200 : -2700),
    }));
    expect(pieces(shifted)).toEqual(expect.arrayContaining([
      expect.objectContaining({ hand: whole.hand, paths: [translated], cut: false }),
    ]));
    for (const n of [0.25, 0.5, 0.75]) {
      const offset = plan({ ...settings, along: n * base.pitchAlong, across: -n * base.pitchAcross });
      expect(offset.rows.every(row => row.width === base.pitchAcross && row.pieces.length)).toBe(true);
      coverage(offset, surface);
    }
  }
  expect(JSON.stringify(surface)).toBe(original);
});

test.each([45, 60])("%d° half-pitch shifts keep an exact two-band fit without 1 µm side slivers", angle => {
  const length = 400011;
  const settings = { ...stock, length, angle, pattern: "chevron" };
  const width = Math.round(4 * length * Math.sin(angle * Math.PI / 180));
  const surface = roomGeometry({}, width, 1400000, 0, 1e6).surface;
  const across = Math.round(patternPitch(settings).pitchAcross / 2);
  const result = plan({ ...settings, surface, across });
  expect(result.rows).toHaveLength(2);
  expect(result.usedA).toBe(result.usedB);
  coverage(result, surface);
});
