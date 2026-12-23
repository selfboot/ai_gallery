import * as XLSX from "xlsx";
import { buildPlan, configureSheet, defaults, exportWorkbook, outputRow, parseFile, verifyOutput } from "../logic";

const labels = {
  sheet: "Sheet", file: "File", row: "Row", header: "Header", input: "Input",
  blanks: "Blank", excluded: "Excluded", written: "Written", range: "Range", merged: "Merged", report: "Row check",
};
const csv = (text, id = 1) => parseFile(id + ".csv", new TextEncoder().encode(text), id)[0];

function workbook(sheets, type = "xlsx") {
  const book = XLSX.utils.book_new();
  sheets.forEach(({ name, rows }) => XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name));
  book.Workbook = { Sheets: sheets.map(({ hidden }) => ({ Hidden: hidden ? 1 : 0 })) };
  return XLSX.write(book, { bookType: type, type: "array" });
}

function read(bytes, name = "Merged") {
  const book = XLSX.read(bytes, { type: "array" });
  return XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, defval: null });
}

test("aligns out-of-order columns, case variants, missing fields and mapped aliases across XLSX, XLS and CSV", () => {
  const a = parseFile("A.xlsx", workbook([
    { name: "Main", rows: [["Monthly report"], [], ["ID", "Name", "Amount"], ["001", "Mo", 10], [], ["002", "Li", 0]] },
    { name: "Private", rows: [["ID"], ["not selected"]], hidden: true },
    { name: "Empty", rows: [] },
  ]), 1);
  const [b] = parseFile("B.xls", workbook([
    { name: "Sales", rows: [["paid", "Name", " id "], [20, "Hu", "003"]] },
  ], "xls"), 2);
  const c = csv("Name,ID,City\n\"Park, J\",004,杭州", 3);
  expect(a.map(sheet => sheet.selected)).toEqual([true, false, false]);
  expect(a[0].header).toBe(1);
  expect(a[0].suggestedHeader.number).toBe(3);
  a[0] = configureSheet(a[0], a[0].suggestedHeader.number);
  expect(buildPlan([...a, b, c]).headers).toEqual(["ID", "Name", "Amount", "paid", "City"]);
  const plan = buildPlan([...a, { ...b, mapping: { 0: "Amount" } }, c]);
  const result = exportWorkbook(plan, labels);
  expect(read(result.bytes)).toEqual([
    ["ID", "Name", "Amount", "City", "File", "Sheet", "Row"],
    ["001", "Mo", 10, null, "A.xlsx", "Main", 4],
    ["002", "Li", 0, null, "A.xlsx", "Main", 6],
    ["003", "Hu", 20, null, "B.xls", "Sales", 2],
    ["004", "Park, J", null, "杭州", "3.csv", "CSV", 2],
  ]);
  expect(read(result.bytes, "Row check").slice(1)).toEqual([
    ["A.xlsx", "Main", 3, 3, 1, 0, 2, "2–3"],
    ["B.xls", "Sales", 1, 1, 0, 0, 1, "4–4"],
    ["3.csv", "CSV", 1, 1, 0, 0, 1, "5–5"],
  ]);
});

test("blank and duplicate headers get independent destinations, and mapping collisions block export", () => {
  const sheet = csv("Name, name ,,City\nAda,Lin,001,Paris");
  const plan = buildPlan([sheet]);
  expect(plan.headers).toHaveLength(4);
  expect(sheet.columns.map(c => c.ambiguous)).toEqual([false, true, true, false]);
  expect(read(exportWorkbook(plan, labels).bytes)[1].slice(0, 4)).toEqual(["Ada", "Lin", "001", "Paris"]);
  const conflict = buildPlan([{ ...sheet, mapping: { 1: "NAME" } }]);
  expect(conflict.blocked).toBe(true);
  expect(conflict.parts[0].conflicts.has("name")).toBe(true);
  expect(() => exportWorkbook(conflict, labels)).toThrow("blocked");
});

test("explicit exclusions account for internal blanks, repeated headers and totals without deduplicating rows", () => {
  const sheet = csv("姓名,数量\n王,2\n王,2\n,\n姓名,数量\n合计,4\n小计,2\n合计项目,5\n\n");
  const unfiltered = buildPlan([sheet]);
  expect(unfiltered.count).toBe(6);
  const plan = buildPlan([sheet], { ...defaults, skipHeaders: true, skipTotals: true, trace: false });
  const result = exportWorkbook(plan, labels);
  expect(result.checks[0]).toMatchObject({ input: 7, blanks: 1, excluded: 3, written: 3 });
  expect(read(result.bytes)).toEqual([["姓名", "数量"], ["王", "2"], ["王", "2"], ["合计项目", "5"]]);
});

test("changing the header clears stale mappings and supports headerless sheets and empty sources", () => {
  const sheet = csv("A,B\n\nC,D\nE,F");
  const edited = configureSheet({ ...sheet, mapping: { 0: "D" } }, "3");
  expect(edited.mapping).toEqual({});
  expect(edited.records).toHaveLength(1);
  expect(buildPlan([configureSheet(sheet, 2)])).toMatchObject({ blocked: true });
  expect(buildPlan([configureSheet(sheet, 4)]).blocked).toBe(true);
  expect(buildPlan([configureSheet(sheet, 0)])).toMatchObject({ count: 3, headers: ["A", "B"] });
  expect(buildPlan([{ ...sheet, selected: false }]).blocked).toBe(true);
});

test("preserves formatted identifiers, dates, numbers and boolean false without exporting active formulas", () => {
  const bytes = workbook([{ name: "Test", rows: [
    ["Code", "Day", "Checked", "Sum", "Missing", "Rate"],
    [{ t: "n", v: 7, z: "00000" }, { t: "n", v: 45292, z: "yyyy-mm-dd" }, false,
      { t: "n", v: 4, f: "2+2" }, { t: "n", f: "D2+2" }, { t: "n", z: "0%", v: 0.5 }],
  ] }]);
  const sheets = parseFile("demo.xlsx", bytes, 1);
  expect(sheets[0].uncached).toBe(1);
  const result = exportWorkbook(buildPlan(sheets, { ...defaults, trace: false }), labels);
  expect(read(result.bytes)[1]).toEqual(["00007", "2024-01-01", false, 4, "=D2+2", 0.5]);
  const sheet = XLSX.read(result.bytes, { type: "array" }).Sheets.Merged;
  expect(sheet.F2.w).toBe("50%");
  expect(sheet.E2.f).toBeUndefined();
  expect(sheet.D2.f).toBeUndefined();
});

test("quoted CSV newlines, BOM, leading zeroes, literal formulas and source header collisions survive export", () => {
  const sheet = csv('\uFEFFFile,Row,Text\n0001,02,"a\nb"\n=9+9,04,中文');
  const result = exportWorkbook(buildPlan([sheet]), labels);
  const rows = read(result.bytes);
  expect(rows[0]).toEqual(["File", "Row", "Text", "File (2)", "Sheet", "Row (2)"]);
  expect(rows[1].slice(0, 3)).toEqual(["0001", "02", "a\nb"]);
  expect(rows[2][0]).toBe("=9+9");
  expect(XLSX.read(result.bytes, { type: "array" }).Sheets.Merged.A3.f).toBeUndefined();
});

test("checks actual serialized rows and rejects missing, extra or misattributed records", () => {
  const plan = buildPlan([csv("a,b\nA,1\nB,2")]);
  const part = plan.parts[0];
  const rows = part.records.map(row => outputRow(plan, part, row));
  const audit = read(exportWorkbook(plan, labels).bytes, "Row check");
  for (const changed of [rows.slice(0, 1), [...rows, rows[0]], rows.slice().reverse()]) {
    const corrupt = workbook([{ name: "Merged", rows: [["a", "b", "File", "Sheet", "Row"], ...changed] },
      { name: "Row check", rows: audit }]);
    expect(() => verifyOutput(corrupt, plan)).toThrow("mismatch");
  }
  const noTrace = buildPlan([part.sheet], { ...defaults, trace: false });
  const sheet = { name: "Merged", rows: [["a", "b"], ["B", "2"], ["A", "1"]] };
  expect(() => verifyOutput(workbook([sheet, { name: "Row check", rows: audit }]), noTrace)).toThrow("mismatch");
  sheet.rows = read(exportWorkbook(noTrace, labels).bytes);
  audit[1][6] = 99;
  expect(() => verifyOutput(workbook([sheet, { name: "Row check", rows: audit }]), noTrace)).toThrow("mismatch");
});

test("rejects empty, unsupported and mislabelled files and blocks excessive output dimensions", () => {
  expect(() => csv(" ,\n,")).toThrow("empty");
  expect(() => parseFile("bad.xlsx", new TextEncoder().encode("not a workbook"), 1)).toThrow("invalid");
  expect(() => parseFile("bad.txt", new Uint8Array(), 1)).toThrow("format");
  const source = csv("a,b\n1,2");
  expect(buildPlan([{ ...source, records: Array(100001).fill(source.records[0]) }]).tooLarge).toBe(true);
});

test("a single named column in a partial header does not turn the first record into column names", () => {
  const [xlsx] = parseFile("data.xlsx", workbook([{ name: "Data", rows: [["ID"], [], ["001", "Ana"], ["002", "Bo"]] }]), 1);
  for (const sheet of [xlsx, csv("ID,\n001,Ana\n002,Bo"), csv(",Name\n001,Ana\n002,Bo")]) {
    expect(sheet.header).toBe(1);
    const result = exportWorkbook(buildPlan([sheet]), labels);
    expect(result.checks[0].written).toBe(2);
    expect(read(result.bytes)[1].slice(0, 2)).toEqual(["001", "Ana"]);
  }
});

test("sparse semicolon CSV retains row positions, multiline cells and literal Excel escape sequences", () => {
  const sheet = csv('ID;Name\r\n\r\n001;"Anne\r\nHill"\r\n\r\n002;_x0041_');
  const result = exportWorkbook(buildPlan([sheet]), labels);
  expect(result.checks[0]).toMatchObject({ input: 4, blanks: 2, written: 2 });
  expect(read(result.bytes).slice(1)).toEqual([
    ["001", "Anne\nHill", "1.csv", "CSV", 3],
    ["002", "_x0041_", "1.csv", "CSV", 5],
  ]);
  const explicit = csv("sep=;\r\nID;City\r\n003;Portland, OR");
  expect(explicit.header).toBe(2);
  expect(explicit.records[0].values).toEqual(["003", "Portland, OR"]);
});

test("reads Excel UTF-16 CSV with a BOM in either byte order", () => {
  const bytes = Buffer.from("\uFEFF编号\t姓名\r\n001\t陈", "utf16le");
  for (const data of [bytes, Buffer.from(bytes).swap16()]) {
    const [sheet] = parseFile("中文.csv", data, 1);
    expect(sheet.columns.map(c => c.label)).toEqual(["编号", "姓名"]);
    expect(sheet.records[0].values).toEqual(["001", "陈"]);
  }
});

test("verification catches unexpected values in absent columns and incorrect report ranges without trace columns", () => {
  const plan = buildPlan([csv("a\none"), csv("b\ntwo", 2)], { ...defaults, trace: false });
  const { bytes } = exportWorkbook(plan, labels);
  const rows = read(bytes);
  const audit = read(bytes, "Row check");
  const verify = () => verifyOutput(workbook([{ name: "Merged", rows }, { name: "Row check", rows: audit }]), plan);
  expect(verify()).toHaveLength(2);
  rows[1][1] = "unexpected";
  expect(verify).toThrow("mismatch");
  rows[1][1] = null;
  audit[1][7] = "2–3";
  expect(verify).toThrow("mismatch");
});
