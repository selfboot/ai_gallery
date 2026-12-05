## Predict the next eviction

Leave the capacity at 3 and click **A, B, C**. Each access starts at the hash map. On a miss, the cache creates a node, links it at the front, and adds a map entry pointing to it. After all three accesses the list reads **C → B → A**, from HEAD to TAIL. You can also type a key and press Enter. Requests entered during playback run in order.

Click **A** in the diagram. Follow the highlighted reference to N1. Use Previous and Next to see the map keep pointing to N1 as the list detaches it and moves it to the front. The new order is **A → C → B**. A arrived first, but you just used it. B is now the least recently used key.

Access **D**. Click D in the access history to jump to its lookup, then step through the eviction.

| Step | What to look for |
| --- | --- |
| Look up D | The map shows a miss. All three nodes are still linked. |
| Choose and detach B | TAIL’s previous node is B. Its map entry still points to N2 after the list detaches it. |
| Remove B from the map | The reference disappears and eviction is complete. |
| Load D | N4 joins the front. The map gains D → N4. The list now reads D → A → C. |

Replay runs the same history from the beginning. To try a different continuation, click an earlier request in the history and access a new key. The simulator keeps the selected request and replaces subsequent requests with your new one.

## Why combine a hash map with a doubly linked list?

Least Recently Used (LRU) evicts the key whose last access was furthest in the past. The map finds a node by key. The list tracks recency. N1 and N2 identify individual nodes. HEAD and TAIL are sentinels and do not count toward capacity. On a hit, the node’s previous and next pointers let the cache detach it directly. On a miss in a full cache, TAIL’s previous pointer identifies the eviction victim.

This example models a read-through cache that loads a missing key on access. A hash lookup takes O(1) time on average. Unlinking and relinking a node each take O(1) time. The cache itself takes O(C) space for capacity C. Explore the [hash table visualizer](/en/algorithms/hashtable) and [linked list visualizer](/en/algorithms/linkedlist) for a closer look at either structure.

### Which pointers change on a hit?

Set the capacity to 3 and access A, B and C. The list contains the segment `C ⇄ B ⇄ A ⇄ TAIL`. Click **B** in the diagram and pause at the index hit. The map gives the cache N2, the node for B. To detach it, point C’s next link to A and A’s previous link back to C. To promote B, give it two new neighbors: HEAD and the former first node, C.

```text
Detach B
  left = B.prev                // C
  right = B.next               // A
  left.next = right
  right.prev = left
  B.prev = B.next = null

Link B at the front
  first = HEAD.next            // C
  B.prev = HEAD
  B.next = first
  first.prev = B
  HEAD.next = B
```

Click the map entry for B again. It still points to N2. Since N2 is already the first node, the lookup completes without changing any links. Try a capacity of 1: the only resident node is both the most and the least recently used. Repeated hits on it take the same shortcut.

### How does eviction keep both structures consistent?

The previous example leaves the order **B → C → A**. Access D. Its lookup misses, and `TAIL.prev` identifies A as the victim. Step through these three changes.

1. **Detach A.** C and TAIL now point to each other. A appears in the detached-node area, with the map reference still visible.
2. **Delete A’s entry.** The cache calls `index.delete(A.key)` using the key stored on the victim itself. Skipping this step would let a later lookup return a node that had already left the list.
3. **Register D.** Create D’s node, link it after HEAD and map D to that node. At the end of an access, every key in the map points to exactly one listed node. Both structures have the same number of entries, within capacity.

HEAD and TAIL give even the first and last data nodes two neighbors. Removing the only data node simply reconnects HEAD to TAIL. The number of pointer changes stays constant as capacity grows from 3 to 32. The visualizer additionally saves intermediate states for Previous and Replay.

### Compare two capacities with the same random workload

Start with an empty cache, select capacity 8 and click **Random sequence (10)**. The sequence visits nine distinct keys and revisits one resident key along the way, so you can observe both a hit and an eviction. To choose the pace yourself, click **Random access** to append one key at a time.

After playback, change capacity to 16 and press Play. The history retains the exact same ten requests. This time all nine distinct keys fit: when the last new key arrives, it joins the front without displacing the tail. Compare the two runs at that lookup to see precisely where capacity changes the outcome.
