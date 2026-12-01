import { buildHuffman, EXAMPLES, MAX_LENGTH, MAX_SYMBOLS } from "../huffman";

test("BANANA merges the two lowest weights, then places the older leaf before the equally weighted subtree", () => {
  const model = buildHuffman("BANANA");
  expect(model.frames.map(f => f.queue.map(id => model.nodes[id].weight))).toEqual([[1, 2, 3], [3, 3], [3, 3], [6]]);
  expect(model.leaves.map(n => [n.symbol, n.code])).toEqual([["B", "10"], ["A", "0"], ["N", "11"]]);
  expect(model.bits).toBe("100110110");
  expect(model.fixedWidth * model.words.length).toBe(12);
  expect(model.decoded.steps[1].count).toBe(0);
  expect(model.decoded.steps[2]).toEqual({ node: model.leaves[0].id, count: 1 });
});

test("the classic 5, 9, 12, 13, 16, 45 distribution takes 224 payload bits", () => {
  const model = buildHuffman([5, 9, 12, 13, 16, 45].map((n, i) => "ABCDEF"[i].repeat(n)).join(""));
  expect(model.frames.filter(f => f.kind === "merge").map(f => model.nodes[f.parent].weight)).toEqual([14, 25, 30, 55, 100]);
  expect(model.bits).toHaveLength(224);
});

test.each([...Object.values(EXAMPLES), " \n \t😀", "e\u0301é", "🐾".repeat(MAX_LENGTH)])(
  "codes are prefix-free and decoding traverses back to the original symbols", source => {
    const model = buildHuffman(source);
    for (const a of model.leaves) {
      expect(a.code.length).toBeGreaterThan(0);
      for (const b of model.leaves) {
        if (a !== b) expect(b.code.startsWith(a.code)).toBe(false);
      }
    }
    expect(model.decoded.output.join("")).toBe(source);
    expect(model.decoded.steps).toHaveLength(model.bits.length + 1);
    expect(model.nodes[model.root].weight).toBe(Array.from(source).length);
  }
);

test("one symbol uses one zero for each occurrence and equal weights use creation order", () => {
  const single = buildHuffman("🍌🍌🍌");
  expect(single.frames).toHaveLength(1);
  expect(single.bits).toBe("000");
  expect(single.decoded.steps.map(step => step.count)).toEqual([0, 1, 2, 3]);
  expect(buildHuffman("DCBA").leaves.map(n => n.code)).toEqual(["00", "01", "10", "11"]);
});

test("input limits count code points, preserve whitespace and reject oversized alphabets", () => {
  expect(buildHuffman("").error).toBe("empty");
  expect(buildHuffman("🐾".repeat(MAX_LENGTH + 1)).error).toBe("long");
  expect(buildHuffman(" ".repeat(MAX_LENGTH)).bits).toHaveLength(MAX_LENGTH);
  expect(buildHuffman("abcdefghijklmnop").leaves).toHaveLength(MAX_SYMBOLS);
  expect(buildHuffman("abcdefghijklmnopq").error).toBe("many");
});
