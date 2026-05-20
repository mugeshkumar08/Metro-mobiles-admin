import { NavLink } from 'react-router-dom'
import logo from '../../assets/logo.png'
import {
  IconNavActivity,
  IconNavCube,
  IconNavDashboard,
  IconNavExchange,
  IconNavExpense,
  IconNavLayers,
  IconNavReport,
  IconNavStock,
  IconNavTag,
  IconNavTruck,
} from '../icons'

function IconNavService({ className = 'h-5 w-5 shrink-0' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v18A2.25 2.25 0 008.25 24h2.5m-4.5-9h2.5m-2.5 4.5H12M9 1.5v3.75A2.25 2.25 0 0111.25 7.5h1.5M9 1.5h6m-3 0v1.5m-4.5 3h.008v.008H9.75V8.25zm-3.75 0h.008v.008H6V8.25zm-3.75 0h.008v.008H2.25V8.25zm15 0h.008v.008H19.5V8.25zm-3.75 0h.008v.008H15.75V8.25zM1.5 8.25v9A2.25 2.25 0 003.75 19.5h.75m-2.25-1.5H9m-6 0h1.5m-1.5-4.5H9" />
    </svg>
  )
}

const items = [
  { to: '/', label: 'Dashboard', end: true, Icon: IconNavDashboard },
  { to: '/service-income', label: 'Sales & service', Icon: IconNavService },
  { to: '/exchanges', label: 'Exchanges', Icon: IconNavExchange },
  { to: '/categories', label: 'Categories', Icon: IconNavLayers },
  { to: '/brands', label: 'Brands', Icon: IconNavTag },
  { to: '/products', label: 'Products', Icon: IconNavCube },
  { to: '/suppliers', label: 'Suppliers', Icon: IconNavTruck },
  { to: '/expenses', label: 'Expenses', Icon: IconNavExpense },
  { to: '/reports', label: 'Reports', Icon: IconNavReport },
  { to: '/stocks', label: 'Stocks', Icon: IconNavStock },
  { to: '/activity', label: 'Activity', Icon: IconNavActivity },
]

export function Sidebar({ open, onNavigate }) {
  return (
    <>
      <div
        className={`fixed inset-0 z-[45] bg-slate-900/40 backdrop-blur-sm transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!open}
        onClick={onNavigate}
      />
      <aside
        className={`fixed left-0 top-0 z-50 grid h-dvh max-h-dvh w-[min(100%,18rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-x-hidden border-r border-white/50 bg-gradient-to-b from-white/70 via-white/55 to-brand-tint/25 shadow-[4px_0_32px_-8px_rgba(15,23,42,0.12)] backdrop-blur-2xl backdrop-saturate-150 transition-transform lg:w-72 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="relative shrink-0 border-b border-white/45 px-4 py-4 sm:py-5">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent" />
          <div className="flex items-center gap-3">
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-white/90 shadow-lg shadow-brand/20 ring-2 ring-white/60">
              <img src={logo} alt="Mobile Shop" className="h-full w-full object-contain p-1" width={44} height={44} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-bold tracking-tight text-ink">Mobile Shop</div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/75 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                </span>
                <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted">Live workspace</span>
              </div>
            </div>
          </div>
        </div>

        <nav
          className="sidebar-menu-scroll min-h-0 min-w-0 overflow-x-hidden overflow-y-auto py-2"
          aria-label="Main navigation"
        >
          <div className="px-4 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-muted/90">Menu</div>
          <div className="flex flex-col">
            {items.map((it) => {
              const Icon = it.Icon
              return (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  onClick={onNavigate}
                  className={({ isActive }) => {
                    const base =
                      'group box-border flex w-full min-w-0 items-center gap-2.5 border-l-4 border-transparent py-2.5 pl-3 pr-3 text-[13px] font-semibold tracking-tight transition-all duration-200 sm:gap-3'
                    if (isActive) {
                      return `${base} border-brand bg-gradient-to-r from-brand/14 via-brand-tint/95 to-white/50 text-brand-deep shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)]`
                    }
                    return `${base} text-muted hover:border-white/0 hover:bg-white/55 hover:text-ink`
                  }}
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`h-5 w-5 shrink-0 transition-colors ${
                          isActive ? 'text-brand' : 'text-muted group-hover:text-brand'
                        }`}
                      />
                      <span className="min-w-0 flex-1 truncate">{it.label}</span>
                      {isActive ? (
                        <span className="shrink-0 text-brand/50">
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                          </svg>
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        </nav>

      </aside>
    </>
  )
}
