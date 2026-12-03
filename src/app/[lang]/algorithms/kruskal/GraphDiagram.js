import { useEffect, useMemo, useRef, useState } from "react";
import { Scan, ZoomIn } from "lucide-react";
import { nodePosition } from "./kruskal";
import { layoutEdgeWeights } from "./edgeWeights";
import { edgeName, format } from "./labels";
import useGraphGestures, { boundedPosition } from "./useGraphGestures";
import styles from "./kruskal.module.css";

const unplayed = { chosen: [], path: [], groups: [] };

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
  const dense = sorted.length > 16 || (viewport.width < 500 && sorted.length > 10);
  const canZoom = many || dense;
  const expanded = canZoom && zoom;
  const compact = canZoom && !expanded;
  const columns = Math.max(1, Math.ceil(Math.sqrt(graph.nodes.length)));
  const rows = Math.max(1, Math.ceil(graph.nodes.length / columns));
  const weightSpace = Math.ceil(Math.sqrt(sorted.length)) * 32;
  const size = expanded ? {
    width: Math.max(columns * 72, weightSpace, Math.round(viewport.width * 1.5)),
    height: Math.max(rows * 72, weightSpace, Math.round(viewport.height * 1.5)),
  } : viewport;
  const { width, height } = size;
  const spacing = Math.min(width / columns, height / rows);
  const radius = compact ? Math.min(16, Math.max(7, Math.floor(spacing * 0.24))) : 16;
  const weightFont = compact ? Math.max(8, Math.min(12, Math.floor(spacing * 0.26))) : 13;
  const targetRadius = compact ? Math.min(22, spacing * 0.44) : 22;
  const padding = Math.ceil(targetRadius) + 1;
  const { nodes, byId, lines } = useMemo(() => {
    const bounds = { width, height };
    const nodes = graph.nodes.map((id, i) => {
      const [x, y] = boundedPosition(...nodePosition(graph, i), bounds, padding);
      return { id, x: x * width, y: y * height };
    });
    const byId = new Map(nodes.map(node => [node.id, node]));
    const lines = sorted.map(edge => ({ ...edge, a: byId.get(edge.from), b: byId.get(edge.to) }));
    return { nodes, byId, lines: layoutEdgeWeights(lines, nodes, { ...bounds, radius, fontSize: weightFont, compact }) };
  }, [graph, sorted, width, height, padding, radius, weightFont, compact]);
  const gestures = useGraphGestures(editor, nodes, size, container, expanded, padding);
  const picked = new Set(step.chosen);
  const linked = new Set(step.groups.filter(group => group.length > 1).flat());
  const edges = lines.map((edge, i) => {
    const chosen = picked.has(edge.id);
    return { ...edge, chosen, skipped: i < index && !chosen, current: step.edge?.id === edge.id };
  });
  const focus = step.edge ?? sorted[0];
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
      style={{ width: expanded ? width : undefined, height: expanded ? height : undefined,
        "--node-font": Math.min(16, radius + 1) + "px", "--weight-font": weightFont + "px" }}
      role={editor ? "group" : "img"} aria-label={editor ? t.canvasTitle : description} aria-describedby={editor ? "kruskal-canvas-help" : undefined} {...gestures}>
      {routePoints && <polyline key={"path-" + step.edge.id} points={routePoints} pathLength="1" className={styles.cyclePath} />}
      {edges.map(({ id, a, b, chosen, skipped, current }) =>
        <line key={id} data-edge={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          className={chosen && !current ? styles.keptLine : skipped ? (current ? styles.skipLine : styles.pastSkip) : styles.baseLine} />)}
      {first && second && <line x1={first.x} y1={first.y} x2={second.x} y2={second.y} className={styles.proposedEdge} />}
      {current?.chosen && <line key={current.id} x1={current.a.x} y1={current.a.y} x2={current.b.x} y2={current.b.y}
        pathLength="1" className={styles.drawLine} />}
      {lines.map(({ id, label }) => (label.x !== label.anchorX || label.y !== label.anchorY) &&
        <path key={id} data-edge={id} className={styles.weightLeader} d={`M${label.anchorX},${label.anchorY} L${label.x},${label.y}`} />)}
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
      {edges.map(({ id, label, weight, chosen, skipped, current }) =>
        <g key={id} data-edge={id} transform={`translate(${label.x} ${label.y})`} aria-current={current ? "step" : undefined}
          className={current && skipped ? styles.skipWeight : chosen ? styles.keptWeight : styles.weight}>
          <rect x={-label.width / 2} y={-label.height / 2} width={label.width} height={label.height} rx={label.height / 3} />
          <text dy=".34em">{weight}</text>
        </g>)}
    </svg>
  </div>{canZoom && <div className={styles.mapTools}>
    <div className={styles.mapInfo}>
      {showCaption && <p className={styles.edgeCaption}><span>{step.edge ? t.currentEdge : t.nextEdge}</span>
        <strong>{edgeName(focus)}</strong><span>{format(t.edgeWeight, { weight: focus.weight })}</span></p>}
      {(expanded || (dense && !showCaption)) && <p className={styles.denseHint}>{expanded ? t.panHint : editor ? t.editDense : t.denseHint}</p>}
    </div>
    <button type="button" aria-pressed={expanded} onClick={() => setZoom(!expanded)}>
      {expanded ? <Scan size={15} aria-hidden="true" /> : <ZoomIn size={15} aria-hidden="true" />}{expanded ? t.fitGraph : t.zoomGraph}
    </button>
  </div>}</>;
}
