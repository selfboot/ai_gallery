import PizZip from "pizzip";
import { parse, child, value } from "../wordRepair";
import { choosePreferredTableStyleId, inferParagraphRole } from "../wordformat/styleRoles";

export const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export const roles = ["normal", "heading1", "heading2", "heading3", "heading4", "heading5", "heading6", "quote", "code"];

export function escapeXml(input) {
  return String(input).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const a4 = { width: 11906, height: 16838, top: 1440, right: 1440, bottom: 1440, left: 1440 };

export function readTemplate(bytes) {
  const zip = new PizZip(bytes);
  const doc = parse(zip.file("word/document.xml").asText()).documentElement;
  const styles = parse(zip.file("word/styles.xml").asText()).documentElement;
  const manifest = parse(zip.file("[Content_Types].xml").asText());
  const docx = Array.from(manifest.documentElement.children).some((entry) =>
    entry.getAttribute("PartName") === "/word/document.xml" &&
    entry.getAttribute("ContentType") === "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml");
  const body = child(doc, "body");
  if (!docx || doc.namespaceURI !== W || !body || styles.namespaceURI !== W || styles.localName !== "styles") {
    throw new Error("invalid_template");
  }

  const paragraphs = [];
  const tables = [];
  const mapping = {};
  const ids = new Set();
  for (const node of styles.children) {
    if (node.localName !== "style") continue;
    const styleId = value(node, "styleId");
    if (!styleId) continue;
    ids.add(styleId);
    const name = value(child(node, "name")) || styleId;
    if (value(node, "type") === "table") tables.push({ styleId, name });
    if (value(node, "type") !== "paragraph") continue;
    const isDefault = ["1", "true", "on"].includes(value(node, "default"));
    const outlineLevel = value(child(child(node, "pPr"), "outlineLvl")) ?? "";
    const role = inferParagraphRole({ styleId, name, outlineLevel, isDefault }) ||
      (/^(code|source code|markdown code|代码|源代码)$/i.test(name) ? "code" : "");
    if (roles.includes(role) && (!mapping[role] || isDefault)) mapping[role] = styleId;
    const run = child(node, "rPr");
    const color = value(child(run, "color"));
    const points = Number(value(child(run, "sz"))) / 2;
    const preview = {};
    if (/^[0-9a-f]{6}$/i.test(color)) preview.color = "#" + color;
    if (points > 0) preview.fontSize = Math.max(10, Math.min(42, points * 4 / 3));
    paragraphs.push({ styleId, name, preview });
  }
  if (!paragraphs.length) throw new Error("no_paragraph_styles");
  mapping.table = choosePreferredTableStyleId(tables);
  // Only take formatting. Never copy template body text, headers, attachments,
  // document relationships or numbering IDs into a new document.
  for (const node of Array.from(styles.getElementsByTagNameNS(W, "numPr"))) node.remove();
  const section = child(body, "sectPr");
  const size = child(section, "pgSz");
  const margins = child(section, "pgMar");
  const page = { ...a4 };
  for (const [key, attr] of [["width", "w"], ["height", "h"]]) {
    const n = Number(value(size, attr));
    if (Number.isInteger(n) && n > 0) page[key] = n;
  }
  for (const key of ["top", "right", "bottom", "left"]) {
    const raw = value(margins, key);
    if (raw && Number.isInteger(Number(raw))) page[key] = Number(raw);
  }
  const theme = zip.file("word/theme/theme1.xml")?.asText();
  if (theme) parse(theme);
  return { styles, paragraphs, tables, mapping, page, ids, theme };
}

export function documentStyles(template, overrides) {
  const mapping = { ...template?.mapping, ...overrides };
  const page = template?.page || a4;
  const base = template?.styles.cloneNode(true) || parse('<w:styles xmlns:w="' + W + '"/>').documentElement;
  const additions = [];
  for (const role of roles) {
    if (mapping[role]) continue;
    let id = "MD" + role;
    while (template?.ids.has(id)) id += "_";
    mapping[role] = id;
    const heading = role.startsWith("heading");
    const level = Number(role.at(-1));
    let name = heading ? "heading " + level : role === "normal" ? "Normal" : "Markdown " + role;
    while (template?.paragraphs.some((s) => s.name.toLowerCase() === name.toLowerCase())) name = "Markdown " + name;
    let pPr = "";
    let rPr = "";
    if (role === "normal") {
      pPr = '<w:spacing w:after="140" w:line="320" w:lineRule="auto"/>';
      rPr = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei"/><w:color w:val="1E293B"/><w:sz w:val="22"/>';
    } else if (heading) {
      pPr = '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="' + (level - 1) + '"/>';
      rPr = '<w:b/><w:color w:val="1E3A5F"/><w:sz w:val="' + [40, 32, 28, 26, 24, 22][level - 1] + '"/>';
    } else if (role === "quote") {
      pPr = '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="93C5FD"/></w:pBdr><w:ind w:left="320"/>';
      rPr = '<w:color w:val="475569"/>';
    } else {
      pPr = '<w:shd w:fill="F1F5F9"/><w:spacing w:before="100" w:after="140" w:line="260" w:lineRule="auto"/>';
      rPr = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="19"/>';
    }
    const based = role === "normal" ? "" : '<w:basedOn w:val="' + escapeXml(mapping.normal) + '"/>';
    additions.push('<w:style w:type="paragraph" w:styleId="' + id + '"' +
      (!template && role === "normal" ? ' w:default="1"' : "") + '><w:name w:val="' + name + '"/>' + based +
      '<w:qFormat/><w:pPr>' + pPr + '</w:pPr><w:rPr>' + rPr + '</w:rPr></w:style>');
  }
  const extras = parse('<w:styles xmlns:w="' + W + '">' + additions.join("") + '</w:styles>');
  for (const style of Array.from(extras.documentElement.children)) base.appendChild(base.ownerDocument.importNode(style, true));
  const styles = XML + new XMLSerializer().serializeToString(base);
  const landscape = page.width > page.height ? ' w:orient="landscape"' : "";
  const section = '<w:sectPr><w:pgSz w:w="' + page.width + '" w:h="' + page.height + '"' + landscape +
    '/><w:pgMar w:top="' + page.top + '" w:right="' + page.right + '" w:bottom="' + page.bottom +
    '" w:left="' + page.left + '" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>';
  return { styles, mapping, section, theme: template?.theme,
    width: Math.max(720, page.width - page.left - page.right),
    height: Math.max(720, page.height - page.top - page.bottom) };
}
