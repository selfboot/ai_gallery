import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./tree.module.css";

const NODE_HEIGHT = 42;
const LEVEL_GAP = 102;
const SIBLING_GAP = 30;

function layoutTree(tree) {
  const positions = {};
  const levels = [];
  function measure(id) {
    const node = tree.nodes[id];
    const cells = [];
    let contentWidth = 0;
    for (const key of node.keys) {
      const width = Math.max(42, String(key).length * 10 + 16);
      cells.push({ x: 4 + contentWidth, width });
      contentWidth += width;
    }
    const width = Math.max(52, contentWidth + 8);
    const childWidths = node.children?.map(measure) || [];
    const childrenWidth = childWidths.reduce((sum, size) => sum + size, 0) + Math.max(0, childWidths.length - 1) * SIBLING_GAP;
    const span = Math.max(width, childrenWidth);
    positions[id] = { id, width, span, cells, childrenWidth };
    return span;
  }
  const width = Math.max(252, measure(tree.root) + 36);
  const onlyLeaf = !tree.nodes[tree.root].children;
  function place(id, x, level) {
    const box = positions[id];
    box.x = x;
    box.y = onlyLeaf ? 112 : 42 + level * LEVEL_GAP;
    (levels[level] ||= []).push(id);
    let start = x - box.childrenWidth / 2;
    for (const child of tree.nodes[id].children || []) {
      const span = positions[child].span;
      place(child, start + span / 2, level + 1);
      start += span + SIBLING_GAP;
    }
  }
  place(tree.root, width / 2, 0);
  const height = positions[levels.at(-1)[0]].y + NODE_HEIGHT + 32;
  return { positions, levels, width, height };
}

function cellCenter(node, box, key) {
  const index = node.keys.indexOf(key);
  if (index < 0) return box.x;
  const cell = box.cells[index];
  return box.x - box.width / 2 + cell.x + cell.width / 2;
}

function TravelingKey({ value, startX, startY, endX, endY }) {
  const width = Math.max(36, String(value).length * 10 + 14);
  return (
    <g className={styles.transfer} aria-hidden="true" style={{
      "--src-x": startX + "px", "--src-y": startY + "px",
      "--dst-x": endX + "px", "--dst-y": endY + "px",
    }}>
      <rect x={-width / 2} y="-15" width={width} height="30" rx="6" fill="#ffe3a1" stroke="#b46e0b" />
      <text textAnchor="middle" y="6" fill="#803a0a" fontSize="17" fontWeight="650">{value}</text>
    </g>
  );
}

function PageNode({ node, box, frame, t }) {
  const index = Boolean(node.children);
  const active = node.id === frame.focus;
  const label = node.id === frame.tree.root ? (index ? t.root : t.rootLeaf) : (index ? t.index : t.leaf);
  const color = index ? "#24539a" : "#106859";
  const border = index ? "#91b4e8" : "#77bcae";
  const related = node.id === frame.from;
  return (
    <g className={styles.node} style={{ transform: `translate(${box.x - box.width / 2}px, ${box.y}px)` }}>
      <g className={frame.kind === "splitLeaf" && active ? styles.appear : undefined}>
        <text x={box.width / 2} y="-10" textAnchor="middle" fontSize="12" fontWeight="600" fill={color}>{label}</text>
        <rect width={box.width} height={NODE_HEIGHT} rx="9"
          fill={index ? "#eff6ff" : "#edf9f6"} stroke={active || related ? color : border} strokeWidth={active ? 2.5 : 1.5} />
        {!node.keys.length && <text x={box.width / 2} y="27" textAnchor="middle" fill={color}>∅</text>}
        {node.keys.map((key, i) => {
          const { x, width } = box.cells[i];
          const pending = node.id === frame.pending && frame.key === key;
          const boundary = related && (key === frame.lower || key === frame.upper);
          const marked = boundary || (frame.key === key && (active || (related && frame.kind === "copyUp")));
          const hit = !index && frame.hits?.includes(key);
          const arriving = active && (frame.kind === "splitLeaf" ||
            ((frame.kind === "copyUp" || frame.kind === "moveUp") && key === frame.key));
          return (
            <g key={key} className={styles.cell} style={{ transform: `translateX(${x}px)` }}>
              {i > 0 && <line x1="0" x2="0" y1="10" y2="32" stroke={border} />}
              {pending ? <rect x="4" y="6" width={width - 8} height="30" rx="5" fill="white" stroke={border} strokeDasharray="3 3" /> : <>
                {(marked || hit) && <rect x="3" y="5" width={width - 6} height="32" rx="5"
                  fill={hit ? "#0f766e" : "#fde4aa"} />}
                <text x={width / 2} y="27" textAnchor="middle" fontSize="17" fontWeight="650" className={arriving ? styles.arriving : undefined}
                  fill={hit ? "#fff" : marked ? "#803a0a" : "#172c40"}>{key}</text>
              </>}
            </g>
          );
        })}
      </g>
    </g>
  );
}

export default function TreeDiagram({ frame, previous, t, incoming, ready }) {
  const { tree } = frame;
  const { positions, levels, width, height } = useMemo(() => layoutTree(tree), [tree]);
  const oldTree = (frame.kind === "splitLeaf" || frame.kind === "moveUp") ? previous?.tree : null;
  const oldLayout = useMemo(() => oldTree ? layoutTree(oldTree) : null, [oldTree]);
  const viewport = useRef(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  useEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => setViewportWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = viewport.current;
    if (!el || !viewportWidth || width <= viewportWidth) return;
    const box = positions[frame.focus];
    const left = box.x - box.width / 2 - 12;
    const right = box.x + box.width / 2 + 12;
    if (left < el.scrollLeft || right > el.scrollLeft + viewportWidth) {
      el.scrollLeft = box.x - viewportWidth / 2;
    }
  }, [positions, frame.focus, width, viewportWidth]);

  const lines = [];
  const links = [];
  for (const box of Object.values(positions)) {
    const node = tree.nodes[box.id];
    for (const [i, child] of (node.children || []).entries()) {
      const target = positions[child];
      const startX = box.x - box.width / 2 + (i + 0.5) * box.width / node.children.length;
      const y = box.y + NODE_HEIGHT;
      const path = `M ${startX} ${y} C ${startX} ${y + 20}, ${target.x} ${target.y - 40}, ${target.x} ${target.y - 26}`;
      const active = frame.from === box.id && frame.focus === child;
      lines.push(<g key={child}>
        <path d={path} fill="none" stroke="#9badc3" strokeWidth="1.6" />
        {active && <path d={path} pathLength="1" className={styles.trace} fill="none" stroke="#2563eb" strokeWidth="3" />}
      </g>);
    }
    if (node.next != null) {
      const next = positions[node.next];
      const x1 = box.x + box.width / 2 + 2;
      const x2 = next.x - next.width / 2 - 4;
      const y = box.y + NODE_HEIGHT / 2;
      const active = frame.from === node.id && frame.focus === node.next;
      links.push(<g key={node.id} fill="none" stroke={active ? "#057566" : "#599b91"} strokeWidth={active ? 3 : 1.8}>
        <path d={`M${x1} ${y}H${x2}`} strokeDasharray={active ? undefined : "4 3"} />
        <path d={`m${x2 - 5} ${y - 4} 5 4 -5 4`} strokeLinejoin="round" />
        {active && <path d={`M${x1} ${y}H${x2}`} pathLength="1" className={styles.trace} stroke="#14b8a6" />}
      </g>);
    }
  }

  const motion = [];
  if (frame.kind === "copyUp" || oldLayout) {
    const sourceTree = oldTree || tree;
    const source = oldLayout ? oldLayout.positions[frame.from] : positions[frame.from];
    const target = positions[frame.focus];
    // Narrow diagrams are centered in the viewport. Translate old coordinates into the new viewBox.
    const centerOffset = oldLayout
      ? Math.max(0, (viewportWidth - oldLayout.width) / 2) - Math.max(0, (viewportWidth - width) / 2) : 0;
    const movingKeys = frame.kind === "splitLeaf" ? tree.nodes[frame.focus].keys : [frame.key];
    for (const key of movingKeys) {
      motion.push(<TravelingKey key={frame.kind + key} value={key}
        startX={cellCenter(sourceTree.nodes[frame.from], source, key) + centerOffset} startY={source.y + NODE_HEIGHT / 2}
        endX={cellCenter(tree.nodes[frame.focus], target, key)} endY={target.y + NODE_HEIGHT / 2} />);
    }
  }
  const leaves = levels.at(-1).map(id => "[" + tree.nodes[id].keys.join(", ") + "]").join(" → ");
  const showIncoming = levels.length === 1 && incoming !== null;
  const tokenWidth = showIncoming ? Math.max(48, String(incoming).length * 10 + 28) : 0;
  return (
    <div className={styles.canvas} data-ready={ready}>
      <div ref={viewport} className="overflow-x-auto overscroll-x-contain focus-visible:outline-blue-600"
        role="region" aria-label={t.diagram} tabIndex={viewportWidth && width > viewportWidth ? 0 : undefined}>
        <svg viewBox={`0 0 ${width} ${height}`} aria-label={`${t.diagram}. ${t.leafChain}: ${leaves}`} role="img"
          className="block w-full select-none tabular-nums" style={{ height, minWidth: width }}>
          {lines}{links}
          {Object.values(positions).map(box =>
            <PageNode key={box.id} node={tree.nodes[box.id]} box={box} frame={frame} t={t} />)}
          {showIncoming && <g transform={`translate(${width / 2}, 40)`}>
            <rect x={-tokenWidth / 2} y="-16" width={tokenWidth} height="29" rx="14" fill="#fff3d7" stroke="#e5b960" />
            <text textAnchor="middle" y="4" fontSize="15" fontWeight="650" fill="#85450c">{`+ ${incoming}`}</text>
            <path d="M0 18v24m-5-5 5 5 5-5" stroke="#aa7321" fill="none" strokeWidth="1.8" />
          </g>}
          {motion}
        </svg>
      </div>
      {viewportWidth > 0 && width > viewportWidth && <p className="pb-2 text-center text-xs text-slate-600">↔ {t.pan}</p>}
    </div>
  );
}
