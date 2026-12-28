import PDFDocument from "pdfkit";
import { toBytes } from "pdfkit/output";

// Each printable row has physical dimensions independent of screen size.
export async function createPdf(pages, font) {
  const doc = new PDFDocument({ autoFirstPage: false, size: "A4", margin: 0, font: null });
  doc.registerFont("Sheet", font).font("Sheet");
  const face = doc._font.font;
  const checked = new Set();
  const tableWidth = 525;
  const left = 35;

  function label(text, x, top, width, height, size, bold = false) {
    if (!text) return;
    for (const ch of text) {
      if (checked.has(ch)) continue;
      if (!face.hasGlyphForCodePoint(ch.codePointAt(0))) throw new Error("missingGlyph");
      checked.add(ch);
    }
    const usable = width - 6;
    doc.fontSize(size);
    while (size > 8 && doc.widthOfString(text) > usable) doc.fontSize(--size);
    const lines = [];
    let line = "";
    for (const ch of text) {
      if (doc.widthOfString(line + ch) > usable && line) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
    lines.push(line);
    const step = doc.currentLineHeight();
    if (step * lines.length > height) throw new Error("pdfOverflow");
    let y = top + (height - step * lines.length) / 2;
    doc.fillColor("#111827").strokeColor("#111827").lineWidth(0.3);
    for (const value of lines) {
      doc.text(value, x + (width - doc.widthOfString(value)) / 2, y, {
        lineBreak: false, stroke: bold, fill: true,
      });
      y += step;
    }
  }

  for (const page of pages) {
    doc.addPage();
    label(page.title, left, 24, tableWidth, 35, 18, true);
    label(page.meta, left, 59, tableWidth, 22, 10);
    label(page.subheading, left, 81, tableWidth, 19, 10, true);
    let top = page.subheading ? 105 : 86;
    const rowHeight = 640 / page.capacity;
    const headerHeight = 28;
    doc.rect(left, top, tableWidth, headerHeight).fill("#edf1f6");
    const bottom = top + headerHeight + page.rows.length * rowHeight;
    doc.lineWidth(0.65).strokeColor("#334155");
    doc.rect(left, top, tableWidth, bottom - top);
    let x = left;
    for (const column of page.columns.slice(0, -1)) {
      x += column.width * tableWidth / 100;
      doc.moveTo(x, top).lineTo(x, bottom);
    }
    for (let i = 0; i < page.rows.length; i++) {
      const y = top + headerHeight + i * rowHeight;
      doc.moveTo(left, y).lineTo(left + tableWidth, y);
    }
    doc.stroke();
    const grid = [page.columns.map(column => column.label), ...page.rows];
    grid.forEach((row, i) => {
      const height = i ? rowHeight : headerHeight;
      x = left;
      row.forEach((text, j) => {
        const width = page.columns[j].width * tableWidth / 100;
        label(text, x, top, width, height, 10, !i);
        x += width;
      });
      top += height;
    });
    label(page.footer, left, top + 5, tableWidth, 24, 9);
  }
  const bytes = toBytes(doc);
  doc.end();
  return bytes;
}
