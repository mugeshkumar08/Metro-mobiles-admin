import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { getSnapshot, listStockEntries, listSuppliers, listTransactions } from '../lib/store'

const PAGE_SIZE = 12

const RANGE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom' },
  { key: 'all', label: 'All Time' },
]

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function isInPresetRange(iso, preset, customFrom, customTo) {
  if (preset === 'all') return true
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return false
  const now = new Date()
  
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    return t >= start
  }
  if (preset === 'yesterday') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime()
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - 1
    return t >= start && t <= end
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    return t >= start
  }
  if (preset === 'custom') {
    let ok = true
    if (customFrom) {
      const sf = new Date(customFrom).getTime()
      if (Number.isFinite(sf)) ok = ok && t >= sf
    }
    if (customTo) {
      const st = new Date(customTo).getTime()
      if (Number.isFinite(st)) {
         const endDay = new Date(st)
         endDay.setHours(23, 59, 59, 999)
         ok = ok && t <= endDay.getTime()
      }
    }
    return ok
  }
  return true
}

export function StockMovement() {
  const snap = useStore()
  const { productId } = useParams()
  const [updatesPage, setUpdatesPage] = useState(1)
  const [soldPage, setSoldPage] = useState(1)
  const [rangePreset, setRangePreset] = useState('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const product = useMemo(() => {
    void snap
    return getSnapshot().products.find((p) => p.id === productId) || null
  }, [snap, productId])

  const suppliers = useMemo(() => {
    void snap
    return Object.fromEntries(listSuppliers().map((s) => [s.id, s.name]))
  }, [snap])

  const stockUpdates = useMemo(() => {
    void snap
    if (!productId) return []
    return listStockEntries()
      .filter((r) => r.productId === productId && isInPresetRange(r.at, rangePreset, customFrom, customTo))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [snap, productId, rangePreset, customFrom, customTo])

  const soldHistory = useMemo(() => {
    void snap
    if (!productId) return []
    return listTransactions()
      .map(t => {
        let sold = 0
        if (t.productId === productId) {
          sold += Math.max(0, Math.round(Number(t.qty) || 0))
        } else if (t.invoiceLinesJson) {
          try {
            const lines = JSON.parse(t.invoiceLinesJson)
            for (const l of lines) {
              if (l.productId === productId) {
                sold += Math.max(0, Math.round(Number(l.quantity) || 0))
              }
            }
          } catch {}
        }
        return { ...t, soldQtyForThisProduct: sold }
      })
      .filter((t) => t.soldQtyForThisProduct > 0 && isInPresetRange(t.at, rangePreset, customFrom, customTo))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [snap, productId, rangePreset, customFrom, customTo])

  const totalSold = useMemo(
    () => soldHistory.reduce((sum, t) => sum + t.soldQtyForThisProduct, 0),
    [soldHistory],
  )
  const updatesPageCount = Math.max(1, Math.ceil(stockUpdates.length / PAGE_SIZE))
  const soldPageCount = Math.max(1, Math.ceil(soldHistory.length / PAGE_SIZE))
  const safeUpdatesPage = Math.min(updatesPage, updatesPageCount)
  const safeSoldPage = Math.min(soldPage, soldPageCount)
  const pagedStockUpdates = useMemo(() => {
    const start = (safeUpdatesPage - 1) * PAGE_SIZE
    return stockUpdates.slice(start, start + PAGE_SIZE)
  }, [stockUpdates, safeUpdatesPage])
  const pagedSoldHistory = useMemo(() => {
    const start = (safeSoldPage - 1) * PAGE_SIZE
    return soldHistory.slice(start, start + PAGE_SIZE)
  }, [soldHistory, safeSoldPage])

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Link to="/stocks" className="app-btn-secondary w-full sm:w-auto">
            Back to stocks
          </Link>
        }
      />

      <div className="app-glass-panel p-3 grid gap-3 sm:flex sm:items-end">
        <div>
          <span className="app-label">Date Filter</span>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                className={rangePreset === preset.key ? 'app-btn-primary text-xs' : 'app-btn-secondary text-xs'}
                onClick={() => {
                  setRangePreset(preset.key)
                  setUpdatesPage(1)
                  setSoldPage(1)
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        {rangePreset === 'custom' ? (
          <div className="flex items-center gap-2 mt-2 sm:mt-0">
            <input
              type="date"
              className="app-input text-xs"
              value={customFrom}
              onChange={(e) => { setCustomFrom(e.target.value); setUpdatesPage(1); setSoldPage(1) }}
            />
            <span className="text-muted text-xs">to</span>
            <input
              type="date"
              className="app-input text-xs"
              value={customTo}
              onChange={(e) => { setCustomTo(e.target.value); setUpdatesPage(1); setSoldPage(1) }}
            />
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border border-white/50 bg-white/40 px-3 py-2 text-sm text-muted">
        <div>
          <span className="font-semibold text-ink">Product: </span>
          <span>{product?.name || '—'}</span>
          {product?.sku ? <span className="ml-2 font-mono text-xs">{product.sku}</span> : null}
        </div>
        <div>
          <span className="font-semibold text-ink">Current stock: </span>
          <span className="tabular-nums">{product ? Math.max(0, Math.round(Number(product.stockQty) || 0)) : 0}</span>
        </div>
        <div>
          <span className="font-semibold text-ink">Total sold (in range): </span>
          <span className="tabular-nums">{totalSold}</span>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Stock updates</h3>
        <div className="mt-2 space-y-2 rounded-xl border border-white/50 bg-white/30 p-3">
          {stockUpdates.length === 0 ? (
            <p className="text-sm text-muted">No stock updates found.</p>
          ) : (
            pagedStockUpdates.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted">{formatWhen(r.at)}</span>
                <span className="text-muted">{suppliers[r.supplierId] || '—'}</span>
                <span className="tabular-nums font-semibold text-ink">+{r.quantity}</span>
              </div>
            ))
          )}
        </div>
        {stockUpdates.length > 0 ? (
          <div className="mt-2 app-table-shell overflow-hidden">
            <Pagination page={safeUpdatesPage} pageSize={PAGE_SIZE} total={stockUpdates.length} onChange={setUpdatesPage} />
          </div>
        ) : null}
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Stock sold history</h3>
        <div className="mt-2 space-y-2 rounded-xl border border-white/50 bg-white/30 p-3">
          {soldHistory.length === 0 ? (
            <p className="text-sm text-muted">No sold history found.</p>
          ) : (
            pagedSoldHistory.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted">{formatWhen(t.at)}</span>
                <span className="text-muted">{t.customerName || 'Walk-in'}</span>
                <span className="tabular-nums font-semibold text-danger">-{t.soldQtyForThisProduct}</span>
              </div>
            ))
          )}
        </div>
        {soldHistory.length > 0 ? (
          <div className="mt-2 app-table-shell overflow-hidden">
            <Pagination page={safeSoldPage} pageSize={PAGE_SIZE} total={soldHistory.length} onChange={setSoldPage} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

