import { useEffect } from 'react'

export function Modal({ open, title, description, children, onClose, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const width =
    size === 'lg' ? 'max-w-2xl' : size === 'sm' ? 'max-w-md' : 'max-w-lg'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto overflow-x-hidden p-3 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="fixed inset-0 z-0 bg-slate-900/35 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative z-10 flex min-h-0 w-full ${width} max-h-[min(92dvh,100dvh-1.25rem)] flex-col overflow-hidden rounded-2xl border border-white/60 bg-white/75 shadow-lift-sm ring-1 ring-slate-900/[0.06] backdrop-blur-2xl backdrop-saturate-150 sm:max-h-[min(90dvh,calc(100dvh-2rem))]`}
      >
        <div className="h-1 w-full shrink-0 bg-gradient-to-r from-hero-start via-brand to-hero-end" />
        <div className="shrink-0 border-b border-white/45 bg-gradient-to-r from-white/40 via-transparent to-brand-tint/20 px-5 py-4 backdrop-blur-sm">
          <div className="text-lg font-bold tracking-tight text-ink">{title}</div>
          {description ? <div className="mt-1.5 text-sm font-medium leading-relaxed text-muted">{description}</div> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-white/40 bg-white/40 px-5 py-4 backdrop-blur-sm">{footer}</div>
        ) : null}
      </div>
    </div>
  )
}
