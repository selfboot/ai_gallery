"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GitMerge, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import TreeDiagram from "./TreeDiagram";
import { buildHuffman, EXAMPLES, MAX_LENGTH, MAX_SYMBOLS, symbolLabel } from "./huffman";
import styles from "./huffman.module.css";

const control = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const start = { phase: "build", index: 0, playing: false };
const limits = { length: MAX_LENGTH, symbols: MAX_SYMBOLS };
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function symbolName(symbol, t) {
  return ({ " ": t.space, "\n": t.newline, "\t": t.tab, "\r": t.return })[symbol] || symbolLabel(symbol);
}

function caption(model, frame, cursor, selected, t) {
  const { nodes, bits, decoded } = model;
  const { phase, index } = cursor;
  if (selected !== null) {
    const { symbol, code } = nodes[selected];
    if (frame.kind === "single") return fill(t.single, { symbol: symbolName(symbol, t) });
    return fill(t.trace, { symbol: symbolName(symbol, t), route: Array.from(code, b => b === "0" ? t.left : t.right).join(" → "), code });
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

function BitWindow({ bits, index }) {
  const before = Math.max(0, index - 9);
  const after = Math.min(bits.length, index + 9);
  return <code dir="ltr" className="inline-block max-w-full break-all rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-base tracking-wider text-slate-600">
    {before > 0 && "…"}<span className="text-teal-700">{bits.slice(before, Math.max(0, index - 1))}</span>
    {index > 0 && <strong className="rounded bg-teal-700 px-0.5 text-white">{bits[index - 1]}</strong>}
    {bits.slice(index, after)}{after < bits.length && "…"}
  </code>;
}

export default function HuffmanVisualizer({ labels: t }) {
  const [model, setModel] = useState(() => buildHuffman(EXAMPLES.banana));
  const [draft, setDraft] = useState(EXAMPLES.banana);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState(start);
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState(null);
  const board = useRef(null);
  const output = useRef(null);
  const { index, playing, phase } = cursor;
  const decoding = phase === "decode";
  const last = decoding ? model.bits.length : model.frames.length - 1;
  const frame = decoding ? model.frames.at(-1) : model.frames[index];
  const complete = decoding || index === last;
  const decodedStep = decoding ? model.decoded.steps[index] : null;
  const tracedNode = selected ?? decodedStep?.node;
  const path = model.nodes[tracedNode]?.path;
  const decodedCount = decodedStep?.count;
  const example = Object.keys(EXAMPLES).find(id => EXAMPLES[id] === draft) || "custom";
  const delay = Math.round((decoding ? 500 : 720) / speed);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = index + 1;
      setCursor(current => current === cursor ? { phase, index: next, playing: next < last } : current);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [cursor, delay, index, last, phase, playing]);

  useLayoutEffect(() => {
    const field = output.current;
    if (field) field.scrollTop = field.scrollHeight;
  }, [decodedCount]);

  function showTree() {
    const rect = board.current.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight - 100) board.current.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function build(text, animate) {
    const next = buildHuffman(text);
    setDraft(text);
    if (next.error) {
      setError(fill(t.errors[next.error], limits));
      return;
    }
    setError("");
    setModel(next);
    setSelected(null);
    setCursor({ ...start, playing: animate && next.frames.length > 1 && !reduceMotion() });
    if (animate) showTree();
  }

  function jump(next) {
    setSelected(null);
    setCursor({ phase, index: next, playing: false });
  }

  function togglePlay() {
    setSelected(null);
    setCursor({ phase, index: index === last ? 0 : index, playing: !playing });
  }

  function changePhase() {
    setSelected(null);
    setCursor(decoding ? start : { phase: "decode", index: 0, playing: !reduceMotion() });
    showTree();
  }

  function trace(id) {
    setSelected(current => current === id ? null : id);
    setCursor(current => ({ ...current, playing: false }));
    showTree();
  }

  const playLabel = playing ? t.pause : index === last ? t.replay : t.play;
  return <section aria-labelledby="huffman-lab" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-3 py-3 sm:px-5">
      <h2 id="huffman-lab" className="flex items-center gap-2.5 text-lg font-semibold text-slate-900">
        <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><GitMerge size={20} aria-hidden="true" /></span>{t.title}
      </h2>
      <label className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-700"><span>{t.example}</span>
        <select value={example} onChange={e => build(EXAMPLES[e.target.value], false)}
          className="min-h-11 min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-2">
          {Object.keys(EXAMPLES).map(id => <option key={id} value={id}>{t.samples[id]}</option>)}
          {example === "custom" && <option value="custom" disabled>{t.custom}</option>}
        </select>
      </label>
    </header>
    <form noValidate onSubmit={e => { e.preventDefault(); build(draft, true); }}
      className="border-b border-slate-200 px-3 py-3 sm:px-5">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <label htmlFor="huffman-source" className="text-sm font-semibold text-slate-800">{t.source}</label>
        <small id="huffman-limits" className="text-xs text-slate-600">{fill(t.limits, limits)}</small>
      </div>
      <div className="flex items-start gap-2">
        <textarea id="huffman-source" rows={1} value={draft} aria-describedby={error ? "huffman-error huffman-limits" : "huffman-limits"}
          aria-invalid={Boolean(error)} spellCheck={false} onChange={e => {
            setDraft(e.target.value); setError("");
            if (playing) setCursor({ ...cursor, playing: false });
          }} className="min-h-11 min-w-0 flex-1 resize-y rounded-md border border-slate-300 px-3 py-2 font-mono text-base text-slate-900 focus:border-blue-600 focus:outline-blue-600" />
        <button type="submit" className="min-h-11 shrink-0 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800">{t.build}</button>
      </div>
      {error && <p id="huffman-error" role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {!error && draft !== model.text && <p className="mt-2 text-xs text-slate-600">{t.applyDraft}</p>}
    </form>
    <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,30%)]">
      <div className="min-w-0">
        <div ref={board} className="scroll-mt-3">
          <div className="border-b border-slate-200 px-3 py-3 sm:px-5">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <h3 className="text-sm font-semibold text-slate-900">{decoding ? t.stream : t.queue}</h3>
              {!decoding && <span className="text-xs text-slate-600">{t.queueOrder}</span>}
            </div>
            {decoding ? <BitWindow bits={model.bits} index={index} /> : <ol aria-label={t.queue} className="flex flex-wrap gap-1.5">
              {frame.queue.map(id => {
                const node = model.nodes[id];
                const active = id === frame.left || id === frame.right;
                const colors = active ? "border-amber-400 bg-amber-50 text-amber-950" : id === frame.parent ? "border-blue-400 bg-blue-50 text-blue-900" : "border-slate-300 bg-white text-slate-700";
                return <li key={id} className={`${styles.queueItem} inline-flex items-center gap-2 rounded-md border px-2 py-1 text-sm ${colors}`}>
                  <span className="font-medium">{node.symbol === undefined ? t.group : symbolLabel(node.symbol)}</span>
                  <strong className="tabular-nums">{node.weight}</strong>
                </li>;
              })}
            </ol>}
          </div>
          <TreeDiagram model={model} frame={frame} path={path} tick={phase + index} labels={t} />
          <div className="border-y border-slate-200 bg-blue-50/60 px-3 py-3 sm:px-5">
            <div role="status" aria-atomic="true">
              <p className="text-xs font-semibold tabular-nums text-blue-800">{decoding ? t.read : t.step} {decoding ? index : index + 1} / {decoding ? last : last + 1}</p>
              <p className="mt-1 text-sm font-medium leading-6 text-slate-900">{caption(model, frame, cursor, selected, t)}</p>
            </div>
            {decoding && <label className="mt-1.5 block text-sm font-semibold text-teal-800">
              {t.decodedText}
              <textarea ref={output} readOnly rows={2} dir="auto" placeholder="∅"
                value={model.decoded.output.slice(0, decodedCount).join("")}
                className="mt-1 block w-full resize-none overflow-y-auto overscroll-y-contain rounded-md border border-teal-200 bg-white px-2 py-1 font-mono font-normal leading-5 focus-visible:outline-teal-700" />
            </label>}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div role="group" aria-label={t.controls} className="flex flex-wrap gap-1.5">
            <button type="button" className={control} aria-label={t.previous} title={t.previous} disabled={!index} onClick={() => jump(index - 1)}><ChevronLeft size={17} /></button>
            <button type="button" className={control + " px-3"} disabled={!last} onClick={togglePlay}>{playing ? <Pause size={15} /> : <Play size={15} />}{playLabel}</button>
            <button type="button" className={control} aria-label={t.next} title={t.next} disabled={index === last} onClick={() => jump(index + 1)}><ChevronRight size={17} /></button>
            <button type="button" className={control} aria-label={t.finish} title={t.finish} disabled={index === last} onClick={() => jump(last)}><SkipForward size={16} /></button>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600">{t.speed}
            <select value={speed} onChange={e => setSpeed(Number(e.target.value))} className="min-h-11 rounded-md border border-slate-300 bg-white px-2">
              {[0.75, 1, 2].map(n => <option key={n} value={n}>{n}×</option>)}
            </select>
          </label>
        </div>
      </div>
      <aside className="min-w-0 border-t border-slate-200 px-3 py-4 sm:px-5 lg:border-l lg:border-t-0">
        <h3 id="huffman-table" className="font-semibold text-slate-900">{t.table}</h3>
        <table aria-labelledby="huffman-table" className="mt-2 w-full text-left text-sm tabular-nums">
          <thead className="border-b border-slate-200 text-xs text-slate-600">
            <tr>{[t.symbol, t.frequency, t.code].map(h => <th key={h} scope="col" className="py-2 pr-1 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>{model.leaves.map(leaf => <tr key={leaf.id} className="border-b border-slate-100 last:border-0">
            <th scope="row" className="py-1.5 pr-1 text-slate-900" title={symbolName(leaf.symbol, t)}><bdi>{symbolLabel(leaf.symbol)}</bdi></th>
            <td className="py-1.5 pr-1 text-slate-700">{leaf.weight}</td>
            <td>{complete ? <button type="button" onClick={() => trace(leaf.id)}
              aria-label={fill(t.traceSymbol, { symbol: symbolName(leaf.symbol, t), code: leaf.code })} aria-pressed={selected === leaf.id}
              className="my-0.5 min-h-9 rounded-md bg-teal-50 px-2.5 font-mono font-semibold text-teal-800 hover:bg-teal-100 aria-pressed:bg-teal-700 aria-pressed:text-white">{leaf.code}</button>
              : <span className="text-slate-400">—</span>}</td>
          </tr>)}</tbody>
        </table>
        <p className="mt-2 text-xs leading-5 text-slate-600">{decoding ? t.tableDecode : complete ? t.tableReady : t.tableWait}</p>
      </aside>
    </div>
    {complete && <div className="border-t border-slate-200 px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{t.payload} <span className="ml-1 font-mono text-blue-700">{fill(t.bits, { n: model.bits.length })}</span></h3>
        <button type="button" className={control + " px-3"} onClick={changePhase}>
          {decoding ? <RotateCcw size={15} /> : <Play size={15} />}{decoding ? t.back : t.decode}
        </button>
      </div>
      <p dir="ltr" className="mt-2 max-h-28 overflow-y-auto rounded-md bg-slate-100 p-2.5 font-mono text-sm leading-6 text-slate-900">{model.words.join(" ")}</p>
      <p className="mt-2 text-xs leading-5 text-slate-600">{fill(t.compare, { count: model.words.length, width: model.fixedWidth, fixed: model.words.length * model.fixedWidth })}</p>
    </div>}
  </section>;
}
