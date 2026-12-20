import temml from "temml";
import { parse } from "../wordRepair";
import { escapeXml } from "./wordStyles";

// Convert the supported MathML structures into editable Word math. Unsupported
// notation falls back as a whole so no operand silently disappears.
function convert(node) {
  const parts = Array.from(node.children, convert);
  const [a, b, c] = parts;
  switch (node.localName) {
    case "math":
    case "mrow":
    case "mstyle":
      return parts.join("");
    case "mi":
    case "mn":
    case "mo":
    case "mtext":
    case "ms":
      return '<m:r><m:t xml:space="preserve">' + escapeXml(node.textContent) + '</m:t></m:r>';
    case "mspace":
      return node.getAttribute("width") === "0pt" ? "" : "<m:r><m:t> </m:t></m:r>";
    case "mfrac":
      if (node.getAttribute("linethickness")?.startsWith("0")) break;
      return "<m:f><m:num>" + a + "</m:num><m:den>" + b + "</m:den></m:f>";
    case "msup":
      return "<m:sSup><m:e>" + a + "</m:e><m:sup>" + b + "</m:sup></m:sSup>";
    case "msub":
      return "<m:sSub><m:e>" + a + "</m:e><m:sub>" + b + "</m:sub></m:sSub>";
    case "msubsup":
      return "<m:sSubSup><m:e>" + a + "</m:e><m:sub>" + b + "</m:sub><m:sup>" + c + "</m:sup></m:sSubSup>";
    case "msqrt":
      return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>' + parts.join("") + "</m:e></m:rad>";
    case "mroot":
      return "<m:rad><m:deg>" + b + "</m:deg><m:e>" + a + "</m:e></m:rad>";
  }
  throw new Error("unsupported_math");
}

export function equation(tex) {
  const math = temml.renderToString(tex, { xml: true, throwOnError: true, trust: false, maxExpand: 500 });
  const body = convert(parse(math).documentElement);
  if (!body) throw new Error("empty_math");
  return "<m:oMath>" + body + "</m:oMath>";
}
