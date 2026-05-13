import { useMemo, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useStore } from '../../hooks/useStore'
import { formatInr } from '../../lib/format'
import { getCashAndOnlineBalance } from '../../lib/store'

function MenuIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  )
}

export function TopBar({ onMenu, title, subtitle, right }) {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const snap = useStore()
  const money = useMemo(() => {
    void snap
    return getCashAndOnlineBalance()
  }, [snap])

  const initials = useMemo(() => {
    const n = user?.name || user?.email || 'A'
    const parts = n.split(' ').filter(Boolean)
    const a = parts[0]?.[0] || 'A'
    const b = parts[1]?.[0] || ''
    return (a + b).toUpperCase()
  }, [user])

  return (
    <header className="fixed left-0 right-0 top-0 z-40 border-b border-white/50 bg-white/55 shadow-[0_1px_0_rgba(255,255,255,0.65)_inset] backdrop-blur-xl backdrop-saturate-150 lg:left-72">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand/25 to-transparent" />
      <div className="flex min-h-[4.25rem] flex-wrap items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6 lg:min-h-0 lg:h-[4.25rem] lg:py-0">
        <button
          type="button"
          className="app-btn-secondary !px-3 !py-2.5 lg:hidden"
          aria-label="Open navigation"
          aria-expanded={false}
          onClick={onMenu}
        >
          <MenuIcon />
        </button>

        <div className="min-w-0 flex-1 basis-[200px]">
          <div className="truncate text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</div>
          {subtitle ? (
            <div className="mt-0.5 max-w-xl truncate text-xs font-medium leading-snug text-muted sm:text-sm">{subtitle}</div>
          ) : null}
        </div>

        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
          <div
            className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/95 to-white/90 px-2.5 py-1.5 text-[10px] shadow-sm ring-1 ring-slate-900/[0.04] sm:text-[11px]"
            title="Cash and online in workspace: sales + service income, minus supplier and expense payments"
          >
            <span className="font-bold text-emerald-900">Cash</span>
            <span className="max-w-[5.5rem] truncate font-mono font-semibold tabular-nums text-ink sm:max-w-[7rem]">
              {formatInr(money.cash)}
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-bold text-sky-900">Online</span>
            <span className="max-w-[5.5rem] truncate font-mono font-semibold tabular-nums text-ink sm:max-w-[7rem]">
              {formatInr(money.online)}
            </span>
          </div>
          {right}
          <div className="relative">
            <button
              type="button"
              className="flex items-center gap-2.5 rounded-full border border-white/55 bg-white/55 py-1.5 pl-1.5 pr-3 text-left shadow-md shadow-slate-900/5 backdrop-blur-md transition hover:border-brand/25 hover:bg-white/80 hover:shadow-lg"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
            >
              <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-tint to-white text-xs font-bold text-brand-deep ring-2 ring-white shadow-inner">
                {initials}
              </span>
              <span className="hidden min-w-0 max-w-[140px] flex-col sm:flex">
                <span className="truncate text-[13px] font-bold leading-tight text-ink">{user?.name || 'Admin'}</span>
                <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted">Signed in</span>
              </span>
            </button>
            {open ? (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-[100] bg-slate-900/10"
                  aria-label="Close menu"
                  onClick={() => setOpen(false)}
                />
                <div
                  className="absolute right-0 z-[110] mt-2 w-60 isolate overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2 shadow-lift ring-1 ring-slate-900/[0.06]"
                  role="menu"
                >
                  <div className="rounded-xl bg-gradient-to-br from-brand-tint to-white px-3 py-3 ring-1 ring-slate-200/60">
                    <div className="truncate text-[13px] font-bold text-ink">{user?.name}</div>
                    <div className="mt-0.5 truncate text-xs font-medium text-muted">{user?.email}</div>
                  </div>
                  <button
                    type="button"
                    className="mt-2 flex w-full items-center justify-start rounded-xl border border-slate-200/80 bg-white px-3 !py-2 text-xs font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition hover:border-slate-300/90 hover:bg-slate-50"
                    onClick={() => {
                      setOpen(false)
                      logout()
                    }}
                  >
                    Sign out
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  )
}
