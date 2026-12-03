## Build a minimum spanning tree for four villages

Each vertex is a village. Each edge weight is the cost of laying fiber between two villages. A village can reach another through an intermediate station. A **minimum spanning tree** (MST) connects every vertex of a connected, weighted, undirected graph with the smallest possible sum of edge weights.

Start with **Four villages** and use **Next step** four times. You can also select a candidate edge in the list to revisit its decision.

| Candidate | What changes on the graph | Total cost |
| --- | --- | --- |
| A–B, weight 1 | A and B join the same component | 1 |
| B–C, weight 2 | C joins the component containing A and B | 3 |
| A–C, weight 3 | The existing route through B would close a cycle, so skip A–C | 3 |
| C–D, weight 4 | D joins and all four villages are connected | 7 |

Pause at step three. The highlighted **A → B → C** route already connects the endpoints of the dashed A–C edge. Step back and forward once. Both the total cost and the component count stay the same.

[![Four steps in the village network. Skipping A–C keeps the cost at 3, then connecting D brings it to 7.](/images/algorithms/kruskal/en/villages.webp)](/images/algorithms/kruskal/en/villages.animated.webp)

### Generate a random weighted graph and play every edge

Choose **Vertices** and **Edge density**, then select **Generate & play**. Each graph connects 4 to 100 vertices with random integer weights from 1 to 99. Try **100 vertices and Dense** for a run with 261 candidates. When the 99th edge is accepted, every vertex is connected. Keep watching to see the cycle each remaining candidate would close.

The number on each edge is its weight. During playback, the current weight turns green when the algorithm takes the edge and amber when it skips it. Compare it with the weights of nearby edges. On a busy graph, use **Zoom in** for a closer look. Pause and drag empty space to explore, or use **Fit graph** to see the whole tree. Play at 8× or 16× for an overview, then select any candidate to revisit its decision. **Replay** repeats the same graph and weights.

### Draw your own graph on the canvas

Choose **Edit graph** to change the current example or **Start from blank** to draw a new one. Click three empty spots to place A, B and C. Select A and then B, enter a weight of 2, and choose **Save edge**. Add B–C with weight 1 and A–C with weight 5. Drag C to a new spot and watch its two edges follow it with their weights intact.

Choose **Apply and restart** and play the result. The algorithm picks B–C and then A–B for a total cost of **3**. The canvas holds up to 100 vertices, named A through Z and then AA through CV. To enter edges in bulk, switch to **Edge list** and paste one per line. For example, `AA CV 7` connects AA and CV with weight 7.

### Change a weight and predict which edge gets replaced

Return to **Four villages** and open **Edit graph**. Click the 3 on A–C, change it to 0, save the edge and apply the graph. A–C now comes first, followed by A–B. When B–C comes up, the existing route is **B → A → C**. The tree uses A–C, A–B and C–D, lowering its total cost from 7 to **5**. Negative weights also work and are considered in ascending numerical order.

### Why is the greedy choice safe?

Kruskal sorts the edges by weight. It accepts an edge when its endpoints belong to different components. Think of the boundary around one of those components. The current edge is among the lightest that cross the boundary. If an optimal tree omits it, adding it forms a cycle. Another edge on that cycle crosses the same boundary and can be removed without increasing the total. Each accepted edge therefore keeps an optimal completion possible. [Princeton Algorithms on minimum spanning trees](https://algs4.cs.princeton.edu/43mst/index.php)

The visualizer uses **union-find** to track components and follows the selected edges to show the existing route when it skips a cycle. For a connected graph with V vertices, the tree is complete after **V − 1** edges have been selected. The built-in examples and custom graphs stop here and mark the remaining candidates **Not needed**.

### What happens with equal weights or disconnected vertices?

- Choose **Equal weights**. Each side of the square costs 2. Any three sides connect all four corners for a total of **6**. The visualizer breaks ties by endpoint letters so replays are consistent. Remove the selected A–B edge and run it again to find a different tree with the same cost.
- Choose **Disconnected islands**. A, B and C form one group, D and E form another, and F stays isolated. After every edge has been checked, the **three components** each have their own minimum spanning tree. Together these form a **minimum spanning forest**.

The fiber network minimizes the sum of all installation costs. To explore the distance from one starting village to each destination, try the shortest-path demo. [Dijkstra’s algorithm visualizer](/en/algorithms/dijkstra)
