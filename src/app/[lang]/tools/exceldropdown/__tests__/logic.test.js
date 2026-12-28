import * as XLSX from "xlsx";
import { issueReport, readWorkbook } from "../files";
import { LAST_ROW, MAX_OPTIONS, parseOptions, reviewColumn, validColumn, validRows, validText } from "../logic";

function workbook(...sheets) {
  const book = XLSX.utils.book_new();
  for (const [name, rows, hidden = 0] of sheets) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
    XLSX.utils.book_set_sheet_visibility(book, name, hidden);
  }
  return XLSX.write(book, { type: "array", bookType: "xlsx" });
}

test("parses pasted rows and tabs, preserving first spelling and literal commas unless enabled", () => {
  const text = " Open \t已完成\r\n\nopen\t 已完成 \nNorth, South，East";
  expect(parseOptions(text, false)).toEqual({
    options: ["Open", "已完成", "North, South，East"], duplicates: 2, error: "",
  });
  expect(parseOptions(text, true)).toEqual({
    options: ["Open", "已完成", "North", "South", "East"], duplicates: 2, error: "",
  });
  expect(parseOptions(" ,，\t\r\n", true).error).toBe("empty");
});

test("limits unique choices and rejects invalid cell text", () => {
  const choices = Array.from({ length: MAX_OPTIONS }, (_, i) => String(i)).join("\n");
  expect(parseOptions(choices + "\n0").error).toBe("");
  expect(parseOptions(choices + "\nMore").error).toBe("tooMany");
  expect(validText("x".repeat(32767))).toBe(true);
  expect(validText("已确认 ✅ 😀")).toBe(true);
  for (const value of ["x".repeat(32768), "A\u0000B", "\ud800", "\uffff"]) {
    expect(parseOptions(value).error).toBe("badOption");
  }
});

test("enforces Excel column and inclusive row limits and reserves template row one", () => {
  for (const col of ["A", "Z", "AA", "ZZ", "AAA", "XFD"]) expect(validColumn(col)).toBe(true);
  for (const col of ["", "A2", "$A", "XFE", "AAAA"]) expect(validColumn(col)).toBe(false);
  expect(validRows(1, 1048576)).toBe(true);
  expect(validRows(1, 2, true)).toBe(false);
  expect(validRows(2, 2, true)).toBe(true);
  for (const [start, end] of [[0, 1], [3, 2], [1.5, 3], [2, 3.5], [1, 1048577]]) {
    expect(validRows(start, end)).toBe(false);
  }
});

test("reviews only populated rows in range and proposes trimmed, distinct new choices without changing issues", () => {
  const cells = [
    { row: 1, value: "Status" }, { row: 2, value: "open" }, { row: 3, value: "" },
    { row: 4, value: " OPEN " }, { row: 50000, value: " On hold " },
    { row: 68000, value: "on HOLD" }, { row: 85000, value: "   " },
    { row: LAST_ROW, value: "完成" },
  ];
  const result = reviewColumn(cells, 2, LAST_ROW, ["Open"]);
  expect(result.checked).toBe(6);
  expect(result.issues.map(cell => cell.value)).toEqual([" OPEN ", " On hold ", "on HOLD", "   ", "完成"]);
  expect(result.additions).toEqual(["On hold", "完成"]);
  expect(reviewColumn(cells, 2, 3, ["OPEN"]).issues).toEqual([]);
  expect(reviewColumn(undefined, 1, LAST_ROW, [])).toEqual({ checked: 0, unknown: 0, issues: [], additions: [] });
});

test("skips hidden sheets and detects a sparse header below a title in Excel column order", () => {
  const header = [];
  header[1] = "订单号";
  header[26] = "状态";
  const sheets = readWorkbook(workbook(
    ["内部", [["secret"]], 1],
    ["订单", [[], ["月报"], [], header, [], [null, "001", "备注"]]],
    ["归档", [["archive"]], 2],
    ["空白", []],
  ));
  expect(sheets.map(sheet => sheet.name)).toEqual(["订单", "空白"]);
  expect(sheets[0]).toMatchObject({
    header: 4, lastRow: 6, labels: [
      { column: "A", title: "" }, { column: "B", title: "订单号" },
      { column: "C", title: "" }, { column: "AA", title: "状态" },
    ],
  });
  expect(sheets[1]).toMatchObject({ header: 1, lastRow: 0, labels: [] });
  expect(() => readWorkbook(workbook(["隐藏", [["secret"]], 1]))).toThrow("unsupported");
});

test("reviews displayed results, flags uncached formulas and errors, and exports literal issue text", () => {
  const [sheet] = readWorkbook(workbook(["订单", [
    ["状态"], [{ t: "n", v: 7, f: "3+4", z: "0000" }], [{ t: "n", f: "1+1" }],
    [{ t: "e", v: 7, f: "1/0" }], ["=SUM(1,2)"],
  ]]));
  const review = reviewColumn(sheet.columns.get("A"), 2, 5, ["0007"]);
  expect(review).toMatchObject({ checked: 2, unknown: 2, additions: ["=SUM(1,2)"] });
  const header = ["工作表", "单元格", "当前值", "原因"];
  const bytes = issueReport(sheet.name, "A", review.issues, { title: "检查", header, unknown: "待核实", invalid: "不在选项中" });
  const report = XLSX.read(bytes, { type: "array" }).Sheets["检查"];
  expect(XLSX.utils.sheet_to_json(report, { header: 1, defval: "" })).toEqual([
    header, ["订单", "A3", "", "待核实"], ["订单", "A4", "#DIV/0!", "待核实"],
    ["订单", "A5", "=SUM(1,2)", "不在选项中"],
  ]);
  expect(report.C4.f).toBeUndefined();
});
