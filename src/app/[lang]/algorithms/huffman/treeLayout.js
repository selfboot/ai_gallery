const LEVEL = 78;
const NODE_MARGIN = 39; // Half a leaf's width plus space for its outline.
const PATH_LEVEL = 56;
const PATH_PADDING = 34;

export function layoutTree(model, frame, available, path, showFullTree, followPath = false) {
  const { nodes, leaves } = model;
  const pitch = Math.max(74, Math.min(190, ((available || 300) - 24) / leaves.length));
  const fullWidth = Math.max(available, 180, 24 + pitch * leaves.length);
  const x = id => (fullWidth - pitch * leaves.length) / 2 + (nodes[id].column + 0.5) * pitch;
  const hasPair = !path && frame.left !== undefined;
  const widePair = hasPair && available > 0 && x(frame.right) - x(frame.left) + 2 * NODE_MARGIN > available;
  const compact = widePair && !showFullTree;
  const points = [];
  const pathX = path?.map(x);
  const pathLeft = pathX && Math.min(...pathX) - NODE_MARGIN;
  const pathRight = pathX && Math.max(...pathX) + NODE_MARGIN;
  const widePath = followPath && path?.length > 0 && available > 0 &&
    (fullWidth > 1.5 * available || pathRight - pathLeft > available);

  if (widePath && !showFullTree) {
    // Keep the actual left/right turns even when the full tree spans several screens.
    const turns = [0];
    for (let i = 1; i < path.length; i++) {
      turns.push(turns[i - 1] + (nodes[path[i - 1]].left === path[i] ? -1 : 1));
    }
    const maxTurns = Math.max(1, ...turns.map(Math.abs));
    const spacing = Math.min(62, Math.max(1, available / 2 - NODE_MARGIN) / maxTurns);
    for (const [i, id] of path.entries()) {
      points[id] = { x: available / 2 + turns[i] * spacing, y: PATH_PADDING + i * PATH_LEVEL };
    }
    // Keep the controls still and reserve extra scroll space only for deeper paths.
    const typicalDepth = Math.ceil(model.bits.length / model.words.length);
    const viewportHeight = 2 * PATH_PADDING + typicalDepth * PATH_LEVEL;
    const height = Math.max(viewportHeight, 2 * PATH_PADDING + (path.length - 1) * PATH_LEVEL);
    return { points, width: available, height, viewportHeight, compact: false,
      widePair, widePath, focusLeft: 0, focusRight: available };
  }

  if (compact) {
    const mid = available / 2;
    const offset = Math.min(100, available / 4);
    points[frame.parent] = { x: mid, y: 32 };
    points[frame.left] = { x: mid - offset, y: 32 + LEVEL };
    points[frame.right] = { x: mid + offset, y: 32 + LEVEL };
    return { points, width: available, height: 158, compact, widePair, focusLeft: 0, focusRight: available };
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
  const fitPath = pathX && pathRight - pathLeft <= available;
  const focusLeft = fitPath ? pathLeft : x(focus) - NODE_MARGIN;
  // In the full-tree override, keep the first operand visible even if its sibling is far away.
  const focusRight = fitPath ? pathRight : x(hasPair && !widePair ? frame.right : focus) + NODE_MARGIN;
  return { points, width: fullWidth, height, compact, widePair, widePath, focusLeft, focusRight };
}
