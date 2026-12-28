export const templateIds = ["meeting", "training", "event"];
export const mappingKeys = ["name", "department", "id", "session"];
export const MAX_PAGES = 200;

function columnsFor(template, showId, showSession, t) {
  const extra = template === "training" ? "signOut" : template === "event" ? "arrival" : "notes";
  const labels = ["number", "name", "department"];
  if (showId) labels.push("id");
  if (showSession) labels.push("session");
  labels.push(template === "training" ? "signIn" : "signature", extra);
  const sizes = {
    5: [7, 22, 28, 23, 20],
    6: [7, 20, 24, 15, 18, 16],
    7: [7, 16, 18, 13, 14, 16, 16],
  };
  return labels.map((key, i) => ({
    key, label: t("signinsheet_" + key), width: sizes[labels.length][i],
  }));
}

// Reserve space for two lines per cell. Reject oversize fields up front so
// fixed-height print rows never silently cut off someone's name or ID.
export function textUnits(text) {
  let units = 0;
  for (const c of text) {
    units += /[ilI'., ]/.test(c) ? 0.35 : /[a-z0-9]/.test(c) ? 0.59 : /[A-Z]/.test(c) && !/[MW]/.test(c) ? 0.72 : 1;
  }
  return units;
}

function worksheetName(index, group, fallback) {
  const name = (index + " " + (group || fallback)).replace(/[\\/:*?\[\]']/g, " ");
  return name.slice(0, 30).replace(/[\uD800-\uDBFF]$/, "").trim();
}

const invalid = text => /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(text);
const failure = (error, row) => ({ pages: [], error, row });

export function makePages(settings, people, t) {
  const { template, title, groupBy, showId, capacity, blankRows, spareRows } = settings;
  const blank = people === null;
  if (![12, 16, 20].includes(capacity)) return failure("badRows");
  const count = blank ? blankRows : spareRows;
  if (!Number.isInteger(count) || (blank ? count < 1 || count > 200 : count < 0 || count > 20)) {
    return failure(blank ? "badRows" : "badSpare");
  }
  if (!blank && !people.length) return failure("empty");
  if (people?.length > 2000) return failure("large");

  const heading = title.trim() || t("signinsheet_" + template + "Title");
  // Substitute once so dollar signs and placeholder-like text stay literal.
  const meta = t("signinsheet_meta").replace(/{{(time|place)}}/g, (_, field) => settings[field].trim() || "________________");
  if (invalid(heading + meta)) return failure("badText");
  const split = !blank && groupBy !== "none";
  const includeSession = !blank && groupBy !== "session" && people.some(p => p.session);
  const columns = columnsFor(template, showId, includeSession, t);
  const groups = new Map();
  if (blank) groups.set("", []);
  for (const person of people || []) {
    const key = split ? person[groupBy] : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(person);
  }

  const pages = [];
  for (const [key, members] of groups) {
    const group = split ? key || t("signinsheet_unassigned") : "";
    const subheading = split ? t("signinsheet_groupLabel", { field: t("signinsheet_" + groupBy) })
      .replace("{{value}}", () => group) : "";
    if (invalid(group) || textUnits(subheading) > 44) return failure("badGroup", members[0].row);
    const size = members.length + count;
    if (pages.length + Math.ceil(size / capacity) > MAX_PAGES) return failure("manyPages");
    for (let first = 0; first < size; first += capacity) {
      const rows = [];
      for (let i = first; i < Math.min(first + capacity, size); i++) {
        const person = members[i];
        const cells = columns.map(({ key }) => key === "number" ? String(i + 1) : person?.[key] || "");
        if (person) {
          for (const [j, cell] of cells.entries()) {
            if (invalid(cell) || textUnits(cell) > 2 * Math.floor((5.25 * columns[j].width - 6) / 8)) {
              return failure("longCell", person.row);
            }
          }
        }
        rows.push(cells);
      }
      pages.push({
        title: heading, meta, subheading, columns, rows, capacity,
        sheetName: worksheetName(pages.length + 1, group, heading),
        expected: blank ? "____" : members.length,
      });
    }
  }
  pages.forEach((page, index) => {
    page.footer = t("signinsheet_footer", { count: page.expected, page: index + 1, pages: pages.length });
  });
  return { pages, groupCount: groups.size };
}
