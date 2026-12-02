import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { symbolLabel } from "./huffman";
import { layoutTree } from "./treeLayout";
import styles from "./huffman.module.css";

const branchHalfHeight = 16;
const halfHeight = node => node.symbol === undefined ? branchHalfHeight : 23;

function subtreeSymbols(leaves, id) {
  const symbols = leaves.filter(leaf => leaf.path.includes(id))
    .sort((a, b) => a.column - b.column).map(leaf => symbolLabel(leaf.symbol));
  return symbols.length > 3 ? symbols[0] + " … " + symbols.at(-1) : symbols.join(" · ");
}

export default function TreeDiagram({ model, frame, path, followPath, routeDuration, tick, labels: t }) {
  const viewport = useRef(null);
  const [{ width: available, height: availableHeight }, setSize] = useState({ width: 0, height: 0 });
  const [showFullTree, setShowFullTree] = useState(false);
  useEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { points, width, height, viewportHeight, compact, widePair, widePath, focusLeft, focusRight } =
    layoutTree(model, frame, available, path, showFullTree, followPath);
  const canPan = available > 0 && (width > available + 1 || height > availableHeight + 1);
  const focusedViewLabel = widePath ? (canPan ? t.scrollPath : t.pathView) : t.mergeView;
  const pair = frame.kind === "pick" ? [model.nodes[frame.left], model.nodes[frame.right]] : null;
  const preview = pair && points[frame.parent];
  const focus = path?.at(-1) ?? frame.parent ?? frame.left ?? model.root;
  const parentY = points[path?.at(-2)]?.y ?? points[focus].y;
  const focusTop = parentY - 27;
  const focusBottom = (!path && frame.left !== undefined ? points[frame.left].y : points[focus].y) + 27;
  useLayoutEffect(() => {
    const el = viewport.current;
    if (available && (focusLeft < el.scrollLeft || focusRight > el.scrollLeft + available)) {
      el.scrollLeft = Math.max(0, Math.min(width - available, (focusLeft + focusRight - available) / 2));
    }
    if (availableHeight && (focusTop < el.scrollTop || focusBottom > el.scrollTop + availableHeight)) {
      el.scrollTop = Math.max(0, Math.min(height - availableHeight, (focusTop + focusBottom - availableHeight) / 2));
    }
  }, [available, availableHeight, width, height, focusLeft, focusRight, focusTop, focusBottom]);

  const visible = model.nodes.slice(0, frame.visible).filter(node => points[node.id]);
  const edges = [];
  for (const parent of visible) {
    if (parent.symbol !== undefined) continue;
    for (const [bit, id] of [parent.left, parent.right].entries()) {
      const child = model.nodes[id];
      if (!points[id]) continue;
      const x1 = points[parent.id].x, x2 = points[id].x;
      const y1 = points[parent.id].y + branchHalfHeight, y2 = points[id].y - halfHeight(child);
      const d = `M${x1} ${y1} L${x2} ${y2}`;
      const depth = path?.indexOf(id) ?? -1;
      const onPath = depth > 0;
      const segmentTime = onPath && routeDuration ? routeDuration / (path.length - 1) : 0;
      const drawn = onPath ? segmentTime > 0 || id === focus : !path && parent.id === frame.parent;
      const color = onPath ? "var(--accent)" : drawn ? "var(--merge)" : "var(--branch)";
      const cx = x1 + (x2 - x1) * 0.54;
      const cy = y1 + (y2 - y1) * 0.54;
      edges.push(<g key={id} data-child-id={id}>
        <path d={d} fill="none" stroke={color} strokeOpacity={drawn ? 0.35 : 1} strokeWidth={onPath ? 3 : 1.8} />
        {drawn && <path key={tick} d={d} fill="none" stroke={color}
          strokeWidth="3" pathLength="1" className={styles.trace}
          style={segmentTime ? { animationDuration: segmentTime + "ms", animationDelay: (depth - 1) * segmentTime + "ms",
            animationTimingFunction: "linear" } : undefined} />}
        <circle cx={cx} cy={cy} r="9" fill={onPath ? color : "#fff"} stroke={color} />
        <text x={cx} y={cy + 4} textAnchor="middle" fill={onPath ? "#fff" : "var(--ink)"} fontSize="12" fontWeight="700">{bit}</text>
      </g>);
    }
  }
  return <div className={styles.canvas}>
    {(widePair || widePath) && <div className={styles.viewSwitch}>
      <span>{showFullTree ? t.fullTree : focusedViewLabel}</span>
      <button type="button" onClick={() => setShowFullTree(!showFullTree)}
        >{showFullTree ? (widePath ? t.showPath : t.showMerge) : t.showFullTree}</button>
    </div>}
    <div ref={viewport} className={styles.treeViewport} style={viewportHeight ? { height: viewportHeight } : undefined}
      role="region" aria-label={t.diagram} tabIndex={canPan ? 0 : undefined}>
      <svg role="img" aria-label={t.diagram} viewBox={`0 0 ${width} ${height}`}
        className="block w-full select-none" style={{ minWidth: width, height }}>
        {pair && <g aria-hidden="true">
          {pair.map(node => <line key={node.id} x1={preview.x} y1={preview.y + 14} x2={points[node.id].x}
            y2={points[node.id].y - halfHeight(node)} stroke="var(--pick)" strokeWidth="1.8" strokeDasharray="4 4" />)}
          <rect x={preview.x - 34} y={preview.y - 14} width="68" height="28" rx="14" fill="var(--pick-fill)" stroke="var(--pick)" strokeDasharray="4 3" />
          <text x={preview.x} y={preview.y + 5} textAnchor="middle" fill="#643e0a" fontSize="13" fontWeight="700">{pair[0].weight} + {pair[1].weight}</text>
        </g>}
        {edges}
        {visible.map(node => {
          const leaf = node.symbol !== undefined;
          const traced = path?.includes(node.id);
          const picked = !path && (node.id === frame.left || node.id === frame.right);
          const joined = !path && node.id === frame.parent;
          const fill = traced ? "var(--accent-soft)" : joined ? "var(--merge-fill)" : picked ? "var(--pick-fill)" : leaf ? "#fff" : "var(--surface-muted)";
          const stroke = traced ? "var(--accent)" : joined ? "var(--merge)" : picked ? "var(--pick)" : "var(--branch)";
          const symbol = leaf ? symbolLabel(node.symbol) : "";
          return <g key={node.id} data-node-id={node.id} transform={`translate(${points[node.id].x} ${points[node.id].y})`}>
            <g className={joined ? styles.join : undefined}>
              <rect x={leaf ? -31 : -24} y={-halfHeight(node)} width={leaf ? 62 : 48} height={2 * halfHeight(node)}
                rx={leaf ? 9 : 15} fill={fill} stroke={stroke} strokeWidth={traced || picked || joined ? 2.4 : 1.5} />
              {leaf && <text x="0" y="-1" textAnchor="middle" fontWeight="700" fontSize={symbol.length > 3 ? 11 : 19}
                fill="var(--ink)">{symbol}</text>}
              <text x="0" y={leaf ? 15 : 5} textAnchor="middle" fontWeight={leaf ? 500 : 700} fontSize={leaf ? 13 : 16}
                fill={leaf ? "var(--muted)" : "var(--ink)"}>{leaf ? "×" : ""}{node.weight}</text>
            </g>
            {compact && !leaf && picked && <text y="34" textAnchor="middle" fontSize="12" fill="var(--muted)">
              {subtreeSymbols(model.leaves, node.id)}
            </text>}
          </g>;
        })}
      </svg>
    </div>
    {canPan && !viewportHeight && <p className={styles.pan}>{t.pan}</p>}
  </div>;
}
