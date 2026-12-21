import PizZip from "pizzip";
import { uniqueName } from "./wordimages/logic";

const MAIN = "word/document.xml";
const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const STRICT = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";

export function parse(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  // Chromium may embed parsererror inside a partially parsed document.
  if (doc.doctype || doc.getElementsByTagNameNS("*", "parsererror").length) throw new Error("Invalid XML");
  return doc;
}

export function child(parent, name) {
  return parent && Array.from(parent.children).find(
    (node) => node.namespaceURI === parent.namespaceURI && node.localName === name
  );
}

export function value(element, name = "val") {
  return element?.getAttributeNS(element.namespaceURI, name);
}

function readXml(part) {
  // PizZip.asText always assumes UTF-8. Detect both UTF-16 byte orders
  // from the BOM or the opening XML delimiter when no BOM is present.
  const bytes = part.asUint8Array();
  const start = (bytes[0] << 8) | bytes[1];
  let encoding = "utf-8";
  if (start === 0xfffe || start === 0x3c00) encoding = "utf-16le";
  if (start === 0xfeff || start === 0x003c) encoding = "utf-16be";
  return parse(new TextDecoder(encoding, { fatal: true }).decode(bytes));
}

export function readWordPackage(zip) {
  const types = readXml(zip.file("[Content_Types].xml"));
  if (!Array.from(types.documentElement.children).some((item) =>
    item.getAttribute("PartName") === "/" + MAIN && item.getAttribute("ContentType") === DOCX
  )) throw new Error("Not a DOCX");
  const doc = readXml(zip.file(MAIN));
  const root = doc.documentElement;
  const body = child(root, "body");
  if (!body || root.localName !== "document" || ![WORD, STRICT].includes(root.namespaceURI)) {
    throw new Error("Invalid Word document");
  }
  return { types, doc, body };
}

function openDocument(bytes, plan, preview) {
  const zip = new PizZip(bytes);
  const { doc, body } = readWordPackage(zip);
  return { zip, doc, findings: plan(body, zip, preview) };
}

export function createWordRepair(plan, suffix) {
  function inspectDocument(bytes) {
    return openDocument(bytes, plan, true).findings.map(({ apply, ...item }) => ({ ...item, editable: !!apply }));
  }

  function repairDocument(bytes, selected) {
    const { zip, doc, findings } = openDocument(bytes, plan, false);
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

  async function exportDocuments(documents, bundle) {
    const archive = new PizZip();
    const used = new Set();
    for (const { file, selected } of documents) {
      const bytes = repairDocument(await file.arrayBuffer(), selected);
      const name = uniqueName(file.name.replace(/\.docx$/i, "") + "-" + suffix, used, ".docx");
      if (!bundle) return { bytes, name };
      archive.file(name, bytes);
    }
    return { bytes: archive.generate({ type: "uint8array" }), name: `word-${suffix}.zip` };
  }
  return { inspectDocument, repairDocument, exportDocuments };
}
