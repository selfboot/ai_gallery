import ClipperLib from "clipper-lib";
import { calculate, changeUnits } from "../tileLayout";

const { Clipper, PolyType, ClipType, PolyFillType } = ClipperLib;
const room = { width: "1.5", height: "1.2", margin: "0", spare: "0" };
const notch = { notchWidth: ".6", notchDepth: ".3" };
const opening = { x: ".4", y: ".5", width: ".2", height: ".3", shape: "rect" };
const custom = {
  shape: "custom", closed: true,
  points: [[0, 0], [1.5, 0], [1.5, 0.9], [1.2, 1.2], [0, 1.2]].map(([x, y]) => ({ x: String(x), y: String(y) })),
};
const quote = { by: "tile", pack: "4", price: "12", accent: { price: "2", pack: "10", by: "tile" } };
const plan = { ...quote, pattern: "straight", width: "600", height: "600", grout: "0", align: "corner" };
const area = paths => paths.reduce((sum, p) => sum + Clipper.Area(p), 0) / 1e12;

function checkCoverage(result, netArea, hasGrout = false) {
  expect(result.error).toBeUndefined();
  const { surface, pieces, full, cut, used, cuts } = result;
  expect(result.area).toBeCloseTo(netArea, 8);
  expect(pieces).toHaveLength(used);
  expect(full + cut).toBe(used);
  expect(cuts.reduce((n, group) => n + group.count, 0)).toBe(cut);
  const total = pieces.reduce((sum, p) => sum + p.area, 0) / 1e12;

  // An overlap could hide an unfilled gap in the total. Union the clipped
  // faces and compare both areas, allowing for µm rounding on sloping edges.
  const union = new Clipper();
  union.AddPaths(pieces.flatMap(p => p.paths), PolyType.ptSubject, true);
  const covered = [];
  union.Execute(ClipType.ctUnion, covered, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  expect(area(covered)).toBeCloseTo(total, 5);
  if (hasGrout) expect(total).toBeLessThan(area(surface));
  else expect(total).toBeCloseTo(area(surface), 5);
}

test.each([
  "straight", "half", "third", "diagonal", "herringbone", "chevron", "pinwheel", "basket",
  "hexagon", "triangle", "diamond", "octagon", "scale", "picket", "interlock",
])("%s covers notches, hand-drawn edges and openings without double counting", pattern => {
  const width = pattern === "basket" ? "354" : pattern === "octagon" ? "177" : "305";
  const tile = { ...plan, pattern, width, height: "177" };
  const centered = { ...tile, turned: true, align: "center" };
  checkCoverage(calculate({ ...room, shape: "l", ...notch, corner: "bl" }, tile, "metric"), 1.62);
  checkCoverage(calculate({ ...room, shape: "u", ...notch, notchOffset: ".45" }, centered, "metric"), 1.62);
  checkCoverage(calculate({ ...room, ...custom }, tile, "metric"), 1.755);
  // Overlapping 0.2 × 0.3 openings remove their shared area only once.
  const withHoles = { ...room, openings: [opening, { ...opening, x: ".5" }] };
  checkCoverage(calculate(withHoles, centered, "metric"), 1.71);
  const jointed = { ...centered, grout: "3", width: pattern === "basket" ? "357" : width };
  checkCoverage(calculate({ ...withHoles, margin: "6" }, jointed, "metric"), 1.71, true);
});

test("an interior hole cuts one tile while an aligned full-tile opening removes it entirely", () => {
  const floor = { ...room, width: "1.2", height: "0.6" };
  const hole = { ...opening, x: ".1", y: ".1" };
  const pierced = calculate({ ...floor, openings: [hole] }, plan, "metric");
  checkCoverage(pierced, 0.66);
  expect(pierced).toMatchObject({ used: 2, full: 1, cut: 1 });
  expect(pierced.pieces.find(p => p.kind !== "full").paths).toHaveLength(2);
  const removed = { ...hole, x: "0", y: "0", width: ".6", height: ".6" };
  const remaining = calculate({ ...floor, openings: [removed] }, plan, "metric");
  checkCoverage(remaining, 0.36);
  expect(remaining).toMatchObject({ used: 1, full: 1, cut: 0 });
});

test("a circular drain and its clearance stay inside the same cut tile after unit conversion", () => {
  const drain = { ...opening, x: ".2", y: ".2", shape: "circle" };
  const floor = { ...room, width: "1.2", height: ".6", margin: "4", openings: [drain] };
  const metric = calculate(floor, plan, "metric");
  expect(metric.area).toBeCloseTo(0.72 - Math.PI * 0.1 ** 2, 4);
  expect(area(metric.surface)).toBeCloseTo(1.192 * 0.592 - Math.PI * 0.104 ** 2, 4);
  const converted = changeUnits({ room: floor, plans: [plan], unit: "metric" }, "imperial");
  const imperial = calculate(converted.room, converted.plans[0], "imperial");
  expect(imperial.surface).toEqual(metric.surface);
  expect(imperial.area * 0.3048 ** 2).toBeCloseTo(metric.area, 8);
});

test("sloping walls clip both sides of the grid and each drain cuts only its four neighbours", () => {
  const floor = {
    ...room, ...custom, width: "1", height: "1",
    points: [{ x: "0", y: "0" }, { x: "1", y: "0" }, { x: ".5", y: "1" }],
    openings: [".175", ".375", ".575", ".775"].map(x => ({ x, y: ".175", width: ".05", shape: "circle" })),
  };
  const result = calculate(floor, { ...plan, width: "50", height: "50" }, "metric");
  // Twenty rows, two wall cuts each. Four 50 mm drains centred on joints.
  expect(result).toMatchObject({ used: 220, cut: 40 + 4 * 4 });
  expect(result.area).toBeCloseTo(0.5 - 4 * Math.PI * 0.025 ** 2, 4);
  expect(result.pieces.reduce((n, piece) => n + piece.area, 0) / 1e12).toBeCloseTo(result.area, 8);
});

test("rotating the running bond changes the stagger direction, and centering balances the first row", () => {
  const floor = { ...room, width: "1.2", height: ".6" };
  const tile = { ...plan, pattern: "half", height: "300" };
  // Horizontal rows use 2 + 3 pieces. Four vertical columns use 1 + 2 + 1 + 2.
  expect(calculate(floor, tile, "metric")).toMatchObject({ used: 5, full: 3, cut: 2 });
  expect(calculate(floor, { ...tile, turned: true }, "metric")).toMatchObject({ used: 6, full: 2, cut: 4 });
  const centered = calculate({ ...floor, width: "1.05" }, { ...tile, align: "center" }, "metric");
  expect(centered.cuts).toContainEqual(expect.objectContaining({ w: 525000, h: 300000, count: 2 }));
});

test.each(["half", "third"])("centering a rotated %s bond preserves the stagger and order", pattern => {
  const tile = { ...plan, pattern, align: "center", height: "300" };
  const square = { ...room, width: "1.2" };
  for (const turned of [false, true]) {
    expect(calculate(square, { ...tile, turned }, "metric")).toMatchObject({
      used: 10, full: 6, cut: 4, boxes: 3, cost: 144,
    });
  }

  // A clockwise turn of both the room and the grid puts the first
  // staggered row on the right, even with grout and wall clearance.
  const floor = { ...room, width: "1.32", height: "1.05", margin: "6" };
  const jointed = { ...tile, grout: "3" };
  const before = calculate(floor, jointed, "metric");
  const after = calculate({ ...floor, width: floor.height, height: floor.width }, { ...jointed, turned: true }, "metric");
  const boxes = result => result.pieces.map(piece => Clipper.GetBounds(piece.paths));
  const rotated = boxes(before).map(box => ({
    left: before.height - box.bottom, right: before.height - box.top, top: box.left, bottom: box.right,
  }));
  expect(boxes(after)).toHaveLength(rotated.length);
  expect(boxes(after)).toEqual(expect.arrayContaining(rotated));
});

test("the pinwheel buys and prices each stock size independently", () => {
  const floor = { ...room, width: "1", height: "1", spare: "20" };
  const tile = { ...plan, pattern: "pinwheel", width: "400", height: "200" };
  // Five 200 mm squares fit around three full 400 mm squares and four half cuts.
  const result = calculate(floor, tile, "metric");
  expect(result.orders).toMatchObject([
    { secondary: false, used: 7, reserve: 2, boxes: 3, bought: 12, cost: 144 },
    { secondary: true, used: 5, reserve: 1, boxes: 1, bought: 10, cost: 20 },
  ]);
  expect(result).toMatchObject({ used: 12, full: 8, cut: 4, cost: 164 });
  const byArea = { ...tile, by: "m2", price: "100", accent: { ...tile.accent, by: "m2", price: "50" } };
  expect(calculate(floor, byArea, "metric").cost).toBe(212); // 12 × 0.16 × 100 + 10 × 0.04 × 50
  expect(calculate(floor, { ...tile, accent: { ...tile.accent, price: "" } }, "metric").cost).toBeNull();
});
