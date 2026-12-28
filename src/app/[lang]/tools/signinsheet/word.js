import PizZip from "pizzip";
import { textUnits } from "./sheetLayout.js";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
  .map(side => `<w:${side} w:val="single" w:sz="4" w:color="8793A3"/>`).join("");

// Both Office formats use XML 1.0. Remove illegal control characters and
// unpaired surrogates without splitting valid non-BMP characters.
export function officeText(text) {
  return text.replace(/[\p{Cs}\uFFFE\uFFFF]|(?![\t\r\n])\p{Cc}/gu, "");
}

// Office normally wraps Latin text at spaces. Size two-line cells against
// the widest line at the best word boundary so a third line isn't clipped.
export function fontSize(text, preferred, width = 525, lines = 1) {
  const units = value => textUnits(value) + (value.match(/[mw]/g)?.length || 0) * 0.25;
  let longest = units(text) / lines;
  if (lines === 2 && text.includes(" ")) {
    longest = Math.min(...Array.from(text.matchAll(/ /g), ({ index }) =>
      Math.max(units(text.slice(0, index)), units(text.slice(index + 1)))));
  }
  const fit = Math.floor(2 * (width - 7) / Math.max(1, longest)) / 2;
  return Math.max(7, Math.min(preferred, fit));
}

function paragraph(text, size, { bold, line, after = 0, before = 0, pageBreak }) {
  const escaped = officeText(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<w:p><w:pPr>${pageBreak ? "<w:pageBreakBefore/>" : ""}<w:wordWrap w:val="0"/>
    <w:spacing w:before="${before * 20}" w:after="${after * 20}" w:line="${line * 20}" w:lineRule="exact"/>
    <w:jc w:val="center"/></w:pPr><w:r><w:rPr>
    <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei"/>${bold ? "<w:b/>" : ""}
    <w:color w:val="1F2937"/><w:sz w:val="${size * 2}"/></w:rPr>
    <w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`;
}

function table({ rows, columns, capacity }) {
  // Word dimensions are in twentieths of a point (twips).
  const widths = columns.map(c => Math.round(c.width * 105));
  const grid = widths.map(width => `<w:gridCol w:w="${width}"/>`).join("");
  function row(values, header) {
    const height = header ? 26 : 640 / capacity;
    const cells = values.map((text, i) => {
      const size = fontSize(text, 10.5, widths[i] / 20, 2);
      return `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>
        ${header ? '<w:shd w:val="clear" w:fill="E5E7EB"/>' : ""}<w:vAlign w:val="center"/></w:tcPr>
        ${paragraph(text, size, { bold: header, line: size + 2 })}</w:tc>`;
    }).join("");
    return `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${Math.round(height * 20)}" w:hRule="exact"/>
      ${header ? "<w:tblHeader/>" : ""}</w:trPr>${cells}</w:tr>`;
  }
  return `<w:tbl><w:tblPr><w:tblW w:w="10500" w:type="dxa"/><w:jc w:val="center"/>
    <w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/>
    <w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar>
    </w:tblPr><w:tblGrid>${grid}</w:tblGrid>${row(columns.map(c => c.label), true)}
    ${rows.map(values => row(values, false)).join("")}</w:tbl>`;
}

function pageXml(page, index) {
  const { title, meta, subheading, footer } = page;
  return paragraph(title, fontSize(title, 18), { bold: true, pageBreak: index > 0, line: 24, after: 4 }) +
    paragraph(meta, fontSize(meta, 10.5), { line: 15, after: 4 }) +
    (subheading ? paragraph(subheading, fontSize(subheading, 11), { bold: true, line: 15, after: 4 }) : "") +
    table(page) +
    paragraph(footer, fontSize(footer, 9.5), { line: 12, before: 6 });
}

export function createWord(pages) {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`);
  zip.file("_rels/.rels", XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships>`);
  zip.file("word/document.xml", XML + `<w:document xmlns:w="${W}"><w:body>${pages.map(pageXml).join("")}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="700" w:right="700" w:bottom="700" w:left="700" w:header="0" w:footer="0" w:gutter="0"/>
    </w:sectPr></w:body></w:document>`);
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}
