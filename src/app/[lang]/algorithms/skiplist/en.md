## How a skip list chooses its next step

Insert 10, 20 and 30, then search for 25. Start at **HEAD** on the highest level. Follow a link to the right while its destination is smaller than 25. When the next link would pass 25, drop down one level. At the bottom, the gap between 20 and 30 tells you where 25 belongs.

Insert 25 and try the search again. Every value appears in the bottom row. Each promotion adds a shortcut above it. With a branching factor of 4, a new node has a one-in-four chance of reaching the next level at each step, up to the height limit.
