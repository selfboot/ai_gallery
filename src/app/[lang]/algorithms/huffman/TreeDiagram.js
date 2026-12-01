import { useEffect, useRef, useState } from "react";
import { symbolLabel } from "./huffman";
import styles from "./huffman.module.css";

const LEVEL = 68;

export default function TreeDiagram({ model, frame, path, tick, labels: t }) {
  const viewport = useRef(null);
  const [available, setAvailable] = useState(0);
  useEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => setAvailable(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pitch = Math.max(74, Math.min(132, ((available || 300) - 24) / model.leaves.length));
  const width = Math.max(180, 24 + pitch * model.leaves.length);
  const pair = frame.kind === "pick" ? [model.nodes[frame.left], model.nodes[frame.right]] : null;
  const nextLevel = pair ? 1 + Math.max(pair[0].height, pair[1].height) : 0;
  const levels = Math.max(nextLevel, ...frame.queue.map(id => model.nodes[id].height));
  const height = Math.max(144, 70 + levels * LEVEL);
  const x = node => (width - pitch * model.leaves.length) / 2 + (node.column + 0.5) * pitch;
  const levelY = level => (height + levels * LEVEL) / 2 - level * LEVEL;
  const y = node => levelY(node.height);
  const focus = path?.at(-1) ?? frame.parent ?? frame.left ?? model.root;
  const focusX = pair ? (x(pair[0]) + x(pair[1])) / 2 : x(model.nodes[focus]);
  useEffect(() => {
    const el = viewport.current;
    if (!available || width <= available) return;
    if (focusX - 40 < el.scrollLeft || focusX + 40 > el.scrollLeft + available) {
      el.scrollLeft = focusX - available / 2;
    }
  }, [available, width, focusX]);

  const visible = model.nodes.slice(0, frame.visible);
  const edges = [];
  for (const parent of visible) {
    if (parent.symbol !== undefined) continue;
    for (const [bit, id] of [parent.left, parent.right].entries()) {
      const child = model.nodes[id];
      const x1 = x(parent), x2 = x(child);
      const y1 = y(parent) + 14, y2 = y(child) - (child.symbol === undefined ? 16 : 21);
      const d = `M${x1} ${y1} L${x2} ${y2}`;
      const onPath = path?.includes(id);
      const drawn = onPath ? id === focus : !path && parent.id === frame.parent;
      const color = onPath ? "#0f766e" : drawn ? "#2563eb" : "#8ba1b8";
      const cx = x1 + (x2 - x1) * 0.54;
      const cy = y1 + (y2 - y1) * 0.54;
      edges.push(<g key={id}>
        <path d={d} fill="none" stroke={color} strokeOpacity={drawn ? 0.35 : 1} strokeWidth={onPath ? 3 : 1.8} />
        {drawn && <path key={tick} d={d} fill="none" stroke={onPath ? "#14b8a6" : "#2563eb"}
          strokeWidth="3" pathLength="1" className={styles.trace} />}
        <circle cx={cx} cy={cy} r="9" fill={onPath ? "#ccfbf1" : "#f8fafc"} />
        <text x={cx} y={cy + 4} textAnchor="middle" fill={onPath ? "#115e59" : "#415877"} fontSize="12" fontWeight="700">{bit}</text>
      </g>);
    }
  }
  return <div className={styles.canvas}>
    <div ref={viewport} className="overflow-x-auto overscroll-x-contain focus-visible:outline-blue-600"
      role="region" aria-label={t.diagram} tabIndex={available && width > available ? 0 : undefined}>
      <svg role="img" aria-label={t.diagram} viewBox={`0 0 ${width} ${height}`}
        className="block w-full select-none" style={{ minWidth: width, height }}>
        {pair && <g aria-hidden="true">
          {pair.map(node => <line key={node.id} x1={focusX} y1={levelY(nextLevel) + 14} x2={x(node)}
            y2={y(node) - (node.symbol === undefined ? 16 : 21)} stroke="#b68134" strokeWidth="1.8" strokeDasharray="4 4" />)}
          <rect x={focusX - 34} y={levelY(nextLevel) - 14} width="68" height="28" rx="14" fill="#fffbeb" stroke="#b68134" strokeDasharray="4 3" />
          <text x={focusX} y={levelY(nextLevel) + 5} textAnchor="middle" fill="#835314" fontSize="13" fontWeight="700">{pair[0].weight} + {pair[1].weight}</text>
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
          return <g key={node.id} className={styles.node} style={{ transform: `translate(${x(node)}px, ${y(node)}px)` }}>
            <g className={joined ? styles.join : undefined}>
              <rect x={leaf ? -28 : -22} y={leaf ? -21 : -15} width={leaf ? 56 : 44} height={leaf ? 42 : 30}
                rx={leaf ? 9 : 15} fill={fill} stroke={stroke} strokeWidth={traced || picked || joined ? 2.4 : 1.5} />
              {leaf && <text x="0" y="-1" textAnchor="middle" fontWeight="700" fontSize={symbol.length > 3 ? 11 : 17}
                fill="#183048">{symbol}</text>}
              <text x="0" y={leaf ? 14 : 5} textAnchor="middle" fontWeight={leaf ? 500 : 700} fontSize={leaf ? 12 : 15}
                fill={leaf ? "#475569" : "#194983"}>{leaf ? "×" : ""}{node.weight}</text>
            </g>
          </g>;
        })}
      </svg>
    </div>
    {available > 0 && width > available + 1 && <p className="pb-2 text-center text-xs text-slate-600">↔ {t.pan}</p>}
  </div>;
}
