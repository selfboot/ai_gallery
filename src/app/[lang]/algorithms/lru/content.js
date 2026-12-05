"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw, Shuffle } from "lucide-react";
import Diagram from "./Diagram";
import { examples, MAX_CAPACITY, randomAccesses, traceLRU } from "./lru";
import styles from "./lru.module.css";

function operation(f) {
  const id = "N" + f.focus;
  const key = JSON.stringify(f.key);
  switch (f.phase) {
    case "hit":
      return `index.get(${key}) → ${id}`;
    case "miss":
      return `index.get(${key}) → ∅`;
    case "victim":
      return `victim = TAIL.prev → ${id}`;
    case "detach":
    case "unlinkVictim":
      return "node.prev.next = node.next  ·  node.next.prev = node.prev";
    case "evict":
      return `index.delete(${JSON.stringify(f.subject)})`;
    case "promote":
      return `pushFront(${id})`;
    case "refresh":
      return `HEAD.next === ${id}`;
    case "link":
      return `${id} = new Node(${key})  ·  pushFront(${id})`;
    case "store":
      return `index.set(${key}, ${id})`;
    default:
      return "HEAD.next → MRU    TAIL.prev → LRU";
  }
}

export default function LRUVisualizer({ labels: t }) {
  const [capacity, setCapacity] = useState(3);
  const [example, setExample] = useState("manual");
  const [requests, setRequests] = useState([]);
  const [input, setInput] = useState("");
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const frames = useMemo(
    () => traceLRU(capacity, { seed: examples[example].seed, requests }),
    [capacity, example, requests],
  );
  const last = frames.length - 1,
    f = frames[pos];
  useEffect(() => {
    if (!playing || pos >= last) return;
    const timer = setTimeout(() => {
      setPos(pos + 1);
      if (pos + 1 === last) setPlaying(false);
    }, 1050 / speed);
    return () => clearTimeout(timer);
  }, [playing, pos, last, speed]);

  function seek(n) {
    setPlaying(false);
    setPos(n);
  }
  function load(name) {
    seek(0);
    setExample(name);
    setRequests(examples[name].requests);
    setInput("");
  }
  function access(value) {
    const key = value.trim();
    if (key) enqueue([key]);
  }
  function enqueue(keys) {
    // Playing requests queue up. When paused in history, branch after the current request.
    const prefix = playing ? requests : requests.slice(0, f.request + 1);
    setRequests([...prefix, ...keys]);
    if (!playing && (pos === last || frames[pos + 1]?.request !== f.request)) setPos(pos + 1);
    setPlaying(true);
  }
  function replay() {
    setPos(0);
    setPlaying(true);
  }

  const description = t.descriptions[f.phase].replace(/\{(key|subject|id)\}/g, (_, k) => (k === "id" ? f.focus : f[k]));
  return (
    <section aria-label={t.region} className={styles.lab} data-phase={f.phase}>
      <div className={styles.toolbar}>
        <label>
          {t.example}
          <select value={example} onChange={(e) => load(e.target.value)}>
            {Object.keys(examples).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.capacity}
          <select
            value={capacity}
            onChange={(e) => {
              seek(0);
              setCapacity(Number(e.target.value));
            }}
          >
            {Array.from({ length: MAX_CAPACITY }, (_, i) => i + 1).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={styles.clear}
          disabled={!requests.length && example === "manual"}
          onClick={() => load("manual")}
        >
          {t.clear}
        </button>
      </div>
      <div className={styles.stage}>
        <div className={styles.entry}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              access(input);
              setInput("");
            }}
          >
            <label htmlFor="lru-key">{t.choose}</label>
            <div>
              <input
                id="lru-key"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={32}
                placeholder={t.placeholder}
                autoComplete="off"
              />
              <button className={styles.primary} disabled={!input.trim()}>
                {t.access}
              </button>
            </div>
          </form>
          <div className={styles.quick}>
            <span>{t.quick}</span>
            {["A", "B", "C", "D", "E"].map((key) => (
              <button type="button" key={key} onClick={() => access(key)}>
                {key}
              </button>
            ))}
          </div>
          <div className={styles.random}>
            <button type="button" onClick={() => enqueue(randomAccesses(capacity))}>
              <Shuffle size={16} aria-hidden="true" />
              {t.random}
            </button>
            <button type="button" onClick={() => enqueue(randomAccesses(capacity, true))}>
              {t.randomBatch.replace("{count}", capacity + 2)}
            </button>
          </div>
        </div>
        <div className={styles.stream}>
          <span>{t.seq}</span>
          {!requests.length && <small>{t.start}</small>}
          {requests.map((key, i) => (
            <button
              key={i}
              aria-label={`${t.seq} ${i + 1} · ${key}`}
              aria-current={f.request === i ? "step" : undefined}
              onClick={() => seek(frames.findIndex((frame) => frame.request === i))}
            >
              {key}
            </button>
          ))}
        </div>
        <Diagram frame={f} capacity={capacity} labels={t} onAccess={access} />
        <div className={styles.readout} aria-live="polite" aria-atomic="true">
          <div>
            <span>
              {t.step} {pos} / {last}
            </span>
            <b>{t.phases[f.phase]}</b>
          </div>
          <p>{description}</p>
          <code>{operation(f)}</code>
        </div>
        <div className={styles.controls}>
          <button aria-label={t.prev} disabled={!pos} onClick={() => seek(pos - 1)}>
            <ArrowLeft size={16} />
            <span>{t.prev}</span>
          </button>
          <button
            className={styles.primary}
            disabled={!last}
            onClick={() => (pos === last ? replay() : setPlaying(!playing))}
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}{" "}
            {playing ? t.pause : pos === last && last ? t.replay : t.play}
          </button>
          <button aria-label={t.next} disabled={pos === last} onClick={() => seek(pos + 1)}>
            <span>{t.next}</span>
            <ArrowRight size={16} />
          </button>
          {(!last || pos !== last) && (
            <button aria-label={t.replay} title={t.replay} disabled={!last} onClick={replay}>
              <RotateCcw size={16} />
            </button>
          )}
          <select aria-label={t.speed} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
