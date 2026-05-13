import { useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { useStore } from '../hooks/useStore'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { getProduct, listBrands, listCategories, listSuppliers, updateProduct } from '../lib/store'

function emptyForm() {
  return {
    name: '',
    sku: '',
    categoryId: '',
    brandId: '',
    supplierId: '',
    costPrice: '',
    sellingPrice: '',
    imei1: '',
    imei2: '',
    color: '',
    stockLow: false,
    active: true,
    phoneCondition: 'new',
  }
}

function formFromProduct(p) {
  return {
    name: p.name,
    sku: p.sku,
    categoryId: p.categoryId,
    brandId: p.brandId,
    supplierId: p.supplierId || '',
    costPrice: String(p.costPrice),
    sellingPrice: String(p.sellingPrice),
    imei1: p.imei1 || '',
    imei2: p.imei2 || '',
    color: p.color || '',
    stockLow: p.stockLow,
    active: p.active,
    phoneCondition: p.phoneCondition === 'second_hand' ? 'second_hand' : 'new',
  }
}

export function EditProduct() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const snap = useStore()

  const product = useMemo(() => (productId ? getProduct(productId) : undefined), [snap, productId])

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
    return listSuppliers()
  }, [snap])

  const baseline = useMemo(() => (product ? formFromProduct(product) : emptyForm()), [product])

  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    if (!productId) return
    const p = getProduct(productId)
    if (!p) return
    setForm(formFromProduct(p))
  }, [productId])

  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const dirty = useMemo(() => {
    if (!product) return false
    return (
      form.name !== baseline.name ||
      form.sku !== baseline.sku ||
      form.categoryId !== baseline.categoryId ||
      form.brandId !== baseline.brandId ||
      form.supplierId !== baseline.supplierId ||
      form.costPrice !== baseline.costPrice ||
      form.sellingPrice !== baseline.sellingPrice ||
      form.imei1 !== baseline.imei1 ||
      form.imei2 !== baseline.imei2 ||
      form.color !== baseline.color ||
      Boolean(form.stockLow) !== Boolean(baseline.stockLow) ||
      Boolean(form.active) !== Boolean(baseline.active) ||
      form.phoneCondition !== baseline.phoneCondition
    )
  }, [form, baseline, product])

  useDirtyBlocker(dirty)

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Name is required'
    if (!form.sku.trim()) next.sku = 'SKU / internal code is required'
    if (!form.categoryId) next.categoryId = 'Pick a category'
    if (!form.brandId) next.brandId = 'Pick a brand'
    const cost = Number(form.costPrice)
    const sell = Number(form.sellingPrice)
    if (!Number.isFinite(cost) || cost < 0) next.costPrice = 'Enter a valid cost price'
    if (!Number.isFinite(sell) || sell < 0) next.sellingPrice = 'Enter a valid selling price'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (!product || !validate()) return
    setBusy(true)
    try {
      updateProduct(product.id, {
        name: form.name,
        sku: form.sku,
        categoryId: form.categoryId,
        brandId: form.brandId,
        supplierId: form.supplierId || '',
        costPrice: form.costPrice,
        sellingPrice: form.sellingPrice,
        imei1: form.imei1,
        imei2: form.imei2,
        color: form.color,
        stockLow: form.stockLow,
        active: form.active,
        phoneCondition: form.categoryId === 'cat_phones' ? form.phoneCondition : 'new',
      })
      toast.success('Product updated')
      const p = getProduct(productId)
      if (p) flushSync(() => setForm(formFromProduct(p)))
      navigate('/products')
    } finally {
      setBusy(false)
    }
  }

  if (!productId) return <Navigate to="/products" replace />
  if (!product) return <Navigate to="/products" replace />

  const canSave = categories.length > 0 && brands.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Link to="/products" className="app-btn-secondary w-full sm:w-auto">
            Back to products
          </Link>
        }
      />

      <SectionCard
        eyebrow="Catalog"
        title="Edit product"
        description="Cost is your landed or purchase price; selling price is what you charge. Color and IMEI fields are optional (e.g. dual-SIM handsets)."
      >
        {!canSave ? (
          <div className="rounded-xl border border-warning/25 bg-warning/5 p-4 text-sm text-ink">
            <p className="font-semibold text-warning">Add at least one active category and brand first.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/categories" className="app-btn-secondary text-xs">
                Categories
              </Link>
              <Link to="/brands" className="app-btn-secondary text-xs">
                Brands
              </Link>
            </div>
          </div>
        ) : null}

        <form onSubmit={onSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="app-label">Name</span>
              <input className="app-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {errors.name ? <div className="mt-1 text-xs text-danger">{errors.name}</div> : null}
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">SKU / internal code</span>
              <input className="app-input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
              {errors.sku ? <div className="mt-1 text-xs text-danger">{errors.sku}</div> : null}
            </label>
            <label className="block">
              <span className="app-label">Category</span>
              <select className="app-input" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="" disabled>
                  Select…
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.categoryId ? <div className="mt-1 text-xs text-danger">{errors.categoryId}</div> : null}
            </label>
            {form.categoryId === 'cat_phones' ? (
              <label className="block sm:col-span-2">
                <span className="app-label">Phone stock type</span>
                <select
                  className="app-input"
                  value={form.phoneCondition}
                  onChange={(e) => setForm({ ...form, phoneCondition: e.target.value })}
                >
                  <option value="new">New</option>
                  <option value="second_hand">Second hand</option>
                </select>
              </label>
            ) : null}
            <label className="block">
              <span className="app-label">Brand</span>
              <select className="app-input" value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })}>
                <option value="" disabled>
                  Select…
                </option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {errors.brandId ? <div className="mt-1 text-xs text-danger">{errors.brandId}</div> : null}
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">Supplier (purchase source)</span>
              <select className="app-input" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="app-label">Color (optional)</span>
              <input
                className="app-input"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder="e.g. Midnight Black"
              />
            </label>
            <label className="block">
              <span className="app-label">Cost price (INR)</span>
              <input
                className="app-input"
                inputMode="decimal"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
              />
              {errors.costPrice ? <div className="mt-1 text-xs text-danger">{errors.costPrice}</div> : null}
            </label>
            <label className="block">
              <span className="app-label">Selling price (INR)</span>
              <input
                className="app-input"
                inputMode="decimal"
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
              />
              {errors.sellingPrice ? <div className="mt-1 text-xs text-danger">{errors.sellingPrice}</div> : null}
            </label>
            <label className="block">
              <span className="app-label">IMEI number 1</span>
              <input
                className="app-input font-mono"
                inputMode="numeric"
                autoComplete="off"
                value={form.imei1}
                onChange={(e) => setForm({ ...form, imei1: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="app-label">IMEI number 2</span>
              <input
                className="app-input font-mono"
                inputMode="numeric"
                autoComplete="off"
                value={form.imei2}
                onChange={(e) => setForm({ ...form, imei2: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={form.stockLow} onChange={(e) => setForm({ ...form, stockLow: e.target.checked })} />
              Stock low flag
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active / visible
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-white/40 pt-6 sm:flex-row sm:justify-end">
            <Link to="/products" className="app-btn-secondary w-full text-center sm:w-auto">
              Cancel
            </Link>
            <button type="submit" className="app-btn-primary w-full sm:w-auto" disabled={busy || !canSave}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  )
}
