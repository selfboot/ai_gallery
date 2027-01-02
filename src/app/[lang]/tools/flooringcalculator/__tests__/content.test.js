import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/app/i18n/client";
import { getScopedDictionary } from "@/app/i18n/scoped";
import FlooringCalculator from "../content";

async function mount(lang = "zh") {
  const dict = await getScopedDictionary(lang, "tools/flooringcalculator");
  render(<I18nProvider initialDictionary={dict}>
    <FlooringCalculator lang={lang} />
  </I18nProvider>);
}

const button = name => screen.getByRole("button", { name });
const click = name => fireEvent.click(button(name));
const field = name => screen.getByLabelText(name);
const change = (name, value) => fireEvent.change(field(name), { target: { value } });
const preview = () => document.querySelector("#floor-plan");
const noMissingLabels = () => expect(document.querySelector("#tool").innerHTML).not.toMatch(/(?:tile|flooring)calculator_|\{\{/);

test("shows the lower box count, marks reused stock and selects a row in the chosen direction", async () => {
  await mount();
  expect(button("竖铺")).toHaveAttribute("aria-pressed", "true");
  expect(button("竖铺")).toHaveTextContent("裁切损耗 1.9%");
  expect(button("横铺")).toHaveTextContent("裁切损耗 7.6%");
  expect(preview()).toHaveTextContent("裁切损耗 0.229 m²");
  click("下一排");
  expect(preview()).toHaveTextContent("#1 · 1285 mm");
  click("横铺");
  expect(field("查看排号")).toHaveValue("-1");
  fireEvent.click(preview().querySelector("svg[role=img] g path"));
  expect(field("查看排号")).toHaveValue("0");
  change("材料单价", "160");
  expect(field("查看排号")).toHaveValue("0");
  expect(button("横铺")).toHaveTextContent("¥1,120.00");
  click("放大排版图");
  expect(preview().querySelector("svg[role=img]")).toHaveStyle({ width: "200%" });
  click("缩小排版图");
  fireEvent.click(field("复用端部余料"));
  expect(preview()).toHaveTextContent("复用 0 片");
  noMissingLabels();
});

test("keeps three quotes independent and does not reuse stale coverage or undo over later edits", async () => {
  await mount();
  click("复制并对比");
  change("材料单价", "130");
  click("复制并对比");
  click("1215×165");
  change("材料单价", "200");
  const [a, b, c] = screen.getAllByRole("article");
  expect(a).toHaveTextContent("¥1,080.00");
  expect(b).toHaveTextContent("¥780.00");
  expect(b).toHaveTextContent("总价最低");
  expect(c).toHaveTextContent("1215 × 165 mm");
  expect(c).toHaveTextContent("¥1,600.00");
  fireEvent.click(within(a).getByText("编辑"));
  change("每箱覆盖面积", "2.22");
  click("使用每箱 9 片");
  click("删除当前方案");
  expect(field("每箱覆盖面积")).toHaveValue("");
  expect(field("材料单价")).toHaveValue("130");
  click("恢复上次输入");
  expect(field("材料单价")).toHaveValue("180");
  click("删除当前方案");
  change("横向长度", "7");
  expect(screen.queryByText("恢复上次输入")).toBeNull();
  change("每箱覆盖面积", "2.22");
  click("重置示例");
  expect(field("每箱覆盖面积")).toHaveValue("");
  click("恢复上次输入");
  expect(field("横向长度")).toHaveValue("7");
  noMissingLabels();
});

test("flags unsafe sizes, highlights the next warning and clears errors when corrected", async () => {
  await mount();
  change("最窄排宽", "193");
  expect(screen.getByRole("alert")).toHaveTextContent("最窄排宽");
  expect(button("导出 PNG")).toBeDisabled();
  change("最窄排宽", "190");
  click("查看问题排");
  expect(preview()).toHaveTextContent("排宽或局部板宽不足");
  change("最窄排宽", "60");
  expect(button("导出 PNG")).toBeEnabled();
  change("额外备料", "");
  expect(screen.getByRole("alert")).toHaveTextContent("备料");
  change("额外备料", "0");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("displays bad fee inputs even after switching options", async () => {
  await mount();
  click("复制并对比");
  change("人工单价", "3a");
  click("方案 A");
  click("方案 B");
  expect(field("人工单价").closest("details").open).toBe(true);
  expect(field("人工单价")).toHaveAttribute("aria-invalid", "true");
  change("人工单价", "30");
  expect(field("人工单价").closest("details").open).toBe(true);
  expect(preview()).toHaveTextContent("¥1,440.00");
});

test("converts coverage, verifies quote deltas and keeps English prices stable across units", async () => {
  await mount("en");
  change("Coverage per box", "21.33");
  click("Use 8 per box");
  change("Quoted boxes", "8");
  change("Labor rate", "2");
  change("Underlay rate", "0.5");
  change("Trim total", "100");
  expect(preview()).toHaveTextContent("Quote exceeds the estimate by 1 box");
  expect(preview()).toHaveTextContent("Material difference $53.12");
  expect(preview()).toHaveTextContent("$821.84");
  click("Metric");
  expect(field("Edge gap")).toHaveValue("9.525");
  expect(field("Rate unit")).toHaveValue("ft2");
  expect(preview()).toHaveTextContent("$821.84");
  change("Quoted boxes", "7");
  expect(preview()).toHaveTextContent("Quoted and estimated box counts match");
  change("Planks / box", "80");
  expect(button("Horizontal")).toHaveTextContent("1 box");
  noMissingLabels();
});

test("switches room shapes and excludes floor-specific obstacles", async () => {
  await mount();
  click("L 形");
  expect(preview()).toHaveTextContent("净面积 9.6 m²");
  click("U 形");
  click("自绘");
  click("示例");
  expect(preview()).toHaveTextContent("净面积 11.28 m²");
  click("添加岛台");
  expect(preview()).toHaveTextContent("净面积 10.02 m²");
  click("添加管道");
  expect(preview()).toHaveTextContent("净面积 10.018 m²");
  noMissingLabels();
  click("删除扣除区 1");
  click("删除扣除区 1");
  expect(preview()).toHaveTextContent("净面积 11.28 m²");
});
