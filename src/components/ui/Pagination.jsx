export function Pagination({ page, pageSize, total, onChange }) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, pageCount)
  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const to = Math.min(total, safePage * pageSize)

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200/50 bg-slate-50/50 px-5 py-3.5 text-sm text-muted backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="text-[13px]">
        Showing <span className="font-semibold text-ink">{from}</span>–
        <span className="font-semibold text-ink">{to}</span> of{' '}
        <span className="font-semibold text-ink">{total}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="app-btn-secondary px-3 py-1.5 text-xs"
          disabled={safePage <= 1}
          onClick={() => onChange(safePage - 1)}
        >
          Prev
        </button>
        <div className="rounded-lg border border-slate-200/60 bg-white/90 px-3 py-1.5 text-xs font-semibold text-ink shadow-sm">
          Page {safePage} / {pageCount}
        </div>
        <button
          type="button"
          className="app-btn-secondary px-3 py-1.5 text-xs"
          disabled={safePage >= pageCount}
          onClick={() => onChange(safePage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  )
}
