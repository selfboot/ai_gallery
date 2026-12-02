"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownNarrowWide, Check, ChevronLeft, ChevronRight, Circle, ListOrdered, Network, Pause, Pencil, Play, RotateCcw, X } from "lucide-react";
import { examples, parseEdges, traceKruskal } from "./kruskal";
import GraphDiagram from "./GraphDiagram";
import styles from "./kruskal.module.css";

const edgeName = edge => edge.from + "–" + edge.to;
const format = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

function GraphEditor({ graph, t, onApply, onCancel }) {
  const [count, setCount] = useState(graph.nodes.length);
  const [text, setText] = useState(graph.edges.map(edge => edge.join(" ")).join("\n"));
  const [error, setError] = useState("");
  function submit(event) {
    event.preventDefault();
    const result = parseEdges(count, text);
    if (result.error) {
      setError(format(t.errors[result.error], { line: result.line, last: String.fromCharCode(64 + count) }));
      return;
    }
    onApply({ ...result, positions: count === graph.nodes.length ? graph.positions : undefined });
  }
  return <form id="kruskal-editor" className={styles.editor} onSubmit={submit}>
    <label className={styles.field}>{t.nodeCount}
      <select value={count} onChange={event => { setCount(Number(event.target.value)); setError(""); }}>
        {Array.from({ length: 8 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
    </label>
    <label className={styles.field} htmlFor="kruskal-edges">{t.edgeList}</label>
    <textarea id="kruskal-edges" aria-invalid={Boolean(error)} aria-describedby={error ? "kruskal-help kruskal-error" : "kruskal-help"}
      rows={5} value={text} spellCheck={false} onChange={event => { setText(event.target.value); setError(""); }} />
    <p id="kruskal-help">{t.editorHelp}</p>
    {error && <p id="kruskal-error" role="alert" className={styles.error}>{error}</p>}
    <div className={styles.actions}>
      <button type="submit" className={styles.primary}>{t.apply}</button>
      <button type="button" onClick={onCancel}>{t.cancel}</button>
    </div>
  </form>;
}

export default function KruskalVisualizer({ labels: t }) {
  const [scenario, setScenario] = useState("villages");
  const [customGraph, setCustomGraph] = useState(null);
  const [editing, setEditing] = useState(false);
  const editButton = useRef(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const graph = scenario === "custom" ? customGraph : examples[scenario];
  const { sorted, steps } = useMemo(() => traceKruskal(graph), [graph]);
  const last = steps.length - 1;
  const step = steps[index];
  const finished = index === last;
  const skipped = step.path.length > 0;

  useEffect(() => {
    if (!playing || index >= last) return;
    const timer = setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === last) setPlaying(false);
    }, 950 / speed);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed]);

  function goTo(next) {
    setPlaying(false);
    setIndex(next);
  }
  function changeScenario(next) {
    goTo(0);
    setEditing(false);
    setScenario(next);
  }
  function togglePlay() {
    if (finished) setIndex(0);
    setPlaying(!playing);
  }

  let title = t.ready;
  let detail = t.startHint;
  if (step.edge) {
    const edge = edgeName(step.edge);
    title = format(skipped ? t.skip : t.take, { edge });
    detail = skipped
      ? format(t.cycleReason, { path: step.path.join(" → "), edge })
      : format(t.joinReason, { edge, weight: step.edge.weight });
  }
  if (finished) {
    title = step.groups.length === 1 ? t.tree : t.forest;
    if (!step.edge) detail = graph.nodes.length === 1 ? t.single : t.empty;
    else detail += " " + (step.groups.length === 1 ? t.treeReason : format(t.forestReason, { count: step.groups.length }));
  }

  return <section className={styles.lab} aria-label={t.lab}>
    <div className={styles.toolbar}>
      <label className={styles.scenario}><span className={styles.scenarioLabel}>{t.scenario}</span>
        <select value={scenario} onChange={event => changeScenario(event.target.value)}>
          {Object.keys(examples).map(id => <option key={id} value={id}>{t.examples[id]}</option>)}
          {customGraph && <option value="custom">{t.examples.custom}</option>}
        </select>
      </label>
      <button type="button" ref={editButton} aria-expanded={editing} aria-controls={editing ? "kruskal-editor" : undefined} onClick={() => { setPlaying(false); setEditing(!editing); }}>
        <Pencil size={15} aria-hidden="true" />{t.edit}
      </button>
    </div>
    {editing && <GraphEditor graph={graph} t={t} onCancel={() => { setEditing(false); editButton.current.focus(); }} onApply={value => {
      setCustomGraph(value);
      changeScenario("custom");
      editButton.current.focus();
    }} />}
    <div className={styles.columns}>
      <div className={styles.stage}>
        <div className={styles.stageHeading}>
          <div><h2><Network size={21} aria-hidden="true" />{t.graph}</h2>
            <p>{format(t.graphSize, { nodes: graph.nodes.length, edges: sorted.length })}</p></div>
          <div className={styles.cost}><span>{t.cost}</span><strong>{step.cost}</strong></div>
        </div>
        <GraphDiagram graph={graph} sorted={sorted} step={step} index={index} t={t} />
        <div className={styles.legend}>
          <span><i className={styles.unseenMark} />{t.unchecked}</span>
          <span><i className={styles.keptMark} />{t.taken}</span>
          <span><i className={styles.skipMark} />{t.cycle}</span>
        </div>
        <div className={styles.player}>
          <div className={styles.controls}>
            <div className={styles.actions}>
              <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} aria-label={t.prev}>
                <ChevronLeft size={16} aria-hidden="true" /><span className={styles.longLabel}>{t.prev}</span><span className={styles.shortLabel}>{t.prevShort}</span>
              </button>
              <button className={styles.primary} type="button" disabled={last === 0} onClick={togglePlay}>
                {playing ? <Pause size={15} aria-hidden="true" /> : finished ? <RotateCcw size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                {playing ? t.pause : finished ? t.replay : t.play}
              </button>
              <button type="button" disabled={finished} onClick={() => goTo(index + 1)} aria-label={t.next}>
                <span className={styles.longLabel}>{t.next}</span><span className={styles.shortLabel}>{t.nextShort}</span><ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
            <label className={styles.speed}><span className={styles.speedLabel}>{t.speed}</span>
              <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
                {[0.5, 1, 2].map(value => <option key={value} value={value}>{value}×</option>)}
              </select>
            </label>
          </div>
          <div className={styles.readout} aria-live="polite" aria-atomic="true">
            <div className={styles.stepTitle}><span>{format(t.step, { index, last })}</span><h3>{title}</h3></div>
            <p>{detail}</p>
          </div>
        </div>
      </div>
      <aside className={styles.inspector} aria-label={t.queue}>
        <div className={styles.queueHeader}>
          <h2><ListOrdered size={20} aria-hidden="true" />{t.queue}</h2>
          <span><ArrowDownNarrowWide size={14} aria-hidden="true" />{t.order}</span>
        </div>
        {sorted.length > 0 ? <ol className={styles.queue}>
          {sorted.map((edge, i) => {
            const checked = i < index;
            const picked = step.chosen.includes(edge.id);
            const active = i + 1 === index;
            const status = picked ? t.taken : checked ? t.skipped : finished ? t.unneeded : i === index ? t.nextEdge : t.unchecked;
            const Icon = picked ? Check : checked ? X : Circle;
            return <li key={edge.id}><button type="button" className={styles.edgeRow} disabled={i >= last}
              aria-current={active ? "step" : undefined} onClick={() => goTo(i + 1)}>
              <span className={styles.pair}>{edgeName(edge)}</span>
              <span className={styles.edgeCost} aria-label={format(t.edgeWeight, { weight: edge.weight })}>{edge.weight}</span>
              <span className={picked ? styles.yes : checked ? styles.no : styles.pending}>
                <Icon size={13} strokeWidth={picked || checked ? 2.6 : 1.5} aria-hidden="true" />{status}
              </span>
            </button></li>;
          })}
        </ol> : <p className={styles.noEdges}>{t.noEdges}</p>}
        <div className={styles.components}>
          <h3>{t.components} <span>{step.groups.length}</span></h3>
          <ul>{step.groups.map(group => <li key={group.join("")}>{group.join(" · ")}</li>)}</ul>
          <p>{format(t.chosenCount, { count: step.chosen.length })}</p>
        </div>
      </aside>
    </div>
  </section>;
}
