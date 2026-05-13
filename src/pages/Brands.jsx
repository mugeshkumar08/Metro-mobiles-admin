import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { archiveBrand, createBrand, deleteBrand, listBrands, updateBrand } from '../lib/store'

const PAGE_SIZE = 25

function emptyForm() {
  return { name: '', active: true }
}

export function Brands() {
  const snap = useStore()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const rows = useMemo(() => {
    void snap
    return listBrands({ q, status })
  }, [snap, q, status])

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  const baseline = editing ? { name: editing.name, active: editing.active } : { name: '', active: true }
  const dirty = open && (form.name !== baseline.name || Boolean(form.active) !== Boolean(baseline.active))
  useDirtyBlocker(dirty)

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setErrors({})
    setOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setForm({ name: row.name, active: row.active })
    setErrors({})
    setOpen(true)
  }

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Name is required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSave() {
    if (!validate()) return
    setBusy(true)
    try {
      if (editing) {
        updateBrand(editing.id, { name: form.name, active: form.active })
        toast.success('Brand updated')
      } else {
        createBrand({ name: form.name, active: form.active })
        toast.success('Brand created')
      }
      setOpen(false)
      setForm(emptyForm())
    } finally {
      setBusy(false)
    }
  }

  const [sortKey, setSortKey] = useState('name')
  const [sortDir, setSortDir] = useState('asc')

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1
    const copy = [...rows]
    copy.sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (typeof av === 'string') return av.localeCompare(bv) * dir
      return (Number(av) - Number(bv)) * dir
    })
    return copy
  }, [rows, sortKey, sortDir])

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
      setSortDir('asc')
      return
    }
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
  }

  const columns = useMemo(
    () => [
      { key: 'name', header: 'Brand', sortable: true },
      {
        key: 'active',
        header: 'Status',
        sortable: true,
        align: 'center',
        render: (r) => (
          <span
            className={`inline-flex rounded-md px-2 py-px text-[11px] font-bold leading-tight ${
              r.active ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/25' : 'bg-slate-100/90 text-muted ring-1 ring-slate-200/80'
            }`}
          >
            {r.active ? 'Active' : 'Archived'}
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
            <button type="button" className="app-btn-secondary px-2 py-0.5 text-xs leading-tight" onClick={() => openEdit(r)}>
              Edit
            </button>
            {r.active ? (
              <button
                type="button"
                className="app-btn-ghost px-2 py-0.5 text-xs leading-tight"
                onClick={() => {
                  archiveBrand(r.id)
                  toast.success('Brand archived')
                }}
              >
                Archive
              </button>
            ) : null}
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
          <button type="button" className="app-btn-primary w-full sm:w-auto" onClick={openCreate}>
            New brand
          </button>
        }
      />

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
            placeholder="Brand name…"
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
            <option value="inactive">Archived</option>
          </select>
        </label>
        <div className="text-xs text-muted sm:col-span-3">
          Use Products to filter by both category and brand together.
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowKey={(r) => r.id}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={onSort}
        emptyTitle="No brands yet"
        emptyDescription="Create brands to attach to products and sales breakdowns."
      />

      {total > 0 ? (
        <div className="app-table-shell overflow-hidden">
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      ) : null}

      <Modal
        open={open}
        title={editing ? 'Edit brand' : 'New brand'}
        description="Keep naming consistent with packaging and invoices."
        onClose={() => setOpen(false)}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="app-btn-primary w-full sm:w-auto" onClick={onSave} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="app-label">Name</span>
            <input className="app-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            {errors.name ? <div className="mt-1 text-xs text-danger">{errors.name}</div> : null}
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Active
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete brand?"
        description={confirm?.row ? `This will remove “${confirm.row.name}”.` : ''}
        danger
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm?.row) return
          setBusy(true)
          try {
            deleteBrand(confirm.row.id)
            toast.success('Brand deleted')
            setConfirm(null)
          } catch (e) {
            toast.error(e?.message || 'Could not delete')
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}
