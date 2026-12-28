import PizZip from "pizzip";
import * as XLSX from "xlsx";
import { validColumn, LAST_ROW } from "./logic";

const MB = 1024 * 1024;

function readSheet(sheet, name, budget) {
  const columns = new Map();
  const counts = new Map();
  let lastRow = 0;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith("!")) continue;
    if (--budget.remaining < 0) throw new Error("large");
    const { r, c } = XLSX.utils.decode_cell(address);
    const row = r + 1;
    const column = XLSX.utils.encode_col(c);
    if (!validColumn(column) || row < 1 || row > LAST_ROW) throw new Error("badFile");
    const cell = sheet[address];
    const unknown = !!(cell.f && cell.v == null) || cell.t === "e";
    const value = String(cell.w ?? cell.v ?? "");
    if (!unknown && !value) continue;
    if (!columns.has(column)) columns.set(column, []);
    columns.get(column).push({ row, value, unknown });
    counts.set(row, (counts.get(row) || 0) + 1);
    lastRow = Math.max(lastRow, row);
  }
  const rows = [...counts.keys()].sort((a, b) => a - b);
  const [first = 1, second] = rows;
  const header = counts.get(first) === 1 && counts.get(second) > 1 ? second : first;
  const labels = [...columns.keys()].sort((a, b) => XLSX.utils.decode_col(a) - XLSX.utils.decode_col(b))
    .map(column => ({ column, title: columns.get(column).find(cell => cell.row === header)?.value || "" }));
  return { name, labels, columns, lastRow, header };
}

export function readWorkbook(bytes) {
  if (bytes.byteLength > 20 * MB) throw new Error("large");
  const zip = new PizZip(bytes);
  if (!zip.file("xl/workbook.xml")) throw new Error("badFile");
  const expanded = Object.values(zip.files).reduce((size, entry) => size + (entry._data?.uncompressedSize || 0), 0);
  if (expanded > 80 * MB) throw new Error("large");

  // SheetJS supplies display text for review only. Never rebuild the user's
  // file from these values, since that would lose formulas and formatting.
  const book = XLSX.read(bytes, { type: "array", cellHTML: false, sheetStubs: true });
  const budget = { remaining: 500000 };
  const sheets = book.SheetNames.flatMap((name, index) => {
    if (book.Workbook?.Sheets?.[index]?.Hidden || book.Sheets[name]?.["!type"]) return [];
    return [readSheet(book.Sheets[name], name, budget)];
  });
  if (!sheets.length) throw new Error("unsupported");
  return sheets;
}

export function issueReport(sheetName, column, issues, labels) {
  const rows = issues.map(cell => [
    sheetName, column + cell.row, cell.value, cell.unknown ? labels.unknown : labels.invalid,
  ]);
  const sheet = XLSX.utils.aoa_to_sheet([labels.header, ...rows]);
  sheet["!cols"] = [22, 14, 40, 36].map(wch => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, labels.title);
  return XLSX.write(book, { bookType: "xlsx", type: "array" });
}
