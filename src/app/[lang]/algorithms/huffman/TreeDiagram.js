import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { symbolLabel } from "./huffman";
import { layoutTree } from "./treeLayout";
import styles from "./huffman.module.css";

function subtreeSymbols(leaves, id) {
  const symbols = leaves.filter(leaf => leaf.path.includes(id))
    .sort((a, b) => a.column - b.column).map(leaf => symbolLabel(leaf.symbol));
  return symbols.length > 3 ? symbols[0] + " … " + symbols.at(-1) : symbols.join(" · ");
}

export default function TreeDiagram({ model, frame, path, tick, labels: t }) {
  const viewport = useRef(null);
  const [available, setAvailable] = useState(0);
  const [showFullTree, setShowFullTree] = useState(false);
  useEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => setAvailable(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { points, width, height, compact, widePair, focusLeft, focusRight } =
    layoutTree(model, frame, available, path, showFullTree);
  const pair = frame.kind === "pick" ? [model.nodes[frame.left], model.nodes[frame.right]] : null;
  const preview = pair && points[frame.parent];
  const focus = path?.at(-1) ?? frame.parent ?? frame.left ?? model.root;
  useLayoutEffect(() => {
    const el = viewport.current;
    if (available && (focusLeft < el.scrollLeft || focusRight > el.scrollLeft + available)) {
      el.scrollLeft = Math.max(0, Math.min(width - available, (focusLeft + focusRight - available) / 2));
    }
  }, [available, width, focusLeft, focusRight]);

  const visible = model.nodes.slice(0, frame.visible).filter(node => points[node.id]);
  const edges = [];
  for (const parent of visible) {
    if (parent.symbol !== undefined) continue;
    for (const [bit, id] of [parent.left, parent.right].entries()) {
      const child = model.nodes[id];
      if (!points[id]) continue;
      const x1 = points[parent.id].x, x2 = points[id].x;
      const y1 = points[parent.id].y + 15, y2 = points[id].y - (child.symbol === undefined ? 15 : 21);
      const d = `M${x1} ${y1} L${x2} ${y2}`;
      const onPath = path?.includes(id);
      const drawn = onPath ? id === focus : !path && parent.id === frame.parent;
      const color = onPath ? "#0f766e" : drawn ? "#2563eb" : "#8ba1b8";
      const cx = x1 + (x2 - x1) * 0.54;
      const cy = y1 + (y2 - y1) * 0.54;
      edges.push(<g key={id} data-child-id={id}>
        <path d={d} fill="none" stroke={color} strokeOpacity={drawn ? 0.35 : 1} strokeWidth={onPath ? 3 : 1.8} />
        {drawn && <path key={tick} d={d} fill="none" stroke={onPath ? "#14b8a6" : "#2563eb"}
          strokeWidth="3" pathLength="1" className={styles.trace} />}
        <circle cx={cx} cy={cy} r="9" fill={onPath ? "#ccfbf1" : "#f8fafc"} />
        <text x={cx} y={cy + 4} textAnchor="middle" fill={onPath ? "#115e59" : "#415877"} fontSize="12" fontWeight="700">{bit}</text>
      </g>);
    }
  }
  return <div className={styles.canvas}>
    {widePair && <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 sm:px-5">
      <span className="text-xs font-semibold text-slate-700">{compact ? t.mergeView : t.fullTree}</span>
      <button type="button" onClick={() => setShowFullTree(!showFullTree)}
        className="min-h-11 text-sm font-semibold text-blue-700 hover:underline">{compact ? t.showFullTree : t.showMerge}</button>
    </div>}
    <div ref={viewport} className="overflow-x-auto overscroll-x-contain focus-visible:outline-blue-600"
      role="region" aria-label={t.diagram} tabIndex={available && width > available ? 0 : undefined}>
      <svg role="img" aria-label={t.diagram} viewBox={`0 0 ${width} ${height}`}
        className="block w-full select-none" style={{ minWidth: width, height }}>
        {pair && <g aria-hidden="true">
          {pair.map(node => <line key={node.id} x1={preview.x} y1={preview.y + 14} x2={points[node.id].x}
            y2={points[node.id].y - (node.symbol === undefined ? 15 : 21)} stroke="#b68134" strokeWidth="1.8" strokeDasharray="4 4" />)}
          <rect x={preview.x - 34} y={preview.y - 14} width="68" height="28" rx="14" fill="#fffbeb" stroke="#b68134" strokeDasharray="4 3" />
          <text x={preview.x} y={preview.y + 5} textAnchor="middle" fill="#835314" fontSize="13" fontWeight="700">{pair[0].weight} + {pair[1].weight}</text>
        </g>}
        {edges}
        {visible.map(node => {
          const leaf = node.symbol !== undefined;
          const traced = path?.includes(node.id);
          const picked = !path && (node.id === frame.left || node.id === frame.right);
          const joined = !path && node.id === frame.parent;
          const fill = traced ? "#ccfbf1" : joined ? "#dbeafe" : picked ? "#fff3d7" : leaf ? "#fff" : "#eff6ff";
          const stroke = traced ? "#0f766e" : joined ? "#2563eb" : picked ? "#b9791e" : leaf ? "#aebed0" : "#87a9d5";
          const symbol = leaf ? symbolLabel(node.symbol) : "";
          return <g key={node.id} data-node-id={node.id} transform={`translate(${points[node.id].x} ${points[node.id].y})`}>
            <g className={joined ? styles.join : undefined}>
              <rect x={leaf ? -28 : -22} y={leaf ? -21 : -15} width={leaf ? 56 : 44} height={leaf ? 42 : 30}
                rx={leaf ? 9 : 15} fill={fill} stroke={stroke} strokeWidth={traced || picked || joined ? 2.4 : 1.5} />
              {leaf && <text x="0" y="-1" textAnchor="middle" fontWeight="700" fontSize={symbol.length > 3 ? 11 : 17}
                fill="#183048">{symbol}</text>}
              <text x="0" y={leaf ? 14 : 5} textAnchor="middle" fontWeight={leaf ? 500 : 700} fontSize={leaf ? 12 : 15}
                fill={leaf ? "#475569" : "#194983"}>{leaf ? "×" : ""}{node.weight}</text>
            </g>
            {compact && !leaf && picked && <text y="34" textAnchor="middle" fontSize="12" fill="#475569">
              {subtreeSymbols(model.leaves, node.id)}
            </text>}
          </g>;
        })}
      </svg>
    </div>
    {available > 0 && width > available + 1 && <p className="pb-2 text-center text-xs text-slate-600">↔ {t.pan}</p>}
  </div>;
}
