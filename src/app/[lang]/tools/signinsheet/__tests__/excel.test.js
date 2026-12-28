/** @jest-environment node */
import ExcelJS from "exceljs";
import PizZip from "pizzip";
import { createExcel } from "../excel";

const page = {
  title: "签到表 <ABC> & Staff", meta: "12/31   会场 A", subheading: "部门：行政部", footer: "1 / 2",
  columns: [
    { label: "#", width: 7 }, { label: "姓名", width: 40 }, { label: "ID", width: 13 }, { label: "签名", width: 40 },
  ],
  capacity: 20, rows: [["1", "=SUM(1,2)", "001", ""]], sheetName: "1 行政部",
};

async function read(pages) {
  const bytes = await createExcel(pages);
  expect(bytes).toBeInstanceOf(Uint8Array);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  return { sheets: workbook.worksheets, zip: new PizZip(bytes) };
}

test("prints each group on one portrait A4 sheet and bounds the print area to actual rows", async () => {
  const rows = Array.from({ length: 20 }, (_, i) => [String(i + 1), "李明", "00" + i, ""]);
  const { sheets, zip } = await read([
    { ...page, rows },
    { ...page, sheetName: "2 Tours & Sales", subheading: "", footer: "2 / 2" },
  ]);
  const [first, second] = sheets;
  expect(sheets.map(s => s.name)).toEqual(["1 行政部", "2 Tours & Sales"]);
  for (const sheet of sheets) {
    expect(sheet.pageSetup).toMatchObject({
      paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 1,
    });
    expect(sheet.pageSetup.margins.left).toBeCloseTo(35 / 72);
    expect(sheet.getCell("A1").font).toMatchObject({ size: 18, bold: true });
    expect(sheet.getCell("D1").master.value).toBe(page.title);
    expect(sheet.getCell("A2").value).toBe(page.meta);
    expect(sheet.columns.map(c => c.width)).toEqual([7, 40, 13, 40]);
  }
  expect(first.getCell("A3").value).toBe(page.subheading);
  expect(first.getCell("A4").fill.fgColor.argb).toBe("FFE5E7EB");
  expect(first.getCell("A25").value).toBe("1 / 2");
  expect(second.getCell("A3").value).toBe("#");
  expect(second.getCell("A5").value).toBe("2 / 2");
  const xml = zip.file("xl/workbook.xml").asText();
  expect(xml).toContain("!$A$1:$D$25");
  expect(xml).toContain("!$A$1:$D$5");
});

test.each([12, 16, 20])("preserves literal values, IDs, and blank signature boxes at %i rows per page", async capacity => {
  const id = "0012345678901234567890";
  const rows = [...page.rows, ["2", "A\u0001&B <😀> _x0041_", id, ""]];
  const { sheets: [sheet], zip } = await read([{ ...page, rows, capacity }]);
  expect(sheet.getRow(5).height).toBeCloseTo(640 / capacity);
  expect(sheet.getCell("B5").value).toBe("=SUM(1,2)");
  expect(sheet.getCell("C5").value).toBe("001");
  expect(sheet.getCell("D5").value).toBeNull();
  expect(sheet.getCell("D5").border.bottom.style).toBe("thin");
  expect(sheet.getCell("B6").value).toBe("A&B <😀> _x0041_");
  expect(sheet.getCell("C6").value).toBe(id);
  expect(sheet.getCell("C6").numFmt).toBe("@");
  expect(sheet.getCell("C6").font.size).toBeLessThan(10.5);
  expect(sheet.getCell("C6").alignment.wrapText).toBe(true);
  expect(zip.file("xl/worksheets/sheet1.xml").asText()).not.toMatch(/<f[ >]/);
});
