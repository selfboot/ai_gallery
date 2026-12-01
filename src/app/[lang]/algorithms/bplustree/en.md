## Why does inserting 25 put the key in two places?

The first example starts with a single leaf containing `[10, 20, 30]`. Choose **Insert 25**. Four sorted keys now occupy a page with room for three. The page splits into `[10, 20]` and `[25, 30]`. The smallest key in the right leaf, **25**, is copied to a new root. A lookup for 20 goes left. A lookup for 25 goes right. The 25 in the root directs the search, while the 25 in the leaf identifies the data entry.

This visualizer defines **order** as the maximum number of children. An order-4 internal node has up to four child pointers separated by up to three keys. Each leaf in this example also holds up to three distinct integer keys. Leaves stay sorted and at the same depth. In a database index, leaf entries can hold records or references to them.

### How does a B+ tree range scan cross leaf pages?

Choose **Scan across leaves** and scan from 18 to 28. The root directs the search for 18 to the left leaf. Skip 10, collect 20, then follow the leaf link to the right. Collect 25 and stop at 30 because it exceeds the upper bound. The result is **20, 25**. Change the lower bound to 25 to see where the scan starts this time. Both endpoints are inclusive.

### Which separator moves up when an internal node splits?

Choose **Split up to the root** and insert 100. The rightmost leaf splits first. Its parent gains a separator and now has five children. Those children split between two index nodes, and the middle separator, **70**, moves to a new root. Step back to compare the two operations. A leaf split copies a key up. An internal split transfers its middle separator to the parent. All leaves remain at the same depth.

Explore how other ordered indexes work in the [AVL tree rotation visualizer](/en/algorithms/avltree) and the [skip list visualizer](/en/algorithms/skiplist). For more on how leaf pages relate to records, see the [UC Berkeley CS 186 notes on B+ trees](https://cs186berkeley.net/notes/note4/).
