import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/app/i18n/client";
import en from "@/app/dictionaries/en.json";
import zh from "@/app/dictionaries/zh.json";
import TileCalculator from "../content";
import { drawPlan } from "../drawing";
import { calculate, example } from "../tileLayout";

function mount(lang = "zh") {
  render(<I18nProvider initialDictionary={lang === "en" ? en : zh}>
    <TileCalculator lang={lang} />
  </I18nProvider>);
}

const button = name => screen.getByRole("button", { name });
const click = name => fireEvent.click(button(name));
const change = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const preview = () => document.querySelector("#tile-preview");

test("highlights grouped corner cuts and lets the user exchange a wider edge for fewer cuts", () => {
  mount();
  expect(preview()).toHaveTextContent("385 mm");
  const corner = button(/385 × 538/);
  fireEvent.click(corner);
  expect(corner).toHaveAttribute("aria-pressed", "true");
  click(/试试左上角起铺/);
  expect(screen.getByRole("img")).toHaveAccessibleName(/整砖 24 片 · 裁切 11 片/);
  expect(preview()).toHaveTextContent("170 mm");
  expect(preview()).toHaveTextContent(zh.tilecalculator_risk);
  change("起铺方式", "center");
  expect(button(/385 × 538/)).toHaveAttribute("aria-pressed", "false");
});

test("keeps tile quotes independent and applies the room to all options", () => {
  mount();
  click("复制并对比");
  change("单价", "11.50");
  change("每箱片数", "6");
  change("起铺方式", "corner");
  click("复制并对比");
  click("300×600");
  click("旋转 90°");
  change("每箱片数", "8");
  change("单价", "45");
  change("计价单位", "m2");
  const [a, b, c] = screen.getAllByRole("article");
  expect(a).toHaveTextContent("¥480.00");
  expect(a).toHaveTextContent("总价最低");
  expect(b).toHaveTextContent("¥483.00");
  expect(b).toHaveTextContent("裁切片数最少");
  expect(c).toHaveTextContent("¥648.00");
  expect(c).toHaveTextContent("600 × 300 mm");
  expect(screen.queryByText("复制并对比")).toBeNull();
  change("横向长度", "7");
  expect(a).not.toHaveTextContent("¥480.00");
  expect(b).not.toHaveTextContent("¥483.00");
  click("删除当前方案");
  click("方案 A");
  expect(screen.getByLabelText("单价")).toHaveValue("12");
  click("重置示例");
  expect(screen.queryByRole("article")).toBeNull();
  expect(button("导出 PNG")).toBeEnabled();
});

test("an invalid option blocks the comparison export until repaired or removed", () => {
  mount("en");
  click("Copy to compare");
  change("Tiles per box", "1.5");
  expect(screen.getByRole("alert")).toHaveTextContent(en.tilecalculator_badPack);
  expect(screen.getByLabelText("Tiles per box")).toHaveAttribute("aria-invalid", "true");
  click("Tile A");
  expect(button("Save comparison")).toBeDisabled();
  click("Tile B");
  click("Remove this option");
  expect(button("Save PNG")).toBeEnabled();
  change("Price", "");
  expect(within(preview()).getByText("—")).toBeInTheDocument();
  expect(button("Save PNG")).toBeEnabled();
});

test("switches units without changing the quoted unit or total, then exports a renderable canvas", () => {
  mount("en");
  click("Metric");
  expect(screen.getByLabelText("Tile width")).toHaveValue("609.6");
  expect(screen.getByLabelText("Grout joint")).toHaveValue("3.175");
  expect(screen.getByLabelText("Priced by")).toHaveValue("ft2");
  expect(preview()).toHaveTextContent("$398.40");
  click("Imperial");
  expect(screen.getByLabelText("Room width")).toHaveValue("14");
  expect(preview()).toHaveTextContent("$398.40");
  const anchor = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    click("Save PNG");
    expect(anchor).toHaveBeenCalledTimes(1);
    expect(anchor.mock.instances[0].href).toMatch(/^data:image\/png/);
    expect(anchor.mock.instances[0].download).toBe("tile-layout.png");
  } finally {
    anchor.mockRestore();
  }
});

test("renders cut and narrow tiles at mobile width and bounds the draw work on a huge mosaic", () => {
  const ctx = document.createElement("canvas").getContext("2d");
  const { room, plans, unit } = example("zh");
  const r = calculate(room, { ...plans[0], align: "corner" }, unit);
  drawPlan(ctx, 310, 290, r, unit, r.cuts[0].key);
  expect(ctx.fillText).toHaveBeenCalledWith("170 mm", expect.any(Number), 21, 78);
  expect(ctx.clip).toHaveBeenCalled();
  const mosaic = calculate({ ...room, width: "100", height: "100", margin: "0" },
    { ...plans[0], width: "10", height: "10", grout: "0" }, unit);
  ctx.fillRect.mockClear();
  drawPlan(ctx, 600, 320, mosaic, unit);
  expect(ctx.fillRect.mock.calls.length).toBeLessThan(10);
});

test("only marks the dimension that needs correction and restores valid exports", () => {
  mount();
  change("横向长度", "");
  expect(screen.getByLabelText("横向长度")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("纵向长度")).toHaveAttribute("aria-invalid", "false");
  expect(button("导出 PNG")).toBeDisabled();
  change("横向长度", "4");
  change("砖高", "9");
  expect(screen.getByLabelText("砖高")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("砖宽")).toHaveAttribute("aria-invalid", "false");
  click("800×800");
  expect(button("导出 PNG")).toBeEnabled();
  expect(preview()).toHaveTextContent("示例总价");
  change("单价", "45");
  expect(preview()).toHaveTextContent("瓷砖总价");
  expect(preview()).not.toHaveTextContent("示例总价");
});

test.each([
  ["zh", ["10 箱", "7 箱"], "净面积 6 m²", "裁切 17 片"],
  ["en", ["$398.40", "$401.52"], "Net area 38 ft²", "22 cut"],
])("%s sample layouts reproduce the guide and restore the edited option", (lang, offers, area, cuts) => {
  mount(lang);
  const dict = lang === "zh" ? zh : en;
  change(dict.tilecalculator_roomWidth, "8");
  click(dict.tilecalculator_add);
  change(dict.tilecalculator_quote, "13.95");
  const samples = within(document.querySelector("#tile-examples")).getAllByRole("button");
  expect(samples).toHaveLength(3);
  fireEvent.click(samples[0]);
  const cards = screen.getAllByRole("article");
  expect(cards).toHaveLength(2);
  offers.forEach((offer, i) => expect(cards[i]).toHaveTextContent(offer));
  click(dict.tilecalculator_restore);
  expect(screen.getByLabelText(dict.tilecalculator_roomWidth)).toHaveValue("8");
  expect(screen.getByLabelText(dict.tilecalculator_quote)).toHaveValue("13.95");
  fireEvent.click(samples[1]);
  expect(preview()).toHaveTextContent(area);
  expect(screen.getByRole("img")).toHaveAccessibleName(expect.stringContaining(cuts));
  fireEvent.click(samples[2]);
  expect(button(dict.tilecalculator_half)).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("alert")).toBeNull();
  click(dict.tilecalculator_reset);
  click(dict.tilecalculator_restore);
  expect(button(dict.tilecalculator_half)).toHaveAttribute("aria-pressed", "true");
});
