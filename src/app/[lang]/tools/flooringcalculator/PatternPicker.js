const patterns = ["straight", "herringbone", "chevron"];

function Motif({ pattern }) {
  return <svg viewBox="-21 -16 42 32" aria-hidden="true" className="h-8 w-11 max-w-full"
    stroke="currentColor" strokeWidth="1" strokeLinejoin="round" fill="currentColor" fillOpacity=".09">
    {pattern === "straight"
      ? <path d="M-19 -12H19V12H-19Z M-19 -4H19M-19 4H19M-8 -12V-4M8 -4V4M-8 4V12" />
      : [0, 1, 2].map(i => pattern === "herringbone"
        ? <g key={i} transform={"translate(0 " + (i * Math.SQRT2 * 5 - 14) + ") rotate(-45)"}>
          <rect x="-16" y="0" width="16" height="5" />
          <rect x="0" y="0" width="5" height="16" fillOpacity=".26" />
        </g>
        : <g key={i} transform={"translate(0 " + (i * 6 - 15) + ")"}>
          <path d="M-12 12L0 0V6L-12 18Z" />
          <path d="M12 12L0 0V6L12 18Z" fillOpacity=".26" />
        </g>)}
  </svg>;
}

export default function PatternPicker({ value, change, tr }) {
  return <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={tr("pattern")}>
    {patterns.map(id => <button type="button" key={id} aria-pressed={id === value} onClick={() => change(id)}
      className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 px-1 py-2 text-[11px] font-medium min-[365px]:text-xs text-slate-600 hover:border-blue-400 aria-pressed:border-blue-500 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 sm:flex-row sm:gap-1.5 sm:text-sm lg:flex-col xl:flex-row">
      <Motif pattern={id} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{tr(id)}</span>
    </button>)}
  </div>;
}
