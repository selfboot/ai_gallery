import { examples, MAX_CAPACITY, randomAccesses, traceLRU } from "../lru";

test("a hit keeps its map reference while the list detaches and promotes the node", () => {
  const [start, hit, detached, promoted] = traceLRU(3, examples.warm);
  expect([hit.phase, detached.phase, promoted.phase]).toEqual(["hit", "detach", "promote"]);
  expect(detached.detached).toEqual({ key: "A", id: 1 });
  expect(detached.chain.map((n) => n.key)).toEqual(["C", "B"]);
  expect(promoted.chain.map((n) => n.id)).toEqual([1, 3, 2]);
  expect(detached.index).toEqual(start.index);
  expect(promoted.index).toEqual(start.index);
});

test("a full cache unlinks the victim, deletes its map entry, then links and indexes a fresh node", () => {
  const frames = traceLRU(3, examples.warm);
  const steps = frames.filter((f) => f.request === 1);
  expect(steps.map((f) => f.phase)).toEqual(["miss", "victim", "unlinkVictim", "evict", "link", "store"]);
  const [, victim, unlinked, evicted, linked, stored] = steps;
  expect(victim.subject).toBe("B");
  expect(unlinked.detached).toEqual({ key: "B", id: 2 });
  expect(unlinked.index).toContainEqual(unlinked.detached);
  expect(evicted.index.map((n) => n.key)).toEqual(["A", "C"]);
  expect(linked.chain.map((n) => n.id)).toEqual([4, 1, 3]);
  expect(linked.index).toEqual(evicted.index);
  expect(stored.index).toContainEqual({ key: "D", id: 4 });
  expect(frames.at(-1).index).toContainEqual({ key: "B", id: 5 });
});

test.each([1, 2, 3, 4, 5])(
  "every pointer has a target and settled requests match an independent LRU at capacity %i",
  (capacity) => {
    for (const example of [
      ...Object.values(examples),
      { seed: ["A", "B", "A"], requests: ["猫", "__proto__", "猫", "猫", "A", "Z", "B"] },
    ]) {
      let recent = [];
      const visit = (key) => {
        recent = [key, ...recent.filter((k) => k !== key)].slice(0, capacity);
      };
      example.seed.forEach(visit);
      let completed = 0;
      for (const f of traceLRU(capacity, example)) {
        expect(f.chain.length).toBeLessThanOrEqual(capacity);
        const targets = f.detached ? [...f.chain, f.detached] : f.chain;
        for (const reference of f.index) expect(targets).toContainEqual(reference);
        if (["ready", "store", "refresh", "promote"].includes(f.phase)) {
          if (f.phase !== "ready") {
            visit(f.key);
            completed++;
          }
          expect(f.chain.map((n) => n.key)).toEqual(recent);
          expect(f.index).toHaveLength(recent.length);
        }
      }
      expect(completed).toBe(example.requests.length);
    }
  },
);

test.each([1, 3, 8, 16, MAX_CAPACITY])(
  "a random batch at capacity %i both revisits a resident and forces an eviction",
  (capacity) => {
    const requests = randomAccesses(capacity, true);
    expect(requests).toHaveLength(capacity + 2);
    expect(new Set(requests).size).toBe(capacity + 1);
    const trace = traceLRU(capacity, { seed: [], requests });
    expect(trace.filter((f) => f.phase === "hit")).toHaveLength(1);
    expect(trace.filter((f) => f.phase === "evict")).toHaveLength(1);
    const expected = [];
    for (const key of requests) {
      const i = expected.indexOf(key);
      if (i !== -1) expected.splice(i, 1);
      expected.unshift(key);
      if (expected.length > capacity) expected.pop();
    }
    expect(trace.at(-1).chain.map((n) => n.key)).toEqual(expected);
  },
);
