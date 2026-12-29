import { calculate, changeUnits, winners } from "../tileLayout";

const room = { width: "3.8", height: "2.9", margin: "6", spare: "5" };
const tile = { width: "600", height: "600", grout: "3", align: "center", pack: "4", by: "tile", price: "12" };
const layout = (surface = {}, plan = {}) => calculate({ ...room, ...surface }, { ...tile, ...plan }, "metric");

test("balances opposite cuts and counts the four corners only once", () => {
  const result = layout();
  expect(result).toMatchObject({
    x: { count: 7 }, y: { count: 5 }, full: 15, cut: 20, used: 35, edge: 385000, narrow: false,
    reserve: 2, boxes: 10, bought: 40, extra: 3, cost: 480,
  });
  expect(result.cuts.map(({ w, h, count }) => [w / 1000, h / 1000, count])).toEqual(
    expect.arrayContaining([[385, 538, 4], [600, 538, 10], [385, 600, 6]])
  );
  expect(layout({}, { align: "corner" })).toMatchObject({
    full: 24, cut: 11, used: 35, edge: 170000, narrow: true,
  });
});

test.each(["corner", "center"])("an exact fit counts only internal joints (%s)", align => {
  const result = layout({ width: "1.215", height: ".612" }, { align });
  expect(result).toMatchObject({ used: 2, full: 2, cut: 0, cuts: [], edge: null, narrow: false });
});

test("rotating rectangular tiles can eliminate an entire strip of cuts", () => {
  const surface = { width: "1.2", height: ".9", margin: "0" };
  expect(layout(surface, { width: "300", grout: "0" })).toMatchObject({ full: 0, cut: 8, edge: 450000 });
  expect(layout(surface, { height: "300", grout: "0" })).toMatchObject({ full: 6, cut: 0, edge: null });
});

test("a wall ending inside the last joint cannot introduce a zero or negative cut", () => {
  const surface = { width: ".601", height: ".6", margin: "0" };
  expect(layout(surface, { align: "corner" })).toMatchObject({ full: 1, cut: 0, x: { trailingGap: 1000 } });
  expect(layout(surface)).toMatchObject({ full: 0, cut: 2, edge: 299000 });
  expect(layout({ ...surface, width: ".603001" }, { align: "corner" })).toMatchObject({
    full: 1, cut: 1, edge: 1, narrow: true,
  });
});

test("handles a surface smaller than one tile and checks the one-third threshold strictly", () => {
  const surface = { width: ".2", height: ".3", margin: "0" };
  expect(layout(surface)).toMatchObject({ full: 0, cut: 1, edge: 200000, narrow: false });
  expect(layout({ ...surface, width: ".199999" }).narrow).toBe(true);
});

test("reserving 10% on 100 tiles buys exactly eleven ten-packs", () => {
  const result = layout({ width: "6", height: "6", margin: "0", spare: "10" }, { grout: "0", pack: "10" });
  expect(result).toMatchObject({ used: 100, reserve: 10, boxes: 11, bought: 110, extra: 0 });
});

test("compares three plans on full cartons, distinguishing unknown prices from zero", () => {
  const plans = [layout(), layout({}, { pack: "6", price: "11.50" }), layout({}, { align: "corner", price: "" })];
  expect(plans.map(p => p.cost)).toEqual([480, 483, null]);
  expect(winners(plans, "cost")).toBe(480);
  expect(winners(plans, "cut")).toBe(11);
  expect(winners(plans, "used")).toBeNull();
  expect(winners(plans.slice(1), "cost")).toBeNull();
  expect(winners([...plans, layout({}, { price: "0" })], "cost")).toBe(0);
});

test("prices all ordered pieces, including reserve and carton surplus, at the chosen rate", () => {
  expect(layout({}, { by: "box", price: "48" }).cost).toBe(480);
  expect(layout({}, { by: "m2", price: "12.34" }).cost).toBe(177.7); // 40 × 0.36 m²
  expect(layout({}, { by: "ft2", price: "2.49" }).cost).toBe(385.95); // 14.4 m² in ft²
});

test("mixed fractions survive unit changes without changing a tight fit or the price basis", () => {
  const data = {
    unit: "imperial",
    room: { width: "2 1/96", height: "1", margin: "1/4", spare: "0" },
    plans: [{ ...tile, width: "11 3/4", height: "11 1/2", grout: "1/8", by: "ft2", price: "3" }],
  };
  const run = ({ room, plans, unit }) => calculate(room, plans[0], unit);
  const original = run(data);
  expect(original).toMatchObject({ full: 2, cut: 0, grout: 3175, margin: 6350, cost: 11.26 });
  const metric = changeUnits(data, "metric");
  expect(metric.plans[0]).toMatchObject({ width: "298.45", height: "292.1", by: "ft2", price: "3" });
  expect(run(metric)).toMatchObject({ full: 2, cut: 0, cost: original.cost, x: original.x, y: original.y });
  expect(run(changeUnits(metric, "imperial"))).toEqual(original);
});

test("represents a large mosaic without allocating one entry per tile", () => {
  const mosaic = layout({ width: "100", height: "100", margin: "0" }, { width: "10", height: "10", grout: "0" });
  expect(mosaic.full).toBe(100000000);
  expect(mosaic.blocks).toHaveLength(1);
});

test.each([
  [{ width: "" }, {}, "badRoom"],
  [{ height: "1/0" }, {}, "badRoom"],
  [{ height: ".2", margin: "100" }, {}, "badMargin"],
  [{ spare: "101" }, {}, "badSpare"],
  [{}, { width: "0" }, "badTile"],
  [{}, { width: "10", grout: "10" }, "badGrout"],
  [{}, { pack: "1.5" }, "badPack"],
  [{}, { price: "-1" }, "badPrice"],
])("rejects invalid room %j or tile %j", (surface, plan, error) => {
  expect(layout(surface, plan)).toEqual({ error });
});
