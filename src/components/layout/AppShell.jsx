import { useMemo, useState } from 'react'
import { Outlet, useMatches } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

export function AppShell() {
  const [navOpen, setNavOpen] = useState(false)
  const matches = useMatches()
  const meta = useMemo(() => {
    const hit = [...matches].reverse().find((m) => m.handle?.title)
    return {
      title: hit?.handle?.title || 'Admin',
      subtitle: hit?.handle?.subtitle || '',
    }
  }, [matches])

  return (
    <div className="relative min-h-dvh">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-brand/12 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-hero-mid/10 blur-3xl" />
        <div className="absolute right-1/4 top-1/3 h-64 w-64 rounded-full bg-emerald-400/5 blur-3xl" />
      </div>

      <Sidebar open={navOpen} onNavigate={() => setNavOpen(false)} />

      {/* Offset for fixed sidebar (lg+); main clears fixed top bar */}
      <div className="relative min-w-0 lg:pl-72">
        <TopBar
          onMenu={() => setNavOpen(true)}
          title={meta.title}
          subtitle={meta.subtitle || 'Mobile Shop · retail admin'}
        />
        <main className="relative px-4 pb-8 pt-44 sm:px-6 sm:pb-10 sm:pt-40 lg:flex-1 lg:pt-[calc(4.25rem+2.5rem)]">
          <div className="relative mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
