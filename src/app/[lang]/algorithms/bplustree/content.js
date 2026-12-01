"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, ChevronLeft, ChevronRight, Dice5, Network, Pause, Play, RotateCcw, SkipForward,
} from "lucide-react";
import TreeDiagram from "./TreeDiagram";
import { exampleFrame, examples, insertKey, parseKey, randomUnusedKey, scanRange, searchKey } from "./tree";
import styles from "./tree.module.css";

const field = "min-h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-base font-medium text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";
const smallButton = "inline-flex h-11 min-w-11 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const labelStyle = "block min-w-0 space-y-1 text-sm font-medium text-slate-700";

function initialPlayback(name) {
  return { frames: [exampleFrame(name)], index: 0, playing: false };
}

function describe(template, frame) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(frame[key]));
}

export default function BPlusTree({ labels: t }) {
  const [sample, setSample] = useState("split");
  const [mode, setMode] = useState("insert");
  const [keyText, setKeyText] = useState("25");
  const [low, setLow] = useState("18");
  const [high, setHigh] = useState("28");
  const [error, setError] = useState("");
  const [speed, setSpeed] = useState(1);
  const [playback, setPlayback] = useState(() => initialPlayback("split"));
  const walkthrough = useRef(null);
  const { frames, index, playing } = playback;
  const frame = frames[index];
  const last = frames.length - 1;
  const started = last > 0;
  const busy = index < last;
  const delay = Math.round(620 / speed);
  const value = parseKey(keyText);
  const action = mode === "range" || value === null ? t.actions[mode] : t.actions[mode] + " " + value;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      setPlayback(current => {
        if (current !== playback) return current;
        const next = current.index + 1;
        return { ...current, index: next, playing: next < last };
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playback, playing, delay, last]);

  function loadSample(name) {
    setSample(name);
    setMode(examples[name].mode);
    setKeyText(String(examples[name].key));
    setLow("18");
    setHigh("28");
    setError("");
    setPlayback(initialPlayback(name));
  }

  function run(automatic, key = value) {
    if (busy) return;
    const from = parseKey(low);
    const to = parseKey(high);
    if (mode === "range" ? from === null || to === null : key === null) {
      setError(t.invalid);
      return;
    }
    if (mode === "range" && from > to) {
      setError(t.reversed);
      return;
    }
    setError("");
    const tree = frame.tree;
    const trace = mode === "insert" ? insertKey(tree, key)
      : mode === "find" ? searchKey(tree, key) : scanRange(tree, from, to);
    const auto = automatic && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPlayback({ frames: trace, index: auto ? 0 : 1, playing: auto });
    if (window.matchMedia("(max-width: 1023px)").matches && document.activeElement?.tagName === "INPUT") {
      document.activeElement.blur();
    }
    const rect = walkthrough.current.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      walkthrough.current.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }

  function insertRandom() {
    const key = randomUnusedKey(frame.tree);
    setKeyText(String(key));
    run(true, key);
  }

  function jump(to) {
    setPlayback({ ...playback, index: to, playing: false });
  }

  function playOrPause() {
    if (!started) return run(true);
    setPlayback({ ...playback, index: index === last ? 0 : index, playing: !playing });
  }

  function edit(setter, next) {
    setError("");
    setter(next);
  }

  const playLabel = playing ? t.pause : started && index === last ? t.replay : t.play;
  const incoming = !started && mode === "insert" ? value : frame.kind === "startInsert" ? frame.key : null;
  let caption = frame;
  if (!started && (mode !== examples[sample].mode || value !== examples[sample].key || low !== "18" || high !== "28")) {
    if (mode === "range" && parseKey(low) !== null && parseKey(high) !== null) {
      caption = { kind: "startRange", low, high };
    } else if (mode !== "range" && value !== null) {
      caption = { kind: mode === "insert" ? "startInsert" : "startFind", key: value };
    }
  }

  return (
    <section aria-labelledby="bplus-structure" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      style={{ "--transfer-time": Math.min(380, delay * 0.75) + "ms" }}>
      <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-slate-200 px-3 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><Network aria-hidden="true" size={21} /></span>
          <div>
            <h2 id="bplus-structure" className="text-lg font-semibold leading-tight text-slate-900">{t.diagram}</h2>
            <p className="mt-1 text-xs text-slate-600">{t.capacity}</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label htmlFor="bplus-example" className="text-sm font-medium text-slate-600">{t.example}</label>
          <select id="bplus-example" className="min-h-11 min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-2 text-sm"
            value={sample} onChange={e => loadSample(e.target.value)}>
            {Object.keys(examples).map(name => <option key={name} value={name}>{t.samples[name]}</option>)}
          </select>
          <button type="button" className={smallButton} aria-label={t.reset} title={t.reset} onClick={() => loadSample(sample)}>
            <RotateCcw size={17} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,27%)]">
        <form className="min-w-0 border-b border-slate-200 p-3 sm:p-4 lg:col-start-2 lg:row-start-1 lg:border-b-0 lg:border-l lg:p-5"
          aria-label={t.operations} noValidate onSubmit={e => { e.preventDefault(); run(true); }}>
          <div className="mb-3 flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label={t.operations}>
            {["insert", "find", "range"].map(option =>
              <button key={option} type="button" aria-pressed={mode === option} onClick={() => edit(setMode, option)}
                className={`min-h-10 min-w-0 flex-1 rounded-md px-1 text-sm font-semibold ${mode === option ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
                {t.modes[option]}
              </button>)}
          </div>
          <div className="flex flex-wrap items-end gap-2 lg:block">
            {mode === "range" ? <div className="grid min-w-0 flex-[1_1_10rem] grid-cols-2 items-end gap-2">
              <label className={labelStyle}><span>{t.low}</span>
                <input type="text" inputMode="numeric" className={field} value={low} onChange={e => edit(setLow, e.target.value)} />
              </label>
              <label className={labelStyle}><span>{t.high}</span>
                <input type="text" inputMode="numeric" className={field} value={high} onChange={e => edit(setHigh, e.target.value)} />
              </label>
            </div> : <label className={labelStyle + " flex-[1_1_6rem]"}><span>{t.key}</span>
              <input type="text" inputMode="numeric" className={field} value={keyText} onChange={e => edit(setKeyText, e.target.value)} />
            </label>}
            <div className={`flex min-w-0 max-w-full gap-2 lg:mt-3 lg:flex-col ${mode === "insert" ? "w-full sm:w-auto" : ""}`}>
              <button type="submit" disabled={busy}
                className="inline-flex min-h-11 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-md bg-blue-700 px-2 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 sm:px-3">
                <span className="break-all">{action}</span><ArrowRight size={16} className="hidden shrink-0 min-[360px]:block" aria-hidden="true" />
              </button>
              {mode === "insert" && <button type="button" disabled={busy} onClick={insertRandom}
                className={smallButton + " flex-auto gap-1.5 text-sm font-semibold leading-tight"}>
                <Dice5 size={16} className="shrink-0" aria-hidden="true" />{t.insertRandom}
              </button>}
            </div>
          </div>
          {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
        </form>
        <div ref={walkthrough} className="min-w-0 lg:col-start-1 lg:row-start-1">
          <TreeDiagram frame={frame} previous={frames[index - 1]} t={t} incoming={incoming} ready={!started} />
          <div className="border-t border-slate-200 bg-blue-50/60 px-3 py-3 sm:px-5">
            <div role="status" aria-atomic="true">
              <div className="text-xs font-semibold text-blue-800 tabular-nums">{started ? `${t.step} ${index + 1} / ${frames.length}` : t.ready}</div>
              <p className="mt-1 text-sm font-medium leading-6 text-slate-900">{describe(t.steps[caption.kind], caption)}</p>
              {frame.hits && <p className="mt-2 max-h-28 overflow-y-auto break-words text-sm text-teal-900">
                <strong>{t.matches}</strong>{" "}{frame.hits.length ? frame.hits.join(", ") : "∅"}
              </p>}
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.playback}>
          <button className={smallButton} type="button" aria-label={t.previous} title={t.previous} disabled={index === 0} onClick={() => jump(index - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" className={smallButton + " gap-1.5 px-3 text-sm font-semibold"} onClick={playOrPause}>
            {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />} {playLabel}
          </button>
          <button className={smallButton} type="button" aria-label={t.next} title={t.next} disabled={started && index === last}
            onClick={() => started ? jump(index + 1) : run(false)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button className={smallButton} type="button" aria-label={t.finish} title={t.finish} disabled={!busy} onClick={() => jump(last)}>
            <SkipForward size={16} aria-hidden="true" />
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600"><span>{t.speed}</span>
          <select value={speed} onChange={e => setSpeed(Number(e.target.value))}
            className="min-h-11 rounded-md border border-slate-300 bg-white px-2 font-medium text-slate-800">
            {[0.75, 1, 2].map(n => <option value={n} key={n}>{n}×</option>)}
          </select>
        </label>
      </div>
    </section>
  );
}
