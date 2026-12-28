"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CalendarDays, FileSpreadsheet, GraduationCap, ShieldCheck, Users, X } from "lucide-react";
import { useI18n } from "@/app/i18n/client";
import { guessHeader, guessMapping, headerIndex, inspectRoster, parsePaste } from "./roster";
import { makePages, mappingKeys, templateIds } from "./sheetLayout";
import { downloadPages } from "./downloads";
import Preview from "./Preview";

const card = "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const input = "block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal text-slate-900 focus:outline-blue-600";
const link = "text-sm font-medium text-blue-700 hover:underline";
const note = "text-sm leading-5 text-slate-600";
const icons = { meeting: Users, training: GraduationCap, event: CalendarDays };
const initial = { template: "meeting", title: "", time: "", place: "", capacity: 16, blankRows: 16, spareRows: 0 };
const choices = { exclude: false, skip: false, group: null, showId: null };
const rowList = numbers => numbers.slice(0, 10).join(", ") + (numbers.length > 10 ? " …" : "");
const columnCount = rows => rows.reduce((max, row) => Math.max(max, row.length), 0);

function Field({ title, children }) {
  return <label className="block min-w-0 space-y-1.5 text-sm font-medium"><span>{title}</span>{children}</label>;
}

function Toggle({ checked, onChange, children }) {
  return <label className="flex items-start gap-2 text-sm leading-5">
    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700" checked={checked}
      onChange={e => onChange(e.target.checked)} />
    {children}
  </label>;
}

function reviewRows(rows, header, mapping, issues) {
  const width = columnCount(rows);
  if (width > 50 || rows.length > (header ? 2001 : 2000)) return { error: "large" };
  const labels = header ? rows[headerIndex(rows)] : null;
  const columns = Array.from({ length: width }, (_, i) => labels?.[i] || "");
  const selected = Object.values(mapping).filter(index => index >= 0);
  if (width && mapping.name < 0) return { columns, error: "required" };
  if (new Set(selected).size !== selected.length) return { columns, error: "matchError" };
  const issue = issues?.find(cell => selected.includes(cell.column));
  if (issue) return { columns, error: "formulaError", row: issue.row };
  return { columns, ...inspectRoster(rows, header, mapping) };
}

function Issues({ data, preferences, update }) {
  const { t } = useI18n();
  const { repeated, missing, conflicts, ambiguous } = data;
  if (!repeated.length && !missing.length && !conflicts.length && !ambiguous.length) return null;
  return <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm leading-5 text-amber-950">
    {["conflicts", "ambiguous", "repeated", "missing"].map(key => data[key].length > 0 &&
      <p key={key}>{t("signinsheet_" + key, { count: data[key].length, rows: rowList(data[key]) })}</p>)}
    {repeated.length > 0 && <Toggle checked={preferences.exclude} onChange={exclude => update({ exclude })}>
      {t("signinsheet_dedup")}
    </Toggle>}
    {missing.length > 0 && <Toggle checked={preferences.skip} onChange={skip => update({ skip })}>
      {t("signinsheet_skipMissing", { count: missing.length })}
    </Toggle>}
  </div>;
}

export default function SignInSheet() {
  const { t } = useI18n();
  const [blank, setBlank] = useState(true);
  const [settings, setSettings] = useState(initial);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [index, setIndex] = useState(0);
  const [header, setHeader] = useState(false);
  const [mapping, setMapping] = useState(() => guessMapping([], false));
  const [preferences, setPreferences] = useState(choices);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const [done, setDone] = useState("");
  const [dragging, setDragging] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  const sheet = file?.sheets[file.index];
  const rows = useMemo(() => sheet ? sheet.rows : parsePaste(text), [sheet, text]);
  const data = useMemo(() => reviewRows(rows, header, mapping, sheet?.issues), [rows, header, mapping, sheet]);
  const populated = !blank && rows.length > 0;
  const people = blank ? null : (data.people || []).filter(p => !preferences.exclude || !p.duplicate);
  const groupBy = blank ? "none" : preferences.group ?? (mapping.session >= 0 ? "session" : "none");
  const showId = preferences.showId ?? (settings.template === "training" || (!blank && mapping.id >= 0));
  const needsConfirmation = !blank && data.missing?.length > 0 && !preferences.skip;
  const result = !blank && (data.error || needsConfirmation || fileError || !rows.length)
    ? { pages: [], error: data.error, row: data.row }
    : makePages({ ...settings, groupBy, showId }, people, t);
  const { pages } = result;
  const summary = t(blank ? "signinsheet_blankSummary" : "signinsheet_summary", {
    count: blank ? settings.blankRows : people.length, groups: result.groupCount, pages: pages.length,
  });

  function reset() {
    setIndex(0);
    setDone("");
    setError("");
  }

  function edit(change) {
    reset();
    setSettings(old => ({ ...old, ...change }));
  }

  function update(change) {
    reset();
    setPreferences(old => ({ ...old, ...change }));
  }

  function configure(inputRows, firstRow = guessHeader(inputRows)) {
    setHeader(firstRow);
    setMapping(guessMapping(inputRows, firstRow));
    update(choices);
  }

  function paste(value) {
    setText(value);
    setFile(null);
    setFileError("");
    const next = parsePaste(value);
    // Keep manual mappings while editing data, but ask again before dropping any rows.
    const sameHeader = header
      ? JSON.stringify(rows[headerIndex(rows)]) === JSON.stringify(next[headerIndex(next)])
      : !guessHeader(next) || guessHeader(rows);
    if (!file && next.length && sameHeader && columnCount(next) === columnCount(rows)) {
      update({ exclude: false, skip: false });
    } else {
      configure(next);
    }
  }

  async function openFile(chosen) {
    if (!chosen || busy) return;
    reset();
    if (!/\.xlsx$/i.test(chosen.name)) return setFileError("badFile");
    if (chosen.size > 5 * 1024 * 1024) return setFileError("large");
    setFileError("");
    setBusy("reading");
    try {
      const { readWorkbook } = await import("./readWorkbook");
      const sheets = readWorkbook(new Uint8Array(await chosen.arrayBuffer()));
      setFile({ name: chosen.name, sheets, index: 0 });
      setText("");
      configure(sheets[0].rows);
    } catch (e) {
      setFileError(e.message === "large" ? "large" : "badFile");
    } finally {
      setBusy("");
    }
  }

  async function download(format, label) {
    if (!pages.length || busy) return;
    setBusy(label);
    setDone("");
    setError("");
    controller.current = new AbortController();
    try {
      setDone(await downloadPages(pages, format, controller.current.signal));
    } catch (e) {
      setError(["font", "missingGlyph", "pdfOverflow"].includes(e.message) ? e.message : "failed");
    } finally {
      setBusy("");
    }
  }

  return <section id="tool" className="scroll-mt-20 space-y-4 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="leading-6 text-slate-700">{t("signinsheet_intro")}</p>
      <a className={link + " flex items-center gap-1.5"} href="#guide">
        <BookOpen size={16} />{t("signinsheet_guide")}
      </a>
    </div>
    <fieldset disabled={!!busy} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          {[true, false].map(mode => <button key={String(mode)} aria-pressed={blank === mode}
            onClick={() => { setBlank(mode); reset(); }}
            className="rounded-md px-3 py-2 text-sm font-semibold text-slate-600 hover:text-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm sm:px-5">
            {t(mode ? "signinsheet_blank" : "signinsheet_roster")}
          </button>)}
        </div>
        <span className={note + " flex items-center gap-1.5"}><ShieldCheck size={17} className="text-emerald-700" />
          {t("signinsheet_local")}
        </span>
      </div>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="min-w-0 space-y-4">
          <div className={card}>
            <h2 className="font-semibold">{t("signinsheet_template")}</h2>
            <div className="grid grid-cols-3 gap-2">
              {templateIds.map(id => {
                const Icon = icons[id];
                return <button key={id} aria-pressed={settings.template === id} onClick={() => {
                  edit({ template: id });
                  update({ showId: null });
                }} className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-1 py-3 text-sm font-semibold hover:border-blue-400 aria-pressed:border-blue-500 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
                  <Icon size={20} aria-hidden="true" />
                  {t("signinsheet_" + id)}
                  <span className="hidden text-xs font-normal text-slate-600 sm:block">{t("signinsheet_" + id + "Hint")}</span>
                </button>;
              })}
            </div>
            <Field title={t("signinsheet_heading")}>
              <input className={input} value={settings.title} maxLength={42}
                placeholder={t("signinsheet_" + settings.template + "Title")} onChange={e => edit({ title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {["time", "place"].map(key => <Field key={key} title={t("signinsheet_" + key)}>
                <input className={input} value={settings[key]} maxLength={25} placeholder={t("signinsheet_optional")}
                  onChange={e => edit({ [key]: e.target.value })} />
              </Field>)}
            </div>
          </div>

          {!blank && <div className={card}>
            {file ? <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm">
                <FileSpreadsheet size={18} className="shrink-0 text-emerald-700" />
                <span className="min-w-0 flex-1 break-all">{file.name}</span>
                <button className="p-1" aria-label={t("signinsheet_remove")} onClick={() => paste("")}><X size={18} /></button>
              </div>
              <Field title={t("signinsheet_sheet")}>
                <select className={input} value={file.index} onChange={e => {
                  const index = Number(e.target.value);
                  setFile({ ...file, index });
                  configure(file.sheets[index].rows);
                }}>
                  {file.sheets.map((sheet, i) => <option key={sheet.name} value={i}>{sheet.name}</option>)}
                </select>
              </Field>
            </div> : <>
              <label onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); openFile(e.dataTransfer.files[0]); }}
                className={"relative flex cursor-pointer flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed px-2 py-4 text-sm hover:border-blue-500 focus-within:ring " +
                  (dragging ? "border-blue-500 bg-blue-100" : "border-blue-300 bg-blue-50/50")}>
                <input type="file" accept=".xlsx" className="sr-only" aria-label={t("signinsheet_upload")}
                  onChange={e => { openFile(e.target.files[0]); e.target.value = ""; }} />
                <FileSpreadsheet size={20} className="text-emerald-700" />
                <span className="font-semibold text-blue-800">{t("signinsheet_upload")}</span>
                <span className="text-slate-600">{t("signinsheet_drag")}</span>
              </label>
              {fileError && <div role="alert" className="text-sm text-red-700">
                <p>{t("signinsheet_" + fileError)}</p>
                {populated && <button className={link} onClick={() => setFileError("")}>{t("signinsheet_keepPaste")}</button>}
              </div>}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label htmlFor="attendees" className="text-sm font-medium">{t("signinsheet_paste")}</label>
                  {text ? <button className={link} onClick={() => paste("")}>{t("signinsheet_clear")}</button>
                    : <button className={link} onClick={() => {
                      paste(t("signinsheet_sample"));
                      edit({ template: "training" });
                    }}>{t("signinsheet_example")}</button>}
                </div>
                <textarea id="attendees" className={input + " whitespace-pre font-mono leading-6"} value={text}
                  rows={5} spellCheck={false} placeholder={t("signinsheet_sample").split("\n").slice(0, 2).join("\n")}
                  onChange={e => paste(e.target.value)} />
                <p className={note}>{t("signinsheet_pasteHint")}</p>
              </div>
            </>}
            {populated && <>
              <Toggle checked={header} onChange={value => configure(rows, value)}>{t("signinsheet_hasHeader")}</Toggle>
              {data.columns && <div className="grid min-w-0 grid-cols-2 gap-3">
                {mappingKeys.map(key => <Field key={key} title={t("signinsheet_" + key)}>
                  <select className={input} value={mapping[key]} onChange={e => {
                    setMapping({ ...mapping, [key]: Number(e.target.value) });
                    update(choices);
                  }}>
                    <option value={-1}>{t(key === "name" ? "signinsheet_required" : "signinsheet_ignore")}</option>
                    {data.columns.map((value, i) => <option key={i} value={i}>
                      {t("signinsheet_column", { index: i + 1 })}{value && " · " + value.slice(0, 50)}
                    </option>)}
                  </select>
                </Field>)}
              </div>}
              {data.people && <Issues data={data} preferences={preferences} update={update} />}
            </>}
          </div>}

          <div className={card}>
            <h2 className="font-semibold">{t("signinsheet_layout")}</h2>
            {!blank && <Field title={t("signinsheet_groupBy")}>
              <select className={input} value={groupBy} onChange={e => update({ group: e.target.value })}>
                <option value="none">{t("signinsheet_none")}</option>
                <option value="session" disabled={mapping.session < 0}>{t("signinsheet_bySession")}</option>
                <option value="department" disabled={mapping.department < 0}>{t("signinsheet_byDepartment")}</option>
              </select>
            </Field>}
            {groupBy !== "none" && <p className={note}>{t("signinsheet_groupHint")}
              {people.some(p => !p[groupBy]) && " " + t("signinsheet_missingGroup")}
            </p>}
            <div className="grid grid-cols-2 gap-3">
              <Field title={t("signinsheet_capacity")}>
                <select className={input} value={settings.capacity} onChange={e => {
                  const capacity = Number(e.target.value);
                  edit({ capacity, blankRows: settings.blankRows === settings.capacity ? capacity : settings.blankRows });
                }}>
                  {[12, 16, 20].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </Field>
              <Field title={t(blank ? "signinsheet_blankRows" : "signinsheet_spareRows")}>
                <input className={input} type="number" min={blank ? 1 : 0} max={blank ? 200 : 20}
                  value={blank ? settings.blankRows : settings.spareRows}
                  onChange={e => edit({ [blank ? "blankRows" : "spareRows"]: e.target.value === "" ? "" : Number(e.target.value) })} />
              </Field>
            </div>
            <Toggle checked={showId} onChange={showId => update({ showId })}>{t("signinsheet_showId")}</Toggle>
            {result.error && <p className="text-sm text-red-700" role="alert">
              {t("signinsheet_" + result.error, { row: result.row })}
            </p>}
          </div>
        </div>
        <Preview pages={pages} index={index} onIndex={setIndex} onDownload={download} busy={busy}
          error={error} done={done} summary={summary} empty={!blank && !populated} />
      </div>
    </fieldset>
  </section>;
}
