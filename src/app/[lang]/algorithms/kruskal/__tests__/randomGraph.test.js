import { parseEdges, traceKruskal } from "../kruskal";
import { edgeDensities, generateRandomGraph, randomVertexCounts } from "../randomGraph";

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

// Independently find the optimum by growing one tree from A (Prim's algorithm).
function primCost({ nodes, edges }) {
  const reached = new Set([nodes[0]]);
  let cost = 0;
  while (reached.size < nodes.length) {
    let best;
    for (const edge of edges) {
      const [a, b, weight] = edge;
      if (reached.has(a) !== reached.has(b) && (!best || weight < best[2])) best = edge;
    }
    if (!best) return Infinity;
    reached.add(best[0]).add(best[1]);
    cost += best[2];
  }
  return cost;
}

test.each(Object.keys(edgeDensities))("%s graphs are simple, connected and replay to the optimum at every supported size", density => {
  for (const count of randomVertexCounts) {
    const graph = generateRandomGraph(count, density, seededRandom(100 + count));
    const { nodes, edges, positions } = graph;
    expect(nodes).toHaveLength(count);
    expect(edges.length).toBeGreaterThanOrEqual(count - 1);
    expect(parseEdges(count, edges.map(edge => edge.join(" ")).join("\n"))).toEqual({ nodes, edges });
    expect(positions).toHaveLength(count);
    expect(positions.flat().every(value => value > 0 && value < 1)).toBe(true);
    expect(edges.every(([, , w]) => Number.isInteger(w) && w >= 1 && w <= 99)).toBe(true);
    const { sorted, steps } = traceKruskal(graph, { checkAllEdges: true });
    expect(steps.slice(1).map(step => step.edge)).toEqual(sorted);
    const tree = steps.find(step => step.groups.length === 1);
    expect(tree.cost).toBe(primCost(graph));
    expect(tree.chosen).toHaveLength(count - 1);
    for (const step of steps.slice(steps.indexOf(tree) + 1)) {
      expect(step).toMatchObject({ chosen: tree.chosen, cost: tree.cost });
      expect([step.path[0], step.path.at(-1)]).toEqual([step.edge.from, step.edge.to]);
    }
  }
});

test("density changes the number of edges and another draw changes the topology and weights", () => {
  const draw = (density, seed) => generateRandomGraph(24, density, seededRandom(seed));
  const medium = draw("medium", 17);
  const dense = draw("dense", 17);
  for (const count of randomVertexCounts) {
    const sizes = ["sparse", "medium", "dense"].map(density => generateRandomGraph(count, density, seededRandom(17)).edges.length);
    expect(sizes[0]).toBeLessThan(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
  }
  expect(dense.edges).toHaveLength(53);
  const fresh = draw("medium", 18);
  expect(fresh.edges.map(([a, b]) => a + b).sort()).not.toEqual(medium.edges.map(([a, b]) => a + b).sort());
  expect(fresh.edges.map(edge => edge[2])).not.toEqual(medium.edges.map(edge => edge[2]));
});

test("the largest dense map checks 261 unique candidates and ends with a 99-edge tree", () => {
  const graph = generateRandomGraph(100, "dense", seededRandom(42));
  const { steps, sorted } = traceKruskal(graph, { checkAllEdges: true });
  expect(graph.nodes.at(-1)).toBe("CV");
  expect(new Set(sorted.map(edge => edge.id)).size).toBe(261);
  expect(steps).toHaveLength(262);
  expect(steps.at(-1).chosen).toHaveLength(99);
  expect(steps.at(-1).cost).toBe(primCost(graph));
  expect(() => generateRandomGraph(101, "dense")).toThrow(RangeError);
});
