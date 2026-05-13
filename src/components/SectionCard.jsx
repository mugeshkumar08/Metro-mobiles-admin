export function SectionCard({ eyebrow, title, description, children, className = '' }) {
  return (
    <div
      className={`app-card group relative overflow-hidden p-5 transition-shadow duration-300 hover:shadow-lift-sm sm:p-6 ${className}`}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand/[0.07] blur-2xl transition-opacity group-hover:opacity-100" />
      <div className="pointer-events-none absolute bottom-0 left-1/2 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-brand/20 to-transparent" />
      <div className="relative">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {eyebrow ? (
              <span className="inline-flex items-center rounded-full border border-brand/15 bg-brand-tint/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-deep shadow-sm backdrop-blur-sm">
                {eyebrow}
              </span>
            ) : null}
            <h2 className={`font-bold tracking-tight text-ink ${eyebrow ? 'mt-3' : ''} text-lg sm:text-xl`}>{title}</h2>
            {description ? <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted">{description}</p> : null}
          </div>
        </div>
        <div className="relative mt-6">{children}</div>
      </div>
    </div>
  )
}
