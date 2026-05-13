import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { downloadCsv, rowsToCsv } from '../lib/csv'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { formatInr } from '../lib/format'
import { deleteSupplier, listSuppliers, updateSupplier } from '../lib/store'

const PAGE_SIZE = 25

export function Suppliers() {
  const snap = useStore()
  const [searchParams] = useSearchParams()

  const [tab, setTab] = useState('wholesale')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    gst: '',
    notes: '',
    active: true,
    supplierType: 'wholesale',
    pendingAmount: 0,
  })
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  const [sortKey, setSortKey] = useState('name')
  const [sortDir, setSortDir] = useState('asc')

  const filtered = useMemo(() => {
    void snap
    return listSuppliers({ q, status, supplierType: tab })
  }, [snap, q, status, tab])

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1
    const copy = [...filtered]
    copy.sort((a, b) => {
      const av = a[sortKey] ?? ''
      const bv = b[sortKey] ?? ''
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

  useEffect(() => {
    const t = searchParams.get('type')
    if (t === 'local' || t === 'wholesale') {
      setTab(t === 'local' ? 'local' : 'wholesale')
    }
  }, [searchParams])

  const baseline = editing
    ? {
        name: editing.name,
        email: editing.email,
        phone: editing.phone,
        gst: editing.gst,
        notes: editing.notes,
        active: editing.active,
        supplierType: editing.supplierType === 'local' ? 'local' : 'wholesale',
        pendingAmount: Number(editing.pendingAmount) || 0,
      }
    : null

  const dirty =
    Boolean(editing) &&
    baseline &&
    (form.name !== baseline.name ||
      form.email !== baseline.email ||
      form.phone !== baseline.phone ||
      form.gst !== baseline.gst ||
      form.notes !== baseline.notes ||
      Boolean(form.active) !== Boolean(baseline.active) ||
      form.supplierType !== baseline.supplierType ||
      Number(form.pendingAmount) !== Number(baseline.pendingAmount))
  useDirtyBlocker(dirty)

  function onSort(key) {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir('asc')
      return
    }
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
  }

  function openEdit(row) {
    setEditing(row)
    setForm({
      name: row.name,
      email: row.email || '',
      phone: row.phone || '',
      gst: row.gst || '',
      notes: row.notes || '',
      active: row.active,
      supplierType: row.supplierType === 'local' ? 'local' : 'wholesale',
      pendingAmount: Number(row.pendingAmount) || 0,
    })
    setErrors({})
  }

  function closeModal() {
    setEditing(null)
    setErrors({})
  }

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Name is required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSave() {
    if (!editing || !validate()) return
    setBusy(true)
    try {
      updateSupplier(editing.id, form)
      toast.success('Supplier updated')
      closeModal()
    } finally {
      setBusy(false)
    }
  }

  function exportCsv() {
    const cols = [
      { header: 'Type', accessor: (r) => (r.supplierType === 'local' ? 'Local' : 'Wholesale') },
      { header: 'Name', accessor: (r) => r.name },
      { header: 'Phone', accessor: (r) => r.phone },
      { header: 'Pending amount (INR)', accessor: (r) => String(r.pendingAmount ?? 0) },
      { header: 'Active', accessor: (r) => (r.active ? 'yes' : 'no') },
      { header: 'Notes', accessor: (r) => r.notes },
    ]
    downloadCsv('suppliers.csv', rowsToCsv(cols, sortedRows))
    toast.success('CSV downloaded')
  }

  const columns = useMemo(
    () => [
      { key: 'name', header: 'Supplier', sortable: true },
      { key: 'phone', header: 'Phone', sortable: true, render: (r) => r.phone || '—' },
      {
        key: 'pendingAmount',
        header: 'Pending amount',
        align: 'right',
        sortable: true,
        tdClassName: 'tabular-nums',
        render: (r) => {
          const n = Number(r.pendingAmount) || 0
          return (
            <span className={n === 0 ? 'text-muted' : 'text-ink'}>{formatInr(n)}</span>
          )
        },
      },
      {
        key: 'active',
        header: 'Status',
        sortable: true,
        render: (r) => (
          <span
            className={`inline-flex rounded-md px-2 py-px text-[11px] font-bold leading-tight ${
              r.active ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/25' : 'bg-slate-100/90 text-muted ring-1 ring-slate-200/80'
            }`}
          >
            {r.active ? 'Active' : 'Inactive'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        tdClassName: 'w-[1%] whitespace-nowrap',
        render: (r) => (
          <div className="inline-flex items-center justify-end gap-1">
            <Link
              to={`/suppliers/${r.id}`}
              className="app-btn-secondary px-2 py-0.5 text-xs leading-tight"
            >
              View
            </Link>
            <button type="button" className="app-btn-secondary px-2 py-0.5 text-xs leading-tight" onClick={() => openEdit(r)}>
              Edit
            </button>
            <button
              type="button"
              className="app-btn-ghost px-2 py-0.5 text-xs leading-tight text-danger hover:bg-danger-soft"
              onClick={() => setConfirm({ row: r })}
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <>
            <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={exportCsv}>
              Export CSV
            </button>
            <Link to={`/suppliers/new?type=${tab}`} className="app-btn-primary inline-flex w-full items-center justify-center sm:w-auto">
              New supplier
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap gap-2 rounded-2xl border border-white/60 bg-white/55 p-1.5 shadow-sm ring-1 ring-slate-900/[0.04] backdrop-blur-sm">
        <button
          type="button"
          className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            tab === 'wholesale'
              ? 'bg-gradient-to-r from-brand/14 to-brand-tint/85 text-brand-deep shadow-sm ring-1 ring-brand/18'
              : 'text-muted hover:bg-white/70 hover:text-ink'
          }`}
          onClick={() => {
            setTab('wholesale')
            setPage(1)
          }}
        >
          Wholesale suppliers
        </button>
        <button
          type="button"
          className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            tab === 'local'
              ? 'bg-gradient-to-r from-brand/14 to-brand-tint/85 text-brand-deep shadow-sm ring-1 ring-brand/18'
              : 'text-muted hover:bg-white/70 hover:text-ink'
          }`}
          onClick={() => {
            setTab('local')
            setPage(1)
          }}
        >
          Local suppliers
        </button>
      </div>

      <div className="app-glass-panel grid gap-3 p-4 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className="app-label">Search</span>
          <input
            className="app-input"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="Name or phone…"
          />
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
        emptyTitle={tab === 'wholesale' ? 'No wholesale suppliers' : 'No local suppliers'}
        emptyDescription="Use New supplier to add one on a dedicated page, or switch tabs."
      />

      {total > 0 ? (
        <div className="app-table-shell overflow-hidden">
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      ) : null}

      <Modal
        open={Boolean(editing)}
        title="Edit supplier"
        description="GST is optional. Choose wholesale for distributors and local for nearby vendors."
        onClose={closeModal}
        size="lg"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={closeModal} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="app-btn-primary w-full sm:w-auto" onClick={onSave} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <span className="app-label">Supplier type</span>
            <div className="mt-2 flex flex-wrap gap-6">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="radio"
                  name="supplierType"
                  className="h-4 w-4 border-slate-300 text-brand focus:ring-brand/40"
                  checked={form.supplierType === 'wholesale'}
                  onChange={() => setForm({ ...form, supplierType: 'wholesale' })}
                />
                Wholesale supplier
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="radio"
                  name="supplierType"
                  className="h-4 w-4 border-slate-300 text-brand focus:ring-brand/40"
                  checked={form.supplierType === 'local'}
                  onChange={() => setForm({ ...form, supplierType: 'local' })}
                />
                Local supplier
              </label>
            </div>
          </div>
          <label className="block sm:col-span-2">
            <span className="app-label">Name</span>
            <input className="app-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            {errors.name ? <div className="mt-1 text-xs text-danger">{errors.name}</div> : null}
          </label>
          <label className="block">
            <span className="app-label">Email</span>
            <input className="app-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="block">
            <span className="app-label">Phone</span>
            <input className="app-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label className="block sm:col-span-2">
            <span className="app-label">Pending amount (INR)</span>
            <input
              className="app-input tabular-nums"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={form.pendingAmount}
              onChange={(e) => {
                const v = e.target.value
                const n = v === '' ? 0 : Math.max(0, Math.round(Number(v)))
                setForm({ ...form, pendingAmount: Number.isFinite(n) ? n : 0 })
              }}
            />
            <span className="mt-1 block text-xs text-muted">Balance owed to this supplier (payables).</span>
          </label>
          <label className="block sm:col-span-2">
            <span className="app-label">GST / Tax ID</span>
            <input className="app-input" value={form.gst} onChange={(e) => setForm({ ...form, gst: e.target.value })} />
          </label>
          <label className="block sm:col-span-2">
            <span className="app-label">Notes</span>
            <textarea className="app-input min-h-[96px] resize-y" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Active supplier
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete supplier?"
        description={confirm?.row ? `This will remove “${confirm.row.name}”.` : ''}
        danger
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm?.row) return
          setBusy(true)
          try {
            deleteSupplier(confirm.row.id)
            toast.success('Supplier deleted')
            setConfirm(null)
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}
