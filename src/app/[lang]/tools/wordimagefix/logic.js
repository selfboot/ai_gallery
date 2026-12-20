import { child, createWordRepair, parse, value } from "../wordRepair";

const drawing = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const strictDrawing = "http://purl.oclc.org/ooxml/drawingml/wordprocessingDrawing";

function ancestor(element, ns, name) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node.namespaceURI === ns && node.localName === name) return node;
  }
}

// A paragraph can inherit line and lineRule separately. Override only this
// paragraph, even when the constraint comes from a shared style.
function lineResolver(zip) {
  const file = zip.file("word/styles.xml");
  const root = file && parse(file.asText()).documentElement;
  const styles = new Map();
  let normal;
  for (const style of root?.children || []) {
    if (style.localName !== "style" || value(style, "type") !== "paragraph") continue;
    styles.set(value(style, "styleId"), style);
    if (["1", "true", "on"].includes(value(style, "default"))) normal = style;
  }
  const defaults = child(child(child(child(root, "docDefaults"), "pPrDefault"), "pPr"), "spacing");
  return (props) => {
    const levels = [child(props, "spacing")];
    const id = value(child(props, "pStyle"));
    const seen = new Set();
    let style = id ? styles.get(id) : normal;
    while (style && !seen.has(style)) {
      seen.add(style);
      levels.push(child(child(style, "pPr"), "spacing"));
      style = styles.get(value(child(style, "basedOn")));
    }
    levels.push(defaults);
    const get = (attr) => value(levels.find((level) => value(level, attr) != null), attr);
    return get("lineRule") === "exact" ? Number(get("line")) : 0;
  };
}

function loosenLine(p, line) {
  const ns = p.namespaceURI;
  let props = child(p, "pPr");
  if (!props) {
    props = p.ownerDocument.createElementNS(ns, "w:pPr");
    p.prepend(props);
  }
  let spacing = child(props, "spacing");
  if (!spacing) {
    spacing = p.ownerDocument.createElementNS(ns, "w:spacing");
    const later = ["ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection",
      "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"];
    props.insertBefore(spacing, Array.from(props.children).find((node) => later.includes(node.localName)) || null);
  }
  spacing.setAttributeNS(ns, "w:line", String(line));
  spacing.setAttributeNS(ns, "w:lineRule", "atLeast");
}

function thumbnails(zip) {
  const file = zip.file("word/_rels/document.xml.rels");
  const images = new Map();
  const cache = new Map();
  for (const rel of file ? parse(file.asText()).documentElement.children : []) {
    const path = rel.getAttribute("Target");
    if (rel.getAttribute("TargetMode") === "External" || !rel.getAttribute("Type")?.endsWith("/image")) continue;
    const match = /^(?:\/word\/|\.\/)?(media\/[^/]+\.(png|jpe?g|gif|webp))$/i.exec(path);
    if (match) images.set(rel.getAttribute("Id"), match[1]);
  }
  return (inline) => {
    const blip = inline.getElementsByTagNameNS("*", "blip")[0];
    const id = Array.from(blip?.attributes || []).find((a) => a.localName === "embed")?.value;
    const path = images.get(id);
    if (!path) return;
    if (!cache.has(path)) {
      const file = zip.file("word/" + path);
      if (!file) return;
      const type = path.split(".").pop().toLowerCase().replace(/^jpg$/, "jpeg");
      cache.set(path, new Blob([file.asUint8Array()], { type: "image/" + type }));
    }
    return cache.get(path);
  };
}

function fixedRowHeight(row) {
  const limit = child(child(row, "trPr"), "trHeight");
  return value(limit, "hRule") === "exact" ? Number(value(limit)) : 0;
}

// Track each vertical merge in its table's own grid. A continuation can
// omit w:val, and horizontally spanned cells can shift the column index.
function mergedCellHeights(body) {
  const ns = body.namespaceURI;
  const heights = new Map();
  for (const table of body.getElementsByTagNameNS(ns, "tbl")) {
    let active = new Map();
    for (const row of table.children) {
      if (row.namespaceURI !== ns || row.localName !== "tr") continue;
      const next = new Map();
      const height = fixedRowHeight(row);
      let column = Number(value(child(child(row, "trPr"), "gridBefore")) || 0);
      for (const cell of row.children) {
        if (cell.namespaceURI !== ns || cell.localName !== "tc") continue;
        const props = child(cell, "tcPr");
        const span = Number(value(child(props, "gridSpan")) || 1);
        const merge = child(props, "vMerge");
        const key = column + ":" + span;
        column += span;
        if (!merge) continue;
        if (value(merge) === "restart") {
          next.set(key, { cell, height });
        } else if (active.has(key)) {
          const start = active.get(key);
          // A flexible row means the whole cell has no known fixed limit.
          start.height = start.height && height ? start.height + height : 0;
          heights.set(start.cell, start.height);
          next.set(key, start);
        }
      }
      active = next;
    }
  }
  return heights;
}

function plan(body, zip, preview) {
  const ns = body.namespaceURI;
  const lineFor = lineResolver(zip);
  const thumbnail = preview && thumbnails(zip);
  const findings = new Map();
  const mergedHeights = mergedCellHeights(body);
  const paragraphs = Array.from(body.getElementsByTagNameNS(ns, "p"));
  for (const [index, p] of paragraphs.entries()) {
    if (["del", "moveFrom", "txbxContent"].some((name) => ancestor(p, ns, name))) continue;
    const props = child(p, "pPr");
    const cell = ancestor(p, ns, "tc");
    const row = cell && ancestor(cell, ns, "tr");
    const merged = child(child(cell, "tcPr"), "vMerge");
    const rowHeight = merged ? mergedHeights.get(cell) : fixedRowHeight(row);
    const line = lineFor(props);
    if (!line && !rowHeight) continue;
    for (const inline of p.getElementsByTagNameNS("*", "inline")) {
      if (![drawing, strictDrawing].includes(inline.namespaceURI) || ancestor(inline, ns, "p") !== p ||
          !inline.getElementsByTagNameNS("*", "pic").length || ancestor(inline, ns, "del") ||
          ancestor(inline, ns, "moveFrom")) continue;
      // Drawing dimensions use EMUs, paragraph and row heights use twips.
      const height = Number(child(inline, "extent")?.getAttribute("cy")) / 635;
      if (!Number.isFinite(height)) continue;
      const add = (key, kind, size, apply) => {
        if (!(height > size && size > 0)) return;
        let item = findings.get(key);
        if (!item) {
          item = { kind, index, size: size / 20, count: 0, height: 0, apply };
          findings.set(key, item);
        }
        item.count++;
        if (height > item.height * 20) {
          item.height = height / 20;
          if (preview) item.thumbnail = thumbnail(inline);
        }
      };
      add(p, "line", line, () => loosenLine(p, line));
      if (merged) {
        // Choosing which row should grow changes the layout of other cells.
        add(cell, "merged", rowHeight, null);
      } else {
        add(row, "row", rowHeight, () => child(child(row, "trPr"), "trHeight").setAttributeNS(ns, "w:hRule", "atLeast"));
      }
    }
  }
  return Array.from(findings.values());
}

export const { inspectDocument, repairDocument, exportDocuments } = createWordRepair(plan, "pictures-fixed");
