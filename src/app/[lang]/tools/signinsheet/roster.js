export function parsePaste(text) {
  const input = text.replace(/\r\n?/g, "\n");
  if (!input.trim()) return [];
  // Excel separates columns with tabs. A tab inside a quoted CSV field is data.
  const tabular = input.includes("\t") && input.replace(/"[^"]*"/g, "").includes("\t");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (input[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && !field.trim()) {
      quoted = true;
    } else if (char === "\n" || (tabular ? char === "\t" : char === "," || char === "，")) {
      row.push(field.trim());
      field = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else field += char;
  }
  if (row.length || field || !input.endsWith("\n")) rows.push([...row, field.trim()]);
  return rows;
}

const headers = {
  name: [
    "姓名", "名字", "人员姓名", "员工姓名", "学生姓名", "参会人", "参会人姓名", "学员姓名",
    "name", "fullname", "employeename", "studentname", "attendee", "participant", "participantname",
  ],
  department: [
    "部门", "所属部门", "单位", "单位名称", "公司", "部门单位", "单位部门", "组织", "班级", "团队", "小组",
    "department", "dept", "company", "organization", "organisation", "class", "team", "group",
  ],
  id: [
    "编号", "工号", "学号", "工号学号", "员工编号", "员工号", "人员编号", "证件号",
    "id", "employeeid", "studentid", "staffid", "employeeno", "employeenumber", "studentno", "number", "no",
  ],
  session: [
    "场次", "场次名称", "签到场次", "时段", "时间段", "批次", "班次",
    "session", "sessionname", "timeslot", "slot", "shift", "batch",
  ],
};

const hasContent = cells => cells.some(value => value.trim());

export function headerIndex(rows) {
  return rows.findIndex(hasContent);
}

export function guessMapping(rows, hasHeader) {
  if (!hasHeader) {
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    return Object.fromEntries(Object.keys(headers).map((key, index) => [key, index < width ? index : -1]));
  }
  const header = rows[headerIndex(rows)] || [];
  const first = header.map(value => value.normalize("NFKC").toLowerCase().replace(/[\s_./()*:#-]/g, ""));
  return Object.fromEntries(Object.entries(headers).map(([key, aliases]) => [
    key, first.findIndex(value => aliases.includes(value)),
  ]));
}

export function guessHeader(rows) {
  const mapping = guessMapping(rows, true);
  return mapping.name >= 0 || Object.values(mapping).filter(index => index >= 0).length >= 2;
}

export function inspectRoster(rows, hasHeader, mapping) {
  const people = [];
  const missing = [];
  const conflicts = [];
  const repeated = [];
  const ambiguous = [];
  const byId = new Map();
  const byName = new Map();
  for (let i = hasHeader ? headerIndex(rows) + 1 : 0; i < rows.length; i++) {
    const cells = rows[i];
    if (!hasContent(cells)) continue;
    const read = key => cells[mapping[key]]?.trim() || "";
    const name = read("name");
    const row = i + 1;
    if (!name) {
      missing.push(row);
      continue;
    }
    const department = read("department");
    const id = read("id");
    const session = read("session");
    let duplicate = false;
    if (id) {
      const key = JSON.stringify([id, session]);
      const person = JSON.stringify([name, department]);
      if (!byId.has(key)) byId.set(key, new Set());
      const matches = byId.get(key);
      duplicate = matches.has(person);
      matches.add(person);
      if (duplicate) repeated.push(row);
    } else {
      const key = JSON.stringify([name, session]);
      byName.set(key, (byName.get(key) || 0) + 1);
    }
    people.push({ name, department, id, session, row, duplicate });
  }

  // Conflicts and possible namesakes include the first row for manual review.
  for (const { name, id, session, row } of people) {
    if (id && byId.get(JSON.stringify([id, session])).size > 1) conflicts.push(row);
    if (!id && byName.get(JSON.stringify([name, session])) > 1) ambiguous.push(row);
  }
  return { people, missing, conflicts, repeated, ambiguous };
}
