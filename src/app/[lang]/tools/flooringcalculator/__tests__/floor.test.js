import { changeUnits, compareDirections, example, floorShape, planFloor } from "../floor";
import { cutCsv, diagram } from "../diagram";

function calculate({ unit, room, plans, spare }) {
  const shape = floorShape(room, unit);
  const { spec, quote } = plans[0];
  return compareDirections(planFloor(shape, spec, unit), quote, spare);
}

test("matches the two examples in the Chinese guide including reserve and full-box overage", () => {
  const data = example("zh");
  const first = calculate(data);
  expect(first.preferred).toBe(1);
  expect(first.options).toMatchObject([
    { used: 52, wastePercent: 7.6, reserve: 3, extra: 8, boxes: 7, bought: 63, total: 1260, flagged: 0 },
    { used: 49, wastePercent: 1.9, waste: 228880000000, reserve: 3, extra: 2, boxes: 6, bought: 54, total: 1080, flagged: 0 },
  ]);
  Object.assign(data.plans[0].quote, { labor: "30", underlay: "5", trim: "100", quoted: "7" });
  expect(calculate(data).options[1]).toMatchObject({ total: 1600, delta: 1, deltaCost: 180 });
  Object.assign(data.room, { width: "3.8", height: "2.9" });
  const other = calculate(data);
  expect(other.options).toMatchObject([{ used: 45, boxes: 6, cuts: 22 }, { used: 45, boxes: 6, cuts: 36 }]);
  expect(other.preferred).toBe(0);
});

test("the English example preserves fractional dimensions and pricing in both unit systems", () => {
  const data = example("en");
  Object.assign(data.plans[0].quote, { labor: "2", underlay: ".50", trim: "100", quoted: "8" });
  const result = calculate(data);
  expect(result.options).toMatchObject([
    { boxes: 7, used: 53, cuts: 18, material: 371.84, total: 821.84, deltaCost: 53.12 },
    { boxes: 7, used: 53, cuts: 23, total: 821.84 },
  ]);
  const converted = changeUnits(data, "metric");
  expect(converted.room.margin).toBe("9.525");
  expect(converted.plans[0].quote).toEqual(data.plans[0].quote);
  expect(calculate(converted)).toEqual(result);
  expect(calculate(changeUnits(converted, "imperial"))).toEqual(result);
});

test("outside dimensions, exclusions and both cut lists survive switching back to metric", () => {
  const data = example("zh");
  Object.assign(data.room, { shape: "l", notchWidth: "1.7", notchDepth: "0.8",
    openings: [{ type: "island", shape: "rect", x: "1", y: "1", width: "0.75", height: "1.3" }] });
  data.plans[0].spec.kerf = "2.55";
  const plan = calculate(data);
  expect(plan.area / 1e12).toBeCloseTo(12 - 1.7 * 0.8 - 0.75 * 1.3);
  expect(calculate(changeUnits(changeUnits(data, "imperial"), "metric"))).toEqual(plan);
});

test.each([
  ["room", "width", "", "badRoom"], ["room", "margin", "-1", "badMargin"],
  ["spec", "length", "10001", "badLength"], ["spec", "width", "1400", "badWidth"],
  ["spec", "minEnd", "1290", "badEnd"], ["spec", "stagger", "643", "badStagger"],
  ["spec", "minWidth", "195", "badMinWidth"], ["spec", "kerf", "21", "badKerf"],
  ["quote", "pack", "5.5", "badPack"], ["quote", "quoted", "-1", "badQuoted"],
  ["quote", "price", "1e2", "badPrice"], ["quote", "underlay", "3a", "badCosts"],
])("rejects %s.%s = %s before showing a total", (type, key, value, error) => {
  const data = example("zh");
  (type === "room" ? data.room : data.plans[0][type])[key] = value;
  expect(calculate(data).error).toBe(error);
});

test("guards against outsize requests and currency amounts beyond cent precision", () => {
  const data = example("zh");
  Object.assign(data.room, { width: "100", height: "100" });
  expect(calculate(data).error).toBe("largeGrid");
  Object.assign(data.room, { width: "1", height: "1" });
  Object.assign(data.plans[0].spec, { length: "10000", width: "2000" });
  Object.assign(data.plans[0].quote, { pack: "10000", price: "999999.99", quoted: "1000000", by: "ft2" });
  expect(calculate(data).error).toBe("costOverflow");
});

test("the drawing and exported cut list account for every laid piece and offcut", () => {
  const data = example("zh");
  const shape = floorShape(data.room, data.unit);
  for (const layout of calculate(data).options) {
    const graph = diagram(shape, layout);
    expect(graph.rows).toHaveLength(layout.rows.length);
    expect(JSON.stringify(graph)).not.toMatch(/NaN|Infinity/);
    const [header, ...records] = cutCsv(layout, data.unit, k => k).split("\r\n");
    expect(header).toContain('"offset (mm)"');
    expect(records).toHaveLength(layout.used + layout.reused);
    const fields = records.map(line => line.slice(1, -1).split('","'));
    expect(new Set(fields.map(r => r[4])).size).toBe(layout.used);
    expect(fields.filter(r => r[5] === "reused")).toHaveLength(layout.reused);
    expect(fields.every(r => r.length === 11 && +r[6] + +r[8] <= 1285 && r[10])).toBe(true);
  }
});
