import { layoutEdgeWeights } from "../edgeWeights";
import { sortEdges } from "../kruskal";
import { generateRandomGraph } from "../randomGraph";

test("all 261 two-digit weights fit between the vertices in a phone overview", () => {
  const bounds = { width: 302, height: 363, radius: 7, fontSize: 8, compact: true };
  const graph = generateRandomGraph(100, "dense", () => 0.5);
  const nodes = graph.nodes.map((id, i) => ({ id, x: graph.positions[i][0] * bounds.width, y: graph.positions[i][1] * bounds.height }));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const edges = sortEdges(graph.edges).map(edge => ({ ...edge, a: byId.get(edge.from), b: byId.get(edge.to) }));
  const labels = layoutEdgeWeights(edges, nodes, bounds).map(edge => edge.label);
  expect(labels).toHaveLength(261);
  expect(labels.some((a, i) => labels.slice(0, i).some(b =>
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2
  ))).toBe(false);
  expect(labels.some(label => nodes.some(node => {
    const dx = Math.max(0, Math.abs(label.x - node.x) - label.width / 2);
    const dy = Math.max(0, Math.abs(label.y - node.y) - label.height / 2);
    return Math.hypot(dx, dy) < bounds.radius;
  }))).toBe(false);
});

test("weights retain their signs and stay inside the canvas when vertices coincide at a corner", () => {
  const bounds = { width: 302, height: 363, radius: 16, fontSize: 13, compact: false };
  const nodes = ["A", "B", "C"].map(id => ({ id, x: 18, y: 18 }));
  const [a, b, c] = nodes;
  const weights = layoutEdgeWeights([{ a, b, weight: -999 }, { a, b: c, weight: 0 }, { a: b, b: c, weight: 999 }], nodes, bounds);
  expect(weights.map(edge => edge.weight)).toEqual([-999, 0, 999]);
  expect(weights[0].label.width).toBeGreaterThan(weights[2].label.width);
  for (const { label } of weights) {
    expect(label.x - label.width / 2).toBeGreaterThanOrEqual(0);
    expect(label.y - label.height / 2).toBeGreaterThanOrEqual(0);
    expect(label.x + label.width / 2).toBeLessThanOrEqual(bounds.width);
    expect(label.y + label.height / 2).toBeLessThanOrEqual(bounds.height);
    expect([label.anchorX, label.anchorY]).toEqual([18, 18]);
  }
});
