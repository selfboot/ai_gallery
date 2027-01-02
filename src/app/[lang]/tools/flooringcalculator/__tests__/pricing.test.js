import { estimatePack, priceFloor, validateQuote } from "../pricing";

const floor = { used: 45, area: 11.02e12, length: 1285000, width: 192000, spare: 0 };
const quote = {
  pack: "9", price: "180", by: "box", quoted: "", labor: "", laborBy: "net",
  underlay: "", trim: "", extras: "", basis: "m2",
};
const price = (fields = {}, layout = {}) => priceFloor({ ...floor, ...layout, quote: { ...quote, ...fields } });

test("one extra plank can add an entire box, while a reserve can even out the two orders", () => {
  expect(price({ quoted: "6" })).toMatchObject({
    boxes: 5, bought: 45, reserve: 0, extra: 0, material: 900, total: 900, delta: 1, deltaCost: 180,
  });
  expect(price({ quoted: "5" }, { used: 46 })).toMatchObject({
    boxes: 6, bought: 54, reserve: 0, extra: 8, material: 1080, total: 1080, delta: -1, deltaCost: -180,
  });
  expect(price({ quoted: "6" }, { spare: 5 })).toMatchObject({
    boxes: 6, bought: 54, reserve: 3, extra: 6, delta: 0, deltaCost: 0,
  });
  expect(price({}, { used: 46, spare: 5 })).toMatchObject({ boxes: 6, bought: 54, reserve: 3, extra: 5 });
});

test("decimal reserve percentages ceil only when a fraction of a plank is needed", () => {
  expect(price({}, { used: 10000, spare: 0.07 }).reserve).toBe(7);
  expect(price({}, { used: 10000, spare: 0.07001 }).reserve).toBe(8);
  expect(price({}, { spare: 100 }).reserve).toBe(45);
});

describe("handed flooring orders", () => {
  const plan = { used: 20, usedA: 17, usedB: 3, length: 600000, width: 120000, area: 1.2e12, spare: 5 };
  const fields = { pack: "8", quoted: "3" };

  test("mixed cartons cover the larger requirement and include a reserve for each hand", () => {
    const mixed = price(fields, plan);
    expect(mixed).toEqual(price({ ...fields, packing: "paired" }, plan));
    expect(mixed).toMatchObject({
      reserveA: 1, reserveB: 1, reserve: 2, boughtA: 20, boughtB: 20,
      boxes: 5, bought: 40, extra: 18, material: 900, delta: -2, deltaCost: -360,
    });
    expect(price(fields, { ...plan, usedA: 3, usedB: 17 })).toEqual(mixed);
  });

  test("single-hand cartons round up independently, including orders with only one hand", () => {
    const separate = { ...fields, packing: "separate" };
    expect(price(separate, plan)).toMatchObject({
      reserveA: 1, reserveB: 1, reserve: 2, boxesA: 3, boxesB: 1, boughtA: 24, boughtB: 8,
      boxes: 4, bought: 32, extra: 10, material: 720, delta: -1, deltaCost: -180,
    });
    expect(price({ packing: "separate" }, { ...plan, usedA: 0, usedB: 20 })).toMatchObject({
      reserveA: 0, reserveB: 1, boxesA: 0, boxesB: 3, boughtA: 0, boughtB: 27, boxes: 3, extra: 6,
    });
  });

  test("universal stock shares one reserve and straight layouts ignore packing choices", () => {
    expect(price({ ...fields, packing: "universal" }, plan)).toEqual(price(fields, { ...plan, usedA: undefined, usedB: undefined }));
    expect(price({ ...fields, packing: "universal" }, plan)).toMatchObject({
      reserve: 1, boxes: 3, bought: 24, extra: 3, material: 540, delta: 0, deltaCost: 0,
    });
    expect(price({ packing: "paired" })).toEqual(price());
    expect(price({ packing: "separate" })).toEqual(price());
    expect(price({ packing: "unknown" })).toEqual(price());
  });

  test("area pricing includes the purchased planks of both hands, even when a quote is shorter", () => {
    const rates = { ...fields, by: "m2", price: "100", laborBy: "bought", labor: "20", underlay: "5" };
    expect(price(rates, plan)).toMatchObject({
      boughtArea: 2.88, netArea: 1.2, material: 288, labor: 57.6, underlay: 6, total: 351.6, deltaCost: -115.2,
    });
    expect(price({ ...rates, by: "plank", price: "7.20" }, plan)).toEqual(price(rates, plan));
  });

  test("only mixed cartons require an even count", () => {
    expect(validateQuote({ ...quote, packing: "paired" })).toBeNull();
    expect(price({}, plan)).toEqual({ error: "badPairPack" });
    expect(price({ packing: "universal" }, plan).boxes).toBe(3);
    expect(price({ packing: "separate" }, plan).boxes).toBe(3);
    expect(price({ ...fields, packing: "unknown" }, plan)).toEqual({ error: "badPack" });
  });

  test.each([{ usedA: -1, usedB: 21 }, { usedA: 17.5, usedB: 2.5 }, { usedB: 4 }, { usedB: undefined }])(
    "rejects inconsistent orientation counts %j", overrides => {
      expect(price(fields, { ...plan, ...overrides })).toEqual({ error: "badPack" });
    }
  );
});

test("uses whole packs at the material rate and actual net area for installation and underlay", () => {
  const fields = { by: "m2", price: "12.34", quoted: "7", labor: "50", underlay: "3.5", trim: "79", extras: "22.27" };
  const layout = { spare: 5 };
  expect(price(fields, layout)).toMatchObject({
    netArea: 11.02, boughtArea: 13.32288, material: 164.4, labor: 551, underlay: 38.57,
    trim: 79, extras: 22.27, total: 855.24, delta: 1, deltaCost: 27.41,
  });
  expect(price({ ...fields, laborBy: "bought" }, layout)).toMatchObject({
    labor: 666.14, underlay: 38.57, total: 970.38, deltaCost: 27.41,
  });
  expect(price({ by: "ft2", price: "2.49" }, layout).material).toBe(357.08);
  expect(price({ by: "plank", price: "20" }, layout).material).toBe(1080);
});

test("square foot labor and square metre material rates are independent", () => {
  const plan = { used: 3, area: 5 * 304800 ** 2, length: 48 * 25400, width: 6 * 25400 };
  const item = { pack: "2", basis: "ft2", by: "m2", price: "12", labor: "1.1", underlay: ".17" };
  expect(price(item, plan)).toMatchObject({
    netArea: 5, boughtArea: 8, labor: 5.5, underlay: 0.85, material: 8.92, total: 15.27,
  });
  expect(price({ ...item, by: "ft2", laborBy: "bought" }, plan)).toMatchObject({
    labor: 8.8, material: 96, total: 105.65,
  });
});

test("rounds once per line and subtracts invoice totals for the material difference", () => {
  const fields = { price: "1.005", quoted: "2", trim: "2.675", extras: "0.0049" };
  expect(price(fields, { used: 1 })).toMatchObject({
    material: 1.01, trim: 2.68, extras: 0, total: 3.69, deltaCost: 1,
  });
  expect(price({ by: "plank", price: "0.005" }).material).toBe(0.23);
});

test("unknown material price and absent vendor quantity stay distinct from zero", () => {
  expect(price({ price: "", quoted: "6", labor: "10" })).toMatchObject({
    material: null, labor: 110.2, total: null, delta: 1, deltaCost: null,
  });
  expect(price({ price: "0" })).toMatchObject({ total: 0, delta: null, deltaCost: null });
  expect(price({ quoted: "0" })).toMatchObject({ delta: -5, deltaCost: -900 });
});

test("rejects oversized vendor differences without invalidating the same unquoted floor", () => {
  const board = { used: 1, area: 1e12, length: 10_000_000, width: 2_000_000 };
  const fields = { pack: "10000", price: "999999.99", by: "ft2" };
  expect(price(fields, board)).toMatchObject({ total: 2152782061814.12, deltaCost: null });
  expect(price({ ...fields, quoted: "1000000" }, board)).toEqual({ error: "costOverflow" });
});

test("guards cent precision after converting to currency even if integer cents still fit", () => {
  const fields = { pack: "10000", by: "plank", price: "9000.000000000001" };
  expect(price({ ...fields, quoted: "700001" }).deltaCost).toBe(63_000_000_000_000.01);
  expect(price({ ...fields, quoted: "800001" })).toEqual({ error: "costOverflow" });
});

test("guards the sum of individually safe lines and standalone labor without a material price", () => {
  const board = { used: 100_000_000, length: 1_000_000, width: 1_000_000 };
  const fields = { pack: "1", price: "400000", by: "plank", laborBy: "bought" };
  expect(price({ ...fields, labor: "400000" }, board)).toEqual({ error: "costOverflow" });
  expect(price({ ...fields, price: "", labor: "800000" }, board)).toEqual({ error: "costOverflow" });
});

test("estimates the pack count from rounded carton coverage only if it fits one plausible count", () => {
  for (const amount of ["2.22", "2.22048"]) {
    expect(estimatePack(amount, "m2", floor.length, floor.width)).toBe(9);
  }
  expect(estimatePack("16", "ft2", 48 * 25400, 6 * 25400)).toBe(8);
  for (const amount of ["2.30", "", "0", "-2", "NaN", "1e2"]) {
    expect(estimatePack(amount, "m2", floor.length, floor.width)).toBeNull();
  }
  expect(estimatePack("2.22", "m2", 0, floor.width)).toBeNull();
});

test.each([
  [{ pack: "" }, "badPack"], [{ pack: "1.5" }, "badPack"], [{ pack: "0" }, "badPack"],
  [{ pack: "10001" }, "badPack"], [{ price: "-3" }, "badPrice"], [{ price: "1000001" }, "badPrice"],
  [{ quoted: "1.3" }, "badQuoted"], [{ quoted: "-1" }, "badQuoted"], [{ quoted: "1000001" }, "badQuoted"],
  [{ labor: "1e2" }, "badCosts"], [{ underlay: "-3" }, "badCosts"], [{ trim: "." }, "badCosts"],
  [{ extras: "1000001" }, "badCosts"], [{ by: "cm2" }, "badPrice"], [{ basis: "cm2" }, "badCosts"],
  [{ laborBy: "paid" }, "badCosts"],
])("rejects invalid quote fields %j", (fields, error) => {
  expect(validateQuote({ ...quote, ...fields })).toBe(error);
  expect(price(fields)).toEqual({ error });
});

test.each(["", "1e2", NaN, -0.1, 100.1])("rejects an invalid reserve %s", spare => {
  expect(price({}, { spare })).toEqual({ error: "badSpare" });
});
