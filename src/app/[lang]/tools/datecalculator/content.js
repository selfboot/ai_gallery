"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Copy } from "lucide-react";
import { calculateRange, readBatch, resultRows } from "./logic";

const panelStyle = "min-w-0 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6";
const inputStyle = "mt-2 block min-h-11 w-full min-w-0 rounded border border-gray-300 bg-white px-3 py-2 text-base font-normal text-gray-950 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";
const actionStyle = "inline-flex min-h-11 items-center justify-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-600";
const exampleStart = "2024-06-19";
const exampleEnd = "2024-07-05";
const exampleBatch = exampleStart + "\t" + exampleEnd + "\n2024-02-28\t2024-03-01";
const pageSize = 50;

export default function Calculator({ labels: t }) {
  const [batch, setBatch] = useState(false);
  const [start, setStart] = useState(exampleStart);
  const [end, setEnd] = useState(exampleEnd);
  const [text, setText] = useState("");
  const [inclusive, setInclusive] = useState(true);
  const [limit, setLimit] = useState(pageSize);
  const [copyState, setCopyState] = useState(null);
  const ranges = useMemo(() => batch ? readBatch(text, inclusive) : [calculateRange(start, end, inclusive)],
    [batch, start, end, text, inclusive]);
  const errors = ranges.filter(range => range.error);
  const preview = [];
  for (const row of resultRows(ranges)) {
    preview.push(row);
    if (preview.length > limit) break;
  }
  const more = preview.length > limit;
  if (more) preview.pop();

  function update(setter, value) {
    setter(value);
    setLimit(pageSize);
    setCopyState(null);
  }

  async function copyResults() {
    const lines = [t.headers.join("\t")];
    for (const row of resultRows(ranges)) lines.push(row.join("\t"));
    const tsv = lines.join("\n");
    try {
      await navigator.clipboard.writeText(tsv);
      setCopyState({ status: "copied" });
    } catch {
      setCopyState({ status: "manual", tsv });
    }
  }

  return (
    <div className={`grid min-w-0 gap-4 sm:gap-6 ${batch ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : "lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]"}`}>
      <section className={panelStyle} aria-labelledby="date-input">
        <div className="mb-5 flex items-center gap-2 text-blue-700">
          <CalendarDays aria-hidden="true" size={22} /><h2 id="date-input" className="text-xl font-semibold text-gray-950">{t.input}</h2>
        </div>
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-md bg-gray-100 p-1">
          {[false, true].map(mode => (
            <button key={String(mode)} type="button" aria-pressed={batch === mode} onClick={() => update(setBatch, mode)}
              className={`min-h-11 rounded px-2 py-2 text-sm font-semibold focus-visible:outline-blue-600 ${batch === mode ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}>
              {mode ? t.batch : t.single}
            </button>
          ))}
        </div>
        {batch ? (
          <div>
            <label className="block text-sm font-semibold text-gray-700">{t.paste}
              <textarea aria-describedby="batch-format" rows={4} value={text} spellCheck={false} placeholder={exampleBatch} className={inputStyle + " resize-y font-mono"}
                onChange={e => update(setText, e.target.value)} />
            </label>
            <p id="batch-format" className="mt-2 text-sm leading-5 text-gray-600">{t.format}</p>
            <button type="button" className="min-h-11 text-sm font-medium text-blue-700 underline" onClick={() => update(setText, exampleBatch)}>{t.example}</button>
          </div>
        ) : (
          <div className="grid gap-3 min-[420px]:grid-cols-2">
            <label className="min-w-0 text-sm font-semibold text-gray-700">{t.start}
              <input type="date" value={start} min="0001-01-01" max="9999-12-31" className={inputStyle} onChange={e => update(setStart, e.target.value)} />
            </label>
            <label className="min-w-0 text-sm font-semibold text-gray-700">{t.end}
              <input type="date" value={end} min="0001-01-01" max="9999-12-31" className={inputStyle} onChange={e => update(setEnd, e.target.value)} />
            </label>
          </div>
        )}
        <label className="mt-4 flex min-h-11 items-center gap-2 border-t border-gray-200 pt-2 text-sm font-semibold text-gray-800">
          <input type="checkbox" aria-describedby="counting-rule" checked={inclusive} onChange={e => update(setInclusive, e.target.checked)} className="h-4 w-4 accent-blue-600" />
          {t.inclusive}
        </label>
        <p id="counting-rule" className="text-sm leading-5 text-gray-600">{inclusive ? t.included : t.excluded}</p>
      </section>
      <section className={panelStyle} aria-labelledby="monthly-result">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="monthly-result" className="text-xl font-semibold text-gray-950">{t.breakdown}</h2>
          {preview.length > 0 && <button className={actionStyle} disabled={errors.length > 0} onClick={copyResults}>
            <Copy size={16} aria-hidden="true" />{t.copy}
          </button>}
        </div>
        <p role="status" className="text-sm text-gray-600 empty:hidden">{copyState ? t[copyState.status] : errors.length && preview.length ? t.fix : ""}</p>
        {copyState?.status === "manual" && <textarea aria-label={t.copy} readOnly className={inputStyle}
          onFocus={e => e.target.select()} value={copyState.tsv} />}
        {!batch && !errors.length && (
          <p aria-live="polite" className="mt-4 flex items-baseline gap-2 rounded-md bg-blue-50 px-4 py-3 text-blue-900">
            <span className="text-sm font-medium">{t.total}</span>
            <strong className="text-3xl font-bold tabular-nums">{ranges[0].days}</strong>
            <span className="text-sm">{t.days}</span>
          </p>
        )}
        {errors.length > 0 && <ul aria-live="polite" className="mt-4 max-h-40 overflow-auto rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {errors.map(({row, error}) => <li key={row}>{batch && t.row + " " + row + " · "}{t[error]}</li>)}
        </ul>}
        {!ranges.length && <p className="mt-4 text-slate-600">{t.empty}</p>}
        {preview.length > 0 && <>
          <div className="mt-4 overflow-x-auto rounded-md border border-gray-200 focus-visible:outline-blue-600"
            tabIndex={batch ? 0 : undefined} role="region" aria-labelledby="monthly-result">
            <table className={`w-full text-left text-sm tabular-nums ${batch ? "min-w-[36rem]" : ""}`}>
              <thead className="bg-gray-50 text-gray-700"><tr>{(batch ? t.headers : t.headers.slice(-2)).map(h =>
                <th scope="col" key={h} className="px-3 py-2.5 font-semibold last:text-right">{h}</th>)}</tr></thead>
              <tbody>{preview.map(row => <tr key={row[0] + "-" + row[4]} className="border-b border-slate-100">
                {(batch ? row : row.slice(-2)).map((value, i) => <td key={i} className="whitespace-nowrap px-3 py-2.5 last:text-right">{value === "" ? "—" : value}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          {more && <button className="mt-1 min-h-11 text-sm text-blue-700 underline" onClick={() => setLimit(limit + pageSize)}>{t.more}</button>}
        </>}
      </section>
    </div>
  );
}
