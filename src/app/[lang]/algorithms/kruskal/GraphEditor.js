import { useEffect, useMemo, useRef, useState } from "react";
import { ListOrdered, Network, Pencil } from "lucide-react";
import GraphDiagram from "./GraphDiagram";
import { nodePosition, orderedEndpoints, parseEdges, parseWeight, sortEdges, vertexNames } from "./kruskal";
import { edgeName, format } from "./labels";
import styles from "./kruskal.module.css";

function EdgeDialog({ pair, edge, t, onSave, onRemove, onCancel }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const [text, setText] = useState(String(edge?.weight ?? 1));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    const opener = document.activeElement;
    const editor = el.closest("#kruskal-editor");
    el.showModal();
    input.current.select();
    return () => {
      el.close();
      const target = opener?.isConnected && opener !== document.body ? opener : editor?.querySelector("[data-vertex]");
      target?.focus({ preventScroll: true });
    };
  }, []);

  function submit(event) {
    event.preventDefault();
    const weight = parseWeight(text);
    if (weight === null) {
      setInvalid(true);
      input.current.focus();
    } else {
      onSave(weight);
    }
  }

  return <dialog ref={dialog} className={styles.edgeDialog} aria-labelledby="kruskal-edge-title"
    onCancel={event => { event.preventDefault(); onCancel(); }}>
    <form onSubmit={submit}>
      <h3 id="kruskal-edge-title">{format(edge ? t.changeEdge : t.connectEdge, { edge: pair.join("–") })}</h3>
      <label htmlFor="kruskal-weight">{t.weight}</label>
      <input ref={input} id="kruskal-weight" type="text" autoComplete="off" value={text} aria-invalid={invalid}
        aria-describedby="kruskal-weight-help" onChange={event => { setText(event.target.value); setInvalid(false); }} />
      <p id="kruskal-weight-help" role={invalid ? "alert" : undefined} className={invalid ? styles.error : undefined}>{t.weightRange}</p>
      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>{t.saveEdge}</button>
        <button type="button" onClick={onCancel}>{t.cancel}</button>
        {edge && <button className={styles.remove} type="button" onClick={onRemove}>{t.removeEdge}</button>}
      </div>
    </form>
  </dialog>;
}

export default function GraphEditor({ graph, t, onApply, onCancel }) {
  const [draft, setDraft] = useState(() => ({ ...graph, positions: graph.nodes.map((_, i) => nodePosition(graph, i)) }));
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [first, setFirst] = useState(null);
  const [pair, setPair] = useState(null);
  const sorted = useMemo(() => sortEdges(draft.edges), [draft.edges]);
  const editingEdge = pair && sorted.find(edge => edge.from === pair[0] && edge.to === pair[1]);

  function openEdge(a, b) {
    setFirst(null);
    setPair(orderedEndpoints(a, b));
  }
  function select(id) {
    if (id && first && first !== id) openEdge(first, id);
    else setFirst(first === id ? null : id);
  }
  function add(point) {
    setFirst(null);
    setDraft(prev => {
      const id = vertexNames[prev.nodes.length];
      if (!id) return prev;
      return { ...prev, nodes: [...prev.nodes, id], positions: [...prev.positions, point] };
    });
  }
  function move(id, point) {
    setDraft(prev => ({ ...prev, positions: prev.positions.map((old, i) => prev.nodes[i] === id ? point : old) }));
  }
  function changeEdge(weight) {
    const [a, b] = pair;
    setDraft(prev => {
      const edges = prev.edges.filter(([u, v]) => !((u === a && v === b) || (u === b && v === a)));
      if (weight !== null) edges.push([a, b, weight]);
      return { ...prev, edges };
    });
    setPair(null);
  }
  function openList() {
    setFirst(null);
    setError("");
    setList({ count: draft.nodes.length, text: draft.edges.map(edge => edge.join(" ")).join("\n") });
  }
  function readList() {
    if (!list.count && list.text.trim()) {
      setError(t.chooseCount);
      return null;
    }
    const result = parseEdges(list.count, list.text);
    if (result.error) {
      setError(format(t.errors[result.error], { line: result.line, last: vertexNames[list.count - 1] }));
      return null;
    }
    const positions = draft.positions.slice(0, result.nodes.length);
    if (positions.length < result.nodes.length) {
      const available = result.nodes.map((_, i) => nodePosition(result, i));
      // Reserve the nearest layout slot for each existing vertex before placing new ones.
      for (const [x, y] of positions) {
        let nearest = 0;
        let distance = Infinity;
        available.forEach(([u, v], i) => {
          const d = (u - x) ** 2 + (v - y) ** 2;
          if (d < distance) { nearest = i; distance = d; }
        });
        available.splice(nearest, 1);
      }
      positions.push(...available);
    }
    return { ...result, positions };
  }

  if (list) return <form id="kruskal-editor" className={styles.editor} onSubmit={event => {
    event.preventDefault();
    const value = readList();
    if (value?.nodes.length) onApply(value);
  }}>
    <div className={styles.queueHeader}>
      <h2><ListOrdered size={20} aria-hidden="true" />{t.listMode}</h2>
      <button type="button" onClick={() => {
        const value = readList();
        if (value) { setDraft(value); setList(null); }
      }}><Network size={16} aria-hidden="true" />{t.toCanvas}</button>
    </div>
    <label className={styles.field}>{t.nodeCount}
      <select value={list.count} onChange={event => { setList({ ...list, count: Number(event.target.value) }); setError(""); }}>
        {list.count === 0 && <option value={0}>0</option>}
        {vertexNames.map((id, i) => <option key={id} value={i + 1}>{i + 1}</option>)}
      </select>
    </label>
    <label className={styles.field} htmlFor="kruskal-edges">{t.edgeList}</label>
    <textarea id="kruskal-edges" aria-invalid={Boolean(error)} aria-describedby={error ? "kruskal-help kruskal-error" : "kruskal-help"}
      rows={5} value={list.text} spellCheck={false} onChange={event => { setList({ ...list, text: event.target.value }); setError(""); }} />
    <p id="kruskal-help">{t.editorHelp}</p>
    {error && <p id="kruskal-error" role="alert" className={styles.error}>{error}</p>}
    <div className={styles.actions}>
      <button type="submit" className={styles.primary} disabled={!list.count}>{t.apply}</button>
      <button type="button" onClick={onCancel}>{t.cancel}</button>
    </div>
  </form>;

  const hint = first ? format(t.chooseEnd, { vertex: first })
    : draft.nodes.length === vertexNames.length ? format(t.vertexLimit, { count: vertexNames.length }) : t.canvasHelp;

  return <div id="kruskal-editor" className={styles.columns}>
    <div className={styles.stage}>
      <div className={styles.stageHeading}>
        <div><h2><Network size={21} aria-hidden="true" />{t.canvasTitle}</h2>
          <p>{format(t.graphSize, { nodes: draft.nodes.length, edges: draft.edges.length })}</p></div>
        <button type="button" onClick={openList}><ListOrdered size={16} aria-hidden="true" />{t.listMode}</button>
      </div>
      <GraphDiagram graph={draft} sorted={sorted} t={t} editor={{ selected: pair ?? (first ? [first] : []), select, openEdge, add, move }} />
      <div className={styles.editFooter}>
        <p id="kruskal-canvas-help" role="status">{hint}</p>
        <div className={styles.editActions}>
          <div className={styles.actions}>
            <button className={styles.primary} type="button" disabled={!draft.nodes.length} onClick={() => onApply(draft)}>{t.apply}</button>
            <button type="button" onClick={onCancel}>{t.cancel}</button>
          </div>
          <button type="button" disabled={!draft.nodes.length} onClick={() => { setDraft({ nodes: [], edges: [], positions: [] }); setFirst(null); }}>{t.blank}</button>
        </div>
      </div>
    </div>
    <aside className={styles.inspector} aria-label={t.drawnEdges}>
      <div className={styles.queueHeader}>
        <h2><ListOrdered size={20} aria-hidden="true" />{t.drawnEdges}</h2><span>{t.weight}</span>
      </div>
      {sorted.length ? <ul className={styles.queue}>{sorted.map(edge => <li key={edge.id}>
        <button type="button" className={styles.editEdgeRow} onClick={() => openEdge(edge.from, edge.to)}
          aria-label={format(t.changeEdge, { edge: edgeName(edge) }) + ", " + format(t.edgeWeight, { weight: edge.weight })}>
          <span className={styles.pair}>{edgeName(edge)}</span><span>{edge.weight}</span><Pencil size={14} aria-hidden="true" />
        </button>
      </li>)}</ul> : <p className={styles.noEdges}>{t.noEdges}</p>}
    </aside>
    {pair && <EdgeDialog pair={pair} edge={editingEdge} t={t} onSave={changeEdge}
      onRemove={() => changeEdge(null)} onCancel={() => setPair(null)} />}
  </div>;
}
