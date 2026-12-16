## Follow a change in the middle of a linked list

The starting list is `1 → 2 → 6 → 8 → 3 → 5`. Select the node holding **2** and insert **4**. The new node points to 6, and the link from 2 now points to 4. The rest of the chain stays in place.

Search for **6** and count the nodes visited from the head. Delete 4 and repeat the search. The value 6 stays the same, but it takes one fewer step to reach it. Try removing the first node next and watch which node becomes the head.
