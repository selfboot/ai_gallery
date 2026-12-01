"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Copy } from "lucide-react";
import { calculateRange, readBatch, resultRows } from "./logic";

const inputStyle = "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-600";
const actionStyle = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-800 hover:bg-slate-50";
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
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(19rem,2fr)_minmax(0,3fr)]">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2 text-blue-700">
          <CalendarDays aria-hidden="true" size={22} /><h2 className="text-xl font-semibold text-slate-900">{t.input}</h2>
        </div>
        <div className="mb-5 inline-flex rounded-lg bg-slate-100 p-1">
          {[false, true].map(mode => (
            <button key={String(mode)} type="button" aria-pressed={batch === mode} onClick={() => update(setBatch, mode)}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${batch === mode ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}>
              {mode ? t.batch : t.single}
            </button>
          ))}
        </div>
        {batch ? (
          <div>
            <label className="block font-medium">{t.paste}
              <textarea rows={5} value={text} spellCheck={false} placeholder={exampleBatch} className={inputStyle + " font-mono text-sm"}
                onChange={e => update(setText, e.target.value)} />
            </label>
            <p className="mt-2 text-sm text-slate-600">{t.format}</p>
            <button type="button" className="mt-2 text-sm font-medium text-blue-700 underline" onClick={() => update(setText, exampleBatch)}>{t.example}</button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <label className="min-w-0 font-medium">{t.start}
              <input type="date" value={start} min="0001-01-01" max="9999-12-31" className={inputStyle} onChange={e => update(setStart, e.target.value)} />
            </label>
            <label className="min-w-0 font-medium">{t.end}
              <input type="date" value={end} min="0001-01-01" max="9999-12-31" className={inputStyle} onChange={e => update(setEnd, e.target.value)} />
            </label>
          </div>
        )}
        <label className="mt-6 flex items-center gap-2 font-medium">
          <input type="checkbox" checked={inclusive} onChange={e => update(setInclusive, e.target.checked)} className="h-4 w-4 accent-blue-600" />
          {t.inclusive}
        </label>
        <p className="mt-1 text-sm text-slate-600">{inclusive ? t.included : t.excluded}</p>
      </section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold text-slate-900">{t.breakdown}</h2>
          {!batch && !errors.length && <p className="text-blue-800">{t.total} <strong className="text-3xl tabular-nums">{ranges[0].days}</strong> {t.days}</p>}
        </div>
        {errors.length > 0 && <ul aria-live="polite" className="mt-4 max-h-40 overflow-auto rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {errors.map(({row, error}) => <li key={row}>{batch && t.row + " " + row + " · "}{t[error]}</li>)}
        </ul>}
        {!ranges.length && <p className="mt-4 text-slate-600">{t.empty}</p>}
        {preview.length > 0 && <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="bg-slate-50 text-slate-600"><tr>{(batch ? t.headers : t.headers.slice(-2)).map(h =>
                <th scope="col" key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>{preview.map(row => <tr key={row[0] + "-" + row[4]} className="border-b border-slate-100">
                {(batch ? row : row.slice(-2)).map((value, i) => <td key={i} className="whitespace-nowrap px-3 py-2">{value === "" ? "—" : value}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          {more && <button className="mt-2 text-sm text-blue-700 underline" onClick={() => setLimit(limit + pageSize)}>{t.more}</button>}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button className={actionStyle} disabled={errors.length > 0} onClick={copyResults} style={{opacity: errors.length ? 0.5 : 1}}>
              <Copy size={16} aria-hidden="true" />{t.copy}
            </button>
            <span role="status" className="text-sm text-slate-600">{copyState ? t[copyState.status] : errors.length ? t.fix : ""}</span>
          </div>
          {copyState?.status === "manual" && <textarea aria-label={t.copy} readOnly className={inputStyle} onFocus={e => e.target.select()}
            value={copyState.tsv} />}
        </>}
      </section>
    </div>
  );
}
