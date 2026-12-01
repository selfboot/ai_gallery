const LEVEL = 68;
const NODE_MARGIN = 36; // Half a leaf's width plus space for its outline.

export function layoutTree(model, frame, available, path, showFullTree) {
  const { nodes, leaves } = model;
  const pitch = Math.max(74, Math.min(132, ((available || 300) - 24) / leaves.length));
  const fullWidth = Math.max(available, 180, 24 + pitch * leaves.length);
  const x = id => (fullWidth - pitch * leaves.length) / 2 + (nodes[id].column + 0.5) * pitch;
  const hasPair = !path && frame.left !== undefined;
  const widePair = hasPair && available > 0 && x(frame.right) - x(frame.left) + 2 * NODE_MARGIN > available;
  const compact = widePair && !showFullTree;
  const points = [];

  if (compact) {
    const mid = available / 2;
    const offset = Math.min(100, available / 4);
    points[frame.parent] = { x: mid, y: 32 };
    points[frame.left] = { x: mid - offset, y: 32 + LEVEL };
    points[frame.right] = { x: mid + offset, y: 32 + LEVEL };
    return { points, width: available, height: 148, compact, widePair, focusLeft: 0, focusRight: available };
  }

  // Lay out the preview as the next parent, so revealing it leaves both subtrees in place.
  const roots = frame.kind === "pick" ? [frame.parent, ...frame.queue.slice(2)] : frame.queue;
  const levels = Math.max(...roots.map(id => nodes[id].height));
  const height = Math.max(144, 70 + levels * LEVEL);
  const top = (height - levels * LEVEL) / 2;

  function place(id, row) {
    points[id] = { x: x(id), y: top + row * LEVEL };
    const node = nodes[id];
    if (node.left !== undefined) {
      place(node.left, row + 1);
      place(node.right, row + 1);
    }
  }
  for (const id of roots) place(id, levels - nodes[id].height);

  const focus = path?.at(-1) ?? frame.left ?? model.root;
  const focusLeft = x(focus) - NODE_MARGIN;
  // In the full-tree override, keep the first operand visible even if its sibling is far away.
  const focusRight = x(hasPair && !widePair ? frame.right : focus) + NODE_MARGIN;
  return { points, width: fullWidth, height, compact, widePair, focusLeft, focusRight };
}
