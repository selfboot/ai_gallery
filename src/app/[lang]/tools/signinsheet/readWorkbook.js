import PizZip from "pizzip";
import * as XLSX from "xlsx";

const MB = 1024 * 1024;
const MAX_ROWS = 2001; // 2,000 attendees plus an optional header
const MAX_COLUMNS = 50;

function readSheet(sheet, name) {
  // Formatting alone can extend !ref to the last Excel row. Only visit cells
  // with displayed values, keeping source row numbers for the issue list.
  const rows = [];
  const issues = [];
  for (const address of Object.keys(sheet)) {
    if (address.startsWith("!")) continue;
    const cell = sheet[address];
    // SheetJS can represent an uncached formula as a stub with value 0.
    // Keep its position so only mappings that use this column are blocked.
    const issue = cell.t === "e" || (cell.f && (cell.t === "z" || cell.v == null));
    const text = issue || cell.t === "z" ? "" : String(cell.w ?? cell.v ?? "");
    if (!issue && !text.trim()) continue;
    const { r, c } = XLSX.utils.decode_cell(address);
    if (r < 0 || c < 0) throw new Error("badFile");
    if (r >= MAX_ROWS || c >= MAX_COLUMNS) throw new Error("large");
    if (issue) issues.push({ row: r + 1, column: c });
    while (rows.length <= r) rows.push([]);
    const row = rows[r];
    while (row.length < c) row.push("");
    row[c] = text;
  }
  return issues.length ? { name, rows, issues } : { name, rows };
}

export function readWorkbook(bytes) {
  if (bytes.byteLength > 5 * MB) throw new Error("large");
  try {
    const zip = new PizZip(bytes);
    if (!zip.file("xl/workbook.xml")) throw new Error("badFile");
    const size = Object.values(zip.files).reduce((sum, entry) => sum + (entry._data?.uncompressedSize || 0), 0);
    if (size > 40 * MB) throw new Error("large");

    const book = XLSX.read(bytes, { type: "array", cellHTML: false, cellFormula: true, sheetStubs: true });
    const sheets = [];
    book.SheetNames.forEach((name, index) => {
      const sheet = book.Sheets[name];
      if (book.Workbook?.Sheets?.[index]?.Hidden || !sheet || sheet["!type"]) return;
      sheets.push(readSheet(sheet, name));
    });
    if (!sheets.length) throw new Error("badFile");
    return sheets;
  } catch (error) {
    throw new Error(error.message === "large" ? "large" : "badFile");
  }
}
