// Order is the maximum fanout. Separators equal the smallest key in the child to their right.
export const ORDER = 4;
const capacity = ORDER - 1;

function emptyTree() {
  return { root: 0, nextId: 1, nodes: { 0: { id: 0, keys: [], next: null } } };
}

function copyTree(tree) {
  const nodes = {};
  for (const node of Object.values(tree.nodes)) {
    nodes[node.id] = { ...node, keys: [...node.keys] };
    if (node.children) nodes[node.id].children = [...node.children];
  }
  return { ...tree, nodes };
}

function addNode(tree, fields) {
  const id = tree.nextId++;
  const node = { id, ...fields };
  tree.nodes[id] = node;
  return node;
}

function descend(tree, key, frames) {
  const parents = [];
  let node = tree.nodes[tree.root];
  while (node.children) {
    const upper = node.keys.findIndex(separator => key < separator);
    const slot = upper === -1 ? node.keys.length : upper;
    const child = node.children[slot];
    const kind = slot === 0 ? "goLeft" : slot === node.keys.length ? "goRight" : "goBetween";
    frames.push({
      tree, kind, focus: child, from: node.id, key,
      lower: node.keys[slot - 1], upper: node.keys[slot],
    });
    parents.push(node.id);
    node = tree.nodes[child];
  }
  return { leaf: node, parents };
}

export function insertKey(original, key) {
  const frames = [{ tree: original, kind: "startInsert", focus: original.root, key }];
  const { leaf, parents } = descend(original, key, frames);
  if (leaf.keys.includes(key)) {
    frames.push({ tree: original, kind: "duplicate", focus: leaf.id, key });
    return frames;
  }

  const tree = copyTree(original);
  let node = tree.nodes[leaf.id];
  // Subsequent splits mutate this working tree. Each recorded frame must keep its own state.
  const record = (kind, focus, detail) => frames.push({ tree: copyTree(tree), kind, focus, ...detail });
  const slot = node.keys.findIndex(value => key < value);
  node.keys.splice(slot === -1 ? node.keys.length : slot, 0, key);
  record(node.keys.length > capacity ? "leafFull" : "inserted", node.id, { key });

  while (node.keys.length > capacity) {
    const middle = Math.floor(node.keys.length / 2);
    const separator = node.keys[middle];
    const isLeaf = !node.children;
    let sibling;
    if (isLeaf) {
      sibling = addNode(tree, { keys: node.keys.splice(middle), next: node.next });
      node.next = sibling.id;
    } else {
      const rightKeys = node.keys.splice(middle);
      rightKeys.shift(); // The middle separator moves into the parent.
      sibling = addNode(tree, { keys: rightKeys, children: node.children.splice(middle + 1) });
    }

    let parent = tree.nodes[parents.pop()];
    if (parent) {
      const index = parent.children.indexOf(node.id);
      parent.keys.splice(index, 0, separator);
      parent.children.splice(index + 1, 0, sibling.id);
    } else {
      parent = addNode(tree, { keys: [separator], children: [node.id, sibling.id] });
      tree.root = parent.id;
    }

    if (isLeaf) {
      record("splitLeaf", sibling.id, { from: node.id, key: separator, pending: parent.id });
      record("copyUp", parent.id, { from: sibling.id, key: separator });
    } else {
      record("moveUp", parent.id, { from: node.id, key: separator });
    }
    node = parent;
    if (node.keys.length > capacity) record("indexFull", node.id, { key: node.keys[Math.floor(node.keys.length / 2)] });
  }
  return frames;
}

export function searchKey(tree, key) {
  const frames = [{ tree, kind: "startFind", focus: tree.root, key }];
  const { leaf } = descend(tree, key, frames);
  const hits = leaf.keys.filter(value => value === key);
  frames.push({ tree, kind: hits.length ? "found" : "missing", focus: leaf.id, key, hits });
  return frames;
}

export function scanRange(tree, low, high) {
  const frames = [{ tree, kind: "startRange", focus: tree.root, low, high }];
  let { leaf } = descend(tree, low, frames);
  const hits = [];
  while (true) {
    hits.push(...leaf.keys.filter(key => key >= low && key <= high));
    const above = leaf.keys.find(key => key > high);
    const detail = { tree, focus: leaf.id, low, high, hits: [...hits] };
    if (above !== undefined || leaf.keys.includes(high) || leaf.next === null) {
      const kind = leaf.keys.includes(high) ? "endAtHigh" : above !== undefined ? "endAbove" : "endOfChain";
      frames.push({ ...detail, kind, above });
      return frames;
    }
    frames.push({ ...detail, kind: "readLeaf" });
    const next = tree.nodes[leaf.next];
    frames.push({ ...detail, kind: "followLink", from: leaf.id, focus: next.id });
    leaf = next;
  }
}

export const examples = {
  split: { keys: [10, 20, 30], mode: "insert", key: 25 },
  range: { keys: [10, 20, 30, 25], mode: "range", key: 25 },
  cascade: { keys: [10, 20, 30, 40, 50, 60, 70, 80, 90], mode: "insert", key: 100 },
  empty: { keys: [], mode: "insert", key: 10 },
};

export function exampleFrame(name) {
  const example = examples[name];
  const tree = example.keys.reduce((tree, key) => insertKey(tree, key).at(-1).tree, emptyTree());
  const rightmostLeaf = name === "cascade" && Object.values(tree.nodes).find(node => node.next === null);
  return { tree, kind: name, focus: rightmostLeaf ? rightmostLeaf.id : tree.root };
}

export function parseKey(text) {
  const trimmed = text.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

export function randomUnusedKey(tree) {
  const used = new Set(Object.values(tree.nodes).flatMap(node => node.children ? [] : node.keys));
  const upper = Math.max(100, used.size * 2);
  const available = [];
  for (let key = 1; key <= upper; key++) {
    if (!used.has(key)) available.push(key);
  }
  return available[Math.floor(Math.random() * available.length)];
}
