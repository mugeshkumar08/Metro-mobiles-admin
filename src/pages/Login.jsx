import { useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import logo from '../assets/logo.png'
import { useAuth } from '../contexts/AuthContext'
import { resetDemoData } from '../lib/store'

const highlights = [
  { k: '01', text: 'Live dashboards tuned to your reporting window — not just today.' },
  { k: '02', text: 'One workspace for catalog, stock receipts, suppliers, and audit trail.' },
  { k: '03', text: 'Runs entirely in-browser; demo data resets when you choose.' },
]

export function Login() {
  const { isAuthed, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname || '/'

  const [email, setEmail] = useState('admin@shop.example')
  const [name, setName] = useState('Priya Sharma')
  const [errors, setErrors] = useState({})

  const canSubmit = useMemo(() => email.trim().length > 3, [email])

  if (isAuthed) return <Navigate to={from} replace />

  function onSubmit(e) {
    e.preventDefault()
    const next = {}
    if (!email.includes('@')) next.email = 'Enter a valid email'
    if (Object.keys(next).length) {
      setErrors(next)
      toast.error('Fix the highlighted fields')
      return
    }
    setErrors({})
    login({ email, name })
    toast.success('Signed in')
    navigate(from, { replace: true })
  }

  return (
    <div className="fixed inset-0 z-[200] overflow-x-hidden overflow-y-auto overscroll-y-contain bg-[#070b14]">
      {/* Ambient glow — viewport-fixed so it stays put while the panel scrolls */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div className="absolute -left-40 top-1/4 h-[min(520px,80vh)] w-[min(520px,90vw)] rounded-full bg-brand/[0.12] blur-[120px]" />
        <div className="absolute -right-20 bottom-0 h-[min(420px,70vh)] w-[min(420px,90vw)] rounded-full bg-indigo-500/[0.08] blur-[100px]" />
      </div>

      <div className="relative grid min-h-dvh w-full grid-cols-1 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)] lg:grid-rows-1">
        {/* Brand column */}
        <div className="relative flex min-h-0 flex-col overflow-hidden lg:min-h-0">
          <div className="absolute inset-0 bg-gradient-to-br from-[#030712] via-[#0c1424] to-[#152a4a]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_80%_at_20%_-10%,rgba(37,99,235,0.22),transparent_50%),radial-gradient(ellipse_90%_60%_at_100%_50%,rgba(30,64,175,0.15),transparent_45%)]" />
          <div
            className="absolute inset-0 opacity-[0.35] mix-blend-overlay"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
            }}
          />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />

          {/* Mobile: compact strip */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5 py-4 lg:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.07] p-1.5 ring-1 ring-white/10">
                <img src={logo} alt="Mobile Shop" className="h-full w-full object-contain" width={44} height={44} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Mobile Shop</p>
                <p className="truncate text-sm font-semibold text-white/90">Admin console</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 hidden min-h-0 flex-1 flex-col justify-between overflow-hidden px-8 py-8 sm:px-12 sm:py-10 lg:flex lg:px-14 lg:py-12">
            <header className="flex shrink-0 items-start justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="grid h-[52px] w-[52px] place-items-center rounded-2xl border border-white/15 bg-white/[0.07] p-2 shadow-[0_8px_32px_-8px_rgba(0,0,0,0.5)] ring-1 ring-white/10 backdrop-blur-sm sm:h-14 sm:w-14">
                  <img src={logo} alt="Mobile Shop" className="h-full w-full object-contain" width={56} height={56} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-white/45">Mobile Shop</p>
                  <p className="mt-1 text-sm font-semibold tracking-tight text-white/90">Admin console</p>
                </div>
              </div>
              <span className="hidden rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50 xl:inline">
                Local · secure
              </span>
            </header>

            <div className="mt-6 min-h-0 flex-1 overflow-hidden lg:mt-8">
              <p className="text-sm font-medium text-brand-tint/90">Retail workspace</p>
              <h1 className="mt-3 text-[clamp(1.5rem,2.8vw,2.5rem)] font-bold leading-[1.12] tracking-tight text-white">
                Clarity for inventory,
                <span className="block bg-gradient-to-r from-white via-white to-slate-300/90 bg-clip-text text-transparent">
                  margin, and movement.
                </span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300/90 sm:text-[15px]">
                A refined admin surface for mobile retail — glass UI, deep reports, and fast operations without the noise.
              </p>

              <ul className="mt-8 hidden space-y-0 border-t border-white/10 lg:block">
                {highlights.map(({ k, text }) => (
                  <li
                    key={k}
                    className="flex gap-4 border-b border-white/[0.08] py-3.5 first:pt-5 last:border-b-0 lg:py-4"
                  >
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-white/35">{k}</span>
                    <span className="min-w-0 text-sm font-medium leading-snug text-slate-200/80">{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <footer className="mt-6 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[10px] font-medium text-white/35 sm:text-[11px] lg:mt-8 lg:pt-6">
              <span>Plus Jakarta Sans · glass system</span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-white/25">v1 · demo</span>
            </footer>
          </div>
        </div>

        {/* Sign-in column — outer shell scrolls; center on large screens only */}
        <div className="relative flex min-h-0 flex-col items-stretch px-4 py-4 sm:px-8 sm:py-5 lg:min-h-dvh lg:justify-center lg:py-8">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_60%_at_50%_0%,rgba(37,99,235,0.06),transparent_55%)]"
            aria-hidden
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-50 to-slate-100/90" aria-hidden />

          <div className="relative mx-auto flex w-full max-w-[440px] flex-col items-center justify-start pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] lg:justify-center lg:pb-0">
            <div className="relative w-full min-h-0 overflow-hidden rounded-[24px] border border-white/80 bg-white/[0.97] p-5 shadow-[0_32px_100px_-28px_rgba(15,23,42,0.22),inset_0_1px_0_0_rgba(255,255,255,0.95)] sm:rounded-[28px] sm:p-7 lg:p-9">
              <div className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-brand/15 to-transparent blur-3xl" />
              <div className="pointer-events-none absolute left-0 right-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-500/20 to-transparent" />

              <div className="relative min-h-0">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-slate-50 p-2 shadow-[0_12px_40px_-16px_rgba(15,23,42,0.12)] sm:mb-5 sm:h-[72px] sm:w-[72px] sm:p-3">
                  <img src={logo} alt="" className="h-full w-full object-contain" width={72} height={72} />
                </div>

                <div className="text-center">
                  <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand/70">Authentication</p>
                  <h2 className="mt-1.5 text-xl font-bold tracking-tight text-ink sm:mt-2 sm:text-2xl lg:text-[1.65rem]">
                    Welcome back
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted sm:mt-3 sm:text-sm">
                    Demo sign-in — use any name and email. Data stays in this browser only.
                  </p>
                </div>

                <form className="mt-5 space-y-3.5 sm:mt-7 sm:space-y-5" onSubmit={onSubmit}>
                  <label className="block">
                    <span className="app-label">Full name</span>
                    <input
                      className="app-input !rounded-2xl !py-2.5 !text-[15px] sm:!py-3"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                    />
                  </label>
                  <label className="block">
                    <span className="app-label">Work email</span>
                    <input
                      className="app-input !rounded-2xl !py-2.5 !text-[15px] sm:!py-3"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      inputMode="email"
                      autoComplete="email"
                    />
                    {errors.email ? (
                      <div className="mt-1.5 text-xs font-semibold text-danger">{errors.email}</div>
                    ) : null}
                  </label>

                  <button
                    type="submit"
                    className="app-btn-primary mt-1 w-full !rounded-2xl !py-3 !text-[15px] !font-semibold sm:mt-2 sm:!py-3.5"
                    disabled={!canSubmit}
                  >
                    Continue to workspace
                  </button>
                </form>

                <div className="mt-5 border-t border-slate-200/80 pt-4 text-center sm:mt-7 sm:pt-6">
                  <button
                    type="button"
                    className="text-xs font-semibold text-muted transition hover:text-brand-deep"
                    onClick={() => {
                      resetDemoData()
                      toast.message('Demo data reset', { description: 'Reload lists to see fresh seed values.' })
                    }}
                  >
                    Reset demo dataset
                  </button>
                  <p className="mt-1 text-[10px] text-muted/80 sm:text-[11px]">Clears local seed data only</p>
                </div>
              </div>
            </div>

            <p className="mt-3 shrink-0 text-center text-[10px] font-medium leading-tight text-slate-500/90 sm:mt-4 sm:text-[11px]">
              By continuing you agree to use this demo environment responsibly.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
