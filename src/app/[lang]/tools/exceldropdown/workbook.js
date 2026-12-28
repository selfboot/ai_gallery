import PizZip from "pizzip";
import { MAX_OPTIONS, validColumn, validRows, validText } from "./logic.js";

// Edit only the package parts that own the new rule. A round trip through
// a table model would discard unsupported content such as drawings and pivots.
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const BOOK = "xl/workbook.xml";
const RELS = "xl/_rels/workbook.xml.rels";
const TYPES = "[Content_Types].xml";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
const cache = new WeakMap();

function children(parent, name) {
  return Array.from(parent.children).filter(node => node.localName === name && node.namespaceURI === parent.namespaceURI);
}

function add(parent, name, attrs = {}, before = null) {
  const node = parent.ownerDocument.createElementNS(parent.namespaceURI, parent.prefix ? parent.prefix + ":" + name : name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return parent.insertBefore(node, before);
}

// OOXML requires both dataValidations and definedNames in a specific sequence.
function section(parent, name, successors) {
  const existing = children(parent, name);
  if (existing.length > 1) throw new Error("unsupported");
  if (existing.length) return existing[0];
  const next = Array.from(parent.children).find(node => successors.includes(node.localName));
  return add(parent, name, {}, next || null);
}

function readPart(zip, path, expected) {
  const data = zip.file(path).asUint8Array();
  const prefix = data[0] * 256 + data[1];
  const encoding = prefix === 0xfffe || prefix === 0x3c00 ? "utf-16le"
    : prefix === 0xfeff || prefix === 0x003c ? "utf-16be" : "utf-8";
  const xml = new TextDecoder(encoding, { fatal: true }).decode(data);
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.doctype || doc.getElementsByTagNameNS("*", "parsererror").length || doc.documentElement.localName !== expected) {
    throw new Error("badFile");
  }
  return doc.documentElement;
}

function open(bytes, sheetName) {
  try {
    const zip = new PizZip(bytes);
    const types = readPart(zip, TYPES, "Types");
    const book = readPart(zip, BOOK, "workbook");
    const rels = readPart(zip, RELS, "Relationships");
    const overrides = children(types, "Override");
    const bookType = overrides.find(n => n.getAttribute("PartName") === "/" + BOOK) ||
      children(types, "Default").find(n => n.getAttribute("Extension") === "xml");
    if (book.namespaceURI !== MAIN || bookType?.getAttribute("ContentType") !== XLSX + "sheet.main+xml" ||
        Object.keys(zip.files).some(path => /(^|\/)(_xmlsignatures\/|vbaProject\.bin$)/i.test(path)) ||
        overrides.some(n => /macroEnabled|vbaProject|digital-signature/i.test(n.getAttribute("ContentType")))) {
      throw new Error("unsupported");
    }
    const sheets = children(book, "sheets")[0];
    const target = children(sheets, "sheet").find(n => n.getAttribute("name") === sheetName);
    const id = target.getAttributeNS(REL, "id");
    const rel = children(rels, "Relationship").find(n => n.getAttribute("Id") === id);
    if (!id || rel.getAttribute("Type") !== REL + "/worksheet" || rel.getAttribute("TargetMode") === "External") {
      throw new Error("unsupported");
    }
    const path = new URL(rel.getAttribute("Target"), "https://xlsx.invalid/" + BOOK).pathname.slice(1);
    const sheet = readPart(zip, path, "worksheet");
    if (sheet.namespaceURI !== MAIN || !children(sheet, "sheetData").length) throw new Error("unsupported");
    // openpyxl emits <workbookProtection/> even for unlocked workbooks.
    const active = node => Array.from(node.attributes).some(a => !["false", "0"].includes(a.value));
    if (children(book, "workbookProtection").some(active) || children(sheet, "sheetProtection").length) {
      throw new Error("protected");
    }
    return { zip, types, book, rels, sheets, path, sheet };
  } catch (error) {
    if (["unsupported", "protected"].includes(error.message)) throw error;
    throw new Error("badFile");
  }
}

function columnNumber(letters) {
  if (!validColumn(letters)) throw new Error("unsupported");
  return [...letters].reduce((value, c) => value * 26 + c.charCodeAt(0) - 64, 0);
}

function address(col, row) {
  let result = "";
  for (let n = col; n; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result;
  return result + row;
}

function bounds(ref) {
  const match = /^\$?([A-Z]+)\$?([1-9]\d*)(?::\$?([A-Z]+)\$?([1-9]\d*))?$/.exec(ref.toUpperCase());
  if (!match) throw new Error("unsupported");
  const left = columnNumber(match[1]), right = columnNumber(match[3] || match[1]);
  const top = Number(match[2]), bottom = Number(match[4] || match[2]);
  if (left > right || !validRows(top, bottom)) throw new Error("unsupported");
  return { left, right, top, bottom };
}

function subtract(ref, { column, start, end }) {
  const { left, right, top, bottom } = bounds(ref);
  if (right < column || left > column || bottom < start || top > end) return null;
  const parts = [];
  function keep(x, y, x2, y2) {
    if (x <= x2 && y <= y2) {
      const first = address(x, y), last = address(x2, y2);
      parts.push(first === last ? first : first + ":" + last);
    }
  }
  keep(left, top, right, start - 1);
  keep(left, Math.max(start, top), column - 1, Math.min(end, bottom));
  keep(column + 1, Math.max(start, top), right, Math.min(end, bottom));
  keep(left, end + 1, right, bottom);
  return parts;
}

function independentFormula(node) {
  const text = node.textContent.trim();
  return /^"(?:[^"]|"")*"$/.test(text) || /^[+-]?\d+(?:\.\d+)?$/.test(text) ||
    (/^[a-z_]\w*$/i.test(text) && !/^[a-z]{1,3}\d+$/i.test(text)) ||
    /^(?:[^!]+!)?\$[a-z]+\$\d+(?::\$[a-z]+\$\d+)?$/i.test(text);
}

function inspect(sheet, { column, start, end }) {
  if (!validRows(start, end)) throw new Error("unsupported");
  const range = { column: columnNumber(column), start, end };
  for (const cell of sheet.getElementsByTagNameNS(MAIN, "mergeCell")) {
    if (subtract(cell.getAttribute("ref"), range)) throw new Error("merged");
  }
  const changes = [];
  for (const rule of sheet.getElementsByTagNameNS("*", "dataValidation")) {
    const sqref = rule.getAttribute("sqref") || rule.getElementsByTagNameNS("*", "sqref")[0]?.textContent;
    if (!sqref) throw new Error("unsupported");
    const refs = sqref.trim().split(/\s+/);
    const rest = refs.flatMap(ref => subtract(ref, range) ?? [ref]);
    if (refs.join(" ") === rest.join(" ")) continue;
    if (rule.namespaceURI !== MAIN || rule.parentNode.parentNode !== sheet) throw new Error("unsupported");
    // A relative formula is evaluated from the first target. Moving that
    // anchor would silently change validation outside the edited cells.
    const anchor = ref => ref.split(":")[0].replaceAll("$", "");
    if (rest.length && anchor(refs[0]) !== anchor(rest[0]) &&
        !Array.from(rule.children).every(independentFormula)) {
      throw new Error("unsupported");
    }
    changes.push({ rule, rest });
  }
  return changes;
}

export function inspectRange(bytes, request) {
  // Reuse only the worksheet metadata while the user adjusts the row bounds.
  // Do not retain a second copy of all the user's cells in the DOM.
  let entry = cache.get(bytes);
  if (!entry || entry.name !== request.sheetName) {
    entry = { name: request.sheetName, sheet: open(bytes, request.sheetName).sheet };
    children(entry.sheet, "sheetData")[0].remove();
    cache.set(bytes, entry);
  }
  return { conflict: inspect(entry.sheet, request).length > 0 };
}

function uniqueName(values, base, separator) {
  const taken = new Set(values.map(v => v.toLowerCase()));
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = base + separator + i;
  return name;
}

function createOptions(book, label, options) {
  const root = book.ownerDocument.implementation.createDocument(MAIN, "worksheet").documentElement;
  add(root, "dimension", { ref: "A1:A" + (options.length + 1) });
  add(add(root, "cols"), "col", { min: 1, max: 1, width: 36, customWidth: 1 });
  const data = add(root, "sheetData");
  [label, ...options].forEach((value, i) => {
    const row = add(data, "row", { r: i + 1 });
    const cell = add(row, "c", { r: "A" + (i + 1), t: "inlineStr" });
    const text = add(add(cell, "is"), "t");
    text.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
    // Escape literal SpreadsheetML character escapes, not just XML markup.
    text.textContent = value.replace(/_(?=x[0-9a-f]{4}_)/gi, "_x005F_");
  });
  return root;
}

function addList({ zip, sheets, book, rels, types }, listName, options) {
  const all = children(sheets, "sheet");
  const name = uniqueName(all.map(n => n.getAttribute("name")), listName, " ");
  const relationships = children(rels, "Relationship");
  const ids = new Set(relationships.map(n => n.getAttribute("Id")));
  let i = 1;
  while (ids.has("rId" + i)) i++;
  const id = "rId" + i;
  const used = new Set(all.map(n => Number(n.getAttribute("sheetId"))));
  let index = 1;
  while (used.has(index) || zip.file("xl/worksheets/sheet" + index + ".xml")) index++;
  const path = "worksheets/sheet" + index + ".xml";
  const sheet = add(sheets, "sheet", { name, sheetId: index });
  if (sheets.lookupNamespaceURI("r") !== REL) sheet.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:r", REL);
  sheet.setAttributeNS(REL, "r:id", id);
  add(rels, "Relationship", { Id: id, Type: REL + "/worksheet", Target: path });
  add(types, "Override", { PartName: "/xl/" + path, ContentType: XLSX + "worksheet+xml" });

  const names = section(book, "definedNames", [
    "calcPr", "oleSize", "customWorkbookViews", "pivotCaches", "smartTagPr", "smartTagTypes",
    "webPublishing", "fileRecoveryPr", "webPublishObjects", "extLst",
  ]);
  const taken = children(names, "definedName").map(n => n.getAttribute("name"));
  for (const part of zip.file(/^xl\/tables\/[^/]+\.xml$/i)) {
    const table = readPart(zip, part.name, "table");
    taken.push(table.getAttribute("displayName") || table.getAttribute("name"));
  }
  const key = uniqueName(taken, "GalleryDropdown", "");
  add(names, "definedName", { name: key }).textContent = "'" + name.replaceAll("'", "''") + "'!$A$2:$A$" + (options.length + 1);
  zip.file("xl/" + path, new XMLSerializer().serializeToString(createOptions(book, listName, options)));
  return key;
}

export function writeDropdown(bytes, request) {
  const { sheetName, column, start, end, options, listName = "Options", replace, strict = true } = request;
  if (!Array.isArray(options) || !options.length || options.length > MAX_OPTIONS ||
      options.some(v => typeof v !== "string" || !validText(v))) {
    throw new Error("unsupported");
  }
  const parts = open(bytes, sheetName);
  const { sheet, zip, path, book, rels, types } = parts;
  const changes = inspect(sheet, request);
  if (changes.length && !replace) throw new Error("conflict");
  for (const { rule, rest } of changes) {
    if (rest.length) rule.setAttribute("sqref", rest.join(" "));
    else rule.remove();
  }
  const validations = section(sheet, "dataValidations", [
    "hyperlinks", "printOptions", "pageMargins", "pageSetup", "headerFooter", "rowBreaks", "colBreaks",
    "customProperties", "cellWatches", "ignoredErrors", "smartTags", "drawing", "legacyDrawing", "legacyDrawingHF",
    "picture", "oleObjects", "controls", "webPublishItems", "tableParts", "extLst",
  ]);
  const sqref = start === end ? column + start : column + start + ":" + column + end;
  const rule = add(validations, "dataValidation", {
    type: "list", allowBlank: 1, showErrorMessage: strict ? 1 : 0, errorStyle: "stop", sqref,
  });
  add(rule, "formula1").textContent = addList(parts, listName, options);
  validations.setAttribute("count", children(validations, "dataValidation").length);
  const serializer = new XMLSerializer();
  for (const [name, node] of [[path, sheet], [BOOK, book], [RELS, rels], [TYPES, types]]) {
    zip.file(name, serializer.serializeToString(node));
  }
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}
