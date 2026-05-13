import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { useStore } from '../hooks/useStore'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { createStockEntry, listBrands, listCategories, listProducts, listSuppliers } from '../lib/store'

function emptyForm() {
  return {
    categoryId: '',
    brandId: '',
    productId: '',
    supplierId: '',
    quantity: '',
  }
}

export function AddStock() {
  const snap = useStore()
  const navigate = useNavigate()

  const categories = useMemo(() => {
    void snap
    return listCategories().filter((c) => c.active)
  }, [snap])
  const brands = useMemo(() => {
    void snap
    return listBrands().filter((b) => b.active)
  }, [snap])
  const suppliers = useMemo(() => {
    void snap
    return listSuppliers({ supplierType: 'wholesale' })
  }, [snap])

  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const productOptions = useMemo(() => {
    void snap
    if (!form.categoryId || !form.brandId) return []
    return listProducts({ categoryId: form.categoryId, brandId: form.brandId, status: 'active' }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )
  }, [snap, form.categoryId, form.brandId])

  const baseline = useMemo(() => emptyForm(), [])

  const dirty = useMemo(() => {
    return (
      form.categoryId !== baseline.categoryId ||
      form.brandId !== baseline.brandId ||
      form.productId !== baseline.productId ||
      form.supplierId !== baseline.supplierId ||
      form.quantity !== baseline.quantity
    )
  }, [form, baseline])

  useDirtyBlocker(dirty)

  function validate() {
    const next = {}
    if (!form.categoryId) next.categoryId = 'Select a category'
    if (!form.brandId) next.brandId = 'Select a brand'
    if (!form.productId) next.productId = 'Select a product'
    if (!form.supplierId) next.supplierId = 'Select a supplier'
    const q = Number(String(form.quantity).replace(/,/g, ''))
    if (!Number.isFinite(q) || q <= 0 || !Number.isInteger(q)) next.quantity = 'Enter a whole number greater than zero'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    try {
      const q = Math.round(Number(String(form.quantity).replace(/,/g, '')))
      createStockEntry({
        productId: form.productId,
        supplierId: form.supplierId,
        quantity: q,
      })
      toast.success('Stock recorded')
      flushSync(() => setForm(emptyForm()))
      navigate('/stocks')
    } catch (err) {
      toast.error(err?.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  const canPickProduct = Boolean(form.categoryId && form.brandId)

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Link to="/stocks" className="app-btn-secondary w-full sm:w-auto">
            Back to stocks
          </Link>
        }
      />

      <SectionCard
        eyebrow="Inventory"
        title="Add stock"
        description="Narrow the catalog by category and brand, then choose the SKU and how many units you received."
      >
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Category</span>
              <select
                className="app-input"
                value={form.categoryId}
                onChange={(e) => {
                  const categoryId = e.target.value
                  setForm((f) => ({
                    ...f,
                    categoryId,
                    brandId: '',
                    productId: '',
                  }))
                }}
              >
                <option value="">Select…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.categoryId ? <div className="mt-1 text-xs text-danger">{errors.categoryId}</div> : null}
            </label>
            <label className="block">
              <span className="app-label">Brand</span>
              <select
                className="app-input"
                value={form.brandId}
                onChange={(e) => {
                  const brandId = e.target.value
                  setForm((f) => ({
                    ...f,
                    brandId,
                    productId: '',
                  }))
                }}
                disabled={!form.categoryId}
              >
                <option value="">Select…</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {errors.brandId ? <div className="mt-1 text-xs text-danger">{errors.brandId}</div> : null}
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">Product</span>
              <select
                className="app-input"
                value={form.productId}
                onChange={(e) => setForm({ ...form, productId: e.target.value })}
                disabled={!canPickProduct}
              >
                <option value="">{canPickProduct ? 'Select…' : 'Choose category and brand first'}</option>
                {productOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
              {errors.productId ? <div className="mt-1 text-xs text-danger">{errors.productId}</div> : null}
              {canPickProduct && productOptions.length === 0 ? (
                <p className="mt-1 text-xs text-muted">No active products for this category and brand.</p>
              ) : null}
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">Supplier</span>
              <select
                className="app-input"
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              >
                <option value="">Select…</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {errors.supplierId ? <div className="mt-1 text-xs text-danger">{errors.supplierId}</div> : null}
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">Quantity</span>
              <input
                className="app-input max-w-xs tabular-nums"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                placeholder="Units received"
              />
              {errors.quantity ? <div className="mt-1 text-xs text-danger">{errors.quantity}</div> : null}
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-white/40 pt-6 sm:flex-row sm:justify-end">
            <Link to="/stocks" className="app-btn-secondary w-full text-center sm:w-auto">
              Cancel
            </Link>
            <button type="submit" className="app-btn-primary w-full sm:w-auto" disabled={busy}>
              {busy ? 'Saving…' : 'Save stock'}
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  )
}
