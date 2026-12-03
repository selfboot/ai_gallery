"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownNarrowWide, Check, ChevronLeft, ChevronRight, Circle, ListOrdered, Network, Pause, Pencil, Play, RotateCcw, Shuffle, X } from "lucide-react";
import { examples, traceKruskal } from "./kruskal";
import { edgeDensities, generateRandomGraph, randomVertexCounts } from "./randomGraph";
import GraphDiagram from "./GraphDiagram";
import GraphEditor from "./GraphEditor";
import { edgeName, format } from "./labels";
import styles from "./kruskal.module.css";

const commonCounts = [12, 24, 50, 75, 100];
const otherCounts = randomVertexCounts.filter(count => !commonCounts.includes(count));

const CandidateRow = memo(function CandidateRow({ edge, index, active, status, disabled, t, onSelect }) {
  const picked = status === "taken";
  const skipped = status === "skipped";
  const Icon = picked ? Check : skipped ? X : Circle;
  return <li><button type="button" className={styles.edgeRow} disabled={disabled}
    aria-current={active ? "step" : undefined} onClick={() => onSelect(index + 1)}>
    <span className={styles.pair}>{edgeName(edge)}</span>
    <span className={styles.edgeCost} aria-label={format(t.edgeWeight, { weight: edge.weight })}>{edge.weight}</span>
    <span className={picked ? styles.yes : skipped ? styles.no : styles.pending}>
      <Icon size={13} strokeWidth={picked || skipped ? 2.6 : 1.5} aria-hidden="true" />{t[status]}
    </span>
  </button></li>;
});

export default function KruskalVisualizer({ labels: t }) {
  const [scenario, setScenario] = useState("villages");
  const [customGraph, setCustomGraph] = useState(null);
  const [randomGraph, setRandomGraph] = useState(null);
  const [vertexCount, setVertexCount] = useState(12);
  const [density, setDensity] = useState("medium");
  const [editing, setEditing] = useState(false);
  const editButton = useRef(null);
  const queue = useRef(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const isRandom = scenario === "random";
  const graph = examples[scenario] ?? (isRandom ? randomGraph : customGraph);
  const { sorted, steps } = useMemo(() => traceKruskal(graph, { checkAllEdges: isRandom }), [graph, isRandom]);
  const last = steps.length - 1;
  const step = steps[index];
  const finished = index === last;
  const skipped = step.path.length > 0;
  const chosen = useMemo(() => new Set(step.chosen), [step.chosen]);

  useEffect(() => {
    if (!playing || index >= steps.length - 1) return;
    const timer = setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === steps.length - 1) setPlaying(false);
    }, 950 / speed);
    return () => clearTimeout(timer);
  }, [playing, index, steps, speed]);

  useEffect(() => {
    const list = queue.current;
    if (!list) return;
    if (index === 0) {
      list.scrollTop = 0;
      return;
    }
    // Keep the active candidate in view without moving the page away from the canvas.
    const row = list.children[index - 1].getBoundingClientRect();
    const view = list.getBoundingClientRect();
    if (row.bottom > view.bottom) list.scrollTop += row.bottom - view.bottom;
    else if (row.top < view.top) list.scrollTop += row.top - view.top;
  }, [graph, index, editing]);

  const goTo = useCallback(next => {
    setPlaying(false);
    setIndex(next);
  }, []);
  function changeScenario(next) {
    goTo(0);
    setEditing(false);
    setScenario(next);
  }
  function generateAndPlay() {
    setRandomGraph(generateRandomGraph(vertexCount, density));
    setScenario("random");
    setIndex(0);
    setPlaying(true);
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
    if (isRandom && !finished && !skipped && step.groups.length === 1) {
      detail += " " + format(t.treeConnected, { count: last - index });
    }
  }
  if (finished) {
    title = step.groups.length === 1 ? t.tree : t.forest;
    if (!step.edge) detail = graph.nodes.length === 1 ? t.single : t.empty;
    else detail += " " + (step.groups.length === 1 ? t.treeReason : format(t.forestReason, { count: step.groups.length }));
  }

  return <section className={styles.lab} style={{ "--draw-duration": Math.min(210, 700 / speed) + "ms" }} aria-label={t.lab}>
    <div className={styles.toolbar}>
      <div className={styles.scenarioTools}>
        <label className={styles.scenario}><span>{t.scenario}</span>
          <select value={scenario} onChange={event => changeScenario(event.target.value)}>
            {Object.keys(examples).map(id => <option key={id} value={id}>{t.examples[id]}</option>)}
            {randomGraph && <option value="random">{t.examples.random}</option>}
            {customGraph && <option value="custom">{t.examples.custom}</option>}
          </select>
        </label>
        <button type="button" ref={editButton} aria-expanded={editing} aria-controls={editing ? "kruskal-editor" : undefined} onClick={() => { setPlaying(false); setEditing(!editing); }}>
          {editing ? <X size={15} aria-hidden="true" /> : <Pencil size={15} aria-hidden="true" />}{editing ? t.cancelEdit : t.edit}
        </button>
      </div>
      {!editing && <div className={styles.generator} role="group" aria-label={t.examples.random}>
        <label>{t.nodeCount}<select value={vertexCount} onChange={event => setVertexCount(Number(event.target.value))}>
          <optgroup label={t.commonSizes}>{commonCounts.map(count => <option key={count} value={count}>{count}</option>)}</optgroup>
          <optgroup label={t.otherSizes}>{otherCounts.map(count => <option key={count} value={count}>{count}</option>)}</optgroup>
        </select></label>
        <label>{t.density}<select value={density} onChange={event => setDensity(event.target.value)}>
          {Object.keys(edgeDensities).map(id => <option key={id} value={id}>{t.densities[id]}</option>)}
        </select></label>
        <button className={styles.generate} type="button" onClick={generateAndPlay}><Shuffle size={16} aria-hidden="true" />{t.generate}</button>
      </div>}
    </div>
    {editing ? <GraphEditor graph={graph} t={t} onCancel={() => { setEditing(false); editButton.current.focus(); }} onApply={value => {
      setCustomGraph(value);
      changeScenario("custom");
      editButton.current.focus();
    }} /> : <div className={styles.columns}>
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
                {[0.5, 1, 2, 4, 8, 16].map(value => <option key={value} value={value}>{value}×</option>)}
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
        {sorted.length > 0 ? <ol className={styles.queue} ref={queue}>
          {sorted.map((edge, i) => {
            const status = chosen.has(edge.id) ? "taken" : i < index ? "skipped" : finished ? "unneeded" : i === index ? "nextEdge" : "unchecked";
            return <CandidateRow key={edge.id} edge={edge} index={i} active={i + 1 === index}
              status={status} disabled={i >= last} t={t} onSelect={goTo} />;
          })}
        </ol> : <p className={styles.noEdges}>{t.noEdges}</p>}
        <div className={styles.components}>
          <h3>{t.components} <span>{step.groups.length}</span></h3>
          <ul>{step.groups.map(group => <li key={group[0]}>{group.join(" · ")}</li>)}</ul>
          <p>{format(t.chosenCount, { count: step.chosen.length })}</p>
        </div>
      </aside>
    </div>}
  </section>;
}
