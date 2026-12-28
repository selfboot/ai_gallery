import { Workbook } from "exceljs";

export async function createTemplate(sheetName, headers, column) {
  const book = new Workbook();
  const sheet = book.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = headers.map(header => ({ header, width: 24 }));
  sheet.getColumn(column).width = 30;
  const row = sheet.getRow(1);
  row.height = 26;
  row.eachCell(cell => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
    cell.alignment = { vertical: "middle", indent: 1 };
  });
  return new Uint8Array(await book.xlsx.writeBuffer());
}
