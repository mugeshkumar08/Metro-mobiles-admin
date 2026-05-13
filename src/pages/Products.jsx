import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { downloadCsv, rowsToCsv } from '../lib/csv'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { formatInr } from '../lib/format'
import { deleteProduct, listBrands, listCategories, listProducts } from '../lib/store'

const PAGE_SIZE = 25

export function Products() {
  const snap = useStore()
  const [searchParams] = useSearchParams()
  const qFromUrl = searchParams.get('q') || ''

  const categories = useMemo(() => {
    void snap
    return listCategories().filter((c) => c.active)
  }, [snap])
  const brands = useMemo(() => {
    void snap
    return listBrands().filter((b) => b.active)
  }, [snap])

  const [q, setQ] = useState(qFromUrl)
  const [categoryId, setCategoryId] = useState('')
  const [brandId, setBrandId] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  /* eslint-disable react-hooks/set-state-in-effect -- sync list filters to URL deep links (e.g. top bar search) */
  useEffect(() => {
    setQ(qFromUrl)
    setPage(1)
  }, [qFromUrl])
  /* eslint-enable react-hooks/set-state-in-effect */

  const [sortKey, setSortKey] = useState('name')
  const [sortDir, setSortDir] = useState('asc')

  const filtered = useMemo(() => {
    void snap
    return listProducts({ q, categoryId, brandId, status })
  }, [snap, q, categoryId, brandId, status])

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1
    const copy = [...filtered]
    copy.sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (sortKey === 'costPrice' || sortKey === 'sellingPrice') return (Number(av) - Number(bv)) * dir
      if (typeof av === 'string') return av.localeCompare(bv) * dir
      return (Number(av) - Number(bv)) * dir
    })
    return copy
  }, [filtered, sortKey, sortDir])

  const total = sortedRows.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return sortedRows.slice(start, start + PAGE_SIZE)
  }, [sortedRows, safePage])

  const catName = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c.name])), [categories])
  const brandName = useMemo(() => Object.fromEntries(brands.map((b) => [b.id, b.name])), [brands])

  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  function onSort(key) {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir('asc')
      return
    }
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
  }

  function exportCsv() {
    const cols = [
      { header: 'Name', accessor: (r) => r.name },
      { header: 'SKU', accessor: (r) => r.sku },
      { header: 'Category', accessor: (r) => catName[r.categoryId] || '' },
      { header: 'Brand', accessor: (r) => brandName[r.brandId] || '' },
      { header: 'CostPrice', accessor: (r) => r.costPrice },
      { header: 'SellingPrice', accessor: (r) => r.sellingPrice },
      { header: 'Color', accessor: (r) => r.color || '' },
      { header: 'IMEI1', accessor: (r) => r.imei1 || '' },
      { header: 'IMEI2', accessor: (r) => r.imei2 || '' },
      { header: 'StockLow', accessor: (r) => (r.stockLow ? 'yes' : 'no') },
      { header: 'Active', accessor: (r) => (r.active ? 'yes' : 'no') },
    ]
    downloadCsv('products.csv', rowsToCsv(cols, sortedRows))
    toast.success('CSV downloaded')
  }

  const columns = useMemo(
    () => [
      { key: 'name', header: 'Product', sortable: true },
      { key: 'sku', header: 'SKU', sortable: true, render: (r) => <span className="font-mono text-xs">{r.sku}</span> },
      {
        key: 'categoryId',
        header: 'Category',
        sortable: true,
        render: (r) => catName[r.categoryId] || '—',
      },
      {
        key: 'brandId',
        header: 'Brand',
        sortable: true,
        render: (r) => brandName[r.brandId] || '—',
      },
      {
        key: 'costPrice',
        header: 'Cost price',
        sortable: true,
        render: (r) => formatInr(r.costPrice),
      },
      {
        key: 'sellingPrice',
        header: 'Selling price',
        sortable: true,
        render: (r) => formatInr(r.sellingPrice),
      },
      {
        key: 'color',
        header: 'Color',
        sortable: true,
        render: (r) => {
          const v = r.color || ''
          return (
            <span className="max-w-[7rem] truncate text-sm" title={v || undefined}>
              {v || '—'}
            </span>
          )
        },
      },
      {
        key: 'imei1',
        header: 'IMEI 1',
        sortable: true,
        render: (r) => {
          const v = r.imei1 || ''
          return (
            <span className="max-w-[8rem] truncate font-mono text-xs" title={v || undefined}>
              {v || '—'}
            </span>
          )
        },
      },
      {
        key: 'imei2',
        header: 'IMEI 2',
        sortable: true,
        render: (r) => {
          const v = r.imei2 || ''
          return (
            <span className="max-w-[8rem] truncate font-mono text-xs" title={v || undefined}>
              {v || '—'}
            </span>
          )
        },
      },
      {
        key: 'flags',
        header: 'Flags',
        render: (r) => (
          <div className="flex flex-wrap gap-1">
            {r.stockLow ? (
              <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">Low stock</span>
            ) : null}
            {!r.active ? (
              <span className="rounded-full bg-slate-100/90 px-2 py-0.5 text-xs font-bold text-muted ring-1 ring-slate-200/80">
                Inactive
              </span>
            ) : null}
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        tdClassName: 'w-[1%] whitespace-nowrap',
        render: (r) => (
          <div className="inline-flex items-center justify-end gap-1">
            <Link to={`/products/${r.id}/edit`} className="app-btn-secondary px-2 py-0.5 text-xs leading-tight">
              Edit
            </Link>
            <button
              type="button"
              className="app-btn-ghost px-2 py-0.5 text-xs leading-tight text-danger hover:bg-danger-soft"
              onClick={() => setConfirm({ id: r.id, name: r.name })}
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [catName, brandName],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <>
            <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={exportCsv}>
              Export CSV
            </button>
            <Link to="/products/new" className="app-btn-primary inline-flex w-full items-center justify-center sm:w-auto">
              New product
            </Link>
          </>
        }
      />

      <div className="app-glass-panel grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="block md:col-span-2 xl:col-span-1">
          <span className="app-label">Search</span>
          <input
            className="app-input"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="Name, SKU, or IMEI…"
          />
        </label>
        <label className="block">
          <span className="app-label">Category</span>
          <select
            className="app-input"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="app-label">Brand</span>
          <select
            className="app-input"
            value={brandId}
            onChange={(e) => {
              setBrandId(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="app-label">Status</span>
          <select
            className="app-input"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowKey={(r) => r.id}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={onSort}
        emptyTitle="No products match filters"
        emptyDescription="Adjust filters or add a new product."
      />

      {total > 0 ? (
        <div className="app-table-shell overflow-hidden">
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete product?"
        description={confirm?.name ? `This will remove “${confirm.name}” and its local sales rows.` : ''}
        danger
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm?.id) return
          setBusy(true)
          try {
            deleteProduct(confirm.id)
            toast.success('Product deleted')
            setConfirm(null)
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}
