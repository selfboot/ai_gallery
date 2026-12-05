// Every snapshot is taken after the corresponding Map or pointer operation.
export const examples = {
  manual: { seed: [], requests: [] },
  warm: { seed: ["A", "B", "C"], requests: ["A", "D", "B"] },
  cold: { seed: [], requests: ["A", "B", "C", "A", "D", "B"] },
  repeat: { seed: [], requests: ["A", "A", "B", "A", "A"] },
};

export const MAX_CAPACITY = 32;

export function randomAccesses(capacity, batch = false) {
  const poolSize = Math.max(8, capacity * 2);
  const keyAt = (i) => (i < 26 ? String.fromCharCode(65 + i) : "K" + (i + 1));
  if (!batch) return [keyAt(Math.floor(Math.random() * poolSize))];

  // Sample distinct keys without replacement so the workload exceeds capacity.
  const pool = Array.from({ length: poolSize }, (_, i) => keyAt(i));
  const keys = [];
  while (keys.length <= capacity) {
    const i = Math.floor(Math.random() * pool.length);
    keys.push(pool.splice(i, 1)[0]);
  }
  // Revisit a resident key along the way, even when capacity is one.
  const distance = Math.min(2, capacity);
  const position = distance + Math.floor(Math.random() * (keys.length - distance));
  keys.splice(position, 0, keys[position - distance]);
  return keys;
}

export function traceLRU(capacity, { seed, requests }) {
  const head = {},
    tail = {};
  head.next = tail;
  tail.prev = head;
  const index = new Map();
  const frames = [];
  let serial = 0;

  function prepend(node) {
    node.prev = head;
    node.next = head.next;
    head.next.prev = node;
    head.next = node;
  }
  function unlink(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
    node.next = node.prev = null;
  }
  function entry({ key, id }) {
    return { key, id };
  }
  function record(phase, request, key, node, detached = null) {
    const chain = [];
    for (let n = head.next; n !== tail; n = n.next) chain.push(entry(n));
    frames.push({
      phase,
      request,
      key,
      focus: node?.id,
      subject: node?.key,
      index: Array.from(index.values(), entry),
      chain,
      detached: detached && entry(detached),
    });
  }

  for (const key of seed) {
    let node = index.get(key);
    if (node) unlink(node);
    else {
      if (index.size === capacity) {
        const victim = tail.prev;
        unlink(victim);
        index.delete(victim.key);
      }
      node = { key, id: ++serial };
      index.set(key, node);
    }
    prepend(node);
  }
  record("ready", -1, null);
  requests.forEach((key, i) => {
    const node = index.get(key);
    if (node) {
      record("hit", i, key, node);
      if (node === head.next) {
        record("refresh", i, key, node);
        return;
      }
      unlink(node);
      record("detach", i, key, node, node);
      prepend(node);
      record("promote", i, key, node);
      return;
    }
    record("miss", i, key);
    if (index.size === capacity) {
      const victim = tail.prev;
      record("victim", i, key, victim);
      unlink(victim);
      record("unlinkVictim", i, key, victim, victim);
      index.delete(victim.key);
      record("evict", i, key, victim);
    }
    const fresh = { key, id: ++serial };
    prepend(fresh);
    record("link", i, key, fresh);
    index.set(key, fresh);
    record("store", i, key, fresh);
  });
  return frames;
}
