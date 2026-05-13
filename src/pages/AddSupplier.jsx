import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { createSupplier } from '../lib/store'

function emptyForm(supplierType = 'wholesale') {
  return { name: '', phone: '', notes: '', active: true, supplierType, pendingAmount: 0 }
}

export function AddSupplier() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const typeFromUrl = searchParams.get('type')
  const initialType = typeFromUrl === 'local' ? 'local' : 'wholesale'

  const baseline = useMemo(() => emptyForm(initialType), [initialType])

  const [form, setForm] = useState(() => emptyForm(initialType))
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const dirty = useMemo(() => {
    return (
      form.name !== baseline.name ||
      form.phone !== baseline.phone ||
      form.notes !== baseline.notes ||
      Boolean(form.active) !== Boolean(baseline.active) ||
      form.supplierType !== baseline.supplierType ||
      Number(form.pendingAmount) !== Number(baseline.pendingAmount)
    )
  }, [form, baseline])

  useDirtyBlocker(dirty)

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Name is required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    try {
      createSupplier({ ...form, email: '', gst: '' })
      toast.success('Supplier created')
      const listType = form.supplierType === 'local' ? 'local' : 'wholesale'
      flushSync(() => setForm(emptyForm(initialType)))
      navigate(`/suppliers?type=${listType}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Link to="/suppliers" className="app-btn-secondary w-full sm:w-auto">
            Back to suppliers
          </Link>
        }
      />

      <SectionCard
        eyebrow="Partners"
        title="New supplier"
        description="Choose the type that matches how you purchase — you can edit this later from the list."
      >
        <form onSubmit={onSubmit} className="space-y-6">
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
            <label className="block sm:col-span-2">
              <span className="app-label">Phone</span>
              <input
                className="app-input"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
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
              <span className="mt-1 block text-xs text-muted">Balance owed to this supplier (optional).</span>
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">Notes</span>
              <textarea className="app-input min-h-[96px] resize-y" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active supplier
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-white/40 pt-6 sm:flex-row sm:justify-end">
            <Link to="/suppliers" className="app-btn-secondary w-full text-center sm:w-auto">
              Cancel
            </Link>
            <button type="submit" className="app-btn-primary w-full sm:w-auto" disabled={busy}>
              {busy ? 'Saving…' : 'Save supplier'}
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  )
}
