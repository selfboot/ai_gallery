import { useRef, useState } from "react";
import { Plus, Trash2, Undo2, X } from "lucide-react";
import { measure, rounded, units } from "./measurements";
import { convertRoomExtras, roomGeometry } from "./roomGeometry";

const field = "h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-900 focus:outline-blue-600 sm:text-sm";
const action = "inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:text-slate-400";
const small = "text-xs leading-5 text-slate-600";
const shapes = [
  ["rect", "roomRect", "M2 3H22V21H2Z"],
  ["l", "roomL", "M2 3H12V12H22V21H2Z"],
  ["u", "roomU", "M2 3H8V14H16V3H22V21H2Z"],
  ["custom", "roomCustom", "M2 8L12 2L22 8V21H7L2 15Z"],
];
const corners = { tl: "notchTL", tr: "notchTR", bl: "notchBL", br: "notchBR" };
const sides = { top: "notchTop", bottom: "notchBottom" };

function Distance({ label, name, value, onChange, unit, onBlur, invalid }) {
  return <label className="block min-w-0 space-y-1 text-xs font-medium text-slate-700">
    <span>{label} ({units[unit].room})</span>
    <input className={field + " aria-[invalid=true]:border-red-500 aria-[invalid=true]:bg-red-50"}
      aria-label={name || label} aria-invalid={invalid} inputMode={unit === "metric" ? "decimal" : "text"}
      maxLength={18} value={value} onBlur={onBlur} onChange={e => onChange(e.target.value)} />
  </label>;
}

function Notch({ room, width, height, update, unit, tr }) {
  const uShape = room.shape === "u";
  const position = uShape ? "side" : "corner";
  const scale = units[unit].roomScale;
  const w = measure(room.notchWidth, scale);
  const d = measure(room.notchDepth, scale);
  const x = measure(room.notchOffset, scale);
  const invalid = {
    notchWidth: !(w > 0 && w < width),
    notchDepth: !(d > 0 && d < height),
    notchOffset: !(x > 0) || x + w >= width,
  };
  return <div className={"grid grid-cols-2 items-end gap-2 " + (uShape ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
    {["notchWidth", "notchDepth", ...(uShape ? ["notchOffset"] : [])].map(key =>
      <Distance key={key} label={tr(key)} value={room[key]} invalid={invalid[key]} unit={unit} onChange={value => update({ [key]: value })} />
    )}
    <label className="min-w-0 space-y-1 text-xs font-medium text-slate-700">
      <span>{tr("notchPosition")}</span>
      <select className={field} value={room[position] || (uShape ? "top" : "tr")}
        onChange={e => update({ [position]: e.target.value })}>
        {Object.entries(uShape ? sides : corners).map(([id, label]) => <option key={id} value={id}>{tr(label)}</option>)}
      </select>
    </label>
  </div>;
}

function PolygonEditor({ room, width, height, update, unit, tr }) {
  const { points = [], closed = false, pointHistory = [] } = room;
  const editing = useRef(null);
  const drag = useRef(null);
  const [draft, setDraft] = useState(null);
  const scale = units[unit].roomScale;
  const zoom = Math.min(276 / width, 184 / height);
  const left = (300 - width * zoom) / 2;
  const top = (208 - height * zoom) / 2;
  const vertices = (draft || points).map(p => ({
    x: left + measure(p.x, scale) * zoom, y: top + measure(p.y, scale) * zoom,
  }));
  const visible = p => Number.isFinite(p.x) && Number.isFinite(p.y);
  const poly = vertices.filter(visible).map(p => [p.x, p.y].join(",")).join(" ");
  const toInput = value => String(rounded(value / scale, 7));
  const example = [[0, 0], [0.7, 0], [1, 0.4], [1, 1], [0, 1]]
    .map(([x, y]) => ({ x: toInput(x * width), y: toInput(y * height) }));

  // Keep undo with the room when switching shapes. A numeric edit is one step per field.
  function commit(next, close = false, fieldName = null) {
    const history = fieldName && editing.current === fieldName
      ? pointHistory : [...pointHistory.slice(-49), { points, closed, unit }];
    editing.current = fieldName;
    update({ points: next, closed: close, pointHistory: history });
  }
  function undo() {
    const previous = pointHistory[pointHistory.length - 1];
    if (!previous) return;
    editing.current = null;
    const restored = previous.unit === unit ? previous.points : convertRoomExtras(previous, value => {
      const n = measure(value, units[previous.unit].roomScale);
      return Number.isFinite(n) ? toInput(n) : value;
    }).points;
    update({ points: restored, closed: previous.closed, pointHistory: pointHistory.slice(0, -1) });
  }
  function addPoint() {
    if (!closed && example[points.length]) return commit([...points, example[points.length]]);
    // Split the closing edge so adding a point doesn't duplicate the origin.
    const midpoint = key => {
      const n = (measure(points[0][key], scale) + measure(points[points.length - 1][key], scale)) / 2;
      return Number.isFinite(n) ? toInput(Math.round(n)) : "";
    };
    commit([...points, { x: midpoint("x"), y: midpoint("y") }], closed);
  }
  function position(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    function snap(value, length) {
      const tolerance = Math.min(5, length * zoom / 4);
      if (value <= tolerance) return "0";
      if (value >= length * zoom - tolerance) return toInput(length);
      const size = rounded(value / zoom / scale, length > scale / 10 ? 2 : 5);
      return size * scale >= length ? toInput(length) : String(size);
    }
    return {
      x: snap((event.clientX - bounds.left) * 300 / bounds.width - left, width),
      y: snap((event.clientY - bounds.top) * 208 / bounds.height - top, height),
    };
  }
  function start(event) {
    if (event.button !== 0 || drag.current) return;
    const index = Number(event.target.dataset.vertex);
    if (Number.isInteger(index)) {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { index, id: event.pointerId, x: event.clientX, y: event.clientY };
    } else if (!closed) {
      commit([...points, position(event)]);
    }
  }
  function move(event) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 3) return;
    current.moved = true;
    const point = position(event);
    setDraft(points.map((p, i) => i === current.index ? point : p));
  }
  function end(event) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    if (event.type === "pointerup") {
      if (current.moved) {
        const point = position(event);
        const before = points[current.index];
        if (before && (before.x !== point.x || before.y !== point.y)) {
          commit(points.map((p, i) => i === current.index ? point : p), closed);
        }
      } else if (current.index === 0 && !closed && points.length >= 3) commit(points, true);
    }
    drag.current = null;
    setDraft(null);
  }

  return <div className="space-y-2">
    <p className={small}>{tr("drawHelp")}</p>
    <svg viewBox="0 0 300 208" role="group" aria-label={tr("roomCustom")}
      className="mx-auto block w-full max-w-md touch-none select-none rounded-lg bg-slate-50 ring-1 ring-slate-200"
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <rect x={left} y={top} width={width * zoom} height={height * zoom} stroke="#94a3b8" strokeDasharray="4 3" fill="white" />
      {closed ? <polygon points={poly} fill="#dbeafe" stroke="#2563eb" strokeWidth="1.5" />
        : <polyline points={poly} stroke="#2563eb" strokeWidth="1.5" fill="none" />}
      {vertices.map((p, index) => visible(p) && <g key={index} className="cursor-grab">
        <circle cx={p.x} cy={p.y} r="8" fill={index === 0 ? "#047857" : "#2563eb"} />
        <text x={p.x} y={p.y + 3} textAnchor="middle" fill="white" fontSize="9">{index + 1}</text>
        <circle cx={p.x} cy={p.y} r="11" fill="transparent" data-vertex={index} />
      </g>)}
    </svg>
    <div className="flex flex-wrap gap-1">
      {!closed && <button className={action} disabled={points.length < 3} onClick={() => commit(points, true)}>{tr("closePolygon")}</button>}
      <button className={action} disabled={!pointHistory.length} onClick={undo}>
        <Undo2 size={14} />{tr("undoPoint")}
      </button>
      <button className={action} disabled={!points.length} onClick={() => commit([])}>{tr("clearPoints")}</button>
      <button className={action} onClick={() => commit(example, true)}>{tr("drawExample")}</button>
    </div>
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-blue-700">{tr("coordinates")} ({points.length})</summary>
      <div className="mt-2 space-y-2">
        {points.map((point, i) => <div key={i} className="flex items-end gap-2">
          <span className="py-2 text-xs">{i + 1}</span>
          {["x", "y"].map(key => <Distance key={key} unit={unit} label={key.toUpperCase()}
            name={tr("pointLabel", { n: i + 1 }) + " " + key.toUpperCase()} value={point[key]}
            invalid={!(measure(point[key], scale) <= (key === "x" ? width : height))}
            onBlur={() => { editing.current = null; }}
            onChange={value => commit(points.map((p, j) => i === j ? { ...p, [key]: value } : p), closed, i + key)} />)}
          <button className="p-2 text-slate-600" aria-label={tr("removePoint", { n: i + 1 })}
            onClick={() => commit(points.filter((_, j) => j !== i), closed && points.length > 3)}><X size={16} /></button>
        </div>)}
        <button className={action} onClick={addPoint}>
          <Plus size={14} />{tr("addPoint")}
        </button>
      </div>
    </details>
  </div>;
}

function newOpening(type, room, width, height, unit) {
  const scale = units[unit].roomScale;
  const [w, h] = (unit === "metric" ? {
    cabinet: [1.8, 0.6], island: [1.4, 0.9], pipe: [0.05, 0.05],
    door: [0.9, 2.1], window: [1.2, 1.2], column: [0.3, 0.3], drain: [0.1, 0.1],
  } : {
    cabinet: [6, 2], island: [5, 3], pipe: [0.15, 0.15],
    door: [3, 7], window: [4, 4], column: [1, 1], drain: [0.5, 0.5],
  })[type];
  const circle = type === "drain" || type === "pipe";
  const size = Math.round(Math.min(w * scale, width / 2, height / 2));
  const depth = circle ? size : Math.round(Math.min(h * scale, height * 0.8));
  const show = n => String(rounded(Math.round(n) / scale, 7));
  // Prefer a spot wholly inside the outline, clear of previous exclusions.
  const original = roomGeometry(room, width, height, 0, scale).area;
  const xStops = type === "column" ? [0.15, 0.85, 0.5, 0, 1] : [0.5, 0, 1, 0.25, 0.75];
  const yStops = {
    door: [1], cabinet: [0, 1, 0.5], island: [0.5, 0.25, 0.75],
  }[type] || [circle ? 0.85 : 0.25, 0.5, 1, 0];
  let best;
  let largest = -1;
  for (const y of yStops) for (const x of xStops) {
    const o = {
      type, shape: circle ? "circle" : "rect", width: show(size), height: show(depth),
      x: show((width - size) * x), y: show((height - depth) * y),
    };
    if (!original) return o;
    const next = { ...room, openings: [...(room.openings || []), o] };
    const area = original - (roomGeometry(next, width, height, 0, scale).area ?? original);
    if (area >= size * depth * (circle ? 0.784 : 1)) return o;
    if (!best || area > largest) { best = o; largest = area; }
  }
  return best;
}

function Openings({ room, width, height, unit, tr, update, types = ["door", "window", "column", "drain"] }) {
  const { openings = [] } = room;
  const scale = units[unit].roomScale;
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-1">
      <p className="mr-1 text-sm font-medium">{tr("openings")}</p>
      {types.map(type =>
        <button key={type} className={action} aria-label={tr("addOpening", { name: tr(type) })}
          onClick={() => update({ openings: [...openings, newOpening(type, room, width, height, unit)] })}>
          <Plus size={13} />{tr(type)}
        </button>)}
    </div>
    {openings.length > 0 && <p className={small}>{tr("openingHelp")}</p>}
    {openings.map((o, index) => {
      const change = patch => update({ openings: openings.map((item, i) => i === index ? { ...item, ...patch } : item) });
      const title = tr(o.type) + " " + (index + 1);
      const circle = o.shape === "circle";
      const x = measure(o.x, scale);
      const y = measure(o.y, scale);
      const w = measure(o.width, scale);
      const h = circle ? w : measure(o.height, scale);
      const invalid = {
        x: !(x >= 0) || x + w > width,
        y: !(y >= 0) || y + h > height,
        width: !(w > 0) || x + w > width || (circle && y + h > height),
        height: !(h > 0) || y + h > height,
      };
      const fields = [["x", "originX"], ["y", "originY"], ["width", circle ? "diameter" : "openingWidth"]];
      if (!circle) fields.push(["height", "openingHeight"]);
      return <div key={index} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex items-center gap-2">
          <span className="mr-auto text-sm font-semibold">{title}</span>
          <select className="min-w-0 rounded-md border border-slate-200 bg-white p-1.5 text-sm"
            aria-label={title + " " + tr("openingShape")} value={o.shape} onChange={e => change({ shape: e.target.value })}>
            <option value="rect">{tr("openingRect")}</option>
            <option value="circle">{tr("openingCircle")}</option>
          </select>
          <button aria-label={tr("removeOpening", { n: index + 1 })} className="p-2 text-slate-500 hover:text-red-700"
            onClick={() => update({ openings: openings.filter((_, i) => i !== index) })}><Trash2 size={15} /></button>
        </div>
        <div className={"grid grid-cols-2 items-end gap-2 " + (circle ? "sm:grid-cols-3" : "sm:grid-cols-4")}>
          {fields.map(([key, name]) => <Distance key={key} name={title + " " + tr(name)} label={tr(name)}
            unit={unit} value={o[key]} invalid={invalid[key]} onChange={value => change({ [key]: value })} />)}
        </div>
      </div>;
    })}
  </div>;
}

export default function RoomEditor({ room, unit, update, tr, openingTypes }) {
  const shape = room.shape || "rect";
  const scale = units[unit].roomScale;
  const safe = value => {
    const n = measure(value, scale);
    return n >= 10000 && n <= 100000000 ? n : scale;
  };
  const width = safe(room.width);
  const height = safe(room.height);
  function choose(next) {
    if (shape === next) return;
    if (next === "l" || next === "u") {
      const show = n => String(rounded(n / scale, 7));
      const notchWidth = room.notchWidth ?? show(width * 0.4);
      const space = width - measure(notchWidth, scale);
      const x = measure(room.notchOffset, scale);
      const center = next === "u" && space > 0 && !(x > 0 && x < space);
      update({ shape: next, notchWidth, notchDepth: room.notchDepth ?? show(height * 0.5),
        ...(next === "u" && { notchOffset: center ? show(space / 2) : room.notchOffset ?? "" }) });
    } else update({ shape: next });
  }

  return <div className="space-y-2">
    <div role="group" aria-label={tr("roomShape")} className="grid grid-cols-4 gap-1 max-[359px]:grid-cols-2">
      {shapes.map(([id, label, icon]) => <button key={id} onClick={() => choose(id)} aria-pressed={shape === id}
        className="flex min-h-10 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 px-1 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 aria-pressed:border-blue-400 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 max-[359px]:flex-row sm:flex-row">
        <svg className="shrink-0" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d={icon} fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span className="min-w-0 [overflow-wrap:anywhere]">{tr(label)}</span>
      </button>)}
    </div>
    {(shape === "l" || shape === "u") && <Notch room={room} width={width} height={height} update={update} unit={unit} tr={tr} />}
    {shape === "custom" && <PolygonEditor key={unit} room={room} width={width} height={height} update={update} unit={unit} tr={tr} />}
    <Openings types={openingTypes} room={room} width={width} height={height} update={update} unit={unit} tr={tr} />
  </div>;
}
