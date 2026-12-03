import { columnLabel } from "@/app/utils/columnLabel";

export const vertexNames = Array.from({ length: 100 }, (_, i) => columnLabel(i + 1));

// Keep equal-weight ties in vertex order: A ... Z, AA ... CV.
function compareVertices(a, b) {
  return a.length - b.length || a.localeCompare(b, "en");
}

export function orderedEndpoints(a, b) {
  return compareVertices(a, b) <= 0 ? [a, b] : [b, a];
}

function edgeId(from, to) {
  return from + "-" + to;
}

export const examples = {
  villages: {
    nodes: [..."ABCD"],
    edges: [["A", "B", 1], ["B", "C", 2], ["A", "C", 3], ["C", "D", 4]],
    positions: [[0.12, 0.70], [0.36, 0.19], [0.60, 0.70], [0.88, 0.40]],
  },
  valley: {
    nodes: [..."ABCDEF"],
    edges: [["A", "B", 3], ["A", "C", 1], ["B", "C", 2], ["B", "D", 5], ["C", "D", 4], ["C", "E", 7], ["D", "E", 6], ["D", "F", 8], ["E", "F", 9]],
    positions: [[0.09, 0.48], [0.32, 0.17], [0.33, 0.78], [0.66, 0.23], [0.65, 0.82], [0.91, 0.49]],
  },
  ties: {
    nodes: [..."ABCD"],
    edges: [["A", "B", 2], ["B", "C", 2], ["C", "D", 2], ["A", "D", 2], ["A", "C", 5]],
    positions: [[0.18, 0.25], [0.81, 0.25], [0.81, 0.75], [0.18, 0.75]],
  },
  islands: {
    nodes: [..."ABCDEF"],
    edges: [["A", "B", 1], ["B", "C", 2], ["A", "C", 3], ["D", "E", 4]],
    positions: [[0.11, 0.64], [0.31, 0.19], [0.47, 0.77], [0.67, 0.29], [0.87, 0.53], [0.74, 0.83]],
  },
};

export function nodePosition(graph, index) {
  if (graph.positions?.[index]) return graph.positions[index];
  if (graph.nodes.length === 1) return [0.5, 0.5];
  if (graph.nodes.length > 24) {
    const columns = Math.ceil(Math.sqrt(graph.nodes.length));
    const rows = Math.ceil(graph.nodes.length / columns);
    return [(index % columns + 0.5) / columns, (Math.floor(index / columns) + 0.5) / rows];
  }
  const angle = -Math.PI / 2 + 2 * Math.PI * index / graph.nodes.length;
  return [0.5 + 0.39 * Math.cos(angle), 0.5 + 0.36 * Math.sin(angle)];
}

export function parseWeight(text) {
  const value = text.trim().normalize("NFKC").replaceAll("−", "-");
  return /^[+-]?\d+$/.test(value) && Math.abs(Number(value)) <= 999 ? Number(value) || 0 : null;
}

export function parseEdges(count, text) {
  const nodes = vertexNames.slice(0, count);
  const edges = [];
  const seen = new Set();
  const lines = text.split(/\r?\n/);
  for (const [index, raw] of lines.entries()) {
    if (!raw.trim()) continue;
    const fields = raw.trim().normalize("NFKC").toUpperCase().split(/[\s,]+/);
    const [from, to, value] = fields;
    const line = index + 1;
    if (fields.length !== 3) return { error: "format", line };
    if (!nodes.includes(from) || !nodes.includes(to)) return { error: "node", line };
    if (from === to) return { error: "loop", line };
    const weight = parseWeight(value);
    if (weight === null) return { error: "weight", line };
    const [a, b] = orderedEndpoints(from, to);
    const id = edgeId(a, b);
    if (seen.has(id)) return { error: "duplicate", line };
    seen.add(id);
    edges.push([a, b, weight]);
  }
  return { nodes, edges };
}

// The accepted edges form a forest, so the route between two connected vertices is unique.
function treePath(neighbors, from, to, previous) {
  if (from === to) return [from];
  for (const next of neighbors.get(from)) {
    if (next === previous) continue;
    const rest = treePath(neighbors, next, to, from);
    if (rest.length) return [from, ...rest];
  }
  return [];
}

export function sortEdges(edges) {
  return edges.map(([a, b, weight]) => {
    const [from, to] = orderedEndpoints(a, b);
    return { from, to, weight, id: edgeId(from, to) };
  }).sort((a, b) => a.weight - b.weight || compareVertices(a.from, b.from) || compareVertices(a.to, b.to));
}

export function traceKruskal({ nodes, edges }, { checkAllEdges = false } = {}) {
  const sorted = sortEdges(edges);
  const parent = new Map(nodes.map(node => [node, node]));
  const size = new Map(nodes.map(node => [node, 1]));
  const neighbors = new Map(nodes.map(node => [node, []]));
  const chosen = [];
  let cost = 0;

  function find(node) {
    if (parent.get(node) !== node) parent.set(node, find(parent.get(node)));
    return parent.get(node);
  }

  function snapshot(edge, path) {
    const groups = new Map();
    for (const node of nodes) {
      const root = find(node);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(node);
    }
    return { edge, path, cost, chosen: [...chosen], groups: [...groups.values()] };
  }

  const steps = [snapshot(null, [])];
  for (const edge of sorted) {
    if (!checkAllEdges && chosen.length === nodes.length - 1) break;
    let a = find(edge.from);
    let b = find(edge.to);
    if (a === b) {
      steps.push({ ...steps.at(-1), edge, path: treePath(neighbors, edge.from, edge.to) });
      continue;
    }
    if (size.get(a) < size.get(b)) [a, b] = [b, a];
    parent.set(b, a);
    size.set(a, size.get(a) + size.get(b));
    neighbors.get(edge.from).push(edge.to);
    neighbors.get(edge.to).push(edge.from);
    chosen.push(edge.id);
    cost += edge.weight;
    steps.push(snapshot(edge, []));
  }
  return { sorted, steps };
}
