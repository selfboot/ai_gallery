import PDFDocument from "pdfkit";
import { toBytes } from "pdfkit/output";
import svgToPdf from "svg-to-pdfkit";

export async function renderPdf(drawing, page, font) {
  const doc = new PDFDocument({ size: page.size, margin: 0, font: null });
  const warnings = new Set(drawing.warnings);
  let missing = "";
  if (drawing.chars) {
    try {
      doc.registerFont("Drawing", font).font("Drawing");
      // PDFKit's embedded font wraps the fontkit face used for subsetting.
      const face = doc._font.font;
      missing = [...drawing.chars].filter(c => !face.hasGlyphForCodePoint(c.codePointAt(0))).join("");
      if (missing) warnings.add("missing");
    } catch {
      throw new Error("font");
    }
  }
  doc.translate(page.x, page.y).scale(page.scale);
  svgToPdf(doc, drawing.source, 0, 0, {
    width: drawing.width * 0.75,
    height: drawing.height * 0.75,
    fontCallback: (_family, bold, italic, options) => {
      options.fauxBold = bold;
      options.fauxItalic = italic;
      return "Drawing";
    },
    imageCallback: href => /^data:image\/(?:png|jpe?g);base64,/i.test(href) ? href : null,
    warningCallback: message => {
      if (/failed to open font/i.test(message)) throw new Error("font");
      if (/failed to open image/i.test(message)) throw new Error("badImage");
      warnings.add("partial");
    },
  });
  const output = toBytes(doc);
  doc.end();
  return { bytes: await output, size: page.size, warnings: [...warnings], missing: missing.slice(0, 80) };
}
