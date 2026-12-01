import { exampleFrame, insertKey, ORDER, parseKey, randomUnusedKey, scanRange, searchKey } from "../tree";

const last = frames => frames.at(-1);

// Check both access paths independently: descend through child pointers, then walk the leaf chain.
function checkTree(tree, expected) {
  const depths = new Set();
  const visited = new Set();
  const leaves = [];
  function walk(id, level) {
    expect(visited.has(id)).toBe(false);
    visited.add(id);
    const node = tree.nodes[id];
    expect(node.keys).toEqual([...new Set(node.keys)].sort((a, b) => a - b));
    expect(node.keys.length).toBeLessThan(ORDER);
    if (!node.children) {
      if (id !== tree.root) expect(node.keys.length).toBeGreaterThanOrEqual(2);
      depths.add(level);
      leaves.push(id);
      return node.keys;
    }
    expect(node.children.length).toBe(node.keys.length + 1);
    expect(node.children.length).toBeGreaterThanOrEqual(2);
    const groups = node.children.map(child => walk(child, level + 1));
    expect(node.keys).toEqual(groups.slice(1).map(keys => keys[0]));
    return groups.flat();
  }
  expect(walk(tree.root, 0)).toEqual(expected);
  expect(depths.size).toBe(1);
  expect(visited.size).toBe(Object.keys(tree.nodes).length);
  for (const [i, id] of leaves.entries()) {
    expect(tree.nodes[id].next).toBe(leaves[i + 1] ?? null);
  }
}

test("the first split copies 25 and keeps the pre-insert and overflow frames intact", () => {
  const original = exampleFrame("split").tree;
  const frames = insertKey(original, 25);
  expect(frames.map(f => f.kind)).toEqual(["startInsert", "leafFull", "splitLeaf", "copyUp"]);
  expect(original.nodes[original.root].keys).toEqual([10, 20, 30]);
  expect(frames[1].tree.nodes[original.root].keys).toEqual([10, 20, 25, 30]);
  const { tree, key, from } = last(frames);
  expect(tree.nodes[tree.root].keys).toEqual([key]);
  expect(tree.nodes[from].keys).toEqual([25, 30]);
  checkTree(tree, [10, 20, 25, 30]);
});

test("splitting the root promotes 70 out of the child index, retaining its leaf entry", () => {
  const frames = insertKey(exampleFrame("cascade").tree, 100);
  const { tree, kind, from, key } = last(frames);
  expect(kind).toBe("moveUp");
  expect(key).toBe(70);
  expect(tree.nodes[from].keys).not.toContain(key);
  expect(tree.nodes[tree.root].keys).toEqual([70]);
  checkTree(tree, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
});

test("a scan descends once, follows the leaf link, includes both endpoints and stops early", () => {
  const tree = exampleFrame("range").tree;
  const trace = scanRange(tree, 18, 28);
  expect(trace.map(f => f.kind)).toEqual(["startRange", "goLeft", "readLeaf", "followLink", "endAbove"]);
  expect(trace[2].hits).toEqual([20]);
  expect(last(trace).hits).toEqual([20, 25]);
  expect(last(scanRange(tree, 25, 25)).hits).toEqual([25]);
  expect(scanRange(tree, 25, 25)[1].kind).toBe("goRight");
  expect(last(scanRange(tree, 11, 19)).hits).toEqual([]);
  expect(last(scanRange(tree, 40, 50)).hits).toEqual([]);
  expect(last(scanRange(exampleFrame("empty").tree, 10, 99)).hits).toEqual([]);
});

const sequence = Array.from({ length: 64 }, (_, i) => i - 32);
test.each([
  ["ascending", sequence],
  ["descending", [...sequence].reverse()],
  ["mixed", sequence.map((_, i) => sequence[(i * 19) % sequence.length])],
])("%s insertions preserve separators, balance, leaf order and search results", (_, inputs) => {
  let tree = exampleFrame("empty").tree;
  const sorted = [];
  for (const key of inputs) {
    tree = last(insertKey(tree, key)).tree;
    sorted.push(key);
    sorted.sort((a, b) => a - b);
    checkTree(tree, sorted);
  }
  for (const key of [-33, -32, -18, 0, 3, 31, 32]) {
    expect(last(searchKey(tree, key)).hits).toEqual(sorted.filter(n => n === key));
    for (const high of [key, key + 1, key + 9, 55]) {
      expect(last(scanRange(tree, key, high)).hits).toEqual(sorted.filter(n => n >= key && n <= high));
    }
  }
  expect(last(insertKey(tree, 0)).kind).toBe("duplicate");
  checkTree(last(insertKey(tree, 0)).tree, sorted);
});

test("input preserves zero, negative keys and safe integer bounds", () => {
  for (const value of ["0", " -27 ", "+4", "9007199254740991"]) expect(parseKey(value)).toBe(Number(value));
  for (const value of ["", "  ", "1.5", "5e1", "abc", "9007199254740992"]) expect(parseKey(value)).toBeNull();
});

test("random insertions still find new keys when the initial range is full", () => {
  let tree = exampleFrame("empty").tree;
  for (let key = 1; key <= 100; key++) tree = last(insertKey(tree, key)).tree;

  for (let i = 0; i < 12; i++) {
    const key = randomUnusedKey(tree);
    expect(Number.isSafeInteger(key)).toBe(true);
    expect(last(searchKey(tree, key)).hits).toEqual([]);
    tree = last(insertKey(tree, key)).tree;
  }
});
