import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import TileCalculator from "../content";
import { calculate, example } from "../tileLayout";
import { cutCsv, drawPlan } from "../drawing";
import { bonds, shapes, selectPattern } from "../patterns";

function mount(lang = "zh") {
  render(<I18nProvider initialDictionary={lang === "en" ? en : zh}>
    <TileCalculator lang={lang} />
  </I18nProvider>);
}
const click = name => fireEvent.click(screen.getByRole("button", { name }));
const change = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const preview = () => document.querySelector("#tile-preview");

test("can select and render all bonds, irregular stock and the original straight layout", () => {
  mount();
  for (const id of [...bonds.slice(1), ...shapes]) {
    if (id === shapes[0]) click("异形砖");
    click(zh["tilecalculator_" + id]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("img")).toHaveAccessibleName(expect.stringContaining(zh["tilecalculator_" + id]));
    expect(preview()).toHaveTextContent("裁切坐标 CSV");
  }
  click("矩形砖");
  expect(screen.getByRole("button", { name: "编织拼" })).toHaveAttribute("aria-pressed", "true");
  click("直铺");
  expect(screen.getByRole("img")).toHaveAccessibleName(/列/);
  expect(preview()).not.toHaveTextContent("裁切坐标 CSV");
});

test("basket weave tracks the joint and remains valid in either unit", () => {
  mount();
  click("编织拼");
  expect(screen.getByLabelText("长边（自动）")).toHaveValue("303");
  change("砖高", "200");
  change("砖缝", "4");
  expect(screen.getByLabelText("长边（自动）")).toHaveValue("404");
  click("英制");
  click("旋转 90°");
  expect(preview()).toHaveTextContent("转向 90°");
  click("公制");
  expect(screen.getByLabelText("长边（自动）")).toHaveValue("404");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("mixed tile quotes stay independent and missing insert prices do not win comparison", () => {
  mount("en");
  click("Pinwheel");
  expect(preview()).toHaveTextContent(en.tilecalculator_needPrice);
  change("Insert price", "1.25");
  change("Inserts/box", "0");
  expect(screen.getByRole("alert")).toHaveTextContent(en.tilecalculator_badAccentPack);
  change("Inserts/box", "6");
  expect(preview()).not.toHaveTextContent(en.tilecalculator_needPrice);
  click("Copy to compare");
  change("Insert price", "");
  const cards = screen.getAllByRole("article");
  expect(cards[1]).toHaveTextContent(en.tilecalculator_needPrice);
  expect(cards[0]).not.toHaveTextContent(en.tilecalculator_needPrice);
  expect(cards[0]).not.toHaveTextContent(en.tilecalculator_cheapest);
  expect(within(cards[1]).getByRole("img")).toHaveAccessibleName(/Pinwheel/);
});

test("prevents large detailed layouts and invalid patterns from producing stale export links", () => {
  mount();
  click("人字铺");
  change("砖高", "600");
  expect(screen.getByRole("alert")).toHaveTextContent(zh.tilecalculator_badPattern);
  click("异形砖");
  click("六边形");
  change("横向长度", "100");
  change("纵向长度", "100");
  expect(screen.getByRole("alert")).toHaveTextContent(zh.tilecalculator_largeGrid);
  expect(screen.getByRole("button", { name: "导出 PNG" })).toBeDisabled();
  expect(screen.queryByRole("img")).toBeNull();
});

test("retains a hole as a separate contour of one cut tile in the preview and CSV", () => {
  const { room, plans, unit } = example("zh");
  const floor = { ...room, width: "1.2", height: "0.6", margin: "0", openings: [
    { x: ".1", y: ".2", width: ".2", height: ".2", shape: "rect" },
  ] };
  const result = calculate(floor, { ...plans[0], grout: "0" }, unit);
  const csv = cutCsv(result, unit, key => zh["tilecalculator_" + key]).split("\r\n");
  expect(csv).toHaveLength(3);
  expect(csv[1]).toContain('"1","主砖","1"');
  expect(csv[2]).toContain('"1","主砖","2"');
  expect(csv.join(" ")).toContain("100 200");
  const ctx = document.createElement("canvas").getContext("2d");
  drawPlan(ctx, 500, 300, result, unit);
  expect(ctx.fill).toHaveBeenCalledWith("evenodd");
  expect(ctx.lineTo).toHaveBeenCalled();
});

test("selecting different offsets preserves measurements while changing stock suggests suitable dimensions", () => {
  const { plans, unit } = example("en");
  const custom = { ...plans[0], width: "18" };
  expect(selectPattern(custom, "third", unit)).not.toHaveProperty("width");
  expect(selectPattern(custom, "picket", unit)).toMatchObject({ width: "12", height: "3" });
});

test("remembers custom dimensions across categories and units, including distinct insert prices", () => {
  mount();
  change("砖宽", "508");
  click("半砖工字");
  click("异形砖");
  change("砖宽", "254");
  click("英制");
  click("矩形砖");
  expect(screen.getByLabelText("砖宽")).toHaveValue("20");
  expect(screen.getByRole("button", { name: "半砖工字" })).toHaveAttribute("aria-pressed", "true");
  click("风车拼");
  change("配砖单价", "1.8");
  click("异形砖");
  expect(screen.getByLabelText("砖宽")).toHaveValue("10");
  click("八角配方砖");
  expect(screen.getByLabelText("配砖单价")).toHaveValue("");
  change("配砖单价", "2.1");
  click("矩形砖");
  expect(screen.getByLabelText("配砖单价")).toHaveValue("1.8");
  click("异形砖");
  expect(screen.getByLabelText("配砖单价")).toHaveValue("2.1");
});
