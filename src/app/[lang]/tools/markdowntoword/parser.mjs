import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { visit } from "unist-util-visit";

// Reject ambiguous inline delimiters while the parser can still treat the
// first dollar as text and try the next one as a fresh formula opener.
function mathWithPrices() {
  remarkMath.call(this);
  const math = this.data("micromarkExtensions").at(-1).text["$".charCodeAt(0)];
  const tokenize = math.tokenize;
  math.tokenize = function (effects, ok, nok) {
    const start = this.now();
    return tokenize.call(this, effects, (next) => {
      const raw = this.sliceSerialize({ start, end: this.now() });
      const followedByDigit = next >= 48 && next <= 57;
      const priceBeforeFormula = /\s\$$/.test(raw) && /[a-zA-Z\\({]/.test(String.fromCharCode(next));
      const priceInProse = /^\$\s*[\d,.]+(?:\s+(?:and|to|or)\b|[，；。])/i.test(raw);
      if (/^\$\s*\d/.test(raw) && (followedByDigit || priceBeforeFormula || priceInProse)) {
        return nok(next);
      }
      return ok(next);
    }, nok);
  };
}

const parser = remark().use(remarkGfm).use(mathWithPrices);

export function parseMarkdown(text) {
  const tree = parser.parse(text);
  const definitions = new Map();
  const references = [];
  const imagePaths = new Set();
  visit(tree, (node) => {
    if (node.type === "definition" && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node.url);
    }
    if (node.type === "linkReference" || node.type === "imageReference") references.push(node);
    if (node.type === "image") imagePaths.add(node.url);
  });
  for (const node of references) {
    node.url = definitions.get(node.identifier);
    if (node.type === "imageReference") imagePaths.add(node.url);
  }
  tree.imagePaths = Array.from(imagePaths);
  return tree;
}
