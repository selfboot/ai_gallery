import PizZip from "pizzip";
import { uniqueName } from "../wordimages/logic";

const MAIN = "word/document.xml";
const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const STRICT = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";

function parse(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  // Chromium may embed parsererror inside a partially parsed document.
  if (doc.doctype || doc.getElementsByTagNameNS("*", "parsererror").length) throw new Error("Invalid XML");
  return doc;
}

function child(parent, name) {
  return parent && Array.from(parent.children).find(
    (node) => node.namespaceURI === parent.namespaceURI && node.localName === name
  );
}

function value(element, name = "val") {
  return element?.getAttributeNS(element.namespaceURI, name);
}

function enabled(element) {
  return element && !["0", "false", "off"].includes(value(element));
}

// Treat anything outside this narrow subset as content. In particular a paragraph
// containing a picture, field, bookmark, revision or list number isn't blank.
function paragraphParts(p) {
  const props = child(p, "pPr");
  if (props && Array.from(props.children).some((node) =>
    !["spacing", "ind", "jc", "rPr", "pageBreakBefore", "widowControl", "pStyle", "textAlignment"].includes(node.localName)
  )) return null;
  const style = value(child(props, "pStyle"));
  if (style && style !== "Normal") return null;
  // Spaces can form a visible signature line. Preserve styled runs and tracked changes.
  for (const format of p.getElementsByTagNameNS(p.namespaceURI, "rPr")) {
    if (Array.from(format.children).some((node) =>
      ["u", "bdr", "shd", "highlight", "rStyle", "rPrChange", "del", "ins", "moveFrom", "moveTo"].includes(node.localName)
    )) return null;
  }
  const parts = [];
  const before = child(props, "pageBreakBefore");
  if (enabled(before)) parts.push(before);
  for (const run of p.children) {
    if (run === props) continue;
    if (run.namespaceURI !== p.namespaceURI || run.localName !== "r") return null;
    for (const node of run.children) {
      if (node.namespaceURI !== p.namespaceURI) return null;
      if (node.localName === "rPr" || node.localName === "lastRenderedPageBreak") continue;
      if (node.localName === "t") {
        if (/[^ \t\r\n]/.test(node.textContent)) parts.push(node);
      } else if (node.localName === "br" && value(node, "type") === "page") {
        parts.push(node);
      } else {
        return null;
      }
    }
  }
  return parts;
}

function compactEnd(p) {
  const ns = p.namespaceURI;
  const ensure = (parent, name, aheadOf) => {
    const existing = child(parent, name);
    if (existing) return existing;
    const node = p.ownerDocument.createElementNS(ns, "w:" + name);
    parent.insertBefore(node, Array.from(parent.children).find((item) => aheadOf.includes(item.localName)) || null);
    return node;
  };
  const props = ensure(p, "pPr", Array.from(p.children).map((node) => node.localName));
  const spacing = ensure(props, "spacing", ["ind", "jc", "textAlignment", "rPr"]);
  for (const attr of Array.from(spacing.attributes)) spacing.removeAttributeNode(attr);
  for (const [key, val] of Object.entries({ before: "0", after: "0", line: "20", lineRule: "exact" })) {
    spacing.setAttributeNS(ns, "w:" + key, val);
  }
  const mark = ensure(props, "rPr", []);
  const size = ensure(mark, "sz", ["szCs", "highlight", "u", "lang"]);
  size.setAttributeNS(ns, "w:val", "2");
}

function excerpt(node, end, boundary) {
  if (!node) return "";
  const texts = Array.from(node.getElementsByTagNameNS(node.namespaceURI, "t"));
  // A manual page break can split a single run of text.
  const side = end ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
  const context = boundary && node.contains(boundary)
    ? texts.filter((t) => boundary.compareDocumentPosition(t) & side)
    : texts;
  const text = context.map((t) => t.textContent).join("").replace(/\s+/g, " ").trim();
  return text.length <= 48 ? text : end ? "…" + text.slice(-48) : text.slice(0, 48) + "…";
}

// Scan gaps between body content instead of trusting cached page numbers.
// Keep a single intentional page boundary between two pieces of content.
function plan(body) {
  const findings = [];
  const blocks = Array.from(body.children);
  // A section's start type is stored at its end, after the boundary it controls.
  const sections = blocks.filter((block) => block.namespaceURI === body.namespaceURI)
    .map((block) => block.localName === "sectPr" ? block : child(child(block, "pPr"), "sectPr"))
    .filter(Boolean);
  let sectionIndex = 0;
  let previous = null;
  let gap = [];
  const add = (kind, index, count, next, apply, items = []) => {
    const before = excerpt(previous, true, items[0]?.break);
    const after = excerpt(next, false, items.at(-1)?.break);
    findings.push({ kind, index, count, before, after, apply });
  };

  function flush(next) {
    if (!gap.length) return;
    const items = gap;
    gap = [];
    if (!previous && !next) return;
    const breaks = items.filter((item) => item.break);
    const empty = items.filter((item) => !item.break);
    const atTable = !next && previous?.localName === "tbl";
    const retained = atTable ? items.at(-1).p : null;
    const spacing = child(child(retained, "pPr"), "spacing");
    const compact = retained && !(value(spacing, "lineRule") === "exact" && value(spacing, "line") === "20"
      && value(spacing, "before") === "0" && value(spacing, "after") === "0");
    const interior = previous && next;
    const keep = interior ? breaks.find((item) => item.break.localName === "pageBreakBefore") || breaks[0] : null;
    const removals = items.filter((item) => item !== keep && (item.break || item.p !== retained));
    if (!removals.length && !compact) return;
    if (interior && breaks.length < 2 && empty.length < 3) return;

    const kind = atTable ? "table" : !previous ? "start" : !next ? "end" : breaks.length > 1 ? "repeat" : "space";
    const previousBlock = previous;
    add(kind, items[0].index, removals.length + Number(compact), next, () => {
      for (const item of removals) {
        if (item.break) item.break.remove();
        if (item.p !== retained && item.p !== keep?.p && item.p !== previousBlock && item.p !== next) {
          item.p.remove();
        }
      }
      if (compact) compactEnd(retained);
    }, items);
  }

  for (const [index, block] of blocks.entries()) {
    if (block.namespaceURI === body.namespaceURI && block.localName === "sectPr") continue;
    const paragraph = block.namespaceURI === body.namespaceURI && block.localName === "p";
    const section = paragraph && child(child(block, "pPr"), "sectPr");
    const parts = paragraph && !section ? paragraphParts(block) : null;
    if (!parts) {
      flush(block);
      if (section) {
        sectionIndex++;
        const start = value(child(sections[sectionIndex], "type"));
        if (start !== "continuous" && start !== "nextColumn") {
          add("section", index, 1, blocks[index + 1], null);
        }
      }
      previous = block;
      continue;
    }
    if (!parts.length) {
      gap.push({ p: block, index });
      continue;
    }
    for (const node of parts) {
      if (node.localName === "t") {
        flush(block);
        previous = block;
      } else {
        gap.push({ p: block, index, break: node });
      }
    }
  }
  flush(null);
  return findings;
}

function openDocument(bytes) {
  const zip = new PizZip(bytes);
  const types = parse(zip.file("[Content_Types].xml").asText());
  if (!Array.from(types.documentElement.children).some((item) =>
    item.getAttribute("PartName") === "/" + MAIN && item.getAttribute("ContentType") === DOCX
  )) throw new Error("Not a DOCX");
  const doc = parse(zip.file(MAIN).asText());
  const root = doc.documentElement;
  const body = child(root, "body");
  if (!body || root.localName !== "document" || ![WORD, STRICT].includes(root.namespaceURI)) {
    throw new Error("Invalid Word document");
  }
  return { zip, doc, findings: plan(body) };
}

export function inspectDocument(bytes) {
  return openDocument(bytes).findings.map(({ apply, ...item }) => ({ ...item, editable: !!apply }));
}

export function repairDocument(bytes, selected) {
  const { zip, doc, findings } = openDocument(bytes);
  let changes = 0;
  for (const index of selected) {
    const finding = findings[index];
    if (!finding?.apply) continue;
    finding.apply();
    changes++;
  }
  if (!changes) throw new Error("No changes selected");
  zip.file(MAIN, new XMLSerializer().serializeToString(doc));
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

export async function exportDocuments(documents, bundle) {
  const archive = new PizZip();
  const used = new Set();
  for (const { file, selected } of documents) {
    const bytes = repairDocument(await file.arrayBuffer(), selected);
    const name = uniqueName(file.name.replace(/\.docx$/i, "") + "-cleaned", used, ".docx");
    if (!bundle) return { bytes, name };
    archive.file(name, bytes);
  }
  return { bytes: archive.generate({ type: "uint8array" }), name: "word-cleaned.zip" };
}
