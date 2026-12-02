import { buildHuffman, EXAMPLES } from "../huffman";
import { layoutTree } from "../treeLayout";

test.each(["BANANA", "A".repeat(9) + "BCDEFGHIJKLMNOP", "ABCDEFGHIJKLMNOP"])(
  "every visible edge connects adjacent levels, including pending merges in %s", text => {
    const model = buildHuffman(text);
    for (const frame of model.frames) {
      const { points } = layoutTree(model, frame, 900, null, true);
      const layerHeights = new Set();
      for (const parent of model.nodes.filter(node => points[node.id] && node.left !== undefined)) {
        const [root, left, right] = [parent.id, parent.left, parent.right].map(id => points[id]);
        layerHeights.add(left.y - root.y);
        expect(left.y).toBe(right.y);
        expect(left.y).toBeGreaterThan(root.y);
        expect(left.x).toBeLessThan(root.x);
        expect(right.x).toBeGreaterThan(root.x);
        for (const node of model.nodes.filter(node => points[node.id])) {
          const p = points[node.id];
          if (p.x > left.x && p.x < right.x && node.id !== parent.id) {
            expect(p.y > root.y && p.y < left.y).toBe(false);
          }
        }
      }
      expect(layerHeights.size).toBe(1);
    }
  }
);

test("a preview and its actual merge use identical coordinates for every node", () => {
  const model = buildHuffman("ABBCCCCDDDDDDDDEEEEEEEEEEEEEEEE");
  for (let step = 0; step < model.frames.length; step += 2) {
    const preview = layoutTree(model, model.frames[step], 560, null, true);
    const merge = layoutTree(model, model.frames[step + 1], 560, null, true);
    expect(merge.points).toEqual(preview.points);
  }
});

test("both operands stay in view across screen widths and the full tree remains available", () => {
  const model = buildHuffman("ABCDEFGHIJKLMNOP");
  const pick = model.frames.at(-2);
  for (const frame of [pick, model.frames.at(-1)]) {
    const narrow = layoutTree(model, frame, 302, null, false);
    expect(narrow.compact).toBe(true);
    expect(narrow.width).toBe(302);
    for (const id of [frame.left, frame.right, frame.parent]) {
      expect(narrow.points[id].x).toBeGreaterThanOrEqual(34);
      expect(narrow.points[id].x + 34).toBeLessThanOrEqual(narrow.width);
    }
    expect(layoutTree(model, frame, 302, null, true).points.filter(Boolean)).toHaveLength(31);
    expect(layoutTree(model, frame, 1400, null, false).compact).toBe(false);
  }
  const path = model.leaves[0].path;
  expect(layoutTree(model, model.frames.at(-1), 302, path, false).compact).toBe(false);
  const first = layoutTree(model, model.frames[0], 302, null, false);
  expect(first.compact).toBe(false);
  expect(first.focusLeft).toBeLessThan(first.points[model.frames[0].left].x);
  expect(first.focusRight).toBeGreaterThan(first.points[model.frames[0].right].x);
});

test("a wide code path fits the viewport and retains every real left and right turn", () => {
  const model = buildHuffman("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
  const leaf = model.leaves.find(node => node.column === 0);
  const frame = model.frames.at(-1);
  const layout = layoutTree(model, frame, 288, leaf.path, false, true);
  expect(layout.widePath).toBe(true);
  expect(layout.width).toBe(288);
  expect(layout.points.filter(Boolean)).toHaveLength(leaf.path.length);
  leaf.path.forEach((id, i) => {
    const point = layout.points[id];
    expect(point.x).toBeGreaterThanOrEqual(28);
    expect(point.x + 28).toBeLessThanOrEqual(layout.width);
    if (i > 0) {
      const prev = layout.points[leaf.path[i - 1]];
      expect(point.y).toBeGreaterThan(prev.y);
      expect(point.x < prev.x).toBe(leaf.code[i - 1] === "0");
    }
  });
  expect(layoutTree(model, frame, 288, leaf.path, true, true).points.filter(Boolean)).toHaveLength(model.nodes.length);
});

test("following a long passage keeps the root and playback area fixed at every decoding step", () => {
  const model = buildHuffman("The last train leaves the station at nine.");
  const frame = model.frames.at(-1);
  const start = layoutTree(model, frame, 302, [model.root], false, true);
  for (const { node } of model.decoded.steps) {
    const layout = layoutTree(model, frame, 302, model.nodes[node].path, false, true);
    expect(layout.widePath).toBe(true);
    expect(layout.viewportHeight).toBe(start.viewportHeight);
    expect(layout.points[model.root]).toEqual(start.points[model.root]);
  }
});

test("a common one-bit path fits the reserved area, and a rare long path can scroll to its leaf", () => {
  const model = buildHuffman(EXAMPLES.drumPulse);
  const common = model.leaves.find(leaf => leaf.symbol === "咚");
  const rare = model.leaves.reduce((a, b) => a.code.length >= b.code.length ? a : b);
  const layout = leaf => layoutTree(model, model.frames.at(-1), 302, leaf.path, false, true);
  const short = layout(common), long = layout(rare);
  expect(short.height).toBe(short.viewportHeight);
  expect(short.viewportHeight).toBe(long.viewportHeight);
  expect(long.height).toBeGreaterThan(long.viewportHeight);
  expect(long.points[rare.id].y + 23).toBeLessThanOrEqual(long.height);
});
