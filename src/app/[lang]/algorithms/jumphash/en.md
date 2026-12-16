## What changes when a fifth bucket joins?

Start with the default 100 keys in four buckets. Select **JumpHash** and add one bucket. The keys that move all go to the new bucket. The others keep their original assignments. With an even distribution, about one fifth of the keys move, though each random sample will differ.

Remove the last bucket to return to four. Switch to **Simple Hash** and add a fifth bucket again. Compare the incoming and outgoing counts on the original four buckets. Taking a remainder with a different divisor can move keys between existing buckets as well.
