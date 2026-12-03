import { vertexNames } from "./kruskal";

export const randomVertexCounts = Array.from({ length: vertexNames.length - 3 }, (_, i) => i + 4);
export const edgeDensities = { sparse: 0.25, medium: 0.6, dense: 1 };

export function generateRandomGraph(count, density, random = Math.random) {
  if (!randomVertexCounts.includes(count) || !Object.hasOwn(edgeDensities, density)) {
    throw new RangeError("Unsupported vertex count or edge density");
  }
  const nodes = vertexNames.slice(0, count);
  const positions = [];
  const earlierNeighbors = nodes.map(() => []);
  const rows = Math.ceil(count / Math.ceil(Math.sqrt(count)));
  let above = [];

  // Short local edges and at most one diagonal per cell keep the drawing readable on a phone.
  for (let row = 0; row < rows; row++) {
    const columns = Math.floor(count / rows) + (row < count % rows ? 1 : 0);
    const current = [];
    for (let col = 0; col < columns; col++) {
      const i = positions.length;
      const x = (col + 0.5 + (random() - 0.5) * 0.12) / columns;
      const y = (row + 0.5 + (random() - 0.5) * 0.12) / rows;
      positions.push([x, y]);
      current.push(i);
      if (col > 0) earlierNeighbors[i].push(i - 1);
      if (row > 0) earlierNeighbors[i].push(above[col]);
      if (row > 0 && col > 0) {
        if (random() < 0.5) earlierNeighbors[i].push(above[col - 1]);
        else earlierNeighbors[i - 1].push(above[col]);
      }
    }
    above = current;
  }

  // One edge to an earlier vertex connects each new vertex to the tree rooted at A.
  const tree = [];
  const extra = [];
  for (let i = 1; i < count; i++) {
    const neighbors = earlierNeighbors[i];
    const parent = neighbors[Math.floor(random() * neighbors.length)];
    for (const j of neighbors) {
      const edges = j === parent ? tree : extra;
      edges.push([nodes[j], nodes[i]]);
    }
  }
  const extraCount = Math.floor(extra.length * edgeDensities[density]);
  for (let i = 0; i < extraCount; i++) {
    const pick = i + Math.floor(random() * (extra.length - i));
    [extra[i], extra[pick]] = [extra[pick], extra[i]];
  }
  const edges = tree.concat(extra.slice(0, extraCount)).map(([a, b]) => [a, b, 1 + Math.floor(random() * 99)]);
  return { nodes, edges, positions };
}
