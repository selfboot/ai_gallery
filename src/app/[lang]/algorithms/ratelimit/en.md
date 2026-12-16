## Compare two bursts across a one-second boundary

Set the limit to 20 requests per second. Enter 15 in the **800 ms** and **1000 ms** boxes and leave all other boxes at zero. Each box covers 200 ms.

- The fixed window resets at 1000 ms. Both bursts fit in their own windows, so all 30 requests pass.
- The sliding window still counts the 15 requests from 800 ms. Only 5 of the next 15 pass.

Move the second burst to **1800 ms**. The first burst has now left the last five time slots, so both methods accept all 30 requests. The two inputs have the same total traffic but different spacing.
