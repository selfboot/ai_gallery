import { parseSafeSvg, parseSvgLength } from "../svgpng/logic";

export const MAX_FILES = 30;
export const MAX_BYTES = 5 * 1024 * 1024;
export const FONT_URL = "/files/svgtopdf/NotoSansSC-Regular.woff";
const IMAGE = /^data:image\/(?:png|jpe?g);base64,[a-z0-9+/=\s]+$/i;
const EXTERNAL_URL = /url\((?!\s*['"]?#)/i;

export function pdfName(name, used) {
  const base = name.replace(/\.svg$/i, "").replace(/[/\\:*?"<>|]/g, "_").trim() || "drawing";
  let pdf = base + ".pdf";
  for (let n = 2; used.has(pdf.toLowerCase()); n++) pdf = base + " (" + n + ").pdf";
  used.add(pdf.toLowerCase());
  return pdf;
}

function canvasLength(svg, axis) {
  // Inline CSS overrides presentation attributes. An explicit zero must
  // not be treated as a missing length and replaced with the viewBox.
  const value = (svg.style.getPropertyValue(axis) || svg.getAttribute(axis) || "").trim();
  if (!value || value === "auto") return 0;
  if (/^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|em|ex|rem|vw|vh)$/i.test(value) && parseFloat(value) > 0) return 0;
  const length = parseSvgLength(value);
  if (!length) throw new Error("size");
  return length;
}

function dimensions(svg) {
  const box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const valid = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
  if (svg.hasAttribute("viewBox") && !valid) throw new Error("size");
  let width = canvasLength(svg, "width");
  let height = canvasLength(svg, "height");
  if (valid) {
    width ||= height ? height * box[2] / box[3] : box[2];
    height ||= width * box[3] / box[2];
  }
  if (!(width >= 1 && height >= 1 && width <= 19200 && height <= 19200)) throw new Error("size");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.style.removeProperty("width");
  svg.style.removeProperty("height");
  // The root isn't positioned relative to another SVG viewport.
  svg.removeAttribute("x");
  svg.removeAttribute("y");
  return { width, height };
}

export function prepareSvg(source) {
  if (new TextEncoder().encode(source).length > MAX_BYTES) throw new Error("large");
  if (/<!ENTITY/i.test(source)) throw new Error("invalid");
  const xml = new DOMParser().parseFromString(source, "image/svg+xml");
  if (xml.documentElement.localName !== "svg" || xml.querySelector("parsererror")) {
    throw new Error("invalid");
  }
  if (xml.querySelector("foreignObject")) throw new Error("foreign");
  const svg = parseSafeSvg(source);
  const size = dimensions(svg);
  const warnings = new Set();
  if (xml.querySelector("script, animate, animateTransform, animateMotion, set") ||
      xml.querySelectorAll("use").length !== svg.querySelectorAll("use").length) warnings.add("removed");
  if (svg.querySelector("filter, [filter]") || /filter\s*:/i.test(source)) warnings.add("effects");
  // Never insert source markup into the page. The converter only receives
  // fragment references and embedded PNG/JPEG images, never resource URLs.
  for (const node of [svg, ...svg.querySelectorAll("*")]) {
    const image = node.localName === "image";
    const href = node.getAttribute("href") || node.getAttribute("xlink:href");
    if (image && !IMAGE.test(href)) throw new Error("external");
    if (href && !image && !href.startsWith("#")) warnings.add("removed");
    node.removeAttribute("href");
    node.removeAttribute("xlink:href");
    if (image) node.setAttribute("href", href.replace(/\s/g, ""));
    else if (href?.startsWith("#") && node.localName !== "a") node.setAttribute("href", href);
    if (node.localName === "style") {
      // Font exports often share a stylesheet with local alignment and
      // paint rules. Remove the resource rules without losing those styles.
      const local = node.textContent.replace(/@font-face\s*\{[^{}]*\}|@import\s+[^;{}]*;/gi, "");
      if (local !== node.textContent) warnings.add("removed");
      if (/@import|@font-face/i.test(local) || EXTERNAL_URL.test(local)) {
        node.remove();
        warnings.add("removed");
      } else {
        node.textContent = local;
      }
      continue;
    }
    for (const { name, value } of Array.from(node.attributes)) {
      if (name !== "href" && EXTERNAL_URL.test(value)) {
        node.removeAttribute(name);
        warnings.add("removed");
      }
    }
  }
  for (const node of svg.querySelectorAll("text, path, polygon, polyline")) {
    const value = node.localName === "text" ? node.textContent : node.getAttribute(node.localName === "path" ? "d" : "points");
    if (!value?.trim()) node.remove();
  }
  const shapes = svg.querySelectorAll("path, rect, line, circle, ellipse, polyline, polygon, image, text, use");
  if (![...shapes].some(node => !node.closest("defs, symbol, clipPath, mask, marker, pattern"))) throw new Error("invalid");
  if (svg.querySelector("image")) warnings.add("bitmap");
  const text = Array.from(svg.querySelectorAll("text"), node => node.textContent).join("");
  const chars = [...new Set(text.replace(/\s/g, ""))].join("");
  return { ...size, source: new XMLSerializer().serializeToString(svg), chars, warnings: [...warnings] };
}

// Check horizontal text runs in the exported PDF, in PDF points. Rotated
// labels need visual inspection, since their axis-aligned bounds differ.
export function hasOverflow(items, width, height) {
  return items.some(({ str, transform, width: advance }) => {
    if (!str?.trim() || !transform) return false;
    const [a, b, c, , x, y] = transform;
    if (b || c || a <= 0) return false;
    return x < -1 || y < -1 || x + advance > width + 1 || y > height + 1;
  });
}

export function layout({ width, height }, paper = "original", margin = 0) {
  const w = width * 0.75;
  const h = height * 0.75;
  if (paper === "original") return { size: [w, h], x: 0, y: 0, scale: 1 };
  const size = paper === "a4" ? [210 * 72 / 25.4, 297 * 72 / 25.4] : [612, 792];
  if (width > height) size.reverse();
  const pad = margin * 72 / 25.4;
  const scale = Math.min((size[0] - pad * 2) / w, (size[1] - pad * 2) / h);
  return { size, x: (size[0] - w * scale) / 2, y: (size[1] - h * scale) / 2, scale };
}
