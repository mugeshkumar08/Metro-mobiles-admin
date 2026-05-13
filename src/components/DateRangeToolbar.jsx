import { DATE_RANGE_PRESETS } from '../lib/dateRange'
import { useDateRange } from '../contexts/DateRangeContext'

export function DateRangeToolbar({ className = '' }) {
  const { presetId, range, setPreset, setCustomRange, customFrom, customTo } = useDateRange()

  return (
    <div
      className={`app-glass-panel relative overflow-hidden p-4 sm:p-5 ${className}`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/30 to-transparent" />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Reporting</span>
            <span className="rounded-full bg-white/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted ring-1 ring-white/80">
              Global range
            </span>
          </div>
          <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed text-muted">
            All KPIs and charts below respect this window — switch presets or pick custom dates.
          </p>
        </div>

        <div className="grid w-full gap-3 sm:max-w-md lg:w-auto lg:min-w-[280px]">
          <label className="block">
            <span className="app-label">Range preset</span>
            <select className="app-input font-semibold" value={presetId} onChange={(e) => setPreset(e.target.value)}>
              {DATE_RANGE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-xl border border-white/50 bg-gradient-to-r from-brand-tint/90 via-white/45 to-white/30 px-3 py-2.5 text-xs font-semibold text-brand-deep shadow-inner backdrop-blur-sm">
            <span className="text-muted">Active window · </span>
            <span className="font-mono text-[13px] text-ink">
              {range.from} → {range.to}
            </span>
          </div>
        </div>
      </div>

      {presetId === 'custom' ? (
        <div className="relative mt-4 grid gap-3 border-t border-white/45 pt-4 sm:grid-cols-2">
          <label className="block">
            <span className="app-label">From</span>
            <input
              type="date"
              className="app-input"
              value={customFrom || range.from}
              onChange={(e) => setCustomRange(e.target.value, customTo || range.to)}
            />
          </label>
          <label className="block">
            <span className="app-label">To</span>
            <input
              type="date"
              className="app-input"
              value={customTo || range.to}
              onChange={(e) => setCustomRange(customFrom || range.from, e.target.value)}
            />
          </label>
        </div>
      ) : null}
    </div>
  )
}
