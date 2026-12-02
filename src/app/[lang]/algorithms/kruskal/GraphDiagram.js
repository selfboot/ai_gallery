import { useEffect, useRef, useState } from "react";
import styles from "./kruskal.module.css";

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

export default function GraphDiagram({ graph, sorted, step, index, t }) {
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
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / graph.nodes.length;
    const [x, y] = graph.positions?.[i] ?? (graph.nodes.length === 1 ? [0.5, 0.5] : [0.5 + 0.39 * Math.cos(angle), 0.5 + 0.36 * Math.sin(angle)]);
    return { id, x: x * size.width, y: y * size.height };
  });
  const byId = new Map(nodes.map(node => [node.id, node]));
  const labels = [];
  const dense = sorted.length > 16 || (size.width < 500 && sorted.length > 10);
  const edges = sorted.map((edge, i) => {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    const chosen = step.chosen.includes(edge.id);
    const skipped = i < index && !chosen;
    const current = step.edge?.id === edge.id;
    const showWeight = !dense || chosen || current || (i === index && step.groups.length > 1);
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

  return <><div ref={container} className={styles.canvas}>
    <svg className={styles.diagram} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description}>
      {routePoints && <polyline key={"path-" + step.edge.id} points={routePoints} pathLength="1" className={styles.cyclePath} />}
      {edges.map(({ id, a, b, chosen, skipped, current }) =>
        <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          className={chosen && !current ? styles.keptLine : skipped ? (current ? styles.skipLine : styles.pastSkip) : styles.baseLine} />)}
      {current?.chosen && <line key={current.id} x1={current.a.x} y1={current.a.y} x2={current.b.x} y2={current.b.y}
        pathLength="1" className={styles.drawLine} />}
      {edges.map(({ id, label, weight, chosen, skipped, current }) => label &&
        <g key={id} transform={`translate(${label.x} ${label.y})`}
          className={current && skipped ? styles.skipWeight : chosen ? styles.keptWeight : styles.weight}>
          <rect x={-label.width / 2} y="-11" width={label.width} height="22" rx="7" />
          <text dy=".34em">{weight}</text>
        </g>)}
      {nodes.map(node => {
        const active = current && (current.from === node.id || current.to === node.id);
        const connected = step.groups.some(group => group.length > 1 && group.includes(node.id));
        return <g key={node.id} transform={`translate(${node.x} ${node.y})`} className={connected ? styles.linkedNode : styles.node}>
          {active && <circle className={current.skipped ? styles.skipHalo : styles.halo} r="22" />}
          <circle className={styles.disc} r="16" /><text dy=".34em">{node.id}</text>
        </g>;
      })}
    </svg>
  </div>{dense && <p className={styles.denseHint}>{t.denseHint}</p>}</>;
}
