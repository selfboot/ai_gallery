export const EXAMPLES = {
  banana: "BANANA",
  mississippi: "MISSISSIPPI",
  equal: "ABCD",
  unicode: "猫🐾猫鱼猫🐾",
};
export const MAX_LENGTH = 256;
export const MAX_SYMBOLS = 16;

export function symbolLabel(symbol) {
  const whitespace = { " ": "␠", "\n": "↵", "\t": "⇥", "\r": "␍" };
  if (whitespace[symbol]) return whitespace[symbol];
  if (/\p{M}/u.test(symbol)) return "◌" + symbol;
  if (/[\p{C}\p{Z}]/u.test(symbol)) return "U+" + symbol.codePointAt(0).toString(16).toUpperCase();
  return symbol;
}

function traceDecoding(nodes, root, bits) {
  const output = [];
  const steps = [{ node: root, count: 0 }];
  let node = nodes[root];
  for (const bit of bits) {
    if (node.symbol === undefined) node = nodes[bit === "0" ? node.left : node.right];
    if (node.symbol !== undefined) output.push(node.symbol);
    steps.push({ node: node.id, count: output.length });
    if (node.symbol !== undefined) node = nodes[root];
  }
  return { output, steps };
}

export function buildHuffman(text) {
  if (!text.length) return { error: "empty" };
  // Each Unicode code point takes at most two UTF-16 code units.
  if (text.length > 2 * MAX_LENGTH) return { error: "long" };
  const symbols = Array.from(text);
  if (symbols.length > MAX_LENGTH) return { error: "long" };
  const counts = new Map();
  for (const symbol of symbols) counts.set(symbol, (counts.get(symbol) || 0) + 1);
  if (counts.size > MAX_SYMBOLS) return { error: "many" };

  const nodes = Array.from(counts, ([symbol, weight], id) => ({ id, symbol, weight, height: 0 }));
  const leaves = [...nodes];
  const compare = (a, b) => nodes[a].weight - nodes[b].weight || a - b;
  const queue = leaves.map(node => node.id).sort(compare);
  const frames = [];
  while (queue.length > 1) {
    const [left, right] = queue;
    const parent = nodes.length;
    frames.push({ kind: "pick", queue: [...queue], left, right, parent, visible: parent });
    nodes.push({
      id: parent, left, right, weight: nodes[left].weight + nodes[right].weight,
      height: 1 + Math.max(nodes[left].height, nodes[right].height),
    });
    queue.splice(0, 2, parent);
    queue.sort(compare);
    frames.push({ kind: "merge", queue: [...queue], left, right, parent, visible: nodes.length });
  }
  const root = queue[0];
  if (!frames.length) frames.push({ kind: "single", queue: [root], visible: 1 });

  let column = 0;
  function mapTree(id, code, path) {
    const node = nodes[id];
    node.path = [...path, id];
    if (node.symbol !== undefined) {
      node.code = code || "0";
      node.column = column++;
    } else {
      mapTree(node.left, code + "0", node.path);
      mapTree(node.right, code + "1", node.path);
      node.column = (nodes[node.left].column + nodes[node.right].column) / 2;
    }
  }
  mapTree(root, "", []);
  const bySymbol = new Map(leaves.map(node => [node.symbol, node.code]));
  const words = symbols.map(symbol => bySymbol.get(symbol));
  const bits = words.join("");
  const fixedWidth = Math.max(1, Math.ceil(Math.log2(leaves.length)));
  return {
    text, nodes, leaves, root, frames, words, bits, fixedWidth,
    decoded: traceDecoding(nodes, root, bits),
  };
}
