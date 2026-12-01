import { useLayoutEffect, useRef } from "react";
import { symbolLabel } from "./huffman";
import { bitCount, symbolName } from "./labels";
import styles from "./huffman.module.css";

export default function EncodingStep({ model, index, labels: t }) {
  const { words, bits, encodingSteps, nodes } = model;
  const stream = useRef(null);
  const written = encodingSteps[index].written;
  const current = index ? words[index - 1] : "";
  const start = Math.max(0, Math.min(index - 3, words.length - 6));
  const end = Math.min(words.length, start + 6);

  useLayoutEffect(() => {
    const el = stream.current;
    const observer = new ResizeObserver(() => { el.scrollLeft = el.scrollWidth; });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    stream.current.scrollLeft = stream.current.scrollWidth;
  }, [model, index]);

  return <div className={styles.encoding}>
    <div className={styles.tapeRow}>
      <span className={styles.stageLabel}>{t.characters}</span>
      <ol className={styles.tape} aria-label={t.characters} start={start + 1}>
        {start > 0 && <li aria-hidden="true" className={styles.ellipsis}>…</li>}
        {encodingSteps.slice(start + 1, end + 1).map(({ node }, i) => {
          const position = start + i + 1;
          const symbol = nodes[node].symbol;
          return <li key={position} title={symbolName(symbol, t)} aria-current={position === index ? "step" : undefined}
            className={position < index ? styles.writtenSymbol : undefined}><bdi>{symbolLabel(symbol)}</bdi></li>;
        })}
        {end < words.length && <li aria-hidden="true" className={styles.ellipsis}>…</li>}
      </ol>
    </div>
    <div className={styles.writeRow}>
      <div><span className={styles.stageLabel}>{t.currentCode}</span>
        <code className={styles.currentWord}>{current || "—"}</code></div>
      <div><div className={styles.streamHeading}><span className={styles.stageLabel}>{t.written}</span>
        <span>{bitCount(written, t)}</span></div>
        <div ref={stream} role="region" aria-label={t.written} tabIndex={0} dir="ltr" className={styles.writtenBits}>
          {bits.slice(0, written - current.length)}{current
            ? <mark key={index}>{current}</mark> : <span aria-hidden="true">∅</span>}
        </div>
      </div>
    </div>
  </div>;
}
