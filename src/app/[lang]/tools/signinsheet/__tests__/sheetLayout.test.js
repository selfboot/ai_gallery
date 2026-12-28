import zh from "@/app/dictionaries/zh.json";
import { makePages, MAX_PAGES } from "../sheetLayout";

const t = (key, params = {}) => zh[key].replace(/{{(\w+)}}/g, (token, name) => params[name] ?? token);
const options = {
  template: "meeting", title: "", time: "", place: "", groupBy: "none",
  showId: false, capacity: 20, blankRows: 41, spareRows: 0,
};
const employee = { name: "夏明", department: "一部", session: "A", id: "001", row: 2 };
const layout = (changes, people = null) => makePages({ ...options, ...changes }, people, t);

test("blank pages keep continuous numbering and stop after the last requested row", () => {
  const { pages } = layout({});
  expect(pages.map(p => p.rows.length)).toEqual([20, 20, 1]);
  expect(pages[2]).toMatchObject({ title: "会议签到表", rows: [["41", "", "", "", ""]] });
  expect(pages[2].footer).toContain("第 3 / 3 页");
  expect(pages[0].columns.map(c => c.key)).toEqual(["number", "name", "department", "signature", "notes"]);
});

test("groups keep first-seen order, reserve walk-in rows per group and start new pages", () => {
  const group = Array.from({ length: 12 }, (_, i) => ({ ...employee, id: String(i) }));
  const { pages, groupCount } = layout({ template: "training", showId: true, groupBy: "session", capacity: 12, spareRows: 2 },
    [group[0], { ...employee, session: "" }, ...group.slice(1)]);
  expect(groupCount).toBe(2);
  expect(pages.map(p => p.expected)).toEqual([12, 12, 1]);
  expect(pages[0].columns.map(c => c.label)).toEqual(["序号", "姓名", "部门 / 单位", "工号", "签到", "签退"]);
  expect(pages[0].rows[11][3]).toBe("11");
  expect(pages[1].rows[0]).toEqual(["13", "", "", "", "", ""]);
  expect(pages[2].subheading).toContain(zh.signinsheet_unassigned);
  expect(pages[2].rows[0]).toEqual(["1", "夏明", "一部", "001", "", ""]);
});

test.each(["none", "department"])("event sheets keep sessions with grouping %s", groupBy => {
  const { pages: [page] } = layout({ groupBy, showId: true, template: "event" }, [employee]);
  expect(page.columns.map(c => c.key)).toEqual(["number", "name", "department", "id", "session", "signature", "arrival"]);
  expect(page.columns.reduce((sum, c) => sum + c.width, 0)).toBe(100);
  expect(page.rows[0][4]).toBe("A");
});

test("keeps dollar signs and tokens literal while sanitizing worksheet tabs", () => {
  const { pages } = layout({ groupBy: "session", time: "$& {{place}}", place: "$'" },
    [{ ...employee, session: "A/B:$&" }, { ...employee, session: "A?B:$&" }]);
  expect(pages[0].meta).toContain("$& {{place}}");
  expect(pages[0].meta).toContain("$'");
  expect(pages[0].subheading).toContain("A/B:$&");
  expect(pages.map(p => p.sheetName)).toEqual(["1 A B $&", "2 A B $&"]);
});

test("refuses invalid sizes, oversized groups and long cells without producing partial sheets", () => {
  for (const blankRows of [0, 201, 1.1, ""]) expect(layout({ blankRows }).error).toBe("badRows");
  expect(layout({ spareRows: 21 }, [employee]).error).toBe("badSpare");
  expect(layout({}, []).error).toBe("empty");
  expect(layout({}, Array(2001).fill(employee)).error).toBe("large");
  const groups = Array.from({ length: MAX_PAGES + 1 }, (_, i) => ({ ...employee, session: String(i) }));
  expect(layout({ groupBy: "session" }, groups)).toMatchObject({ pages: [], error: "manyPages" });
  expect(layout({}, [employee, { ...employee, row: 3, name: "名".repeat(60) }]))
    .toMatchObject({ pages: [], error: "longCell", row: 3 });
});
