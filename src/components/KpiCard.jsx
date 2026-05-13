function KpiIcon({ variant }) {
  const cls = 'h-5 w-5'
  if (variant === 'success') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
      </svg>
    )
  }
  if (variant === 'danger') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
      </svg>
    )
  }
  if (variant === 'warning') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
      </svg>
    )
  }
  return (
    <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5M9 11.25v1.5M12 9v3.75m3-3.75v1.5" />
    </svg>
  )
}

export function KpiCard({
  title,
  value,
  hint,
  variant = 'brand',
  editable = false,
  editValue = '',
  onEditChange,
  onEditCommit,
  editInputMode = 'text',
}) {
  const shell =
    variant === 'success'
      ? 'border-emerald-200/50 bg-gradient-to-br from-emerald-50/90 via-white/50 to-white/40'
      : variant === 'danger'
        ? 'border-red-200/50 bg-gradient-to-br from-red-50/90 via-white/50 to-white/40'
        : variant === 'warning'
          ? 'border-amber-200/55 bg-gradient-to-br from-amber-50/90 via-white/50 to-white/40'
          : 'border-brand/15 bg-gradient-to-br from-brand-tint/90 via-white/55 to-white/40'

  const iconWrap =
    variant === 'success'
      ? 'border-emerald-200/60 bg-emerald-500/10 text-emerald-700'
      : variant === 'danger'
        ? 'border-red-200/60 bg-red-500/10 text-red-700'
        : variant === 'warning'
          ? 'border-amber-200/60 bg-amber-500/10 text-amber-800'
          : 'border-brand/25 bg-brand/10 text-brand-deep'

  const valueColor =
    variant === 'success' ? 'text-emerald-800' : variant === 'danger' ? 'text-red-800' : variant === 'warning' ? 'text-amber-900' : 'text-ink'

  return (
    <div
      className={`app-card group relative border p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift-sm ${shell}`}
    >
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-brand/[0.06] opacity-60 blur-2xl transition-opacity group-hover:opacity-100" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r from-brand/0 via-brand/25 to-brand/0 opacity-0 transition-opacity group-hover:opacity-100" />
      {/* Title + icon on one row so long values never overlap the icon */}
      <div className="relative flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 text-[11px] font-bold uppercase leading-tight tracking-[0.16em] text-muted">
          {title}
        </div>
        <div
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border shadow-inner backdrop-blur-sm sm:h-11 sm:w-11 sm:rounded-2xl ${iconWrap}`}
        >
          <KpiIcon variant={variant} />
        </div>
      </div>
      {editable ? (
        <input
          type={editInputMode === 'number' ? 'number' : 'text'}
          inputMode={editInputMode === 'number' ? 'numeric' : undefined}
          className={`relative mt-3 w-full min-w-0 rounded-lg border border-brand/25 bg-white/90 px-3 py-2 text-2xl font-bold leading-tight tracking-tight shadow-inner outline-none ring-brand/30 placeholder:text-muted focus:ring-2 sm:text-3xl ${valueColor}`}
          value={editValue}
          onChange={(e) => onEditChange?.(e.target.value)}
          onBlur={() => onEditCommit?.()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onEditCommit?.()
              e.currentTarget.blur()
            }
          }}
          aria-label={title}
        />
      ) : (
        <div className={`relative mt-3 break-words text-2xl font-bold leading-tight tracking-tight sm:text-3xl ${valueColor}`}>
          {value}
        </div>
      )}
      {hint ? (
        <div className="relative mt-2 text-xs font-medium leading-snug text-muted">{hint}</div>
      ) : null}
    </div>
  )
}
