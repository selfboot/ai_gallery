import ClipperLib from "clipper-lib";
import { roomGeometry } from "../../tilecalculator/roomGeometry";
import { layoutPlanks } from "../plankLayout";

const mm = 1000;
const m = 1e6;
const area = paths => paths.reduce((sum, path) => sum + ClipperLib.Clipper.Area(path), 0);
const floor = (w, h, room = {}, gap = 0) => roomGeometry(room, w * mm, h * mm, gap * mm, m).surface;
const plan = (surface, patch = {}) => layoutPlanks({
  surface, direction: "horizontal", length: 1200 * mm, width: 200 * mm, stagger: 300 * mm,
  minEnd: 300 * mm, kerf: 0, minWidth: 60 * mm, reuse: true, ...patch,
});
const pieces = r => r.rows.flatMap(row => row.pieces);

function check(r, surface, kerf = 0) {
  const all = pieces(r);
  const stock = new Map();
  expect(r.area).toBe(area(surface));
  expect(all.reduce((sum, p) => sum + area(p.paths), 0) / m ** 2).toBeCloseTo(r.area / m ** 2, 5);
  expect(all.filter(p => p.cut)).toHaveLength(r.cuts);
  expect(all.filter(p => p.reused)).toHaveLength(r.reused);
  expect(all).toHaveLength(r.used + r.reused);
  for (const p of all) {
    expect(p.length).toBeGreaterThan(0);
    expect(p.length).toBeLessThanOrEqual(1200 * mm);
    expect(p.width).toBeGreaterThan(0);
    expect(p.width).toBeLessThanOrEqual(200 * mm);
    expect(area(p.paths)).toBeGreaterThan(0);
    expect(p.offset === 0 || p.offset + p.length === 1200 * mm).toBe(true);
    expect(p.reused).toBe(stock.has(p.source));
    if (!stock.has(p.source)) stock.set(p.source, []);
    stock.get(p.source).push(p);
  }
  expect(stock.size).toBe(r.used);
  for (const pair of stock.values()) {
    expect(pair.length).toBeLessThanOrEqual(2);
    if (pair.length === 2) {
      const [a, b] = pair.sort((p, q) => p.offset - q.offset);
      expect(a.offset + a.length + kerf).toBeLessThanOrEqual(b.offset);
    }
  }
}

test("an exact single row has no cuts, even when an adjacent row would require a stagger", () => {
  const r = plan(floor(3600, 200));
  expect(r).toMatchObject({ used: 3, reused: 0, cuts: 0 });
  expect(r.rows).toHaveLength(1);
  expect(r.rows[0]).toMatchObject({ short: false, clash: false, narrow: false });
});

test("uses both factory ends of one plank for a staggered row when the saw allows it", () => {
  const surface = floor(2400, 400);
  const r = plan(surface, { stagger: 600 * mm });
  expect(r).toMatchObject({ used: 4, cuts: 2, reused: 1 });
  const [start, whole, end] = r.rows[1].pieces;
  expect(start).toMatchObject({ offset: 600 * mm, length: 600 * mm, reused: false });
  expect(end).toMatchObject({ source: start.source, offset: 0, length: 600 * mm, reused: true });
  expect(whole.cut).toBe(false);
  expect(plan(surface, { stagger: 600 * mm, kerf: 1 }).used).toBe(5);
  expect(plan(surface, { reuse: false })).toMatchObject({ used: 5, reused: 0 });
});

test("accounts for saw loss before a terminal cut becomes the next starter", () => {
  const r = plan(floor(1500, 600), { kerf: 3 * mm });
  expect(r).toMatchObject({ used: 4, reused: 2 });
  expect(r.rows[0].pieces[1]).toMatchObject({ length: 300 * mm, source: 2, offset: 0 });
  expect(r.rows[1].pieces[0]).toMatchObject({ length: 897 * mm, source: 2, offset: 303 * mm, reused: true });
  expect(r.rows[2].pieces[0]).toMatchObject({ length: 594 * mm, source: 3, offset: 606 * mm, reused: true });
});

test("balances a thin final strip and never reuses longitudinal rip waste", () => {
  const r = plan(floor(1200, 430));
  expect(r.rows.map(row => row.width / mm)).toEqual([115, 200, 115]);
  expect(r).toMatchObject({ used: 3, reused: 0, cuts: 2 });
  expect(r.rows.some(row => row.narrow)).toBe(false);
  expect(plan(floor(1200, 430), { minWidth: 150 * mm }).rows.map(row => row.narrow)).toEqual([true, false, true]);
  expect(plan(floor(1200, 15)).rows[0].narrow).toBe(true);
});

test("warns about unachievable board lengths or adjoining joints without dropping coverage", () => {
  expect(plan(floor(150, 200)).rows[0].short).toBe(true);
  const r = plan(floor(2400, 400), { minEnd: 1200 * mm });
  expect(r.rows[1]).toMatchObject({ clash: true, short: false });
  expect(r.used).toBe(4);
  expect(plan(floor(2400, 400), { stagger: 0 }).cuts).toBe(0);
});

test("does not stagger across a gap separating two areas", () => {
  const surface = floor(2400, 600, { openings: [{ x: 0, y: 0.2, width: 2.4, height: 0.2 }] });
  const r = plan(surface);
  expect(r.rows).toHaveLength(2);
  expect(r).toMatchObject({ cuts: 0, used: 4 });
  check(r, surface);
});

test("an opening across two neighboring strips can separate their joints", () => {
  const surface = floor(2400, 400, { openings: [{ x: 1, y: 0.19, width: 0.4, height: 0.02 }] });
  const r = plan(surface);
  expect(r.rows.map(row => row.pieces.length)).toEqual([2, 2]);
  expect(r.rows.every(row => !row.clash)).toBe(true);
  check(r, surface);
});

test("a notch creates separate runs, while a small interior hole notches a single board", () => {
  const surface = floor(3000, 400, { shape: "u", notchWidth: 0.6, notchDepth: 0.2, notchOffset: 1.2 });
  const r = plan(surface);
  expect(r.rows[0].pieces.map(p => [p.run, p.length / mm])).toEqual([[1, 1200], [2, 1200]]);
  expect(r.rows[1].pieces.every(p => p.run === 1)).toBe(true);
  check(r, surface);
  const withHole = floor(1200, 200, { openings: [{ x: 0.4, y: 0.05, width: 0.1, height: 0.1 }] });
  const hole = plan(withHole);
  expect(hole).toMatchObject({ used: 1, cuts: 1 });
  expect(pieces(hole)[0].paths).toHaveLength(2);
  check(hole, withHole);
});

test.each(["horizontal", "vertical"])("%s covers cut-outs and oblique rooms, keeping full-width crosscut offcuts separate", direction => {
  for (const shape of [
    { shape: "l", corner: "br", notchWidth: 1.2, notchDepth: 0.8 },
    { shape: "u", side: "bottom", notchWidth: 0.7, notchDepth: 1.7, notchOffset: 0.65 },
    { shape: "custom", closed: true, points: [{ x: 0, y: 0 }, { x: 3.8, y: 0.37 }, { x: 3.4, y: 2.9 }, { x: 0, y: 2.1 }] },
  ]) {
    const surface = floor(3800, 2900, { ...shape, openings: [
      { x: 0.3, y: 0.45, width: 0.42, height: 0.39 },
      { x: 1.9, y: 0.6, width: 0.18, shape: "circle" },
    ] }, 10);
    const r = plan(surface, { direction, kerf: 3 * mm });
    check(r, surface, 3 * mm);
    for (const p of pieces(r)) {
      const { left, right, top, bottom } = ClipperLib.Clipper.GetBounds(p.paths);
      expect(direction === "horizontal" ? right - left : bottom - top).toBe(p.length);
      expect(direction === "horizontal" ? bottom - top : right - left).toBe(p.width);
    }
  }
});

test.each([
  [3800, 2900, 45, 45],
  [4000, 3000, 52, 49],
  [4300, 2900, 50, 52],
])("%d × %d, both directions respect the 300 mm end and stagger settings", (w, h, a, b) => {
  const surface = floor(w, h, {}, 10);
  for (const direction of ["horizontal", "vertical"]) {
    const r = plan(surface, { direction, length: 1285 * mm, width: 192 * mm });
    expect(r.used).toBe(direction === "horizontal" ? a : b);
    expect(r.rows.every(row => !row.short && !row.clash && !row.narrow)).toBe(true);
    let previous = [];
    for (const row of r.rows) {
      let total = 0;
      const joints = [];
      for (const p of row.pieces) {
        expect(p.length).toBeGreaterThanOrEqual(300 * mm);
        total += p.length;
        joints.push(total);
      }
      expect(joints.pop()).toBe((direction === "horizontal" ? w - 20 : h - 20) * mm);
      for (const joint of joints) {
        expect(previous.every(x => Math.abs(x - joint) >= 300 * mm)).toBe(true);
      }
      previous = joints;
    }
  }
});

test("bounds dense and empty layouts before allocating pieces", () => {
  expect(plan([])).toEqual({ error: "emptyRoom" });
  expect(plan(floor(100000, 100000))).toEqual({ error: "largeGrid" });
  expect(plan(floor(1000, 1000), { width: 0 })).toEqual({ error: "largeGrid" });
});
