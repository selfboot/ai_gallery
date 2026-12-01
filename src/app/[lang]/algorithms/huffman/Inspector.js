import { useLayoutEffect, useRef, useState } from "react";
import { BarChart3, ListOrdered } from "lucide-react";
import { compressionStats, symbolLabel } from "./huffman";
import { bitCount, fill, symbolName } from "./labels";
import styles from "./huffman.module.css";

function Compression({ model, labels: t }) {
  const [baseline, setBaseline] = useState("fixed");
  const { original, encoded, ratio, savedPercent, average } = compressionStats(model, baseline);
  const number = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 });
  const scale = Math.max(original, encoded);
  const bars = [
    [baseline === "utf8" ? t.utf8 : t.fixed, original],
    [t.huffmanPayload, encoded],
  ];
  return <section className={styles.infoCard} aria-labelledby="huffman-comparison">
    <h3 id="huffman-comparison" className={styles.cardTitle}><BarChart3 size={18} aria-hidden="true" />{t.compression}</h3>
    <div className={styles.baselines} role="group" aria-label={t.baseline}>
      {["fixed", "utf8"].map(id => <button key={id} type="button" aria-pressed={baseline === id}
        onClick={() => setBaseline(id)}>{t[id]}</button>)}
    </div>
    <div className={styles.bars}>
      {bars.map(([label, value], i) => <div key={label}>
        <div className={styles.barHeading}><span>{label}
          {i === 0 && <small>{baseline === "utf8" ? `${model.utf8Bytes} B × 8` : `${model.words.length} × ${model.fixedWidth}`}</small>}
        </span><strong>{bitCount(value, t)}</strong></div>
        <div className={styles.barTrack} aria-hidden="true"><span style={{ width: (value / scale * 100) + "%" }} /></div>
      </div>)}
    </div>
    <dl className={styles.metrics}>
      <div><dt>{t.ratio}</dt><dd>{number.format(ratio)}<small>:1</small></dd></div>
      <div><dt>{t.saving}</dt><dd>{number.format(savedPercent)}<small>%</small></dd></div>
    </dl>
    <p className={styles.average}>{fill(t.average, { n: number.format(average) })}</p>
    <p className={styles.note}>{t.payloadOnly}</p>
  </section>;
}

export default function Inspector({ model, ready, phase, selected, active, trace, labels: t }) {
  const scroll = useRef(null);
  useLayoutEffect(() => {
    const panel = scroll.current;
    const row = panel.querySelector('[aria-current="true"]');
    if (!row) return;
    const top = row.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    const headerHeight = panel.querySelector("thead").offsetHeight;
    if (top < headerHeight) panel.scrollTop += top - headerHeight;
    else if (top + row.offsetHeight > panel.clientHeight) panel.scrollTop += top + row.offsetHeight - panel.clientHeight;
  }, [active, model]);

  return <aside className={styles.inspector}>
    <section className={styles.infoCard} aria-labelledby="huffman-table">
      <div className={styles.cardHeading}>
        <h3 id="huffman-table" className={styles.cardTitle}><ListOrdered size={18} aria-hidden="true" />{t.table}</h3>
        <span className={styles.symbolCount}>{fill(t.symbolCount, { n: model.leaves.length })}</span>
      </div>
      <div ref={scroll} className={styles.tableScroll} tabIndex={model.leaves.length > 5 ? 0 : undefined}>
        <table aria-labelledby="huffman-table" className={styles.codeTable}>
          <thead><tr>{[t.symbol, t.frequency, t.code].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{model.leaves.map(leaf => <tr key={leaf.id} aria-current={active === leaf.id || undefined}>
            <th scope="row" title={symbolName(leaf.symbol, t)}><bdi>{symbolLabel(leaf.symbol)}</bdi></th>
            <td>{leaf.weight}</td>
            <td>{ready ? <button type="button" onClick={() => trace(leaf.id)} aria-pressed={selected === leaf.id}
              aria-label={fill(t.traceSymbol, { symbol: symbolName(leaf.symbol, t), code: leaf.code })}>{leaf.code}</button> : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className={styles.note}>{phase === "build" ? (ready ? t.tableReady : t.tableWait) : t.tablePlaying}</p>
    </section>
    <Compression model={model} labels={t} />
  </aside>;
}
