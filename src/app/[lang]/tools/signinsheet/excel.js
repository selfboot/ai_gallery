import ExcelJS from "exceljs";
import { fontSize, officeText } from "./word.js";

const edge = { style: "thin", color: { argb: "FF8793A3" } };
const margin = 35 / 72;

function setText(cell, text, size, bold, wrap = false) {
  // Use strings for IDs and formula-like input. Excel also interprets
  // _xHHHH_ as an escaped character unless the underscore is escaped.
  cell.value = officeText(text).replace(/_(?=x[0-9a-f]{4}_)/gi, "_x005F_") || null;
  cell.numFmt = "@";
  cell.font = { name: "Arial", size, bold, color: { argb: "FF1F2937" } };
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: wrap, shrinkToFit: !wrap };
}

function addPage(book, { sheetName, title, meta, subheading, footer, columns, rows, capacity }) {
  const sheet = book.addWorksheet(sheetName, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9, orientation: "portrait", horizontalCentered: true,
      fitToPage: true, fitToWidth: 1, fitToHeight: 1,
      margins: { left: margin, right: margin, top: margin, bottom: margin, header: 0, footer: 0 },
    },
  });
  // With the default Calibri 11 workbook font, 100 column-width units
  // correspond to approximately 700 screen pixels, or 525 printed points.
  sheet.columns = columns.map(c => ({ width: c.width }));

  function line(text, height, size, bold) {
    const row = sheet.addRow([]);
    row.height = height;
    sheet.mergeCells(row.number, 1, row.number, columns.length);
    setText(row.getCell(1), text, fontSize(text, size), bold);
  }

  function tableRow(values, header) {
    const row = sheet.addRow([]);
    row.height = header ? 26 : 640 / capacity;
    values.forEach((text, i) => {
      const cell = row.getCell(i + 1);
      setText(cell, text, fontSize(text, 10.5, columns[i].width * 5.25, 2), header, true);
      cell.border = { left: edge, top: edge, right: edge, bottom: edge };
      if (header) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
    });
  }

  line(title, 28, 18, true);
  line(meta, 19, 10.5, false);
  if (subheading) line(subheading, 19, 11, true);
  tableRow(columns.map(c => c.label), true);
  rows.forEach(values => tableRow(values, false));
  line(footer, 20, 9.5, false);
  sheet.pageSetup.printArea = `A$1:${sheet.getColumn(columns.length).letter}$${sheet.rowCount}`;
}

export async function createExcel(pages) {
  const book = new ExcelJS.Workbook();
  pages.forEach(page => addPage(book, page));
  return new Uint8Array(await book.xlsx.writeBuffer());
}
