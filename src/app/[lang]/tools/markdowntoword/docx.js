import PizZip from "pizzip";
import { uniqueName } from "../wordimages/logic";
import { W, XML, escapeXml as esc } from "./wordStyles";
import { localImage, unambiguousFiles } from "./images";
import { equation } from "./math";

const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";
const MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.";
const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
  .map((side) => `<w:${side} w:val="single" w:sz="4" w:color="CBD5E1"/>`).join("");

function run(text, props = "") {
  const fragments = text.split(/(\n|\t)/).map((part) => {
    if (part === "\n") return "<w:br/>";
    if (part === "\t") return "<w:tab/>";
    return part ? '<w:t xml:space="preserve">' + esc(part) + '</w:t>' : "";
  });
  return "<w:r>" + (props ? "<w:rPr>" + props + "</w:rPr>" : "") + fragments.join("") + "</w:r>";
}

function picture(id, relId, alt, image, maxWidth, maxHeight) {
  // Fit the printable area in EMUs, with 96 source pixels per inch.
  const scale = Math.min(9525, maxWidth * 635 / image.width, maxHeight * 635 / image.height);
  const extent = `cx="${Math.round(image.width * scale)}" cy="${Math.round(image.height * scale)}"`;
  return `<w:r><w:drawing><wp:inline><wp:extent ${extent}/><wp:docPr id="${id}" name="Image ${id}" descr="${esc(alt)}"/>
    <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
    <pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Image ${id}"/><pic:cNvPicPr/></pic:nvPicPr>
    <pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
    <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${extent}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
    </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function numbering(lists) {
  const definitions = lists.map(({ id, ordered, start, indent }) =>
    `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0">
    <w:start w:val="${start}"/><w:numFmt w:val="${ordered ? "decimal" : "bullet"}"/>
    <w:lvlText w:val="${ordered ? "%1." : "•"}"/><w:lvlJc w:val="left"/>
    <w:pPr><w:tabs><w:tab w:val="num" w:pos="${indent}"/></w:tabs><w:ind w:left="${indent}" w:hanging="360"/></w:pPr>
    </w:lvl></w:abstractNum>`).join("");
  const instances = lists.map(({ id }) =>
    `<w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`).join("");
  return XML + `<w:numbering xmlns:w="${W}">${definitions}${instances}</w:numbering>`;
}

export function toDocx(tree, layout, files = [], images = new Map()) {
  const zip = new PizZip();
  const warnings = new Set();
  const relationships = [];
  const lists = [];
  const media = new Map();
  const available = unambiguousFiles(files, [tree]);
  let drawingId = 0;
  const { mapping } = layout;

  function relate(type, target, external = false) {
    const id = "rId" + (relationships.length + 1);
    relationships.push(`<Relationship Id="${id}" Type="${R}/${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ""}/>`);
    return id;
  }

  function inline(nodes, props = "", width = layout.width) {
    return nodes.map((node) => {
      const nested = (extra = "") => inline(node.children || [], props + extra, width);
      const url = node.url;
      switch (node.type) {
        case "text": return run(node.value, props);
        case "break": return "<w:r><w:br/></w:r>";
        case "strong": return nested("<w:b/>");
        case "emphasis": return nested("<w:i/>");
        case "delete": return nested("<w:strike/>");
        case "inlineCode": return run(node.value, '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' + props + '<w:shd w:fill="EFF3F8"/>');
        case "link":
        case "linkReference": {
          if (!/^(https?:\/\/|mailto:)/i.test(url)) return nested() + (url ? run(" (" + url + ")") : "");
          const id = relate("hyperlink", url, true);
          return `<w:hyperlink r:id="${id}">${nested('<w:color w:val="1D4ED8"/><w:u w:val="single"/>')}</w:hyperlink>`;
        }
        case "image":
        case "imageReference": {
          const file = localImage(url, available);
          const image = images.get(file);
          if (!image) {
            warnings.add("images");
            return run(`![${node.alt || ""}](${url || ""})`, props);
          }
          if (!media.has(file)) {
            const path = `media/image${media.size + 1}.${image.ext}`;
            zip.file("word/" + path, image.bytes);
            media.set(file, relate("image", path));
          }
          return picture(++drawingId, media.get(file), node.alt || "", image, width, layout.height);
        }
        case "math":
        case "inlineMath": {
          try {
            return equation(node.value);
          } catch {
            warnings.add("math");
            const delimiter = node.type === "math" ? "$$" : "$";
            return run(delimiter + node.value + delimiter, props);
          }
        }
        case "footnoteReference": return run("[^" + node.identifier + "]", props);
        case "html": return run(node.value.replace(/<br\s*\/?>/gi, "\n"), props);
        default: return node.children ? nested() : run(node.value || "", props);
      }
    }).join("");
  }

  function paragraph(content, role = "normal", properties = "") {
    return `<w:p><w:pPr><w:pStyle w:val="${esc(mapping[role])}"/>${properties}</w:pPr>${content}</w:p>`;
  }

  function table(node) {
    const columns = Math.max(...node.children.map((row) => row.children.length));
    const width = Math.max(1, Math.floor(layout.width / columns));
    const style = mapping.table ? `<w:tblStyle w:val="${esc(mapping.table)}"/>` : "";
    const rows = node.children.map((row, index) => {
      const cells = Array.from({ length: columns }, (_, i) => {
        const shade = index === 0 && !style ? '<w:shd w:fill="DBEAFE"/>' : "";
        const align = node.align[i] ? `<w:jc w:val="${node.align[i]}"/>` : "";
        const text = inline(row.children[i]?.children || [], index ? "" : "<w:b/>", Math.max(1, width - 220));
        return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${shade}</w:tcPr>${paragraph(text, "normal", align)}</w:tc>`;
      }).join("");
      return "<w:tr>" + (!index ? "<w:trPr><w:tblHeader/></w:trPr>" : "") + cells + "</w:tr>";
    }).join("");
    return `<w:tbl><w:tblPr>${style}<w:tblW w:w="5000" w:type="pct"/>${style ? "" : "<w:tblBorders>" + borders + "</w:tblBorders>"}
      <w:tblLook w:val="04A0" w:firstRow="1"/></w:tblPr><w:tblGrid>${('<w:gridCol w:w="' + width + '"/>').repeat(columns)}</w:tblGrid>${rows}</w:tbl><w:p/>`;
  }

  function list(node, depth) {
    const id = lists.length + 1;
    const indent = Math.min(depth + 1, 9) * 480;
    lists.push({ id, ordered: node.ordered, start: node.start ?? 1, indent });
    return node.children.map((item) => {
      const first = item.children[0];
      const task = item.checked == null ? "" : run(item.checked ? "☑ " : "☐ ");
      const marker = task && !node.ordered ? `<w:ind w:left="${indent}" w:hanging="360"/>`
        : `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id}"/></w:numPr>`;
      const quoted = first?.type === "blockquote";
      const lead = quoted ? first.children[0] : first;
      const text = lead?.type === "paragraph" || lead?.type === "heading";
      const role = lead?.type === "heading" ? "heading" + lead.depth : quoted ? "quote" : "normal";
      const head = paragraph(task + (text ? inline(lead.children) : ""), role, marker);
      const rest = quoted && text ? blocks(first.children.slice(1), depth + 1, true) : "";
      return head + rest + blocks(item.children.slice(text ? 1 : 0), depth + 1);
    }).join("");
  }

  function blocks(nodes, depth = 0, quote = false) {
    return nodes.map((node) => {
      switch (node.type) {
        case "heading": return paragraph(inline(node.children), "heading" + node.depth);
        case "paragraph": return paragraph(inline(node.children), quote ? "quote" : "normal",
          depth ? `<w:ind w:left="${Math.min(depth, 9) * 480}"/>` : "");
        case "blockquote": return blocks(node.children, depth, true);
        case "list": return list(node, depth);
        case "code": return paragraph(run(node.value), "code");
        case "math": return paragraph(inline([node]), "normal", '<w:jc w:val="center"/>');
        case "table": return table(node);
        case "thematicBreak": return paragraph("", "normal", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:color="CBD5E1"/></w:pBdr>');
        case "footnoteDefinition": return paragraph(run("[^" + node.identifier + "] "), "quote") + blocks(node.children, depth, true);
        case "definition": return "";
        default: return paragraph(inline([node]));
      }
    }).join("");
  }

  const content = blocks(tree.children);
  if (!content) throw new Error("empty");
  const document = `<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
    xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
    xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
    <w:body>${content}${layout.section}</w:body></w:document>`;
  const parts = [
    ["document", "document.xml", MIME + "document.main+xml", XML + document],
    ["styles", "styles.xml", MIME + "styles+xml", layout.styles],
  ];
  if (lists.length) parts.push(["numbering", "numbering.xml", MIME + "numbering+xml", numbering(lists)]);
  if (layout.theme) parts.push(["theme", "theme/theme1.xml", "application/vnd.openxmlformats-officedocument.theme+xml", layout.theme]);
  const overrides = parts.map(([type, path, mime, data]) => {
    if (type !== "document") relate(type, path);
    zip.file("word/" + path, data);
    return `<Override PartName="/word/${path}" ContentType="${mime}"/>`;
  });
  zip.file("[Content_Types].xml", XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>
    <Default Extension="jpg" ContentType="image/jpeg"/>${overrides.join("")}</Types>`);
  zip.file("_rels/.rels", XML + `<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", XML + `<Relationships xmlns="${PKG}">${relationships.join("")}</Relationships>`);
  return { bytes: zip.generate({ type: "uint8array", compression: "DEFLATE" }), warnings: Array.from(warnings) };
}

export async function generateBatch(documents, layout, files, images, parseDocument) {
  const used = new Set();
  const results = [];
  let available = files;
  if (files.length && documents.length > 1) {
    const sources = documents.map(doc => {
      if (doc.imagePaths) return doc;
      try {
        return { imagePaths: parseDocument(doc)?.imagePaths };
      } catch {
        return null;
      }
    });
    available = unambiguousFiles(files, sources);
  }
  // Parse one input at a time and let the browser paint between documents.
  for (const doc of documents) {
    if (documents.length > 1) await new Promise((resolve) => setTimeout(resolve, 0));
    const name = uniqueName(doc.name.replace(/\.(md|markdown|txt)$/i, ""), used, ".docx");
    try {
      const tree = parseDocument(doc);
      if (!tree) throw new Error("empty");
      results.push({ name, ...toDocx(tree, layout, available, images) });
    } catch {
      results.push({ name, error: true });
    }
  }
  return results;
}

export function bundle(results) {
  const zip = new PizZip();
  for (const { name, bytes } of results) if (bytes) zip.file(name, bytes);
  return zip.generate({ type: "blob" });
}
