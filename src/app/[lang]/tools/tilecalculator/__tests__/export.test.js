import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import { cutCsv, downloadCuts, downloadPlan } from "../drawing";
import { calculate, example } from "../tileLayout";

const translate = dict => (key, args = {}) =>
  dict["tilecalculator_" + key].replace(/{{(\w+)}}/g, (_, name) => args[name]);

test("a centered straight grid groups cuts by both dimensions and omits full tiles", () => {
  const { room, plans, unit } = example("zh");
  const result = calculate(room, plans[0], unit);
  const rows = cutCsv(result, unit, translate(zh)).split("\r\n");
  expect(rows).toEqual([
    '"裁切宽度 (mm)","裁切高度 (mm)","片数","窄边"',
    '"385","538","4","否"',
    '"600","538","10","否"',
    '"385","600","6","否"',
  ]);
  const corner = calculate(room, { ...plans[0], align: "corner" }, unit);
  expect(cutCsv(corner, unit, translate(zh))).toContain('"170","600","4","是"');
});

test("the cut list preserves fractional inches", () => {
  const { room, plans, unit } = example("en");
  const rows = cutCsv(calculate(room, plans[0], unit), unit, translate(en)).split("\r\n");
  expect(rows[0]).toBe('"Cut width (in)","Cut height (in)","Quantity","Thin edge"');
  expect(rows).toContain('"23.375","11.1875","4","No"');
});

test("a 100 million tile grid exports just three groups, or none for an exact fit", () => {
  const { room, plans, unit } = example("zh");
  const mosaic = { ...plans[0], width: "10", height: "10", grout: "0" };
  const grid = size => calculate({ ...room, width: size, height: size, margin: "0" }, mosaic, unit);
  const result = grid("99.999");
  expect(result.used).toBe(100_000_000);
  const rows = cutCsv(result, unit, translate(zh)).split("\r\n");
  expect(rows).toHaveLength(4);
  expect(rows).toContain('"10","9.5","19996","否"');
  expect(cutCsv(grid("100"), unit, translate(zh))).toBe(rows[0]);
});

test("straight grids use the same downloadable CSV flow as contour cuts", () => {
  const { room, plans, unit } = example("en");
  const anchor = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = jest.fn(() => "blob:tile-cuts");
  URL.revokeObjectURL = jest.fn();
  jest.useFakeTimers();
  try {
    downloadCuts(calculate(room, plans[0], unit), unit, translate(en));
    expect(URL.createObjectURL.mock.calls[0][0].type).toBe("text/csv;charset=utf-8");
    expect(anchor.mock.instances[0].download).toBe("tile-cuts-straight.csv");
    expect(anchor.mock.instances[0].href).toBe("blob:tile-cuts");
    jest.runOnlyPendingTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:tile-cuts");
  } finally {
    jest.useRealTimers();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    anchor.mockRestore();
  }
});

test("PNG comparison keeps perpendicular skinny-edge labels away from their shared corner", () => {
  const data = example("zh");
  const room = { ...data.room, width: "3.600012", height: "3.600012", margin: "0" };
  const plan = { ...data.plans[0], align: "corner", grout: "0" };
  const plans = [plan, { ...plan, pattern: "diagonal" }, { ...plan, align: "center" }];
  const results = plans.map(p => calculate(room, p, data.unit));
  const anchor = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const png = jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,");
  try {
    downloadPlan({ ...data, room, plans }, results, translate(zh));
    const canvas = png.mock.instances[0];
    const calls = canvas.getContext("2d").fillText.mock.calls;
    const labels = calls.filter(([text]) => text === "0.012 mm");
    expect(labels).toHaveLength(2);
    // Both sides of the 312 px square diagram have 48 px of padding.
    for (const [, x, , maxWidth] of labels) {
      expect(x - maxWidth / 2).toBeGreaterThanOrEqual(0);
      expect(x + maxWidth / 2).toBeLessThanOrEqual(216);
    }
    const [, left, , titleWidth] = calls[0];
    expect(left + titleWidth).toBeLessThanOrEqual(canvas.width / 2);
    expect(anchor.mock.instances[0].download).toBe("tile-comparison.png");
  } finally {
    png.mockRestore();
    anchor.mockRestore();
  }
});
