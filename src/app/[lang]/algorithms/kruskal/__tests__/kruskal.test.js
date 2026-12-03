import { examples, parseEdges, sortEdges, traceKruskal, vertexNames } from "../kruskal";

test("the village trace explains the rejected edge using only previously selected edges", () => {
  const { steps } = traceKruskal(examples.villages);
  expect(steps.map(step => step.cost)).toEqual([0, 1, 3, 3, 7]);
  expect(steps.map(step => step.groups.length)).toEqual([4, 3, 2, 2, 1]);
  expect(steps[3]).toMatchObject({ edge: { id: "A-C" }, path: ["A", "B", "C"], chosen: ["A-B", "B-C"] });
  expect(steps[4].chosen).toEqual(["A-B", "B-C", "C-D"]);
});

test("ties use canonical endpoints and stop as soon as all vertices are connected", () => {
  const { nodes, edges } = examples.ties;
  const trace = traceKruskal({ nodes, edges: [...edges].reverse().map(([a, b, w]) => [b, a, w]) });
  expect(trace).toEqual(traceKruskal(examples.ties));
  expect(trace.sorted).toHaveLength(5);
  expect(trace.steps).toHaveLength(4);
  expect(trace.steps.at(-1)).toMatchObject({ chosen: ["A-B", "A-D", "B-C"], cost: 6 });
});

test("a disconnected graph includes even vertices without edges in its minimum forest", () => {
  expect(traceKruskal(examples.islands).steps.at(-1)).toMatchObject({
    cost: 7, groups: [["A", "B", "C"], ["D", "E"], ["F"]], chosen: ["A-B", "B-C", "D-E"],
  });
  expect(traceKruskal(parseEdges(1, "")).steps).toEqual([{ edge: null, path: [], cost: 0, groups: [["A"]], chosen: [] }]);
  expect(traceKruskal(parseEdges(3, "")).steps[0].groups).toEqual([["A"], ["B"], ["C"]]);
});

test("editing a weight reorders candidates and changes the cycle witness", () => {
  const graph = parseEdges(4, "b a 1\r\nB,C,2\n\nA，C，0\nC D 4");
  const { steps } = traceKruskal(graph);
  expect(steps[3].path).toEqual(["B", "A", "C"]);
  expect(steps.at(-1)).toMatchObject({ cost: 5, chosen: ["A-C", "A-B", "C-D"] });
});

test("all 100 vertex names round-trip with unambiguous edges and stable ties across Z", () => {
  expect(new Set(vertexNames).size).toBe(100);
  expect([0, 25, 26, 51, 52, 77, 78, 99].map(i => vertexNames[i])).toEqual(["A", "Z", "AA", "AZ", "BA", "BZ", "CA", "CV"]);
  const { edges } = parseEdges(100, "BC A 7\nAB C 7\nＣＶ ＡＡ 7\nZ AA 7\nA Z 7");
  expect(sortEdges(edges).map(e => e.id)).toEqual(["A-Z", "A-BC", "C-AB", "Z-AA", "AA-CV"]);
  expect(parseEdges(100, "cv aa 7\nAA CV 4")).toEqual({ error: "duplicate", line: 2 });
  expect(parseEdges(99, "A CV 0")).toEqual({ error: "node", line: 1 });
  expect(parseEdges(100, "A CW 0")).toEqual({ error: "node", line: 1 });
});

test("the editor accepts full-width input and a typographic minus sign", () => {
  expect(parseEdges(2, "Ａ，Ｂ，−２").edges).toEqual([["A", "B", -2]]);
});

test.each([
  ["A B 2\n\nB A 4", "duplicate", 3], ["A B", "format", 1], ["A Z 1", "node", 1],
  ["B B 0", "loop", 1], ["A B 0.5", "weight", 1], ["A B -1000", "weight", 1],
])("invalid edge lists report the actual line: %s", (text, error, line) => {
  expect(parseEdges(4, text)).toEqual({ error, line });
});

// Enumerate all possible spanning forests independently of Kruskal, including disconnected input.
test("matches the cheapest spanning forest for every simple graph on four vertices", () => {
  const nodes = [..."ABCD"];
  const all = [["A", "B", 0], ["A", "C", 2], ["A", "D", -3], ["B", "C", -3], ["B", "D", 1], ["C", "D", 0]];
  function componentCount(edges) {
    const unseen = new Set(nodes);
    let count = 0;
    for (const seed of nodes) {
      if (!unseen.has(seed)) continue;
      count++;
      const queue = [seed];
      unseen.delete(seed);
      while (queue.length) {
        const node = queue.pop();
        for (const [a, b] of edges) {
          if (a === node && unseen.delete(b)) queue.push(b);
          if (b === node && unseen.delete(a)) queue.push(a);
        }
      }
    }
    return count;
  }
  for (let mask = 0; mask < 2 ** all.length; mask++) {
    const edges = all.filter((_, i) => mask & (1 << i));
    const groups = componentCount(edges);
    let minimum = Infinity;
    for (let choice = 0; choice < 2 ** edges.length; choice++) {
      const subset = edges.filter((_, i) => choice & (1 << i));
      if (subset.length === nodes.length - groups && componentCount(subset) === groups) {
        minimum = Math.min(minimum, subset.reduce((sum, edge) => sum + edge[2], 0));
      }
    }
    const result = traceKruskal({ nodes, edges }).steps.at(-1);
    expect(result.cost).toBe(minimum);
    expect(result.chosen).toHaveLength(nodes.length - groups);
  }
});
