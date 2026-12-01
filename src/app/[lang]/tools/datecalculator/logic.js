const DAY = 86_400_000;

// Parse civil dates at UTC midnight. A local day may span 23 or 25 hours.
export function parseDate(input) {
  const match = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(input.trim());
  if (!match) return null;
  const [, year, , month, day] = match;
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  if (Number(year) < 1 || date.getUTCFullYear() !== Number(year) ||
      date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) return null;
  return date;
}

export function calculateRange(start, end, inclusive, row = 1) {
  const first = parseDate(start);
  const last = parseDate(end);
  if (!first || !last) return { row, error: "invalid" };
  if (last < first) return { row, error: "reversed" };
  const days = (last - first) / DAY + Number(inclusive);
  return {
    row, start: first.toISOString().slice(0, 10), end: last.toISOString().slice(0, 10),
    first: first.getTime(), days,
  };
}

export function readBatch(text, inclusive) {
  return text.split(/\r\n|\r|\n/).flatMap((line, index) => {
    if (!line.trim()) return [];
    const columns = line.split("\t");
    if (columns.length !== 2) return [{ row: index + 1, error: "columns" }];
    return [calculateRange(columns[0], columns[1], inclusive, index + 1)];
  });
}

export function* splitMonths(range) {
  const stop = range.first + range.days * DAY;
  for (let time = range.first; time < stop;) {
    const month = new Date(time);
    const label = month.toISOString().slice(0, 7);
    month.setUTCMonth(month.getUTCMonth() + 1, 1);
    const next = Math.min(month.getTime(), stop);
    yield { month: label, days: (next - time) / DAY };
    time = next;
  }
}

export function* resultRows(ranges) {
  for (const range of ranges) {
    if (range.error) continue;
    const prefix = [range.row, range.start, range.end, range.days];
    if (range.days === 0) yield [...prefix, "", 0];
    for (const part of splitMonths(range)) yield [...prefix, part.month, part.days];
  }
}
