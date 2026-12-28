export const LAST_ROW = 1048576;
export const MAX_OPTIONS = 1000;

export function validColumn(column) {
  return /^[A-Z]{1,3}$/.test(column) && (column.length < 3 || column <= "XFD");
}

export function validRows(start, end, template) {
  return Number.isInteger(start) && Number.isInteger(end) &&
    start >= (template ? 2 : 1) && end >= start && end <= LAST_ROW;
}

// Commas are optional separators. A sheet-backed list can also hold literal
// commas, unlike a validation formula containing a comma-separated string.
export function parseOptions(text, commas) {
  const options = [];
  const seen = new Set();
  let duplicates = 0;
  for (const field of text.split(commas ? /[\t\r\n,，]/ : /[\t\r\n]/)) {
    const value = field.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    options.push(value);
  }
  let error = "";
  if (!options.length) error = "empty";
  else if (options.length > MAX_OPTIONS) error = "tooMany";
  else if (options.some(value => !validText(value))) error = "badOption";
  return { options, duplicates, error };
}

export function validText(value) {
  return !!value.trim() && value.length <= 32767 && !/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(value);
}

// Only visit populated cells, even when validation reaches the last Excel row.
export function reviewColumn(cells, start, end, options) {
  const allowed = new Set(options.map(value => value.toLowerCase()));
  const issues = [];
  const additions = new Map();
  let checked = 0;
  let unknown = 0;
  for (const cell of cells || []) {
    if (cell.row < start || cell.row > end) continue;
    if (cell.unknown) {
      unknown++;
      issues.push(cell);
      continue;
    }
    if (cell.value === "") continue;
    checked++;
    // Leave significant spaces visible for review. Do not rewrite existing data.
    if (allowed.has(cell.value.toLowerCase())) continue;
    issues.push(cell);
    const value = cell.value.trim();
    const key = value.toLowerCase();
    if (value && !allowed.has(key) && !additions.has(key)) additions.set(key, value);
  }
  return { checked, unknown, issues, additions: [...additions.values()] };
}
