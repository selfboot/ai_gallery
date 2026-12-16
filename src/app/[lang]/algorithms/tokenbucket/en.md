## How many requests can a full bucket handle?

Set the capacity to 10, the refill rate to 3 tokens per second and the request rate to 2 per second. Start the simulation. Each accepted request consumes one token. The balance rises by one each second until the bucket fills before a batch, leaving 8 tokens after the two requests.

Now raise the request rate to 6. The next refill brings the balance to 10, so all 6 requests pass and 4 tokens remain. After another second, 7 tokens are available and 1 remains. On the third tick only 4 requests can pass. Watch the rejected requests appear as the reserve runs out.
