import Papa from "papaparse";
import * as XLSX from "xlsx";

const MAX_CELLS = 500000;
const MAX_ROWS = 100000;
const MAX_COLS = 16384;
const key = name => name.trim().toLowerCase();
export const letter = index => XLSX.utils.encode_col(index);
export const display = value => String(value?.w ?? value?.v ?? value ?? "");
const filled = value => value != null && (typeof value !== "string" || value.trim() !== "");

function check(condition, code) {
  if (!condition) throw new Error(code);
}

// Keep numbers usable for calculations. Date serials depend on the workbook's
// date system, so keep their displayed text when moving between workbooks.
function readCell(cell) {
  if (cell.f && cell.v == null) return "=" + cell.f;
  if (cell.t === "e") return cell.w || "#ERROR!";
  if (cell.t === "n" && cell.z && cell.z !== "General") {
    if (XLSX.SSF.is_date(cell.z) || /^0\d+$/.test(cell.w)) return cell.w ?? String(cell.v);
    return { t: "n", v: cell.v, z: cell.z, w: cell.w };
  }
  return typeof cell.v === "string" ? cell.v.replace(/\r\n?/g, "\n") : cell.v;
}

function excelRows(sheet) {
  const rows = new Map();
  let uncached = 0;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith("!")) continue;
    const cell = sheet[address];
    const value = readCell(cell);
    if (!filled(value)) continue;
    if (cell.f && cell.v == null) uncached++;
    const { r, c } = XLSX.utils.decode_cell(address);
    check(c < MAX_COLS && r < 1048576, "limit");
    if (!rows.has(r + 1)) rows.set(r + 1, []);
    rows.get(r + 1)[c] = value;
  }
  return { rows: Array.from(rows, ([number, values]) => ({ number, values })).sort((a, b) => a.number - b.number), uncached };
}

function decodeCsv(bytes) {
  const bom = (bytes[0] << 8) | bytes[1];
  if (bom === 0xfffe || bom === 0xfeff) {
    return new TextDecoder(bom === 0xfffe ? "utf-16le" : "utf-16be", { fatal: true }).decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("gb18030", { fatal: true }).decode(bytes);
  }
}

function csvRows(bytes) {
  // Excel and XML normalize CRLF inside quoted cells to LF. Normalize before
  // parsing so verification compares the same line endings after export.
  let text = decodeCsv(bytes).replace(/\r\n?/g, "\n");
  check(!text.includes("\0"), "invalid");
  const directive = /^sep=([,;\t])\n/i.exec(text);
  if (directive) text = text.slice(directive[0].length - 1);
  // Detect the separator without sparse title/blank lines skewing the
  // result. Parse the original rows afterwards to retain source numbers.
  const probe = text.slice(0, 65536).replace(/^(?:[^,;\t"\n]*\n)+/, "");
  const delimiter = directive?.[1] || Papa.parse(probe, {
    delimitersToGuess: [",", "\t", ";"], skipEmptyLines: "greedy", preview: 10,
  }).meta.delimiter;
  const parsed = Papa.parse(text, { delimiter, skipEmptyLines: false });
  check(!parsed.errors.some(error => error.type === "Quotes"), "invalid");
  return parsed.data.map((values, i) => ({ number: i + 1, values })).filter(row => row.values.some(filled));
}

function suggestHeader(rows) {
  const [first, second] = rows;
  // A partial header can look exactly like a one-cell title. Never skip
  // nonblank rows on the strength of this suggestion alone.
  if (rows.length > 2 && first.values.filter(filled).length === 1) {
    const labels = second.values.filter(filled);
    if (labels.length > 1 && labels.every(v => typeof v === "string" && /\p{L}/u.test(v))) return second;
  }
  return null;
}

export function parseFile(name, data, fileId) {
  const bytes = new Uint8Array(data);
  let sheets;
  if (/\.csv$/i.test(name)) {
    sheets = [{ name: "CSV", rows: csvRows(bytes), uncached: 0 }];
  } else {
    check(/\.xlsx?$/i.test(name), "format");
    // SheetJS also accepts arbitrary plain text as a single-cell workbook.
    check((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)
      || (bytes[0] === 9 && bytes[1] === 8), "invalid");
    const book = XLSX.read(bytes, { type: "array", cellNF: true, sheetStubs: true, cellHTML: false });
    sheets = book.SheetNames.map((name, index) => ({
      name, hidden: !!book.Workbook?.Sheets?.[index]?.Hidden, ...excelRows(book.Sheets[name]),
    }));
  }
  check(sheets.some(sheet => sheet.rows.length), "empty");
  return sheets.map((sheet, index) => {
    const cells = sheet.rows.reduce((count, row) => count + row.values.filter(filled).length, 0);
    check(cells <= MAX_CELLS && sheet.rows.length <= MAX_ROWS + 1, "limit");
    return configureSheet({
      ...sheet, id: fileId + "." + (index + 1), file: name,
      selected: !sheet.hidden && sheet.rows.length > 0, last: sheet.rows.at(-1)?.number ?? 0,
      suggestedHeader: suggestHeader(sheet.rows),
    }, sheet.rows[0]?.number ?? 0);
  });
}

export function configureSheet(sheet, header) {
  const base = { ...sheet, header, invalid: false, mapping: {}, columns: [], records: [], blanks: 0, repeats: 0, totals: 0 };
  const line = Number(header);
  const labels = line === 0 ? [] : sheet.rows.find(row => row.number === line)?.values;
  if (header === "" || !labels || !Number.isInteger(line)) return { ...base, invalid: true };
  const rows = sheet.rows.filter(row => row.number > line);
  const indices = new Set();
  const sample = new Map();
  for (const { values } of rows) {
    values.forEach((value, index) => {
      if (!filled(value)) return;
      indices.add(index);
      if (!sample.has(index)) sample.set(index, display(value));
    });
  }
  labels.forEach((value, index) => { if (filled(value)) indices.add(index); });
  const seen = new Set();
  for (const index of [...indices].sort((a, b) => a - b)) {
    const label = display(labels[index]).trim();
    const ambiguous = line > 0 && (!label || seen.has(key(label)));
    const name = line === 0 ? letter(index) : ambiguous ? (label + " [" + sheet.id + "·" + letter(index) + "]").trim() : label;
    seen.add(key(name));
    base.columns.push({ index, label, name, ambiguous, sample: sample.get(index) ?? "" });
  }
  base.blanks = sheet.last - line - rows.length;
  base.records = rows.map(row => {
    const repeated = line > 0 && base.columns.every(({ index, label }) => key(display(row.values[index])) === key(label));
    const total = !repeated && /^(?:合计|总计|小计|subtotal|total|grand total)[:：]?$/i.test(display(row.values.find(filled)).trim());
    if (repeated) base.repeats++;
    if (total) base.totals++;
    return { ...row, repeated, total };
  });
  return base;
}

export const defaults = { trace: true, skipHeaders: false, skipTotals: false };

export function buildPlan(sheets, options = defaults) {
  const selected = sheets.filter(s => s.selected);
  const targets = new Map();
  for (const sheet of selected) {
    for (const column of sheet.columns) {
      const k = key(column.name);
      if (!targets.has(k)) targets.set(k, column.name);
    }
  }
  const columns = new Map();
  const parts = selected.map(sheet => {
    const used = new Set();
    const conflicts = new Set();
    const positions = sheet.columns.map(({ index, name }) => {
      const target = sheet.mapping[index] ?? name;
      const k = key(target);
      if (!targets.has(k)) targets.set(k, target);
      if (!columns.has(k)) columns.set(k, columns.size);
      if (used.has(k)) conflicts.add(k);
      used.add(k);
      return { index, target: targets.get(k), dest: columns.get(k), key: k };
    });
    const records = options.skipHeaders || options.skipTotals
      ? sheet.records.filter(row => !(options.skipHeaders && row.repeated || options.skipTotals && row.total))
      : sheet.records;
    return { sheet, positions, conflicts, records, input: sheet.last - Number(sheet.header),
      excluded: sheet.records.length - records.length };
  });
  const headers = [...columns.keys()].map(k => targets.get(k));
  const count = parts.reduce((total, p) => total + p.records.length, 0);
  const width = headers.length + (options.trace ? 3 : 0);
  const tooLarge = width > MAX_COLS || count > MAX_ROWS || width * count > MAX_CELLS;
  const blocked = tooLarge || !count || parts.some(p => p.sheet.invalid || p.conflicts.size);
  return { parts, headers, targets: [...targets.values()], count, tooLarge, blocked, trace: options.trace };
}

export function outputRow(plan, part, row) {
  const values = new Array(plan.headers.length);
  for (const { index, dest } of part.positions) {
    if (filled(row.values[index])) values[dest] = row.values[index];
  }
  if (plan.trace) values.push(part.sheet.file, part.sheet.name, row.number);
  return values;
}

function outputHeaders(plan, labels) {
  const headers = [...plan.headers];
  const used = new Set(headers.map(key));
  if (plan.trace) {
    for (const field of [labels.file, labels.sheet, labels.row]) {
      let name = field;
      for (let i = 2; used.has(key(name)); i++) name = field + " (" + i + ")";
      used.add(key(name));
      headers.push(name);
    }
  }
  return headers;
}

function toSheet(rows) {
  // Excel interprets literal _xHHHH_ tokens as escaped characters in an
  // XLSX string. Escape only the leading underscore, without changing inputs.
  for (const row of rows) {
    row.forEach((value, i) => {
      if (typeof value === "string") row[i] = value.replace(/_(?=x[0-9a-fA-F]{4}_)/g, "_x005F_");
    });
  }
  const sheet = XLSX.utils.aoa_to_sheet(rows, { dense: true });
  sheet["!cols"] = rows[0].map((name, col) => ({
    wch: Math.min(38, Math.max(12, ...rows.slice(0, 30).map(row => display(row[col]).length * 2 + 3))),
  }));
  sheet["!autofilter"] = { ref: sheet["!ref"] };
  return sheet;
}

// Reopen the actual XLSX before offering it for download. Empty source rows
// are counted from their original coordinates, not from the compacted array.
export function verifyOutput(bytes, plan) {
  const book = XLSX.read(bytes, { type: "array", dense: true, cellText: false });
  const rows = book.Sheets[book.SheetNames[0]]?.["!data"] ?? [];
  const report = book.Sheets[book.SheetNames[1]]?.["!data"] ?? [];
  check(report.length === plan.parts.length + 1, "mismatch");
  const width = plan.headers.length + (plan.trace ? 3 : 0);
  check(rows[0]?.length === width, "mismatch");
  check(plan.headers.every((name, i) => rows[0]?.[i]?.v === name), "mismatch");
  let cursor = 1;
  const checks = plan.parts.map((part, index) => {
    const { sheet, input, excluded, records } = part;
    const start = cursor;
    const sources = new Map(part.positions.map(({ index, dest }) => [dest, index]));
    for (const record of records) {
      const row = rows[cursor++];
      check(row?.length && row.length <= width, "mismatch");
      // Include cells that must be empty because this source lacks the column.
      for (let col = 0; col < plan.headers.length; col++) {
        const value = record.values[sources.get(col)];
        check(row[col]?.v === (filled(value) ? value?.v ?? value : undefined), "mismatch");
      }
      if (plan.trace) {
        check(row[width - 3]?.v === sheet.file && row[width - 2]?.v === sheet.name
          && row[width - 1]?.v === record.number, "mismatch");
      }
    }
    const written = cursor - start;
    check(input === sheet.blanks + excluded + written, "mismatch");
    const audit = report[index + 1];
    const range = written ? (start + 1) + "–" + cursor : "—";
    check([sheet.file, sheet.name, Number(sheet.header), input, sheet.blanks, excluded, written, range]
      .every((value, col) => audit?.[col]?.v === value), "mismatch");
    return { id: sheet.id, file: sheet.file, sheet: sheet.name, header: Number(sheet.header),
      input, blanks: sheet.blanks, excluded, written };
  });
  check(cursor === rows.length && cursor - 1 === plan.count, "mismatch");
  return checks;
}

export function exportWorkbook(plan, labels) {
  check(!plan.blocked, "blocked");
  const headers = outputHeaders(plan, labels);
  const rows = [[...headers]];
  const report = [[labels.file, labels.sheet, labels.header, labels.input, labels.blanks, labels.excluded, labels.written, labels.range]];
  for (const part of plan.parts) {
    const { sheet, records, input, excluded } = part;
    const start = rows.length + 1;
    for (const row of records) rows.push(outputRow(plan, part, row));
    report.push([sheet.file, sheet.name, Number(sheet.header), input, sheet.blanks, excluded, records.length,
      records.length ? start + "–" + rows.length : "—"]);
  }
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, toSheet(rows), labels.merged);
  XLSX.utils.book_append_sheet(book, toSheet(report), labels.report);
  const bytes = XLSX.write(book, { type: "array", bookType: "xlsx", bookSST: true, compression: true });
  return { bytes, headers, checks: verifyOutput(bytes, plan) };
}
