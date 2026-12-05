import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowDownUp, Layers, Link2 } from "lucide-react";
import styles from "./lru.module.css";

// Connect each map entry to its actual node, including a temporarily unlinked node.
export default function Diagram({ frame, capacity, labels: t, onAccess }) {
  const ref = useRef(null);
  const viewport = useRef(null);
  const marker = useId().replace(/:/g, "");
  const [lines, setLines] = useState([]);
  useLayoutEffect(() => {
    const el = ref.current;
    function measure() {
      const origin = el.getBoundingClientRect();
      const targets = new Map(Array.from(el.querySelectorAll("[data-node]"), (n) => [n.dataset.node, n]));
      setLines(
        Array.from(el.querySelectorAll("[data-entry]"), (row) => {
          const id = row.dataset.entry;
          const a = row.getBoundingClientRect();
          const b = targets.get(id).getBoundingClientRect();
          const x = a.right - origin.left,
            y = a.top + a.height / 2 - origin.top;
          const end = b.left - origin.left - 3,
            bottom = b.top + b.height / 2 - origin.top;
          const mid = (x + end) / 2;
          return { id: Number(id), d: `M ${x} ${y} C ${mid} ${y}, ${mid} ${bottom}, ${end} ${bottom}` };
        }),
      );
    }
    measure();
    const scroller = viewport.current;
    const active = el.querySelector("[data-node][data-active], [data-lookup-result]");
    if (frame.phase === "ready") scroller.scrollTop = 0;
    if (active && scroller.scrollHeight > scroller.clientHeight) {
      const bounds = scroller.getBoundingClientRect();
      const target = active.getBoundingClientRect();
      if (target.top < bounds.top || target.bottom > bounds.bottom) {
        scroller.scrollTop += target.top - bounds.top - (bounds.height - target.height) / 2;
      }
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [frame]);
  function node(n) {
    return (
      <button
        type="button"
        data-node={n.id}
        data-active={n.id === frame.focus || undefined}
        aria-label={t.access + " " + n.key}
        onClick={() => onAccess(n.key)}
      >
        <strong>{n.key}</strong>
        <small>N{n.id}</small>
      </button>
    );
  }
  return (
    <div className={styles.diagram} ref={viewport} data-scrollable={capacity > 5 || undefined}>
      <div className={styles.board} ref={ref}>
        <svg aria-hidden="true" className={styles.wires}>
          <defs>
            {["normal", "active"].map((kind) => (
              <marker key={kind} id={marker + kind} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0 0 L6 3 L0 6 Z" fill={kind === "active" ? "var(--accent)" : "#889da5"} />
              </marker>
            ))}
          </defs>
          {lines.map((line) => (
            <path
              key={line.id}
              pathLength="1"
              d={line.d}
              data-active={line.id === frame.focus || undefined}
              markerEnd={`url(#${marker}${line.id === frame.focus ? "active" : "normal"})`}
            />
          ))}
        </svg>
        <div className={styles.map}>
          <h3>
            <Layers size={17} />
            {t.map}
          </h3>
          <p>{t.mapCaption}</p>
          {frame.index.map((n) => (
            <button
              type="button"
              data-entry={n.id}
              key={n.id}
              data-active={n.id === frame.focus || undefined}
              aria-label={t.access + " " + n.key}
              onClick={() => onAccess(n.key)}
            >
              <strong>{n.key}</strong>
              <small>→ N{n.id}</small>
            </button>
          ))}
          {frame.phase === "miss" && (
            <div data-lookup-result className={styles.miss}>
              {frame.key} → ∅
            </div>
          )}
          {frame.phase === "evict" && (
            <div data-lookup-result className={styles.deleted}>
              <del>
                {frame.subject} → N{frame.focus}
              </del>
              <span>{t.deleted}</span>
            </div>
          )}
          {!frame.index.length && <small>{t.emptyMap}</small>}
        </div>
        <div className={styles.list}>
          <h3>
            <Link2 size={17} />
            {t.chain}
          </h3>
          <p>
            {t.used} {frame.chain.length} / {capacity}
          </p>
          <span className={styles.end}>HEAD · {t.recent}</span>
          {frame.chain.map((n) => (
            <div key={n.id} className={styles.segment}>
              <ArrowDownUp aria-hidden="true" size={16} />
              {node(n)}
            </div>
          ))}
          <div className={styles.segment}>
            <ArrowDownUp aria-hidden="true" size={16} />
            <span className={styles.end}>TAIL · {t.old}</span>
          </div>
          {frame.detached && (
            <div className={styles.detached}>
              <small>{t.detached}</small>
              {node(frame.detached)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
