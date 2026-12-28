import PizZip from "pizzip";
import * as XLSX from "xlsx";
import { inspectRange, writeDropdown } from "../workbook";

const book = "xl/workbook.xml";
const sheet = "xl/worksheets/sheet1.xml";
const request = {
  sheetName: "Orders & sales", column: "B", start: 2, end: 101,
  listName: "Options", options: ["Open", "Done"], strict: true,
};
const text = (zip, file) => zip.file(file).asText();
const replace = (zip, file, from, to) => zip.file(file, text(zip, file).replace(from, to));
const read = (zip, file = sheet) => new DOMParser().parseFromString(text(zip, file), "application/xml");
const rules = zip => [...read(zip).getElementsByTagNameNS("*", "dataValidation")];

function source(edit) {
  const wb = XLSX.utils.book_new();
  const main = XLSX.utils.aoa_to_sheet([
    ["ID", "Status", "Units", "Total"],
    [{ t: "n", v: 7, z: "0000" }, "Not on list", 2, { t: "n", f: "C2*2", v: 4 }],
  ]);
  main["!merges"] = [XLSX.utils.decode_range("D5:F5")];
  XLSX.utils.book_append_sheet(wb, main, request.sheetName);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["keep"]]), "OPTIONS");
  const zip = new PizZip(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
  edit?.(zip);
  return zip.generate({ type: "uint8array" });
}

test("adds a named list with literal text, leaving existing cells and unrelated package parts intact", () => {
  const bytes = source(zip => replace(zip, book, "</workbook>",
    '<definedNames><definedName name="gallerydropdown" localSheetId="0">OPTIONS!$A$1</definedName></definedNames><calcPr/></workbook>'));
  const options = ["001", "=SUM(1,2)", "A, B", "甲 & <乙>", "_x0041_", "😀", "X".repeat(300)];
  expect(inspectRange(bytes, request)).toEqual({ conflict: false });
  const result = writeDropdown(bytes.buffer, { ...request, options });
  const zip = new PizZip(result);
  const original = new PizZip(bytes);
  for (const file of ["xl/worksheets/sheet2.xml", "xl/styles.xml", "xl/theme/theme1.xml"]) {
    expect(text(zip, file)).toEqual(text(original, file));
  }
  expect(read(zip).querySelector("sheetData").isEqualNode(read(original).querySelector("sheetData"))).toBe(true);
  expect(read(zip).querySelector("dataValidations").nextElementSibling.localName).toBe("ignoredErrors");
  expect(read(zip, book).querySelector("definedNames").nextElementSibling.localName).toBe("calcPr");
  const [rule] = rules(zip);
  expect(rule.getAttribute("sqref")).toBe("B2:B101");
  expect(rule.getAttribute("type")).toBe("list");
  expect(rule.getAttribute("showErrorMessage")).toBe("1");
  expect(rule.getAttribute("allowBlank")).toBe("1");
  expect(rule.textContent).toBe("GalleryDropdown2");

  const parsed = XLSX.read(result, { type: "array" });
  expect(parsed.SheetNames).toEqual([request.sheetName, "OPTIONS", "Options 2"]);
  expect(parsed.Workbook.Names[1]).toMatchObject({ Name: "GalleryDropdown2", Ref: "'Options 2'!$A$2:$A$8" });
  const target = parsed.Sheets[request.sheetName];
  expect(target.A2.w).toBe("0007");
  expect(target.B2.v).toBe("Not on list");
  expect(target.D2.f).toBe("C2*2");
  expect(target["!merges"]).toEqual([XLSX.utils.decode_range("D5:F5")]);
  const list = parsed.Sheets["Options 2"];
  expect(XLSX.utils.sheet_to_json(list, { header: 1 })).toEqual(["Options", ...options].map(v => [v]));
  expect(list.A3.f).toBeUndefined();
  expect(inspectRange(bytes, request)).toEqual({ conflict: false });
  expect(inspectRange(result, request)).toEqual({ conflict: true });
});

test("resolves an absolute worksheet relationship and supports empty protection metadata and a single last cell", () => {
  const bytes = source(zip => {
    replace(zip, "xl/_rels/workbook.xml.rels", 'Target="worksheets/sheet1.xml"', 'Target="/xl/worksheets/sheet1.xml"');
    replace(zip, book, "<sheets>", "<workbookProtection/><sheets>");
    replace(zip, "[Content_Types].xml", /<Override PartName="\/xl\/workbook.xml"[^>]+\/>/, "");
    replace(zip, "[Content_Types].xml", 'Extension="xml" ContentType="application/xml"',
      'Extension="xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"');
  });
  const result = writeDropdown(bytes, {
    ...request, column: "XFD", start: 1048576, end: 1048576, strict: false, listName: "选项",
  });
  const [rule] = rules(new PizZip(result));
  expect(rule.getAttribute("sqref")).toBe("XFD1048576");
  expect(rule.getAttribute("showErrorMessage")).toBe("0");
  expect(XLSX.read(result, { type: "array" }).Sheets["选项"].A2.v).toBe("Open");
});

function withRule(sqref, formula) {
  const rule = '<dataValidation type="list" sqref="' + sqref + '"><formula1>' + formula + "</formula1></dataValidation>";
  return source(zip => replace(zip, sheet, "<ignoredErrors", '<dataValidations count="1">' + rule + "</dataValidations><ignoredErrors"));
}

test("requires consent and subtracts only the target from a rule containing several areas", () => {
  const bytes = withRule("A1:C9 Z9", '"Keep,Me"');
  const target = { ...request, start: 3, end: 7 };
  expect(inspectRange(bytes, { ...target, column: "AA" }).conflict).toBe(false);
  expect(inspectRange(bytes, target).conflict).toBe(true);
  expect(() => writeDropdown(bytes, target)).toThrow("conflict");
  const zip = new PizZip(writeDropdown(bytes, { ...target, replace: true }));
  expect(read(zip).querySelector("dataValidations").getAttribute("count")).toBe("2");
  expect(rules(zip).map(r => [r.getAttribute("sqref"), r.textContent])).toEqual([
    ["A1:C2 A3:A7 C3:C7 A8:C9 Z9", '"Keep,Me"'], ["B3:B7", "GalleryDropdown"],
  ]);
});

test("keeps trailing cells with absolute references but refuses to shift the anchor of a relative formula", () => {
  const partial = { ...request, replace: true };
  const result = writeDropdown(withRule("B2:B120", "$C$1:$C$2"), partial);
  expect(rules(new PizZip(result))[0].getAttribute("sqref")).toBe("B102:B120");
  const bytes = withRule("B2:B120", "C2:C3");
  expect(() => writeDropdown(bytes, partial)).toThrow("unsupported");
  expect(rules(new PizZip(writeDropdown(bytes, { ...partial, end: 120 })))).toHaveLength(1);
});

test("leaves extension validation outside the range and refuses to overwrite an intersecting extension", () => {
  const bytes = source(zip => replace(zip, sheet, "</worksheet>",
    '<extLst><ext uri="test"><x14:dataValidations xmlns:x14="urn:extension"><x14:dataValidation>' +
    '<xm:sqref xmlns:xm="urn:ref">C2:C10</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst></worksheet>'));
  expect(rules(new PizZip(writeDropdown(bytes, request)))).toHaveLength(2);
  expect(() => writeDropdown(bytes, { ...request, column: "C", replace: true })).toThrow("unsupported");
});

test.each([
  ["protected", () => source(zip => replace(zip, book, "<sheets>", '<workbookProtection lockStructure="1"/><sheets>'))],
  ["protected", () => source(zip => replace(zip, sheet, "</sheetData>", '</sheetData><sheetProtection sheet="1"/>'))],
  ["unsupported", () => source(zip => zip.file("xl/vbaProject.bin", "macro"))],
  ["unsupported", () => source(zip => zip.file("_xmlsignatures/sig1.xml", "<Signature/>"))],
  ["badFile", () => new Uint8Array([1, 2, 3])],
  ["badFile", () => source(zip => zip.file(sheet, "<worksheet>"))],
])("refuses an unsafe or malformed file (%s)", (error, makeBytes) => {
  const bytes = makeBytes();
  expect(() => inspectRange(bytes, request)).toThrow(error);
  expect(() => writeDropdown(bytes, request)).toThrow(error);
});

test("checks merged cells on the requested sheet only and rejects invalid bounds", () => {
  const bytes = source();
  const merged = { ...request, column: "E" };
  expect(() => inspectRange(bytes, merged)).toThrow("merged");
  expect(inspectRange(bytes, { ...merged, sheetName: "OPTIONS" }).conflict).toBe(false);
  expect(() => writeDropdown(bytes, { ...request, start: 0 })).toThrow("unsupported");
  expect(() => writeDropdown(bytes, { ...request, column: "XFE" })).toThrow("unsupported");
});
