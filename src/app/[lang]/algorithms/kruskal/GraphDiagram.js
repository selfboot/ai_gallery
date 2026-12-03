import { useEffect, useRef, useState } from "react";
import { nodePosition } from "./kruskal";
import useGraphGestures, { boundedPosition } from "./useGraphGestures";
import styles from "./kruskal.module.css";

const unplayed = { chosen: [], path: [], groups: [] };

function labelPosition(a, b, width, nodes, labels) {
  // Prefer the middle of the edge. Move along it when another weight or vertex is in the way.
  const candidates = [0.5, 0.36, 0.64, 0.26, 0.74];
  let best;
  let leastOverlap = Infinity;
  for (const t of candidates) {
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const overlaps = labels.filter(box => Math.abs(box.x - x) < (width + box.width) / 2 + 3 && Math.abs(box.y - y) < 24).length
      + nodes.filter(node => Math.abs(node.x - x) < width / 2 + 17 && Math.abs(node.y - y) < 28).length;
    if (overlaps < leastOverlap) {
      best = { x, y, width };
      leastOverlap = overlaps;
    }
    if (!overlaps) break;
  }
  return best;
}

export default function GraphDiagram({ graph, sorted, step = unplayed, index = 0, t, editor }) {
  const container = useRef(null);
  const [size, setSize] = useState({ width: 510, height: 242 });
  useEffect(() => {
    const el = container.current;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const nodes = graph.nodes.map((id, i) => {
    const [x, y] = boundedPosition(...nodePosition(graph, i), size);
    return { id, x: x * size.width, y: y * size.height };
  });
  const gestures = useGraphGestures(editor, nodes, size);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const labels = [];
  const dense = sorted.length > 16 || (size.width < 500 && sorted.length > 10);
  const edges = sorted.map((edge, i) => {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    const chosen = step.chosen.includes(edge.id);
    const skipped = i < index && !chosen;
    const current = step.edge?.id === edge.id;
    const incident = editor?.selected.includes(edge.from) || editor?.selected.includes(edge.to);
    const showWeight = !dense || incident || chosen || current || (i === index && step.groups.length > 1);
    const label = showWeight ? labelPosition(a, b, Math.max(24, 11 + String(edge.weight).length * 9), nodes, labels) : null;
    if (label) labels.push(label);
    return { ...edge, a, b, label, chosen, skipped, current };
  });
  const routePoints = step.path.map(id => {
    const node = byId.get(id);
    return node.x + "," + node.y;
  }).join(" ");
  const current = edges.find(edge => edge.current);
  const description = t.graphAlt + " " + (step.chosen.join(", ") || t.none) + (routePoints ? " · " + step.path.join(" → ") : "");
  const [first, second] = (editor?.selected || []).map(id => byId.get(id));

  return <><div ref={container} className={editor ? `${styles.canvas} ${styles.editCanvas}` : styles.canvas}>
    <svg className={styles.diagram} viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none"
      role={editor ? "group" : "img"} aria-label={editor ? t.canvasTitle : description} aria-describedby={editor ? "kruskal-canvas-help" : undefined} {...gestures}>
      {routePoints && <polyline key={"path-" + step.edge.id} points={routePoints} pathLength="1" className={styles.cyclePath} />}
      {edges.map(({ id, a, b, chosen, skipped, current }) =>
        <line key={id} data-edge={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          className={chosen && !current ? styles.keptLine : skipped ? (current ? styles.skipLine : styles.pastSkip) : styles.baseLine} />)}
      {first && second && <line x1={first.x} y1={first.y} x2={second.x} y2={second.y} className={styles.proposedEdge} />}
      {current?.chosen && <line key={current.id} x1={current.a.x} y1={current.a.y} x2={current.b.x} y2={current.b.y}
        pathLength="1" className={styles.drawLine} />}
      {edges.map(({ id, label, weight, chosen, skipped, current }) => label &&
        <g key={id} data-edge={id} transform={`translate(${label.x} ${label.y})`}
          className={current && skipped ? styles.skipWeight : chosen ? styles.keptWeight : styles.weight}>
          <rect x={-label.width / 2} y="-11" width={label.width} height="22" rx="7" />
          <text dy=".34em">{weight}</text>
        </g>)}
      {nodes.map(node => {
        const active = current && (current.from === node.id || current.to === node.id);
        const connected = step.groups.some(group => group.length > 1 && group.includes(node.id));
        const selected = editor?.selected.includes(node.id);
        return <g key={node.id} data-vertex={node.id} transform={`translate(${node.x} ${node.y})`} className={connected ? styles.linkedNode : styles.node}
          role={editor ? "button" : undefined} tabIndex={editor ? 0 : undefined} aria-label={editor ? t.vertex + " " + node.id : undefined} aria-pressed={selected}>
          {editor && <circle r="22" className={styles.vertexTarget} />}
          {active && <circle className={current.skipped ? styles.skipHalo : styles.halo} r="22" />}
          <circle className={styles.disc} r="16" /><text dy=".34em">{node.id}</text>
        </g>;
      })}
    </svg>
  </div>{dense && <p className={styles.denseHint}>{editor ? t.editDense : t.denseHint}</p>}</>;
}
