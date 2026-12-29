import ClipperLib from "clipper-lib";
import { roomGeometry, convertRoomExtras } from "../roomGeometry";

const m = 1e6;
const inside = paths => paths.reduce((sum, p) => sum + ClipperLib.Clipper.Area(p), 0) / m ** 2;
const floor = (room, margin = 0) => roomGeometry(room, 4 * m, 3 * m, margin, m);
const draw = pairs => ({ shape: "custom", closed: true, points: pairs.map(([x,y]) => ({ x, y })) });
const square = { x: "1", y: "1", width: "1", height: "1", shape: "rect" };

test.each(["tl", "tr", "bl", "br"])("L notch at %s and inset of the entire inside corner", corner => {
  const r = floor({ shape: "l", notchWidth: "2", notchDepth: "1", corner }, m / 10);
  expect(inside(r.boundary)).toBe(10);
  expect(inside(r.surface)).toBeCloseTo(3.8 * 2.8 - 2, 8);
  const point = { X: (corner[1] === "l" ? 0.5 : 3.5) * m, Y: (corner[0] === "t" ? 0.5 : 2.5) * m };
  expect(ClipperLib.Clipper.PointInPolygon(point, r.boundary[0])).toBe(0);
});

test.each(["top", "bottom"])("U notch opens to the %s", side => {
  const r = floor({ shape: "u", side, notchWidth: "1.5", notchDepth: "2", notchOffset: "0.5" }, m / 10);
  expect(r.area).toBe(9 * m ** 2);
  expect(inside(r.surface)).toBeCloseTo(3.8 * 2.8 - 1.7 * 2);
  expect(ClipperLib.Clipper.PointInPolygon({ X: m, Y: (side === "top" ? 0.5 : 2.5) * m }, r.boundary[0])).toBe(0);
});

test("uses the same area and inner gaps whichever direction the drawing starts", () => {
  const shape = draw([[0, 0], [4, 0], [4, 2], [2, 3], [0, 3]]);
  const r = floor(shape, 5000);
  expect(inside(r.boundary)).toBe(11);
  expect(inside(floor({ ...shape, points: shape.points.toReversed() }, 5000).surface)).toBe(inside(r.surface));
});

test("deducts overlapping areas just once, even across an outside edge or a notch", () => {
  const r = floor({ openings: [square, { ...square, x: "1.5" }, square] }, m / 10);
  expect(r.area).toBe(10.5 * m ** 2);
  expect(r.boundary).toHaveLength(2);
  expect(inside(r.surface)).toBeCloseTo(3.8 * 2.8 - 1.7 * 1.2);
  const l = floor({ shape: "l", notchWidth: "2", notchDepth: "1",
    openings: [{ ...square, x: 1.5, y: 0 }, { ...square, x: 3, y: 0 }] });
  expect(inside(l.boundary)).toBe(9.5);
});

test("a drain is located by its bounding box, and a through opening can split the floor", () => {
  const r = floor({ openings: [{ ...square, shape: "circle", width: ".2" }] });
  expect(inside(r.boundary)).toBeCloseTo(12 - Math.PI * 0.01, 4);
  const split = floor({ openings: [{ ...square, y: 0, height: 3 }] });
  expect(split.boundary).toHaveLength(2);
  expect(inside(split.surface)).toBe(9);
});

test.each([
  [{ shape: "u", notchWidth: "2", notchDepth: "1", notchOffset: "2" }, "badNotch"],
  [{ shape: "l", notchWidth: "", notchDepth: "1" }, "badNotch"],
  [{ shape: "custom" }, "openPolygon"],
  [{ ...draw([[0,0],[2,0],[2,1]]), closed: false }, "openPolygon"],
  [draw([[0,0],[4,3],[3,0],[0,3]]), "badPolygon"],
  [draw([[0,0],[4,0],[2,0],[1,1]]), "badPolygon"],
  [draw([[0,0],[4,0],[2,1],[2,1]]), "badPolygon"],
  [draw([[0,0],[4,0],[3,2],[2,0],[1,1]]), "badPolygon"],
  [draw([[0,0],[5,0],[3,1]]), "badPolygon"],
  [{ openings: [{ ...square, x: "3.01" }] }, "badOpening"],
  [{ openings: [{ ...square, x: 0, y: 0, width: "4", height: "3" }] }, "emptyRoom"],
])("blocks invalid geometry %#", (room, error) => {
  expect(floor(room)).toEqual({ error });
});

test("a margin wider than the custom floor is invalid", () => {
  expect(floor(draw([[0,0],[0.1,0],[0.1,1],[0,1]]), 50000)).toEqual({ error: "badMargin" });
});

test("converts preset dimensions, custom coordinates and exclusions as room lengths", () => {
  const room = { notchDepth: "0.25", notchOffset: "0.5", notchWidth: "1", points: [{ x: "0", y: "2" }], openings: [square] };
  expect(convertRoomExtras(room, n => String(Number(n) * 2))).toEqual({
    notchDepth: "0.5", notchOffset: "1", notchWidth: "2", points: [{ x: "0", y: "4" }],
    openings: [{ x: "2", y: "2", width: "2", height: "2", shape: "rect" }],
  });
});
