import { buildHuffman, COMPARISON_PAIRS, compressionStats, EXAMPLES, EXAMPLE_GROUPS, MAX_LENGTH, MAX_SYMBOLS } from "../huffman";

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
  const alphabet = Array.from({ length: MAX_SYMBOLS }, (_, i) => String.fromCodePoint(0x4e00 + i)).join("");
  expect(buildHuffman(alphabet).leaves).toHaveLength(MAX_SYMBOLS);
  expect(buildHuffman(alphabet + "🐾").error).toBe("many");
});

test("the encoding cursor appends complete codewords and agrees with the decoder at each boundary", () => {
  for (const text of ["BANANA", "🍌🍌🍌", "猫 🐾\ne\u0301", ...Object.values(EXAMPLES)]) {
    const model = buildHuffman(text);
    expect(model.encodingSteps[0]).toEqual({ node: model.root, written: 0 });
    let prefix = "";
    Array.from(text).forEach((symbol, i) => {
      const { node, written } = model.encodingSteps[i + 1];
      expect(model.nodes[node].symbol).toBe(symbol);
      prefix += model.nodes[node].code;
      expect(model.bits.slice(0, written)).toBe(prefix);
      expect(model.decoded.steps[written]).toEqual({ node, count: i + 1 });
    });
    expect(prefix).toBe(model.bits);
    expect(model.utf8Bytes).toBe(Buffer.byteLength(text, "utf8"));
  }
});

test("ratios compare the complete payload with the selected baseline, including multibyte UTF-8", () => {
  const banana = buildHuffman("BANANA");
  expect(compressionStats(banana, "fixed")).toEqual({ original: 12, encoded: 9, ratio: 12 / 9, savedPercent: 25, average: 1.5 });
  expect(compressionStats(banana, "utf8")).toEqual({ original: 48, encoded: 9, ratio: 48 / 9, savedPercent: 81.25, average: 1.5 });
  expect(compressionStats(buildHuffman("猫🐾猫"), "utf8").original).toBe(80);
  for (const source of ["ABCD", "🐾".repeat(MAX_LENGTH)]) {
    expect(compressionStats(buildHuffman(source), "fixed")).toMatchObject({ ratio: 1, savedPercent: 0 });
  }
});

test("every English and Chinese passage is selectable, long enough to scrub, and within the diagram limits", () => {
  expect(Object.values(EXAMPLE_GROUPS).flat().sort()).toEqual(Object.keys(EXAMPLES).sort());
  for (const group of [EXAMPLE_GROUPS.chinese, EXAMPLE_GROUPS.english]) {
    expect(group.length).toBeGreaterThanOrEqual(3);
    for (const id of group) {
      const text = EXAMPLES[id];
      expect(Array.from(text).length).toBeGreaterThan(64);
      expect(buildHuffman(text).decoded.output.join("")).toBe(text);
    }
  }
});

test.each([
  ["zh", 210, 1260, [895, 566], [19, 127], [4, 1]],
  ["en", 475, 2375, [1708, 1084], [17, 242], [5, 1]],
])("the %s comparison holds length and alphabet constant while changing symbol frequencies",
  (language, length, fixedBits, payloads, counts, codeLengths) => {
    const { examples, symbol } = COMPARISON_PAIRS[language];
    const models = examples.map(id => buildHuffman(EXAMPLES[id]));
    const alphabet = model => model.leaves.map(leaf => leaf.symbol).sort();
    expect(alphabet(models[0])).toEqual(alphabet(models[1]));
    expect(models[0].utf8Bytes).toBe(models[1].utf8Bytes);
    models.forEach((model, index) => {
      expect(model.words).toHaveLength(length);
      expect(compressionStats(model, "fixed")).toMatchObject({ original: fixedBits, encoded: payloads[index] });
      const leaf = model.leaves.find(node => node.symbol === symbol);
      expect(leaf.weight).toBe(counts[index]);
      expect(leaf.code).toHaveLength(codeLengths[index]);
    });
    expect(compressionStats(models[1], "fixed").savedPercent).toBeGreaterThan(50);
  }
);
