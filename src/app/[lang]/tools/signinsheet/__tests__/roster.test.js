import PizZip from "pizzip";
import * as XLSX from "xlsx";
import { guessHeader, guessMapping, headerIndex, inspectRoster, parsePaste } from "../roster";
import { readWorkbook } from "../readWorkbook";

test("keeps Excel tab columns, embedded commas, empty cells, spaces in names and leading zeros", () => {
  const rows = parsePaste("场次\t工号\t部门\t姓名\r\n上午\t001\t\tLee, Ada\r\n下午\t002\t销售\t张 三\r\n");
  expect(rows).toEqual([
    ["场次", "工号", "部门", "姓名"], ["上午", "001", "", "Lee, Ada"], ["下午", "002", "销售", "张 三"],
  ]);
  expect(guessHeader(rows)).toBe(true);
  expect(guessMapping(rows, true)).toEqual({ name: 3, department: 2, id: 1, session: 0 });
});

test("parses Chinese and Western CSV separators with escaped quotes and quoted line breaks", () => {
  const rows = parsePaste('Full name，Dept.,Employee ID,Time slot\n"Lee, ""Jo"""，"Sales，North",003,"Room 1\nMorning"');
  expect(rows[1]).toEqual(['Lee, "Jo"', "Sales，North", "003", "Room 1\nMorning"]);
  expect(parsePaste('Ada,"Sales\tNorth",002')).toEqual([["Ada", "Sales\tNorth", "002"]]);
  expect(guessHeader(rows)).toBe(true);
  expect(guessMapping(rows, true)).toEqual({ name: 0, department: 1, id: 2, session: 3 });
});

test("infers one name per line and assigns only available positions without a header", () => {
  const rows = parsePaste("  Mary Ann  \n张三\n李然");
  expect(rows).toEqual([["Mary Ann"], ["张三"], ["李然"]]);
  expect(guessHeader(rows)).toBe(false);
  expect(guessHeader([["姓名"]])).toBe(true);
  expect(guessMapping(rows, false)).toEqual({ name: 0, department: -1, id: -1, session: -1 });
  expect(guessMapping(parsePaste("Ada\nBo,QA,01,AM"), false)).toEqual({ name: 0, department: 1, id: 2, session: 3 });
  expect(guessMapping([["Name", "Phone"]], true)).toEqual({ name: 0, department: -1, id: -1, session: -1 });
  expect(parsePaste(" \n\t")).toEqual([]);
  expect(guessHeader([])).toBe(false);
});

test("retains namesakes and different sessions, flagging only subsequent exact ID matches as duplicates", () => {
  const rows = parsePaste("姓名,部门,工号,场次\n张晨,研发,001,上午\n张晨,市场,002,上午\n张晨,研发,001,下午\n张晨,研发,001,上午");
  const result = inspectRoster(rows, true, guessMapping(rows, true));
  expect(result).toEqual({
    people: [
      { name: "张晨", department: "研发", id: "001", session: "上午", row: 2, duplicate: false },
      { name: "张晨", department: "市场", id: "002", session: "上午", row: 3, duplicate: false },
      { name: "张晨", department: "研发", id: "001", session: "下午", row: 4, duplicate: false },
      { name: "张晨", department: "研发", id: "001", session: "上午", row: 5, duplicate: true },
    ],
    repeated: [5], missing: [], conflicts: [], ambiguous: [],
  });
});

test("reports both sides of ID conflicts, namesakes without IDs and missing names with source row numbers", () => {
  const rows = parsePaste("Ada,QA,01,AM\n\n,Sales,02,AM\nAda,HR,01,AM\nBo,QA,01,AM\n小雨,,,AM\n小雨,QA,,AM\n小雨,,,PM\nBo,QA,01,PM");
  const result = inspectRoster(rows, false, guessMapping(rows, false));
  expect(result.missing).toEqual([3]);
  expect(result.conflicts).toEqual([1, 4, 5]);
  expect(result.ambiguous).toEqual([6, 7]);
  expect(result.repeated).toEqual([]);
  expect(result.people).toHaveLength(7);
  expect(result.people.every(person => !person.duplicate)).toBe(true);
});

function workbook(...sheets) {
  const book = XLSX.utils.book_new();
  for (const [name, rows, visibility = 0] of sheets) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
    XLSX.utils.book_set_sheet_visibility(book, name, visibility);
  }
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }));
}

test("uses the first nonblank header for paste and Excel without renumbering attendees or missing rows", () => {
  const pasted = parsePaste("\n  ,  \n工号,姓名,部门,场次\n001,张三,市场,上午\n002,,研发,下午");
  const [{ rows: imported }] = readWorkbook(workbook(["报名", pasted]));
  for (const rows of [pasted, imported]) {
    expect(headerIndex(rows)).toBe(2);
    expect(guessHeader(rows)).toBe(true);
    const mapping = guessMapping(rows, true);
    expect(mapping).toEqual({ id: 0, name: 1, department: 2, session: 3 });
    const { people, missing } = inspectRoster(rows, true, mapping);
    expect(people).toEqual([{ row: 4, name: "张三", id: "001", department: "市场", session: "上午", duplicate: false }]);
    expect(missing).toEqual([5]);
  }
  const rows = parsePaste("\nMary Ann\n王五");
  expect(guessHeader(rows)).toBe(false);
  expect(inspectRoster(rows, false, guessMapping(rows, false)).people.map(p => p.row)).toEqual([2, 3]);
  expect(headerIndex([])).toBe(-1);
  expect(headerIndex([[], [" "], ["", ""]])).toBe(-1);
});

test("reports uncached formulas and Excel errors per sheet and column, preserving rows and columns of issues", () => {
  const sheets = readWorkbook(workbook(
    ["名单", [["姓名"], ["张三"], [{ t: "s", f: '"王"&"五"' }], ["李四"], [null, null, { t: "e", v: 7, f: "1/0" }]]],
    ["其他列", [["姓名", "备注"], ["林青", { t: "e", v: 42 }]]],
    ["有效", [["姓名", "工号"], [{ t: "s", f: '"张"&"三"', v: "张三" }, { t: "n", f: "1-1", v: 0, z: "000" }]]],
  ));
  expect(sheets).toEqual([
    { name: "名单", rows: [["姓名"], ["张三"], [""], ["李四"], ["", "", ""]],
      issues: [{ row: 3, column: 0 }, { row: 5, column: 2 }] },
    { name: "其他列", rows: [["姓名", "备注"], ["林青", ""]], issues: [{ row: 2, column: 1 }] },
    { name: "有效", rows: [["姓名", "工号"], ["张三", "000"]] },
  ]);
});

test("imports visible sheets in order with display formatting and preserves source positions", () => {
  const bytes = workbook(
    ["内部", [["hidden"]], 1],
    ["培训", [["工号", "姓名"], [{ t: "n", v: 1, z: "000" }, "张晨"], [], [null, "林青"]]],
    ["归档", [["very hidden"]], 2],
    ["Workshop", [["Name"], ["Mary Ann"]]],
  );
  const sheets = readWorkbook(bytes);
  expect(sheets).toEqual([
    { name: "培训", rows: [["工号", "姓名"], ["001", "张晨"], [], ["", "林青"]] },
    { name: "Workshop", rows: [["Name"], ["Mary Ann"]] },
  ]);
  const rows = sheets[0].rows;
  const { people } = inspectRoster(rows, guessHeader(rows), guessMapping(rows, true));
  expect(people.map(({ row, id }) => [row, id])).toEqual([[2, "001"], [4, ""]]);
});

test("ignores inflated used ranges but enforces row and column limits on actual values", () => {
  const zip = new PizZip(workbook(["名单", [["姓名"], ["林青"]]]));
  const path = "xl/worksheets/sheet1.xml";
  const xml = zip.file(path).asText().replace('ref="A1:A2"', 'ref="A1:XFD1048576"');
  const at = (column, row) => {
    const content = xml.replace('<row r="2"', `<row r="${row}"`).replace('r="A2"', `r="${column}${row}"`);
    return zip.file(path, content).generate({ type: "uint8array" });
  };
  expect(readWorkbook(at("A", 2))[0].rows).toHaveLength(2);
  expect(readWorkbook(at("AX", 2001))[0].rows[2000][49]).toBe("林青");
  expect(() => readWorkbook(at("AY", 2))).toThrow("large");
  expect(() => readWorkbook(at("A", 2002))).toThrow("large");
});

test("rejects oversized input, unreadable packages and workbooks without a visible worksheet", () => {
  expect(() => readWorkbook(new Uint8Array(5 * 1024 * 1024 + 1))).toThrow("large");
  expect(() => readWorkbook(new Uint8Array([1, 2, 3]))).toThrow("badFile");
  expect(() => readWorkbook(workbook(["hidden", [["A"]], 1]))).toThrow("badFile");
});
