import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { downloadStocksPdf } from '../lib/stocksPdf'
import { DataTable } from '../components/ui/DataTable'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { getSnapshot, listBrands, listCategories, listStockEntries, listSuppliers, listTransactions } from '../lib/store'

const PAGE_SIZE = 25

const RANGE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'all', label: 'All' },
]

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function isInPresetRange(iso, preset) {
  if (preset === 'all') return true
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return false
  const now = new Date()
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    return t >= start
  }
  const days = preset === '30d' ? 30 : 7
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)).getTime()
  return t >= start
}

export function Stocks() {
  const snap = useStore()

  const categories = useMemo(() => {
    void snap
    return Object.fromEntries(listCategories().map((c) => [c.id, c.name]))
  }, [snap])
  const brands = useMemo(() => {
    void snap
    return Object.fromEntries(listBrands().map((b) => [b.id, b.name]))
  }, [snap])
  const suppliers = useMemo(() => {
    void snap
    return Object.fromEntries(listSuppliers().map((s) => [s.id, s.name]))
  }, [snap])

  const productsById = useMemo(() => {
    void snap
    return Object.fromEntries(getSnapshot().products.map((p) => [p.id, p]))
  }, [snap])

  const rows = useMemo(() => {
    void snap
    return listStockEntries()
  }, [snap])
  const txRows = useMemo(() => {
    void snap
    return listTransactions()
  }, [snap])
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [sortKey, setSortKey] = useState('at')
  const [sortDir, setSortDir] = useState('desc')
  const [rangePreset, setRangePreset] = useState('all')

  const soldQtyByProductId = useMemo(() => {
    return txRows.filter(t => isInPresetRange(t.at, rangePreset)).reduce((acc, t) => {
      if (t.invoiceLinesJson) {
        try {
          const lines = JSON.parse(t.invoiceLinesJson)
          for (const l of lines) {
            if (l.productId) {
               const q = Math.max(0, Math.round(Number(l.quantity) || 0))
               if (q > 0) acc[l.productId] = (acc[l.productId] || 0) + q
            }
          }
        } catch {}
      } else if (t.productId) {
        const qty = Math.max(0, Math.round(Number(t.qty) || 0))
        if (qty > 0) acc[t.productId] = (acc[t.productId] || 0) + qty
      }
      return acc
    }, {})
  }, [txRows, rangePreset])

  const productsInDateRange = useMemo(() => {
    const ids = new Set()
    if (rangePreset === 'all') return ids
    for (const r of rows) {
      if (isInPresetRange(r.at, rangePreset)) ids.add(r.productId)
    }
    for (const t of txRows) {
      if (!isInPresetRange(t.at, rangePreset)) continue
      if (t.productId) ids.add(t.productId)
      if (t.invoiceLinesJson) {
        try {
          const lines = JSON.parse(t.invoiceLinesJson)
          for (const l of lines) if (l.productId) ids.add(l.productId)
        } catch {}
      }
    }
    return ids
  }, [rows, txRows, rangePreset])

  const groupedRows = useMemo(() => {
    const byProduct = new Map()
    for (const r of rows) {
      if (rangePreset !== 'all' && !productsInDateRange.has(r.productId)) continue
      const prev = byProduct.get(r.productId)
      if (!prev) {
        byProduct.set(r.productId, { ...r })
        continue
      }
      if (new Date(r.at).getTime() > new Date(prev.at).getTime()) {
        byProduct.set(r.productId, { ...prev, at: r.at, supplierId: r.supplierId })
      }
    }
    return [...byProduct.values()]
  }, [rows, rangePreset, productsInDateRange])

  const filteredGroupedRows = useMemo(() => {
    if (!q) return groupedRows
    const needle = q.toLowerCase()
    return groupedRows.filter((r) => {
      const p = productsById[r.productId]
      if (!p) return false
      if ((p.name || '').toLowerCase().includes(needle)) return true
      if ((p.sku || '').toLowerCase().includes(needle)) return true
      const c = categories[p.categoryId]
      if (c && c.toLowerCase().includes(needle)) return true
      const b = brands[p.brandId]
      if (b && b.toLowerCase().includes(needle)) return true
      return false
    })
  }, [groupedRows, q, productsById, categories, brands])

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1
    const copy = [...filteredGroupedRows]
    copy.sort((a, b) => {
      if (sortKey === 'at') {
        return (new Date(a.at).getTime() - new Date(b.at).getTime()) * dir
      }
      if (sortKey === 'quantity') {
        const qa = Math.max(0, Math.round(Number(productsById[a.productId]?.stockQty) || 0))
        const qb = Math.max(0, Math.round(Number(productsById[b.productId]?.stockQty) || 0))
        return (qa - qb) * dir
      }
      if (sortKey === 'soldQty') {
        const sa = soldQtyByProductId[a.productId] || 0
        const sb = soldQtyByProductId[b.productId] || 0
        return (sa - sb) * dir
      }
      const pa = productsById[a.productId]
      const pb = productsById[b.productId]
      if (sortKey === 'product') return (pa?.name || '').localeCompare(pb?.name || '') * dir
      if (sortKey === 'category') {
        const ca = pa ? categories[pa.categoryId] || '' : ''
        const cb = pb ? categories[pb.categoryId] || '' : ''
        return ca.localeCompare(cb) * dir
      }
      if (sortKey === 'brand') {
        const ba = pa ? brands[pa.brandId] || '' : ''
        const bb = pb ? brands[pb.brandId] || '' : ''
        return ba.localeCompare(bb) * dir
      }
      if (sortKey === 'supplier') {
        return (suppliers[a.supplierId] || '').localeCompare(suppliers[b.supplierId] || '') * dir
      }
      return 0
    })
    return copy
  }, [filteredGroupedRows, sortKey, sortDir, productsById, categories, brands, suppliers, soldQtyByProductId])

  const total = sortedRows.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return sortedRows.slice(start, start + PAGE_SIZE)
  }, [sortedRows, safePage])

  function onSort(key) {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir(key === 'at' ? 'desc' : 'asc')
      return
    }
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
  }

  function exportPdf() {
    try {
      downloadStocksPdf(sortedRows, productsById, categories, brands, suppliers, soldQtyByProductId)
      toast.success('PDF downloaded')
    } catch (err) {
      toast.error('Failed to export PDF')
      console.error(err)
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'at',
        header: 'Date',
        sortable: true,
        render: (r) => formatWhen(r.at),
      },
      {
        key: 'product',
        header: 'Product',
        sortable: true,
        render: (r) => {
          const p = productsById[r.productId]
          return p ? (
            <span>
              <span className="font-medium">{p.name}</span>
              <span className="ml-2 font-mono text-xs text-muted">{p.sku}</span>
            </span>
          ) : (
            '—'
          )
        },
      },
      {
        key: 'category',
        header: 'Category',
        sortable: true,
        render: (r) => {
          const p = productsById[r.productId]
          return p ? categories[p.categoryId] || '—' : '—'
        },
      },
      {
        key: 'brand',
        header: 'Brand',
        sortable: true,
        render: (r) => {
          const p = productsById[r.productId]
          return p ? brands[p.brandId] || '—' : '—'
        },
      },
      {
        key: 'supplier',
        header: 'Supplier',
        sortable: true,
        render: (r) => suppliers[r.supplierId] || '—',
      },
      {
        key: 'soldQty',
        header: 'Sold qty',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums font-medium',
        render: (r) => soldQtyByProductId[r.productId] || 0,
      },
      {
        key: 'quantity',
        header: 'Qty',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums font-medium',
        render: (r) => Math.max(0, Math.round(Number(productsById[r.productId]?.stockQty) || 0)),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        tdClassName: 'w-[1%] whitespace-nowrap',
        render: (r) => (
          <Link to={`/stocks/movement/${r.productId}`} className="app-btn-secondary px-2 py-0.5 text-xs leading-tight">
            View
          </Link>
        ),
      },
    ],
    [productsById, categories, brands, suppliers, soldQtyByProductId],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={exportPdf}>
            Export PDF
          </button>
        }
      />

      <div className="app-glass-panel grid gap-3 p-4 md:grid-cols-2">
        <label className="block min-w-0">
          <span className="app-label">Search products</span>
          <input
            className="app-input"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="Name, SKU, category, or brand…"
          />
        </label>
        <div>
          <span className="app-label">Range</span>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                className={rangePreset === preset.key ? 'app-btn-primary text-xs' : 'app-btn-secondary text-xs'}
                onClick={() => {
                  setRangePreset(preset.key)
                  setPage(1)
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowKey={(r) => r.productId}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={onSort}
        emptyTitle="No stock entries yet"
        emptyDescription="Add new products to catalog with an initial stock quantity to see them here."
      />

      {total > 0 ? (
        <div className="app-table-shell overflow-hidden">
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      ) : null}
    </div>
  )
}
