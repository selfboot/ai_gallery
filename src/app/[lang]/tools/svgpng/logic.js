import DOMPurify from "dompurify";

export const SVGPNG_ACCEPT = ".svg,image/svg+xml";

export const OUTPUT_FORMATS = {
  PNG: "png",
  JPG: "jpg",
};

export const DEFAULT_SETTINGS = {
  width: 1024,
  height: 1024,
  scale: 1,
  outputFormat: OUTPUT_FORMATS.PNG,
  backgroundColor: "#ffffff",
  transparentBackground: true,
  quality: 0.92,
};

export function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function parseSafeSvg(svgText) {
  // Reuse the sanitizer's detached DOM instead of reparsing user-controlled text.
  // All consumers, including blob previews/exports, use this sanitized SVG.
  const fragment = DOMPurify.sanitize(String(svgText || "").trim(), {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ["use"],
    FORBID_ATTR: ["xml:base"],
    RETURN_DOM_FRAGMENT: true,
  });
  const svg = fragment.firstElementChild;
  if (fragment.childElementCount !== 1 || svg.localName !== "svg" || svg.namespaceURI !== "http://www.w3.org/2000/svg") {
    throw new Error("invalid_svg");
  }
  // Only reuse elements in this sanitized SVG. Normalize legacy xlink:href
  // and remove both attributes before restoring a single local reference.
  const ids = new Set(Array.from(svg.querySelectorAll("[id]"), (node) => node.id));
  for (const use of svg.querySelectorAll("use")) {
    const ref = use.getAttribute("href") ?? use.getAttribute("xlink:href");
    use.removeAttribute("href");
    use.removeAttribute("xlink:href");
    if (ref?.startsWith("#") && ref.length > 1 && ids.has(ref.slice(1))) {
      use.setAttribute("href", ref);
    } else {
      use.remove();
    }
  }
  return svg;
}

export function getSvgSize(svgText) {
  const fallback = { width: DEFAULT_SETTINGS.width, height: DEFAULT_SETTINGS.height };
  if (!svgText) return fallback;

  try {
    const svg = parseSafeSvg(svgText);

    const width = parseSvgLength(svg.getAttribute("width"));
    const height = parseSvgLength(svg.getAttribute("height"));
    if (width && height) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };

    const viewBox = svg.getAttribute("viewBox");
    if (viewBox) {
      const parts = viewBox.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
        return { width: Math.round(parts[2]), height: Math.round(parts[3]) };
      }
    }
  } catch {
    return fallback;
  }

  return fallback;
}

const unitPixels = { px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 };

export function parseSvgLength(value) {
  // Relative lengths need the viewBox. Keep fractional CSS pixels until
  // rasterization so physical dimensions do not distort the aspect ratio.
  const match = String(value).trim().match(/^\+?(\d*\.?\d+(?:e[+-]?\d+)?)(px|pt|pc|in|cm|mm|q)?$/i);
  if (!match) return 0;
  const number = Number(match[1]) * unitPixels[match[2]?.toLowerCase() || "px"];
  return Number.isFinite(number) && number > 0 ? number : 0;
}

export function validateSvg(svgText) {
  const text = String(svgText || "").trim();
  if (!text) return { valid: false, error: "empty" };
  try {
    parseSafeSvg(text);
    return { valid: true, error: "" };
  } catch {
    return { valid: false, error: "invalid" };
  }
}

export function getMimeType(format) {
  return format === OUTPUT_FORMATS.JPG ? "image/jpeg" : "image/png";
}

export function getFileName(format) {
  return format === OUTPUT_FORMATS.JPG ? "converted-svg.jpg" : "converted-svg.png";
}

export function makeSvgBlobUrl(svgText) {
  const clean = new XMLSerializer().serializeToString(parseSafeSvg(svgText));
  return URL.createObjectURL(new Blob([clean], { type: "image/svg+xml;charset=utf-8" }));
}
