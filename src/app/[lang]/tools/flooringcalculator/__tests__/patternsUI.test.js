import { fireEvent, render, screen, within } from "@testing-library/react";
import { getScopedDictionary } from "@/app/i18n/scoped";
import { I18nProvider } from "@/app/i18n/client";
import FlooringCalculator from "../content";
import { example, floorShape, planFloor, switchPattern } from "../floor";
import { diagram, cutCsv } from "../diagram";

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
const translated = () => expect(document.querySelector("#tool").innerHTML).not.toMatch(/(?:flooring|tile)calculator_|\{\{/);

test("switches stock and checks each hand before ordering herringbone", async () => {
  await mount();
  click("人字拼");
  expect(field("板长")).toHaveValue("600");
  expect(field("每箱片数")).toHaveValue("12");
  expect(screen.queryByText("复用端部余料")).toBeNull();
  expect(screen.queryByText("最小错缝")).toBeNull();
  expect(button("纵向中轴")).toHaveAttribute("aria-pressed", "true");
  expect(preview()).toHaveTextContent("用料 A 100 片、B 104 片");
  expect(preview()).toHaveTextContent("混箱购入 A、B 各 114 片");
  expect(button("纵向中轴")).toHaveTextContent("19 箱");
  change("拼花板包装", "separate");
  expect(preview()).toHaveTextContent("分箱购买 A 9 箱、B 10 箱");
  change("拼花板包装", "universal");
  expect(button("纵向中轴")).toHaveTextContent("18 箱");
  change("每箱片数", "11");
  change("拼花板包装", "paired");
  expect(screen.getByRole("alert")).toHaveTextContent("偶数");
  expect(field("每箱片数")).toHaveAttribute("aria-invalid", "true");
  expect(button("导出 PNG")).toBeDisabled();
  change("每箱片数", "12");
  expect(button("导出 PNG")).toBeEnabled();
  translated();
});

test("compares three laying styles without leaking hidden straight-row constraints", async () => {
  await mount();
  click("复制并对比");
  change("锯缝宽度", "21");
  click("人字拼");
  click("复制并对比");
  click("鱼骨拼");
  click("60° · V 120°");
  const [straight, herringbone, chevron] = screen.getAllByRole("article");
  expect(straight).toHaveTextContent("直铺");
  expect(herringbone).toHaveTextContent("人字拼");
  expect(chevron).toHaveTextContent("鱼骨拼 60°");
  expect(chevron).toHaveTextContent("A 95 片、B 95 片");
  fireEvent.click(within(herringbone).getByRole("button", { name: /横向中轴/ }));
  expect(button("人字拼")).toHaveAttribute("aria-pressed", "true");
  expect(button("横向中轴")).toHaveAttribute("aria-pressed", "true");
  click("直铺");
  expect(screen.getByRole("alert")).toHaveTextContent("锯缝");
  click("方案 A");
  expect(field("锯缝宽度")).toHaveValue("0");
  translated();
});

test("selects a small cut, inspects its local outline and moves the pattern off a sliver", async () => {
  await mount();
  click("鱼骨拼");
  expect(preview()).toHaveTextContent("2 条纹带含过短或过窄的裁片");
  click("查看问题带");
  expect(screen.getByRole("img", { name: /原板裁切示意/ })).toBeInTheDocument();
  expect(preview().querySelectorAll("svg[role=img] circle")).toHaveLength(2);
  const choice = within(preview()).getAllByRole("button", { name: /^[AB]#/ })[1];
  fireEvent.click(choice);
  expect(choice).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("img", { name: /原板裁切示意/ })).toHaveAccessibleName("原板裁切示意 " + choice.textContent);
  change("沿中轴偏移", "0.25");
  expect(screen.queryByText("查看问题带")).toBeNull();
  expect(field("选择纹带")).toHaveValue("-1");
  expect(preview()).toHaveTextContent("A 104 片、B 104 片");
  click("60° · V 120°");
  expect(preview()).toHaveTextContent("鱼骨拼 60°");
  expect(button("横向中轴")).toHaveTextContent("17 箱");
  change("垂直中轴偏移", "0.5");
  expect(field("垂直中轴偏移")).toHaveValue("0.5");
  translated();
});

test("preserves custom dimensions, packaging and offsets across units and pattern families", async () => {
  await mount("en");
  change("Plank length", "30");
  change("Planks / box", "16");
  click("Herringbone");
  expect(field("Plank length")).toHaveValue("30");
  expect(field("Planks / box")).toHaveValue("16");
  click("Chevron");
  change("Long edge", "24");
  change("Shift along axis", "0.5");
  change("Planks / box", "14");
  click("60° · V 120°");
  click("Straight");
  click("Metric");
  expect(field("Plank length")).toHaveValue("762");
  expect(field("Planks / box")).toHaveValue("16");
  click("Chevron");
  expect(field("Long edge")).toHaveValue("609.6");
  expect(field("Planks / box")).toHaveValue("14");
  expect(field("Shift along axis")).toHaveValue("0.5");
  expect(button("60° · V 120°")).toHaveAttribute("aria-pressed", "true");
  change("Long edge", "203.2");
  expect(screen.getByRole("alert")).toHaveTextContent("longer");
  change("Long edge", "609.6");
  click("Imperial");
  expect(field("Long edge")).toHaveValue("24");
  translated();
});

test.each([["herringbone", 45], ["chevron", 45], ["chevron", 60]])(
  "%s %d° exports both coordinate systems, and hit testing selects the matching plank", (pattern, angle) => {
    const { plans, unit, room } = example("zh");
    const { spec } = switchPattern(plans[0], pattern, unit);
    const shape = floorShape(room, unit);
    const plan = planFloor(shape, { ...spec, angle }, unit);
    for (const layout of plan.layouts) {
      const [header, ...entries] = cutCsv(layout, unit, k => k).split("\r\n");
      expect(header).toContain('"stockCoords (mm)","coords (mm)"');
      expect(entries).toHaveLength(layout.used);
      const fields = entries.map(line => line.slice(1, -1).split('","'));
      expect(fields.filter(r => r[5] === "A")).toHaveLength(layout.usedA);
      expect(fields.every(r => r.length === 12 && r[10].length > 0 && r[11].length > 0)).toBe(true);
      const graph = diagram(shape, layout);
      const i = layout.rows.findIndex(row => row.pieces.some(p => !p.cut));
      const piece = layout.rows[i].pieces.find(p => !p.cut);
      const center = axis => piece.paths[0].reduce((sum, p) => sum + p[axis], 0) / 4;
      const point = { x: graph.left + graph.w * center("X") / shape.width, y: graph.top + graph.h * center("Y") / shape.height };
      expect(graph.hit(i, point)).toBe(piece);
    }
  }
);
