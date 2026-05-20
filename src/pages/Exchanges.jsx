import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { formatInr } from '../lib/format'
import {
  buildExchangeInvoiceHtml,
  downloadExchangeInvoicePdf,
  openHtmlInNewWindow,
} from '../lib/invoiceHtml'
import { deleteExchange, listExchanges } from '../lib/store'

const PAGE_SIZE = 20

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function inDateRange(iso, fromStr, toStr) {
  if (!fromStr && !toStr) return true
  const t = new Date(iso).getTime()
  if (fromStr) {
    const a = new Date(`${fromStr}T00:00:00`).getTime()
    if (t < a) return false
  }
  if (toStr) {
    const b = new Date(`${toStr}T23:59:59.999`).getTime()
    if (t > b) return false
  }
  return true
}

export function Exchanges() {
  const snap = useStore()
  const navigate = useNavigate()

  const allRecords = useMemo(() => {
    void snap
    return listExchanges()
  }, [snap])

  // ── Filters ──────────────────────────────────────────────────────────────
  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState('') // '' | 'exchange' | 'buy'
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)

  // ── Sort ─────────────────────────────────────────────────────────────────
  const [sortKey, setSortKey] = useState('at')
  const [sortDir, setSortDir] = useState('desc')

  function onSort(key) {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir(key === 'at' || key === 'amount' ? 'desc' : 'asc')
    } else {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    }
  }

  // ── Confirm delete ────────────────────────────────────────────────────────
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  function handleDelete(ex) {
    setConfirmDelete(ex)
  }

  function doDelete() {
    if (!confirmDelete) return
    setDeleteBusy(true)
    try {
      deleteExchange(confirmDelete.id)
      toast.success('Exchange record deleted')
      setConfirmDelete(null)
    } catch (err) {
      toast.error(err.message || 'Failed to delete')
    } finally {
      setDeleteBusy(false)
    }
  }

  // ── Filtered + sorted + paged ─────────────────────────────────────────────
  const filtered = useMemo(() => {
    let rows = allRecords
    const lq = q.trim().toLowerCase()
    if (lq) {
      rows = rows.filter(
        (r) =>
          (r.customerName && r.customerName.toLowerCase().includes(lq)) ||
          (r.customerPhone && r.customerPhone.includes(q.trim())) ||
          (r.deviceDetails && r.deviceDetails.toLowerCase().includes(lq)) ||
          (r.imei1 && r.imei1.includes(q.trim())) ||
          (r.imei2 && r.imei2.includes(q.trim())) ||
          r.id.toLowerCase().includes(lq),
      )
    }
    if (typeFilter === 'exchange') rows = rows.filter((r) => r.isExchange !== false)
    if (typeFilter === 'buy') rows = rows.filter((r) => r.isExchange === false)
    rows = rows.filter((r) => inDateRange(r.at, fromDate, toDate))
    return rows
  }, [allRecords, q, typeFilter, fromDate, toDate])

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1
    const copy = [...filtered]
    copy.sort((a, b) => {
      if (sortKey === 'at') return (new Date(a.at).getTime() - new Date(b.at).getTime()) * dir
      if (sortKey === 'amount') return ((a.amount || 0) - (b.amount || 0)) * dir
      if (sortKey === 'customerName')
        return (a.customerName || '').localeCompare(b.customerName || '') * dir
      return 0
    })
    return copy
  }, [filtered, sortKey, sortDir])

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sorted.slice(start, start + PAGE_SIZE)
  }, [sorted, page])

  // reset page on filter change
  useMemo(() => { setPage(1) }, [q, typeFilter, fromDate, toDate]) // eslint-disable-line

  // ── Columns ───────────────────────────────────────────────────────────────
  const columns = useMemo(
    () => [
      {
        key: 'at',
        header: 'Date & time',
        sortable: true,
        render: (r) => formatWhen(r.at),
      },
      {
        key: 'type',
        header: 'Type',
        render: (r) => {
          const isEx = r.isExchange !== false
          return isEx ? (
            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
              Exchange
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
              Buy old device
            </span>
          )
        },
      },
      {
        key: 'customerName',
        header: 'Customer',
        sortable: true,
        render: (r) => (
          <div className="min-w-0">
            <div className="truncate font-medium">{r.customerName || '—'}</div>
            {r.customerPhone && (
              <div className="text-xs text-muted">{r.customerPhone}</div>
            )}
          </div>
        ),
      },
      {
        key: 'deviceDetails',
        header: 'Device',
        render: (r) => {
          const thumb = (Array.isArray(r.deviceImages) && r.deviceImages[0]) || r.deviceImageData || null
          return (
            <div className="flex items-center gap-2">
              {thumb && (
                <img src={thumb} alt="" className="h-9 w-9 rounded-lg object-cover ring-1 ring-slate-200 shrink-0" />
              )}
              <div className="min-w-0 max-w-[12rem]">
                <div className="truncate font-medium" title={r.deviceDetails}>
                  {r.deviceDetails || '—'}
                </div>
                {r.deviceColor && (
                  <div className="text-xs text-muted">{r.deviceColor}</div>
                )}
              </div>
            </div>
          )
        },
      },
      {
        key: 'amount',
        header: 'Amount',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => {
          // Fallback: if amount is 0/missing (legacy records), derive from payments
          const amt = r.amount || ((r.cashOut || 0) + (r.onlineOut || 0))
          return formatInr(amt)
        },
      },
      {
        key: 'cashOut',
        header: 'Cash paid',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => r.isExchange !== false ? <span className="text-muted text-xs">—</span> : formatInr(r.cashOut || 0),
      },
      {
        key: 'onlineOut',
        header: 'Online paid',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => r.isExchange !== false ? <span className="text-muted text-xs">—</span> : formatInr(r.onlineOut || 0),
      },
      {
        key: 'balance',
        header: 'Balance',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => {
          if (r.isExchange !== false) return <span className="text-muted text-xs">—</span>
          const effAmt = r.amount || ((r.cashOut || 0) + (r.onlineOut || 0))
          const bal = Math.max(0, effAmt - ((r.cashOut || 0) + (r.onlineOut || 0)))
          return (
            <span className={bal > 0 ? 'font-semibold text-amber-600' : 'font-semibold text-emerald-600'}>
              {formatInr(bal)}
            </span>
          )
        },
      },
      {
        key: 'actions',
        header: '',
        render: (r) => (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => {
                const html = buildExchangeInvoiceHtml(r, { formatWhen })
                if (!openHtmlInNewWindow(html)) toast.error('Pop-up blocked. Allow pop-ups, then try again.')
              }}
              className="rounded-lg border border-brand/20 bg-brand/5 px-2.5 py-1 text-xs font-semibold text-brand transition hover:bg-brand/10"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => {
                downloadExchangeInvoicePdf(r, { formatWhen })
                toast.success('Invoice downloaded (PDF).')
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-slate-50"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => navigate(`/exchanges/${r.id}/edit`)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-slate-50"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDelete(r)}
              className="rounded-lg border border-rose-100 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [navigate],
  )

  return (
    <div className="space-y-5 pb-10">
      {/* ── Filters bar ── */}
      <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
            <span className="app-label">Search</span>
            <input
              className="app-input"
              placeholder="Name, phone, device, IMEI…"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1) }}
            />
          </label>
          <label className="block space-y-1">
            <span className="app-label">Type</span>
            <select
              className="app-input"
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1) }}
            >
              <option value="">All types</option>
              <option value="exchange">Exchange</option>
              <option value="buy">Buy old device</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="app-label">From</span>
            <input
              type="date"
              className="app-input"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPage(1) }}
            />
          </label>
          <label className="block space-y-1">
            <span className="app-label">To</span>
            <input
              type="date"
              className="app-input"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); setPage(1) }}
            />
          </label>
        </div>
        {(q || typeFilter || fromDate || toDate) && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs text-muted">{filtered.length} result{filtered.length !== 1 ? 's' : ''}</span>
            <button
              type="button"
              className="text-xs font-semibold text-brand hover:underline"
              onClick={() => { setQ(''); setTypeFilter(''); setFromDate(''); setToDate(''); setPage(1) }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* ── Table ── */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {allRecords.length} total record{allRecords.length !== 1 ? 's' : ''}
          </p>
          <button
            onClick={() => navigate('/exchanges/new')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand/30 transition hover:bg-brand/90"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            New exchange
          </button>
        </div>

        <DataTable
          columns={columns}
          rows={paged}
          getRowKey={(r) => r.id}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          emptyTitle="No exchange records"
          emptyDescription="Try adjusting your filters or create a new exchange record."
        />
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={sorted.length}
          onChange={setPage}
        />
      </div>

      {/* ── Confirm delete ── */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete exchange record"
        description={
          confirmDelete
            ? `Delete exchange for "${confirmDelete.customerName || 'this customer'}"? The linked expense entry will also be removed.`
            : ''
        }
        confirmText="Delete"
        danger
        busy={deleteBusy}
        onConfirm={doDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  )
}
