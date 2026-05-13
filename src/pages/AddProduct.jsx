import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { useStore } from '../hooks/useStore'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { formatInr } from '../lib/format'
import { createProduct, createStockEntry, listBrands, listCategories, listSuppliers, getSupplier, updateSupplier } from '../lib/store'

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
    initialStock: '',
  }
}

function buildDefaultForm() {
  const categories = listCategories().filter((c) => c.active)
  const brands = listBrands().filter((b) => b.active)
  return {
    ...emptyForm(),
    categoryId: categories[0]?.id || '',
    brandId: brands[0]?.id || '',
  }
}

export function AddProduct() {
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
    return listSuppliers()
  }, [snap])

  const [forms, setForms] = useState([buildDefaultForm()])
  const [errors, setErrors] = useState([{}])
  const [busy, setBusy] = useState(false)

  const dirty = useMemo(() => {
    if (forms.length > 1) return true
    const f = forms[0]
    const d = buildDefaultForm()
    return JSON.stringify(f) !== JSON.stringify(d)
  }, [forms, categories, brands])

  const totalAmount = useMemo(() => {
    let total = 0
    for (const f of forms) {
      const cost = Number(f.costPrice) || 0
      const qty = parseInt(f.initialStock, 10) || 0
      total += cost * qty
    }
    return total
  }, [forms])

  useDirtyBlocker(dirty)

  function addRow() {
    setForms([...forms, buildDefaultForm()])
    setErrors([...errors, {}])
  }

  function removeRow(index) {
    if (forms.length === 1) return
    const nextF = [...forms]
    nextF.splice(index, 1)
    const nextE = [...errors]
    nextE.splice(index, 1)
    setForms(nextF)
    setErrors(nextE)
  }

  function updateForm(index, updates) {
    const nextF = [...forms]
    nextF[index] = { ...nextF[index], ...updates }
    setForms(nextF)
  }

  function validate() {
    let ok = true
    const nextErrors = forms.map((form) => {
      const next = {}
      if (!form.name.trim()) next.name = 'Name is required'
      if (!form.sku.trim()) next.sku = 'SKU is required'
      if (!form.categoryId) next.categoryId = 'Pick a category'
      if (!form.brandId) next.brandId = 'Pick a brand'
      const cost = Number(form.costPrice)
      const sell = Number(form.sellingPrice)
      if (!Number.isFinite(cost) || cost < 0) next.costPrice = 'Invalid cost'
      if (!Number.isFinite(sell) || sell < 0) next.sellingPrice = 'Invalid price'
      if (Object.keys(next).length > 0) ok = false
      return next
    })
    setErrors(nextErrors)
    return ok
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    try {
      for (const form of forms) {
        const product = createProduct({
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
        const qty = parseInt(form.initialStock, 10) || 0
        const cost = Number(form.costPrice) || 0

        if (qty > 0) {
          createStockEntry({
            productId: product.id,
            supplierId: form.supplierId || '',
            quantity: qty,
          })

          if (form.supplierId) {
            const supplier = getSupplier(form.supplierId)
            if (supplier) {
              const currentPending = Number(supplier.pendingAmount) || 0
              updateSupplier(supplier.id, { pendingAmount: currentPending + (qty * cost) })
            }
          }
        }
      }
      toast.success(forms.length === 1 ? 'Product created' : 'Products created')
      flushSync(() => {
        setForms([buildDefaultForm()])
        setErrors([{}])
      })
      navigate('/products')
    } catch (err) {
      toast.error(err.message || 'Could not save products')
    } finally {
      setBusy(false)
    }
  }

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

      <div className="flex flex-col gap-6">
        {!canSave ? (
          <div className="rounded-xl border border-warning/25 bg-warning/5 p-4 text-sm text-ink">
            <p className="font-semibold text-warning">Add at least one active category and brand first.</p>
          </div>
        ) : null}

        <form onSubmit={onSubmit} className="space-y-6">
          {forms.map((form, index) => {
            const errs = errors[index] || {}
            return (
              <SectionCard
                key={index}
                title={`Product ${index + 1}`}
                actions={
                  forms.length > 1 ? (
                    <button type="button" onClick={() => removeRow(index)} className="app-btn-secondary text-xs text-danger">
                      Remove
                    </button>
                  ) : null
                }
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block">
                    <span className="app-label">Name</span>
                    <input className="app-input" value={form.name} onChange={(e) => updateForm(index, { name: e.target.value })} />
                    {errs.name ? <div className="mt-1 text-xs text-danger">{errs.name}</div> : null}
                  </label>
                  <label className="block">
                    <span className="app-label">SKU / Code</span>
                    <input className="app-input" value={form.sku} onChange={(e) => updateForm(index, { sku: e.target.value })} />
                    {errs.sku ? <div className="mt-1 text-xs text-danger">{errs.sku}</div> : null}
                  </label>
                  <label className="block">
                    <span className="app-label">Category</span>
                    <select className="app-input" value={form.categoryId} onChange={(e) => updateForm(index, { categoryId: e.target.value })}>
                      <option value="" disabled>
                        Select…
                      </option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    {errs.categoryId ? <div className="mt-1 text-xs text-danger">{errs.categoryId}</div> : null}
                  </label>

                  <label className="block">
                    <span className="app-label">Brand</span>
                    <select className="app-input" value={form.brandId} onChange={(e) => updateForm(index, { brandId: e.target.value })}>
                      <option value="" disabled>
                        Select…
                      </option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    {errs.brandId ? <div className="mt-1 text-xs text-danger">{errs.brandId}</div> : null}
                  </label>

                  {form.categoryId === 'cat_phones' ? (
                    <label className="block">
                      <span className="app-label">Phone condition</span>
                      <select
                        className="app-input"
                        value={form.phoneCondition}
                        onChange={(e) => updateForm(index, { phoneCondition: e.target.value })}
                      >
                        <option value="new">New</option>
                        <option value="second_hand">Second hand</option>
                      </select>
                    </label>
                  ) : null}

                  <label className="block">
                    <span className="app-label">Supplier (optional)</span>
                    <select className="app-input" value={form.supplierId} onChange={(e) => updateForm(index, { supplierId: e.target.value })}>
                      <option value="">None</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="app-label">Initial Stock Qty</span>
                    <input
                      className="app-input"
                      type="number"
                      min="0"
                      value={form.initialStock}
                      onChange={(e) => updateForm(index, { initialStock: e.target.value })}
                      placeholder="0"
                    />
                  </label>

                  <label className="block">
                    <span className="app-label">Cost price (INR)</span>
                    <input
                      className="app-input"
                      inputMode="decimal"
                      value={form.costPrice}
                      onChange={(e) => updateForm(index, { costPrice: e.target.value })}
                    />
                    {errs.costPrice ? <div className="mt-1 text-xs text-danger">{errs.costPrice}</div> : null}
                  </label>

                  <label className="block">
                    <span className="app-label">Selling price (INR)</span>
                    <input
                      className="app-input"
                      inputMode="decimal"
                      value={form.sellingPrice}
                      onChange={(e) => updateForm(index, { sellingPrice: e.target.value })}
                    />
                    {errs.sellingPrice ? <div className="mt-1 text-xs text-danger">{errs.sellingPrice}</div> : null}
                  </label>

                  {form.categoryId === 'cat_phones' ? (
                    <>
                      <label className="block">
                        <span className="app-label">IMEI 1</span>
                        <input
                          className="app-input font-mono"
                          value={form.imei1}
                          onChange={(e) => updateForm(index, { imei1: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="app-label">IMEI 2</span>
                        <input
                          className="app-input font-mono"
                          value={form.imei2}
                          onChange={(e) => updateForm(index, { imei2: e.target.value })}
                        />
                      </label>
                    </>
                  ) : null}

                  <label className="block lg:col-span-3">
                    <span className="app-label">Color (optional)</span>
                    <input
                      className="app-input"
                      value={form.color}
                      onChange={(e) => updateForm(index, { color: e.target.value })}
                      placeholder="e.g. Midnight Black"
                    />
                  </label>
                </div>
              </SectionCard>
            )
          })}

          {canSave && (
            <div>
              <button type="button" onClick={addRow} className="app-btn-secondary text-sm">
                + Add another product
              </button>
            </div>
          )}

          {totalAmount > 0 ? (
            <div className="flex justify-end pt-2">
              <div className="rounded-xl border border-white/50 bg-white/40 px-6 py-4 text-right shadow-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted">Total Invoice Amount</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-ink">{formatInr(totalAmount)}</div>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 border-t border-white/40 pt-6 sm:flex-row sm:justify-end">
            <Link to="/products" className="app-btn-secondary w-full text-center sm:w-auto">
              Cancel
            </Link>
            <button type="submit" className="app-btn-primary w-full sm:w-auto" disabled={busy || !canSave}>
              {busy ? 'Saving…' : `Save ${forms.length > 1 ? forms.length + ' products' : 'product'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
