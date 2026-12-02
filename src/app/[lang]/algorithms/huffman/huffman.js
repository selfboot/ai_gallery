function drumScore(beat) {
  const line = Array(6).fill(beat).join("，");
  return `鼓手在谱上记下八种声音，咚哒锵嚓叮当沙嗒。开场的六个八拍是${line}。笛声停了，再敲一遍，${line}。最后一排接过鼓槌，${line}。`;
}

function choirRehearsal(notes) {
  const line = Array(5).fill(notes).join(", ");
  return `The choir sang do re mi fa so la ti do to warm up. The altos sang ${line}. The tenors answered ${line}. We closed with ${line}.`;
}

export const EXAMPLES = {
  banana: "BANANA",
  mississippi: "MISSISSIPPI",
  equal: "ABCD",
  unicode: "猫🐾猫鱼猫🐾",
  train: "The last train leaves the station at nine. One light stays on above the platform. The guard folds his paper, checks the clock and waves as the last carriage rolls out into the rain.",
  garden: "Every morning we water the garden. The beans climb the fence, the bees visit the beans, and the little green leaves turn toward the sun. By evening the water in the barrel is warm.",
  radio: "This is river radio. Rain at the bridge, rain at the mill. This is river radio. Wind at the bridge, wind at the mill. At noon the rain stops and the river runs clear.",
  ferry: "清早，河上的雾还没有散。渡船靠在岸边，船头挂着一盏灯。第一班船载着卖菜的人过河，第二班船载着上学的孩子过河。等到河上的雾散了，船又回到岸边，那盏灯已经熄了。",
  teahouse: "雨落在茶馆的屋檐上，一滴接着一滴。屋里的人听雨，窗边的人倒茶。茶凉了再添热水，雨停了又落下来。到了傍晚，窗边只剩一壶茶，屋檐上还挂着最后一滴雨。",
  lanterns: "山下有一条小路，路边有一排灯。天亮时，人们沿着小路上山；天黑时，人们沿着小路回家。第一盏灯照着桥，第二盏灯照着树，最后一盏灯照着等在门口的人。",
  drumMix: drumScore("咚哒锵嚓叮当沙嗒"),
  drumPulse: drumScore("咚咚咚咚咚咚咚哒"),
  choirScale: choirRehearsal("do re mi fa so la ti do"),
  choirHum: choirRehearsal("mm mm mm mm mm mm mm mm"),
};

export const COMPARISON_PAIRS = {
  zh: { examples: ["drumMix", "drumPulse"], symbol: "咚" },
  en: { examples: ["choirScale", "choirHum"], symbol: "m" },
};

export const EXAMPLE_GROUPS = {
  short: ["banana", "mississippi", "equal", "unicode"],
  comparison: Object.values(COMPARISON_PAIRS).flatMap(pair => pair.examples),
  english: ["train", "garden", "radio"],
  chinese: ["ferry", "teahouse", "lanterns"],
};
export const MAX_LENGTH = 512;
export const MAX_SYMBOLS = 64;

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
  const bySymbol = new Map(leaves.map(node => [node.symbol, node]));
  const encodingSteps = [{ node: root, written: 0 }];
  let written = 0;
  const words = symbols.map(symbol => {
    const leaf = bySymbol.get(symbol);
    written += leaf.code.length;
    encodingSteps.push({ node: leaf.id, written });
    return leaf.code;
  });
  const bits = words.join("");
  const fixedWidth = Math.max(1, Math.ceil(Math.log2(leaves.length)));
  return {
    text, nodes, leaves, root, frames, words, bits, fixedWidth, encodingSteps,
    utf8Bytes: new Blob([text]).size,
    decoded: traceDecoding(nodes, root, bits),
  };
}

export function compressionStats(model, baseline) {
  const original = baseline === "utf8" ? model.utf8Bytes * 8 : model.words.length * model.fixedWidth;
  const encoded = model.bits.length;
  return {
    original, encoded,
    ratio: original / encoded,
    savedPercent: (original - encoded) * 100 / original,
    average: encoded / model.words.length,
  };
}
