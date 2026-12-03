import { useEffect, useRef, useState } from "react";
import { Scan, ZoomIn } from "lucide-react";
import { nodePosition } from "./kruskal";
import { edgeName, format } from "./labels";
import useGraphGestures, { boundedPosition } from "./useGraphGestures";
import styles from "./kruskal.module.css";

const unplayed = { chosen: [], path: [], groups: [] };

function labelPosition(a, b, width, { nodes, labels, radius, compact, size }, required) {
  // Prefer the middle of the edge. Move along it when another weight or vertex is in the way.
  const candidates = [0.5, 0.36, 0.64, 0.26, 0.74];
  let best;
  let leastOverlap = Infinity;
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  for (const offset of compact ? [0, radius + 12, -radius - 12] : [0]) {
    for (const t of candidates) {
      const anchorX = a.x + dx * t, anchorY = a.y + dy * t;
      const x = anchorX - dy / length * offset, y = anchorY + dx / length * offset;
      if (offset && (x < width / 2 || x > size.width - width / 2 || y < 11 || y > size.height - 11)) continue;
      const overlaps = labels.filter(box => Math.abs(box.x - x) < (width + box.width) / 2 + 3 && Math.abs(box.y - y) < 24).length
        + nodes.filter(node => Math.abs(node.x - x) < width / 2 + radius + 1 && Math.abs(node.y - y) < radius + 12).length;
      if (overlaps < leastOverlap) {
        best = { x, y, width, offset, anchorX, anchorY };
        leastOverlap = overlaps;
      }
      if (!overlaps) return best;
    }
  }
  return required ? best : null;
}

export default function GraphDiagram({ graph, sorted, step = unplayed, index = 0, t, editor }) {
  const container = useRef(null);
  const [viewport, setViewport] = useState({ width: 510, height: 242 });
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const el = container.current;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setViewport({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const many = graph.nodes.length > 24;
  const expanded = many && zoom;
  const compact = many && !expanded;
  const columns = Math.max(1, Math.ceil(Math.sqrt(graph.nodes.length)));
  const rows = Math.max(1, Math.ceil(graph.nodes.length / columns));
  const size = expanded ? {
    width: Math.max(columns * 72, Math.round(viewport.width * 1.5)),
    height: Math.max(rows * 72, Math.round(viewport.height * 1.5)),
  } : viewport;
  const spacing = Math.min(size.width / columns, size.height / rows);
  const radius = compact ? Math.min(16, Math.max(7, Math.floor(spacing * 0.30))) : 16;
  const targetRadius = compact ? Math.min(22, spacing * 0.44) : 22;
  const padding = Math.ceil(targetRadius) + 1;
  const nodes = graph.nodes.map((id, i) => {
    const [x, y] = boundedPosition(...nodePosition(graph, i), size, padding);
    return { id, x: x * size.width, y: y * size.height };
  });
  const gestures = useGraphGestures(editor, nodes, size, container, expanded, padding);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const labels = [];
  const geometry = { nodes, labels, radius, compact, size };
  const picked = new Set(step.chosen);
  const linked = new Set(step.groups.filter(group => group.length > 1).flat());
  const dense = sorted.length > 16 || (size.width < 500 && sorted.length > 10);
  const edges = sorted.map((edge, i) => {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    const chosen = picked.has(edge.id);
    const skipped = i < index && !chosen;
    const current = step.edge?.id === edge.id;
    const incident = editor?.selected.includes(edge.from) || editor?.selected.includes(edge.to);
    const upNext = i === index && step.groups.length > 1;
    const priority = current ? 0 : incident || upNext ? 1 : chosen ? 2 : 3;
    return { ...edge, a, b, chosen, skipped, current, priority };
  });
  // Place the active weight first. On a busy canvas, fill free space with other weights.
  const focus = step.edge ?? sorted[0];
  const focusNodes = compact && editor ? editor.selected : dense && !editor && (size.width < 440 || many) ? [focus.from, focus.to] : null;
  const labelOrder = dense ? [...edges].sort((a, b) => a.priority - b.priority) : edges;
  for (const edge of labelOrder) {
    if (many && editor && edge.priority === 3 && sorted.length > 3 * nodes.length) continue;
    if (focusNodes && edge.priority >= (compact ? 2 : 3) && !focusNodes.includes(edge.from) && !focusNodes.includes(edge.to)) continue;
    const required = !compact && (!dense || edge.current || (edge.priority === 1 && !step.edge));
    edge.label = labelPosition(edge.a, edge.b, Math.max(24, 11 + String(edge.weight).length * 9), geometry, required);
    if (edge.label) labels.push(edge.label);
  }
  const routePoints = step.path.map(id => {
    const node = byId.get(id);
    return node.x + "," + node.y;
  }).join(" ");
  const current = edges.find(edge => edge.current);
  const showCaption = many && !editor && focus;
  const description = many ? format(t.graphSize, { nodes: nodes.length, edges: edges.length }) + ". " + format(t.chosenCount, { count: step.chosen.length })
    : t.graphAlt + " " + (step.chosen.join(", ") || t.none) + (routePoints ? " · " + step.path.join(" → ") : "");
  const [first, second] = (editor?.selected || []).map(id => byId.get(id));
  const follow = expanded && !editor && focus;
  const focusX = follow ? (byId.get(focus.from).x + byId.get(focus.to).x) / 2 : null;
  const focusY = follow ? (byId.get(focus.from).y + byId.get(focus.to).y) / 2 : null;
  useEffect(() => {
    if (focusX === null) return;
    const el = container.current;
    const pad = Math.min(80, viewport.width / 4, viewport.height / 4);
    if (focusX < el.scrollLeft + pad || focusX > el.scrollLeft + viewport.width - pad) el.scrollLeft = focusX - viewport.width / 2;
    if (focusY < el.scrollTop + pad || focusY > el.scrollTop + viewport.height - pad) el.scrollTop = focusY - viewport.height / 2;
  }, [focusX, focusY, viewport.width, viewport.height]);

  return <><div ref={container} className={editor ? `${styles.canvas} ${styles.editCanvas}` : styles.canvas}
    data-large={graph.nodes.length > 8 || undefined} data-many={many || undefined} data-expanded={expanded || undefined}
    tabIndex={expanded ? 0 : undefined}>
    <svg className={styles.diagram} viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none"
      style={{ width: expanded ? size.width : undefined, height: expanded ? size.height : undefined, "--node-font": Math.min(16, radius + 1) + "px" }}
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
          {label.offset !== 0 && <line className={styles.weightLeader} x1={label.anchorX - label.x} y1={label.anchorY - label.y} x2="0" y2="0" />}
          <rect x={-label.width / 2} y="-11" width={label.width} height="22" rx="7" />
          <text dy=".34em">{weight}</text>
        </g>)}
      {nodes.map(node => {
        const active = current && (current.from === node.id || current.to === node.id);
        const connected = linked.has(node.id);
        const selected = editor?.selected.includes(node.id);
        return <g key={node.id} data-vertex={node.id} transform={`translate(${node.x} ${node.y})`} className={connected ? styles.linkedNode : styles.node}
          role={editor ? "button" : undefined} tabIndex={editor ? 0 : undefined} aria-label={editor ? t.vertex + " " + node.id : undefined} aria-pressed={selected}>
          {editor && <circle r={targetRadius} className={styles.vertexTarget} />}
          {active && <circle className={current.skipped ? styles.skipHalo : styles.halo} r={targetRadius} />}
          <circle className={styles.disc} r={radius} /><text dy=".34em">{node.id}</text>
        </g>;
      })}
    </svg>
  </div>{(dense || many) && <div className={many ? styles.mapTools : undefined}>
    <div className={many ? styles.mapInfo : undefined}>
      {showCaption && <p className={styles.edgeCaption}><span>{step.edge ? t.currentEdge : t.nextEdge}</span>
        <strong>{edgeName(focus)}</strong><span>{format(t.edgeWeight, { weight: focus.weight })}</span></p>}
      {(expanded || (dense && !showCaption)) && <p className={styles.denseHint}>{expanded ? t.panHint : editor ? t.editDense : t.denseHint}</p>}
    </div>
    {many && <button type="button" aria-pressed={expanded} onClick={() => setZoom(!expanded)}>
      {expanded ? <Scan size={15} aria-hidden="true" /> : <ZoomIn size={15} aria-hidden="true" />}{expanded ? t.fitGraph : t.zoomGraph}
    </button>}
  </div>}</>;
}
