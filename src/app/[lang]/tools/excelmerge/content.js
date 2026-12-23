"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDownToLine, CheckCircle2, FileSpreadsheet, ShieldCheck, X } from "lucide-react";
import { saveAs } from "file-saver";
import * as XLSX from "xlsx";
import { useI18n } from "@/app/i18n/client";
import FileUploadBox from "@/app/components/FileUploadBox";
import { buildPlan, configureSheet, defaults, display, exportWorkbook, letter, outputRow, parseFile } from "./logic";

const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const link = "text-sm font-medium text-blue-700 hover:underline";
const control = "min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900";
const checkbox = "h-4 w-4 shrink-0 accent-blue-700";
const cell = "max-w-64 break-words px-3 py-2 text-left align-middle";
const note = "text-sm leading-6 text-slate-600";

function samples(lang) {
  const zh = lang === "zh";
  const [id, person, amount, alias] = zh ? ["编号", "姓名", "金额", "实收"] : ["ID", "Name", "Amount", "Paid"];
  const header = [id, person, amount];
  const examples = [
    [header, ["001", "Lin", 120], [], ["002", "Sam", 80]],
    [[zh ? "第二组月报" : "Team B report"], [], [person, alias, id], ["Mia", 95, "003"]],
    [header, ["004", "Kai", 30], header, ["005", "Jo", 70], [zh ? "合计" : "Total", "", 100]],
  ];
  return examples.map((rows, index) => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), zh ? "月报" : "Sales");
    const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" });
    return { bytes, name: (zh ? "月报-" : "Sales-") + "ABC"[index] + ".xlsx" };
  });
}

function Step({ number, children }) {
  return <h2 className="flex items-center gap-2 font-semibold">
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm text-blue-800">{number}</span>
    {children}
  </h2>;
}

function Check({ children, checked, onChange, disabled }) {
  return <label className="flex cursor-pointer items-center gap-2 text-sm">
    <input className={checkbox} type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
    {children}
  </label>;
}

function Mapping({ part, targets, update, t }) {
  const { sheet, positions, conflicts } = part;
  const { mapping, columns } = sheet;
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const search = query.trim().toLowerCase();
  const filtered = positions.filter(({ target }, i) => (columns[i].name + " " + target).toLowerCase().includes(search));
  const pages = Math.ceil(filtered.length / 12);
  const offset = Math.min(page, Math.max(0, pages - 1)) * 12;
  const byIndex = new Map(columns.map(col => [col.index, col]));
  function setHeader(number) {
    setQuery("");
    setPage(0);
    update(configureSheet(sheet, number));
  }
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        {t("excelmerge_header")}
        <input className={control + " w-24"} type="number" min="0" max={sheet.last}
          value={sheet.header} aria-invalid={!!sheet.invalid}
          onChange={e => setHeader(e.target.value)} />
      </label>
      <span className={note}>{t("excelmerge_header_hint")}</span>
    </div>
    <details className="text-sm">
      <summary className={link + " cursor-pointer"}>{t("excelmerge_raw")}</summary>
      <div className="mt-2 max-h-44 overflow-auto rounded border border-slate-200">
        <table className="min-w-full whitespace-nowrap text-xs">
          <tbody>{sheet.rows.slice(0, 12).map(({ number, values }) =>
            <tr key={number} className={Number(sheet.header) === number ? "bg-blue-50" : "border-b border-slate-100"}>
              <th className="sticky left-0 bg-slate-100 px-2">
                <button className={link} onClick={() => setHeader(number)}>{number}</button>
              </th>
              {Array.from({ length: Math.min(values.length, 12) }, (_, i) =>
                <td className="max-w-48 truncate px-2 py-1.5" key={i}>{display(values[i])}</td>)}
            </tr>)}</tbody>
        </table>
      </div>
    </details>
    {sheet.invalid && <p role="alert" className="text-sm text-red-700">{t("excelmerge_bad_header")}</p>}
    {columns.some(col => col.ambiguous) && <p className="text-sm text-amber-800">{t("excelmerge_ambiguous")}</p>}
    {columns.length > 0 && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {columns.length > 10 && <input className={control} type="search" aria-label={t("excelmerge_find")}
          value={query} placeholder={t("excelmerge_find")} onChange={e => { setQuery(e.target.value); setPage(0); }} />}
        {pages > 1 && <div className="flex items-center gap-3 text-sm">
          <button className={link} disabled={!offset} onClick={() => setPage(offset / 12 - 1)}>{t("excelmerge_previous")}</button>
          {offset / 12 + 1} / {pages}
          <button className={link} disabled={offset / 12 + 1 >= pages} onClick={() => setPage(offset / 12 + 1)}>{t("excelmerge_next")}</button>
        </div>}
        {Object.keys(mapping).length > 0 && <button className={link} onClick={() => update({ mapping: {} })}>{t("excelmerge_reset")}</button>}
      </div>
      <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
        <table className="w-full table-fixed text-sm">
          <thead className="sticky top-0 bg-slate-100 text-slate-700">
            <tr><th className={cell}>{t("excelmerge_from")}</th><th className={cell + " hidden sm:table-cell"}>{t("excelmerge_value")}</th>
              <th className={cell + " w-1/2 sm:w-2/5"}>{t("excelmerge_to")}</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">{filtered.slice(offset, offset + 12).map(({ index, key, target }) => {
            const column = byIndex.get(index);
            const bad = conflicts.has(key);
            return <tr key={index} className={bad ? "bg-red-50" : mapping[index] ? "bg-blue-50" : ""}>
              <td className={cell}>
                <span className="mr-2 text-xs text-slate-500">{letter(index)}</span>{column.label || "—"}
                <div className="truncate text-xs text-slate-500 sm:hidden">{column.sample}</div>
              </td>
              <td className={cell + " hidden truncate sm:table-cell"} title={column.sample}>{column.sample || "—"}</td>
              <td className={cell}>
                <select className={control + " w-full"} aria-invalid={bad} value={target}
                  aria-label={t("excelmerge_to") + " · " + letter(index) + " " + column.label}
                  onChange={e => {
                    const next = { ...mapping, [index]: e.target.value };
                    if (e.target.value.toLowerCase() === column.name.toLowerCase()) delete next[index];
                    update({ mapping: next });
                  }}>
                  {targets.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </div>;
}

function Preview({ plan, t }) {
  const rows = plan.parts.flatMap(p => p.records.slice(0, 2).map(r => ({ part: p, row: r }))).slice(0, 12);
  const headers = plan.headers.slice(0, 30);
  return <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-slate-200">
    <table className="min-w-full whitespace-nowrap text-sm">
      <thead className="sticky top-0 bg-slate-100">
        <tr><th className={cell}>{t("excelmerge_source")}</th>
          {headers.map(name => <th key={name} className={cell + " truncate"} title={name}>{name}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{rows.map(({ part, row }) => {
        const values = outputRow(plan, part, row);
        return <tr key={part.sheet.id + "-" + row.number}>
          <td className={cell + " text-xs text-slate-600"}>{part.sheet.file} · {part.sheet.name} · {row.number}</td>
          {headers.map((name, i) => <td key={name} className={cell + " truncate"} title={display(values[i])}>
            {display(values[i]) || <span className="text-slate-400">—</span>}</td>)}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

const checkKeys = ["input", "blanks", "excluded", "written"];
function Report({ result, t }) {
  const totals = checkKeys.map(k => result.checks.reduce((n, row) => n + row[k], 0));
  return <div className="mt-4 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 font-semibold text-emerald-900" role="status">
        <CheckCircle2 size={20} />{t("excelmerge_verified", { count: totals[3] })}
      </h3>
      <button className={primary} onClick={() => saveAs(new Blob([result.bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }), "merged.xlsx")}><ArrowDownToLine size={17} />{t("excelmerge_download")}</button>
    </div>
    <p className={note}>{t("excelmerge_equation")}</p>
    <div className="overflow-auto rounded-lg bg-white">
      <table className="min-w-full whitespace-nowrap text-sm tabular-nums">
        <thead className="bg-emerald-100"><tr>
          <th className={cell}>{t("excelmerge_source")}</th>
          {checkKeys.map(k => <th key={k} className={cell}>{t("excelmerge_" + k)}</th>)}
        </tr></thead>
        <tbody>{result.checks.map(row => <tr key={row.id} className="border-b border-slate-100">
          <td className={cell}>{row.file} · {row.sheet}</td>
          {checkKeys.map(k => <td key={k} className={cell}>{row[k]}</td>)}
        </tr>)}</tbody>
        <tfoot><tr><th className={cell}>{t("excelmerge_sum")}</th>{totals.map((v, i) => <th className={cell} key={i}>{v}</th>)}</tr></tfoot>
      </table>
    </div>
  </div>;
}

export default function ExcelMerge({ lang }) {
  const { t } = useI18n();
  const [files, setFiles] = useState([]);
  const [current, setCurrent] = useState("");
  const [options, setOptions] = useState(defaults);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [demo, setDemo] = useState(false);
  const nextId = useRef(1);
  const queue = useRef([]);
  const running = useRef(false);
  const mappingPanel = useRef(null);
  const sheets = files.flatMap(file => file.sheets);
  const plan = useMemo(() => buildPlan(files.flatMap(file => file.sheets), options), [files, options]);
  const active = plan.parts.find(part => part.sheet.id === current) || plan.parts[0];
  const issues = plan.parts.filter(p => p.conflicts.size || p.sheet.invalid);
  const count = key => plan.parts.reduce((n, part) => n + part.sheet[key], 0);

  function invalidate() {
    setError("");
    setResult(null);
  }

  function update(id, patch) {
    invalidate();
    setFiles(list => list.map(file => ({ ...file, sheets: file.sheets.map(sheet =>
      sheet.id === id ? { ...sheet, ...patch } : sheet) })));
  }

  function clear() {
    invalidate();
    setFiles([]);
    setOptions(defaults);
    setDemo(false);
    setCurrent("");
  }

  function editSheet(id) {
    setCurrent(id);
    mappingPanel.current?.scrollIntoView?.({ block: "start" });
  }

  function loadSamples() {
    const items = samples(lang).map(({ name, bytes }) => {
      const id = nextId.current++;
      const [sheet] = parseFile(name, bytes, id);
      return { id, name, sheets: [sheet.suggestedHeader ? configureSheet(sheet, sheet.suggestedHeader.number) : sheet] };
    });
    clear();
    setFiles(items);
    setCurrent(items[1].sheets[0].id);
    setDemo(true);
  }

  async function add(filesToAdd) {
    queue.current.push(...filesToAdd);
    if (running.current) return;
    running.current = true;
    invalidate();
    const used = new Set(demo ? [] : files.map(item => item.name.toLowerCase()));
    if (demo) clear();
    setBusy(t("excelmerge_reading"));
    try {
      while (queue.current.length) {
        const file = queue.current.shift();
        const id = nextId.current++;
        let name = file.name;
        for (let n = 2; used.has(name.toLowerCase()); n++) name = file.name.replace(/(\.[^.]*)?$/, " (" + n + ")$1");
        used.add(name.toLowerCase());
        let item;
        try {
          const sources = parseFile(name, await file.arrayBuffer(), id);
          item = { id, name, sheets: sources };
        } catch (e) {
          item = { id, name, sheets: [], error: ["format", "empty", "limit"].includes(e.message) ? e.message : "invalid" };
        }
        setFiles(list => [...list, item]);
      }
    } finally {
      running.current = false;
      setBusy("");
    }
  }

  async function merge() {
    if (plan.blocked || busy || running.current) return;
    running.current = true;
    invalidate();
    setBusy(t("excelmerge_working"));
    await new Promise(resolve => setTimeout(resolve, 0));
    try {
      const labels = Object.fromEntries([...checkKeys, "file", "sheet", "row", "header", "range", "merged", "report"]
        .map(k => [k, t("excelmerge_" + k)]));
      setResult(exportWorkbook(plan, labels));
    } catch (e) {
      setError(t(e.message === "mismatch" ? "excelmerge_mismatch" : "excelmerge_failure"));
    } finally {
      running.current = false;
      setBusy("");
      if (queue.current.length) add([]);
    }
  }

  return (
    <section className="min-w-0 space-y-4 text-slate-900">
      <p className="leading-7 text-slate-700">{t("excelmerge_intro")}</p>
      <div className={panel}>
        <FileUploadBox accept=".xlsx,.xls,.csv" multiple maxSize={20} showFileNames={false}
          title={t("excelmerge_upload")} onChange={add} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm text-slate-600"><ShieldCheck size={17} className="text-green-700" />{t("excelmerge_private")}</span>
          {!files.length && <button className={link} disabled={!!busy} onClick={loadSamples}>{t("excelmerge_example")}</button>}
        </div>
      </div>
      {!!busy && <p className={note} role="status">{busy}</p>}
      {!!files.length && <fieldset disabled={!!busy} className="min-w-0 space-y-4">
        <div className={panel + " space-y-3"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Step number={1}>{t("excelmerge_sources")}</Step>
            <button className={link} onClick={clear}>{t("excelmerge_clear")}</button>
          </div>
          {demo && <p className="rounded-lg bg-blue-50 p-3 text-sm leading-6 text-blue-900">{t("excelmerge_demo")}</p>}
          {files.map(file => <div className="rounded-lg border border-slate-200" key={file.id}>
            <div className="flex items-center gap-2 bg-slate-50 px-3 py-2">
              <FileSpreadsheet className="shrink-0 text-emerald-700" size={18} />
              <h3 className="min-w-0 flex-1 break-all text-sm font-semibold">{file.name}</h3>
              <button className="p-1 text-slate-600 hover:text-red-700" aria-label={t("excelmerge_remove") + " " + file.name}
                onClick={() => { invalidate(); setFiles(files.filter(f => f !== file)); }}><X size={16} /></button>
            </div>
            {file.error && <p className="p-3 text-sm text-red-700">{t("excelmerge_" + file.error)}</p>}
            {file.sheets.map(sheet => <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2" key={sheet.id}>
              <Check checked={sheet.selected} disabled={!sheet.rows.length}
                onChange={selected => { update(sheet.id, { selected }); if (selected) setCurrent(sheet.id); }}>
                <span className="break-all">{sheet.name}{sheet.hidden && " · " + t("excelmerge_hidden")}</span>
              </Check>
              {!sheet.rows.length ? <span className={note}>{t("excelmerge_blank")}</span> :
                <span className={note}>{t("excelmerge_sheet_rows", { header: sheet.header, count: sheet.records.length })}</span>}
              {sheet.selected && <button className={link} onClick={() => editSheet(sheet.id)}>{t("excelmerge_edit")}</button>}
              {sheet.selected && sheet.suggestedHeader && Number(sheet.header) === sheet.rows[0].number &&
                <button className={link + " w-full truncate text-left"} onClick={() => {
                  update(sheet.id, configureSheet(sheet, sheet.suggestedHeader.number));
                  setCurrent(sheet.id);
                }}>
                  {t("excelmerge_suggest", { row: sheet.suggestedHeader.number })} · {sheet.suggestedHeader.values.filter(Boolean).slice(0, 5).join(" / ")}
                </button>}
            </div>)}
          </div>)}
        </div>

        {active && <>
          <div ref={mappingPanel} className={panel + " scroll-mt-20 space-y-3"}>
            <Step number={2}>{t("excelmerge_mapping")}</Step>
            <p className={note}>{t("excelmerge_hint")}</p>
            <select className={control + " w-full font-medium"} value={active.sheet.id}
              aria-label={t("excelmerge_choose")} onChange={e => setCurrent(e.target.value)}>
              {plan.parts.map(({ sheet }) => <option key={sheet.id} value={sheet.id}>{sheet.file} · {sheet.name}</option>)}
            </select>
            <Mapping key={active.sheet.id} part={active} targets={plan.targets} t={t}
              update={patch => update(active.sheet.id, patch)} />
            {issues.map(({ sheet, conflicts }) => <button key={sheet.id} className="block break-all text-left text-sm text-red-700 underline"
              onClick={() => editSheet(sheet.id)}>{sheet.file} · {sheet.name} — {t(conflicts.size ? "excelmerge_conflict" : "excelmerge_bad_header")}</button>)}
          </div>
          <div className={panel + " space-y-4"}>
            <Step number={3}>{t("excelmerge_review")}</Step>
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              <Check checked={options.trace} onChange={trace => { invalidate(); setOptions({ ...options, trace }); }}>{t("excelmerge_trace")}</Check>
              <Check checked={options.skipHeaders} onChange={skipHeaders => { invalidate(); setOptions({ ...options, skipHeaders }); }}>
                {t("excelmerge_skip_headers", { count: count("repeats") })}</Check>
              <Check checked={options.skipTotals} onChange={skipTotals => { invalidate(); setOptions({ ...options, skipTotals }); }}>
                {t("excelmerge_skip_totals", { count: count("totals") })}</Check>
            </div>
            {count("uncached") > 0 && <p className="text-sm text-amber-800">{t("excelmerge_uncached", { count: count("uncached") })}</p>}
            {plan.tooLarge && <p className="text-sm text-red-700">{t("excelmerge_limit")}</p>}
            {!plan.count && !issues.length && <p className={note}>{t("excelmerge_none")}</p>}
            {!plan.blocked && <>
              <p className={note}>{t("excelmerge_preview")}</p>
              <Preview plan={plan} t={t} />
            </>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">{t("excelmerge_summary", {
                sheets: plan.parts.length, total: sheets.length, rows: plan.count, cols: plan.headers.length,
              })}</span>
              <button className={primary} disabled={plan.blocked} onClick={merge}>{t("excelmerge_start")}</button>
            </div>
            {result && <Report result={result} t={t} />}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          </div>
        </>}
        {!active && <p className={note}>{t("excelmerge_select")}</p>}
      </fieldset>}
    </section>
  );
}
