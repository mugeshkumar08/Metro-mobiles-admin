import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { formatInr } from '../lib/format'
import {
  getSupplier,
  listBrands,
  listProducts,
  listServiceIncomesBySupplier,
  listSupplierPayments,
  recordSupplierPayment,
} from '../lib/store'

const SERVICE_PAGE_SIZE = 10

function formatDateTime(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n) : 0
}

export function ViewSupplier() {
  const { supplierId } = useParams()
  const snap = useStore()

  const supplier = useMemo(() => {
    void snap
    return supplierId ? getSupplier(supplierId) : undefined
  }, [snap, supplierId])

  const products = useMemo(() => {
    void snap
    return supplierId ? listProducts({ supplierId }) : []
  }, [snap, supplierId])

  const payments = useMemo(() => {
    void snap
    return supplierId ? listSupplierPayments(supplierId) : []
  }, [snap, supplierId])

  const supplierServiceRows = useMemo(() => {
    void snap
    return supplierId ? listServiceIncomesBySupplier(supplierId) : []
  }, [snap, supplierId])

  const brandName = useMemo(() => {
    void snap
    return Object.fromEntries(listBrands().map((b) => [b.id, b.name]))
  }, [snap])

  const [cashOut, setCashOut] = useState('')
  const [onlineOut, setOnlineOut] = useState('')
  const [note, setNote] = useState('')
  const [paidAt, setPaidAt] = useState(() => {
    const d = new Date()
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
    return d.toISOString().slice(0, 16)
  })
  const [busy, setBusy] = useState(false)
  const [servicePage, setServicePage] = useState(1)

  const productColumns = useMemo(
    () => [
      { key: 'name', header: 'Product' },
      {
        key: 'sku',
        header: 'SKU',
        render: (r) => <span className="font-mono text-xs">{r.sku}</span>,
      },
      {
        key: 'brandId',
        header: 'Brand',
        render: (r) => brandName[r.brandId] || '—',
      },
      {
        key: 'costPrice',
        header: 'Cost price',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.costPrice),
      },
    ],
    [brandName],
  )

  const paymentColumns = useMemo(
    () => [
      {
        key: 'at',
        header: 'Date',
        render: (r) => formatDateTime(r.at),
      },
      {
        key: 'amount',
        header: 'Total',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.amount),
      },
      {
        key: 'cash',
        header: 'Cash',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.cashOut ?? 0),
      },
      {
        key: 'online',
        header: 'Online',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.onlineOut ?? 0),
      },
      {
        key: 'note',
        header: 'Note',
        render: (r) => (r.note ? <span className="max-w-[14rem] truncate" title={r.note}>{r.note}</span> : '—'),
      },
    ],
    [],
  )

  const supplierServiceColumns = useMemo(
    () => [
      {
        key: 'at',
        header: 'Date',
        render: (r) => formatDateTime(r.at),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (r) => {
          const name = r.customerName ? String(r.customerName) : '—'
          const phone = r.customerPhone ? String(r.customerPhone) : ''
          return (
            <div className="min-w-0">
              <div className="truncate">{name}</div>
              <div className="truncate text-xs tabular-nums text-muted">{phone || '—'}</div>
            </div>
          )
        },
      },
      {
        key: 'note',
        header: 'Service details',
        render: (r) => (r.note ? <span className="max-w-[16rem] truncate" title={r.note}>{r.note}</span> : '—'),
      },
      {
        key: 'amount',
        header: 'Job total',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.amount || 0),
      },
      {
        key: 'supplierTotal',
        header: 'Supplier amount',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.supplierTotal || 0),
      },
      {
        key: 'supplierPaid',
        header: 'Given to supplier',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr((r.supplierPaidCash || 0) + (r.supplierPaidOnline || 0)),
      },
      {
        key: 'supplierPending',
        header: 'Supplier pending',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(Math.max(0, (r.supplierTotal || 0) - ((r.supplierPaidCash || 0) + (r.supplierPaidOnline || 0)))),
      },
      {
        key: 'received',
        header: 'Received (cash+online)',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr((r.cashIn || 0) + (r.onlineIn || 0)),
      },
    ],
    [],
  )

  if (!supplierId) return <Navigate to="/suppliers" replace />
  if (!supplier) return <Navigate to="/suppliers" replace />

  const pending = Number(supplier.pendingAmount) || 0
  const payTotal = parseAmt(cashOut) + parseAmt(onlineOut)
  const serviceTotal = supplierServiceRows.length
  const servicePageCount = Math.max(1, Math.ceil(serviceTotal / SERVICE_PAGE_SIZE))
  const safeServicePage = Math.min(servicePage, servicePageCount)
  const pagedSupplierServiceRows = supplierServiceRows.slice(
    (safeServicePage - 1) * SERVICE_PAGE_SIZE,
    safeServicePage * SERVICE_PAGE_SIZE,
  )

  async function onRecordPayment(e) {
    e.preventDefault()
    const c = parseAmt(cashOut)
    const o = parseAmt(onlineOut)
    const total = c + o
    if (total <= 0) {
      toast.error('Enter cash and/or online amounts that add up to your payment')
      return
    }
    if (total > pending) {
      toast.error('Total cannot exceed pending amount')
      return
    }
    setBusy(true)
    try {
      const atIso = paidAt ? new Date(paidAt).toISOString() : new Date().toISOString()
      recordSupplierPayment({
        supplierId,
        amount: total,
        cashOut: c,
        onlineOut: o,
        note,
        at: atIso,
      })
      toast.success('Payment recorded')
      setCashOut('')
      setOnlineOut('')
      setNote('')
    } catch (err) {
      toast.error(err?.message || 'Could not record payment')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Link
              to={`/suppliers?type=${supplier.supplierType === 'local' ? 'local' : 'wholesale'}`}
              className="app-btn-secondary w-full text-center sm:w-auto"
            >
              Back to suppliers
            </Link>
          </div>
        }
      />

      <div className="app-glass-panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">Supplier</div>
          <div className="mt-1 text-lg font-bold text-ink">{supplier.name}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">Pending amount</div>
          <div className={`mt-1 text-lg font-bold tabular-nums ${pending === 0 ? 'text-muted' : 'text-ink'}`}>
            {formatInr(pending)}
          </div>
          <p className="mt-1 text-xs text-muted">Amount you still owe this supplier.</p>
        </div>
        {supplier.supplierType !== 'local' ? (
          <div className="sm:col-span-2 lg:col-span-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">Catalog link</div>
            <p className="mt-1 text-sm text-ink">
              Products purchased from this supplier are listed below. Assign a supplier on each product in{' '}
              <Link to="/products" className="font-semibold text-brand hover:underline">
                Products
              </Link>
              .
            </p>
          </div>
        ) : null}
      </div>

      {supplier.supplierType === 'local' ? (
        <SectionCard
          eyebrow="Service linkage"
          title="Service bills linked to this supplier"
          description="Supplier amount from these service bills contributes to this supplier's pending amount."
        >
          <DataTable
            columns={supplierServiceColumns}
            rows={pagedSupplierServiceRows}
            getRowKey={(r) => r.id}
            emptyTitle="No linked service bills"
            emptyDescription="When a service bill is created with this supplier selected, it will appear here."
          />
          <Pagination page={safeServicePage} pageSize={SERVICE_PAGE_SIZE} total={serviceTotal} onChange={setServicePage} />
        </SectionCard>
      ) : (
        <SectionCard
          eyebrow="Catalog"
          title="Products from this supplier"
          description="SKUs where this supplier is set as the purchase source."
        >
          <DataTable
            columns={productColumns}
            rows={products}
            getRowKey={(r) => r.id}
            emptyTitle="No products linked"
            emptyDescription="Edit a product and choose this supplier, or add a new product with this supplier selected."
          />
        </SectionCard>
      )}

      <SectionCard
        eyebrow="Payables"
        title="Payment history"
        description="Record cash and/or online; total paid reduces the pending amount. Splits are supported."
      >
        <DataTable
          columns={paymentColumns}
          rows={payments}
          getRowKey={(r) => r.id}
          emptyTitle="No payments yet"
          emptyDescription="Record a payment below when you pay this supplier."
        />

        <form onSubmit={onRecordPayment} className="mt-6 grid gap-4 border-t border-white/40 pt-6 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="app-label">Cash (INR)</span>
            <input
              className="app-input tabular-nums"
              value={cashOut}
              onChange={(e) => setCashOut(e.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </label>
          <label className="block">
            <span className="app-label">Online (INR)</span>
            <input
              className="app-input tabular-nums"
              value={onlineOut}
              onChange={(e) => setOnlineOut(e.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </label>
          <div className="flex flex-col justify-end">
            <div className="text-xs text-muted">Payment total</div>
            <div className="text-lg font-bold tabular-nums text-ink">{formatInr(payTotal)}</div>
            {pending > 0 && payTotal > pending ? (
              <div className="text-xs text-danger">Exceeds pending {formatInr(pending)}</div>
            ) : null}
          </div>
          <label className="block sm:col-span-2 lg:col-span-1">
            <span className="app-label">Paid at</span>
            <input className="app-input" type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className="app-label">Note (optional)</span>
            <input
              className="app-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Invoice / reference"
            />
          </label>
          <div className="flex items-end sm:col-span-2 lg:col-span-3">
            <button type="submit" className="app-btn-primary w-full sm:w-auto" disabled={busy}>
              {busy ? 'Saving…' : 'Record payment'}
            </button>
          </div>
        </form>
      </SectionCard>

      {supplier.supplierType !== 'local' ? (
        <SectionCard
          eyebrow="Service linkage"
          title="Service bills linked to this supplier"
          description="Supplier amount from these service bills contributes to this supplier's pending amount."
        >
          <DataTable
            columns={supplierServiceColumns}
            rows={pagedSupplierServiceRows}
            getRowKey={(r) => r.id}
            emptyTitle="No linked service bills"
            emptyDescription="When a service bill is created with this supplier selected, it will appear here."
          />
          <Pagination page={safeServicePage} pageSize={SERVICE_PAGE_SIZE} total={serviceTotal} onChange={setServicePage} />
        </SectionCard>
      ) : null}
    </div>
  )
}
