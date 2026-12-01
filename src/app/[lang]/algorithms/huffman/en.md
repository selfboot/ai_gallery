## Build a Huffman tree with BANANA

Select **BANANA** and read the frequency table. The six letters include three A’s, two N’s and one B. Each leaf shows a symbol and its count. The number of branches from the root to that leaf determines how many bits each occurrence costs.

### Why merge B and N first?

1. The priority queue starts with **B (1), N (2), A (3)**. The two amber cards mark the smallest weights. The dashed node previews their sum. Click **Next step** to join B and N under a new parent of weight **1 + 2 = 3**.
2. Advance again. The queue now contains **A (3)** and the new **subtree (3)**. Both take part in the next round. The last merge creates a root of weight **6**, the length of the input.

Moving two subtrees under a parent adds one bit to every occurrence below them. In an optimal binary prefix tree, two least-frequent symbols can occupy a deepest pair of sibling leaves. Replacing that pair with a symbol of their combined weight leaves a smaller problem of the same kind. This is the greedy choice that Huffman’s algorithm repeats.

[![B and N merge into a subtree of weight 3. It joins A at the root, and tracing right then left gives B the codeword 10.](/images/algorithms/huffman/en/banana.webp)](/images/algorithms/huffman/en/banana.animated.webp)

### Read the codewords and check the nine-bit total

Select B’s codeword in the table. Its path goes right for **1**, then left for **0**, giving `10`. A takes just one left branch, `0`. N takes two right branches, `11`.

| Symbol | Count | Codeword | Payload bits |
| --- | --- | --- | --- |
| B | 1 | `10` | 1 × 2 = 2 |
| A | 3 | `0` | 3 × 1 = 3 |
| N | 2 | `11` | 2 × 2 = 4 |

In the original order the codewords are `10 0 11 0 11 0`, giving **9 bits**. The spaces separate the words on screen. The bit stream itself is `100110110`. A fixed-width binary code for this three-symbol alphabet needs at least two bits per letter, or **12 bits** in total. Both figures measure the payload. A stored file can also include a codebook, headers and byte padding.

### Decode without separators

Click **Decode bit by bit**. The first `1` reaches an internal node, so the output is empty. The next `0` reaches B and the decoder emits the first letter. **Start the next codeword at the root**. Bit three, another `0`, yields A on its own. Pause here and select B’s codeword to trace its path. **Decoded text** still reads `BA`. Choose **Next step** to read bit four or **Play** to continue to `BANANA`.

A codeword ends at a leaf, so no complete codeword is the prefix of another. This lets the decoder recognize a symbol as soon as it reaches a leaf. The DEFLATE specification illustrates the same prefix-code traversal. [RFC 1951 on Huffman coding](https://www.rfc-editor.org/rfc/rfc1951.html#section-3.2.2)

### Try other inputs

- **Tied frequencies.** Select **Equal counts · ABCD**. Each of the four symbols uses two bits. A tie goes to the node created earlier, and the first node taken becomes the left child. A different tie rule can produce different codewords with the same total length.
- **A wide tree.** Enter `ABCDEFGHIJKLMNOP` on a phone. If the two nodes are too far apart to fit, **Current merge** shows them together with their parent. Choose **Show full tree** to explore the rest without advancing the step.
- **A single symbol.** Enter `AAA` and click **Build tree**. The root is itself a leaf. This visualizer assigns it `0`, so decoding `000` recovers all three occurrences.
- **Space and Unicode.** Select **Chinese and emoji**, or enter a sentence with spaces. The visualizer counts Unicode code points, including whitespace. An emoji composed of several code points can contribute several symbols.

To explore how a priority queue retrieves a minimum, try the [min-heap visualizer](/en/algorithms/heap). [Return to the Huffman tree](#huffman-lab)
