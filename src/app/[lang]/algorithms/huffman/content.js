"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Binary, ChevronLeft, ChevronRight, GitMerge, Network, Pause, Play, ScanText, SkipForward, Type } from "lucide-react";
import TreeDiagram from "./TreeDiagram";
import EncodingStep from "./EncodingStep";
import Inspector from "./Inspector";
import { buildHuffman, EXAMPLES, EXAMPLE_GROUPS, MAX_LENGTH, MAX_SYMBOLS, symbolLabel } from "./huffman";
import { bitCount, fill, symbolName } from "./labels";
import styles from "./huffman.module.css";

const phases = { build: GitMerge, encode: Binary, decode: ScanText };
const limits = { length: MAX_LENGTH, symbols: MAX_SYMBOLS };
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function lastStep(model, phase) {
  if (phase === "build") return model.frames.length - 1;
  return phase === "encode" ? model.words.length : model.bits.length;
}

function caption(model, frame, cursor, selected, t) {
  const { nodes, bits, decoded } = model;
  const { phase, index } = cursor;
  if (selected !== null) {
    const { symbol, code } = nodes[selected];
    if (frame.kind === "single") return fill(t.single, { symbol: symbolName(symbol, t) });
    return fill(t.trace, { symbol: symbolName(symbol, t), route: Array.from(code, b => b === "0" ? t.left : t.right).join(" → "), code });
  }
  if (phase === "encode") {
    if (!index) return t.encodeStart;
    const { symbol, code } = nodes[model.encodingSteps[index].node];
    if (index === model.words.length) return fill(t.encodeEnd, { count: index, bits: bits.length });
    if (model.leaves.length === 1) return fill(t.encodeSingle, { symbol: symbolName(symbol, t) });
    return fill(t.encodeStep, { symbol: symbolName(symbol, t), code });
  }
  if (phase === "decode") {
    const node = nodes[decoded.steps[index].node];
    if (index === bits.length) return fill(t.decodeEnd, { bits: index, count: decoded.output.length });
    if (model.leaves.length === 1) return fill(t.decodeSingle, { symbol: symbolName(node.symbol, t) });
    if (!index) return t.decodeStart;
    const bit = bits[index - 1];
    return node.symbol !== undefined
      ? fill(t.decodeLeaf, { index, bit, symbol: symbolName(node.symbol, t) })
      : fill(t.decodeBranch, { index, bit, direction: bit === "0" ? t.left : t.right, weight: node.weight });
  }
  if (frame.kind === "single") return fill(t.single, { symbol: symbolName(nodes[model.root].symbol, t) });
  const left = nodes[frame.left], right = nodes[frame.right];
  const name = node => (node.symbol === undefined ? t.group : symbolName(node.symbol, t)) + " (" + node.weight + ")";
  return frame.kind === "pick"
    ? fill(t.pick, { left: name(left), right: name(right) })
    : fill(frame.queue.length === 1 ? t.root : t.merge, { a: left.weight, b: right.weight, sum: nodes[frame.parent].weight });
}

function DecodeStep({ model, index, labels: t }) {
  const output = useRef(null);
  const count = model.decoded.steps[index].count;
  const before = Math.max(0, index - 9), after = Math.min(model.bits.length, index + 9);
  useLayoutEffect(() => {
    output.current.scrollTop = output.current.scrollHeight;
  }, [model, count]);

  return <div className={styles.encoding}>
    <div className={styles.tapeRow}><span className={styles.stageLabel}>{t.stream}</span>
      <code dir="ltr" className={styles.bitWindow}>
        {before > 0 && "…"}<span>{model.bits.slice(before, Math.max(0, index - 1))}</span>
        {index > 0 && <mark>{model.bits[index - 1]}</mark>}{model.bits.slice(index, after)}{after < model.bits.length && "…"}
      </code>
    </div>
    <label className={styles.stageLabel}>{t.decodedText}
      <textarea ref={output} readOnly rows={2} dir="auto" placeholder="∅"
        value={model.decoded.output.slice(0, count).join("")} className={styles.decodedText} />
    </label>
  </div>;
}

function Queue({ model, frame, labels: t }) {
  return <div className={styles.queue}>
    <div className={styles.queueHeading}><strong>{t.queue}</strong><span>{t.queueOrder}</span></div>
    <ol aria-label={t.queue}>{frame.queue.map(id => {
      const node = model.nodes[id];
      const picked = id === frame.left || id === frame.right;
      return <li key={id} className={picked ? styles.queuePicked : id === frame.parent ? styles.queueJoined : undefined}>
        <bdi>{node.symbol === undefined ? t.group : symbolLabel(node.symbol)}</bdi><b>{node.weight}</b>
      </li>;
    })}</ol>
  </div>;
}

export default function HuffmanVisualizer({ labels: t }) {
  const [model, setModel] = useState(() => buildHuffman(EXAMPLES.banana));
  const [draft, setDraft] = useState(EXAMPLES.banana);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState({ phase: "encode", index: 1, playing: false });
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState(null);
  const board = useRef(null);
  const { index, playing, phase } = cursor;
  const building = phase === "build";
  const last = lastStep(model, phase);
  const frame = building ? model.frames[index] : model.frames.at(-1);
  const step = building ? null : (phase === "encode" ? model.encodingSteps[index] : model.decoded.steps[index]);
  const traced = selected ?? step?.node;
  const ready = !building || index === last;
  const example = draft === model.text ? Object.keys(EXAMPLES).find(id => EXAMPLES[id] === draft) || "custom" : "custom";
  const counter = building ? `${t.step} ${index + 1} / ${last + 1}` : `${phase === "encode" ? t.processed : t.read} ${index} / ${last}`;
  const delay = Math.round((building ? 720 : 500) / speed);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = index + 1;
      setCursor(current => current === cursor ? { phase, index: next, playing: next < last } : current);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [cursor, delay, index, last, phase, playing]);

  function showTree() {
    const rect = board.current.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight - 100) board.current.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function apply(text, nextPhase, animate, position = 0) {
    const next = text === model.text ? model : buildHuffman(text);
    setDraft(text);
    if (next.error) {
      setError(fill(t.errors[next.error], limits));
      setCursor(current => ({ ...current, playing: false }));
      return;
    }
    setError("");
    setModel(next);
    setSelected(null);
    setCursor({ phase: nextPhase, index: position,
      playing: animate && position < lastStep(next, nextPhase) && !reduceMotion() });
    if (animate) showTree();
  }

  function jump(next) {
    setSelected(null);
    setCursor({ phase, index: next, playing: false });
  }

  function selectExample(id) {
    apply(EXAMPLES[id], phase, false, phase === "encode" ? 1 : 0);
  }

  function togglePlay() {
    setSelected(null);
    setCursor({ phase, index: index === last ? 0 : index, playing: !playing });
  }

  function trace(id) {
    setSelected(current => current === id ? null : id);
    setCursor(current => ({ ...current, playing: false }));
    showTree();
  }

  const playLabel = playing ? t.pause : index === last ? t.replay : t.play;
  return <section aria-labelledby="huffman-lab" className={styles.lab}>
    <h2 id="huffman-lab" className="sr-only">{t.labTitle}</h2>
    <form noValidate className={styles.editor} onSubmit={e => { e.preventDefault(); apply(draft, "build", true); }}>
      <label className={styles.sourceLabel} htmlFor="huffman-source"><Type size={19} aria-hidden="true" />{t.source}</label>
      <textarea id="huffman-source" rows={draft.length > 50 || draft.includes("\n") ? 3 : 1} value={draft}
        aria-describedby={error ? "huffman-error huffman-limits" : "huffman-limits"} aria-invalid={Boolean(error)}
        spellCheck={false} onChange={e => {
          setDraft(e.target.value); setError("");
          if (playing) setCursor({ ...cursor, playing: false });
        }} />
      <label className={styles.example}>{t.example}
        <select value={example} onChange={e => selectExample(e.target.value)}>
          {Object.entries(EXAMPLE_GROUPS).map(([group, ids]) => <optgroup key={group} label={t.groups[group]}>
            {ids.map(id => <option key={id} value={id}>{t.samples[id]}</option>)}
          </optgroup>)}
          {example === "custom" && <option value="custom" disabled>{t.custom}</option>}
        </select>
      </label>
      <button type="submit" className={styles.buildButton}><GitMerge size={16} aria-hidden="true" />{t.build}</button>
      <p id="huffman-limits" className={styles.note}>{fill(t.limits, limits)}</p>
      {error && <p id="huffman-error" role="alert" className={styles.error}>{error}</p>}
      {!error && draft !== model.text && <p className={styles.draftHint}>{t.applyDraft}</p>}
    </form>

    <div className={styles.phases} role="group" aria-label={t.stages}>
      {Object.entries(phases).map(([id, Icon]) => <button key={id} type="button" aria-pressed={phase === id}
        onClick={() => { if (id !== phase || draft !== model.text) apply(draft, id, id !== "build"); }}>
        <Icon size={17} aria-hidden="true" />{t.phases[id]}</button>)}
    </div>
    <div className={styles.workspace}>
      <div ref={board} className={styles.stage}>
        <div className={styles.stageHeading}><h3><Network size={18} aria-hidden="true" />{t.title}</h3>
          <span className={styles.legend}><b>0</b>{t.leftBranch}<b>1</b>{t.rightBranch}</span></div>
        {building && <Queue model={model} frame={frame} labels={t} />}
        <TreeDiagram model={model} frame={frame} path={model.nodes[traced]?.path} followPath={!building && selected === null}
          routeDuration={phase === "encode" || selected !== null ? Math.min(270, delay * 0.8) : 0}
          tick={`${phase}-${index}-${selected}`} labels={t} />
        {phase === "encode" && <EncodingStep model={model} index={index} labels={t} />}
        {phase === "decode" && <DecodeStep model={model} index={index} labels={t} />}
        <div className={styles.transport}>
          <input type="range" min="0" max={last} step="1" value={index} disabled={!last} aria-label={t.seek}
            aria-valuetext={counter} style={{ "--progress": (last ? 100 * index / last : 0) + "%" }}
            onChange={e => jump(Number(e.target.value))} />
          <div className={styles.player}>
            <div role="group" aria-label={t.controls} className={styles.buttons}>
              <button type="button" aria-label={t.previous} title={t.previous} disabled={!index} onClick={() => jump(index - 1)}><ChevronLeft size={18} /></button>
              <button type="button" className={styles.playButton} disabled={!last} onClick={togglePlay}>
                {playing ? <Pause size={16} /> : <Play size={16} />}{playLabel}</button>
              <button type="button" aria-label={t.next} title={t.next} disabled={index === last} onClick={() => jump(index + 1)}><ChevronRight size={18} /></button>
              <button type="button" aria-label={t.finish} title={t.finish} disabled={index === last} onClick={() => jump(last)}><SkipForward size={16} /></button>
            </div>
            <label className={styles.speed}><span>{t.speed}</span>
              <select value={speed} onChange={e => setSpeed(Number(e.target.value))}>
                {[0.75, 1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}
              </select>
            </label>
          </div>
        </div>
        <div role="status" aria-atomic="true" className={styles.status}>
          <p>{counter}</p><p>{caption(model, frame, cursor, selected, t)}</p>
        </div>
      </div>
      <Inspector model={model} ready={ready} phase={phase} active={traced} selected={selected} trace={trace}
        onExample={selectExample} labels={t} />
    </div>
    {ready && <details className={styles.fullStream}><summary>{t.payload}<span>{bitCount(model.bits.length, t)}</span></summary>
      <p dir="ltr">{model.words.join(" ")}</p>
    </details>}
  </section>;
}
