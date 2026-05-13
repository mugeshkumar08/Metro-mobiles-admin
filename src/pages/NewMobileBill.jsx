import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { Modal } from '../components/ui/Modal'
import { useStore } from '../hooks/useStore'
import { deleteBillDraft, getBillDraft, saveBillDraft } from '../lib/billDrafts'
import { formatInr } from '../lib/format'
import {
  createBrand,
  createCategory,
  createMobileBillingTransaction,
  createSupplier,
  listBrands,
  listCategories,
  listProducts,
  listSuppliers,
} from '../lib/store'

const ADD_CAT = '__add_new_category__'
const ADD_BRAND = '__add_new_brand__'
const ADD_SUP = '__add_new_supplier__'

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, '').trim())
  return Number.isFinite(n) ? Math.round(n) : 0
}

function guessCategoryIdFromManual(label) {
  const v = String(label || '').toLowerCase()
  if (!v) return ''
  if (v.includes('access')) return 'cat_accessories'
  if (v.includes('phone') || v.includes('mobile')) return 'cat_phones'
  return ''
}

export function NewMobileBill() {
  const snap = useStore()
  const navigate = useNavigate()
  const { draftId } = useParams()
  const draftRow = useMemo(() => (draftId ? getBillDraft('sales', draftId) : null), [draftId])
  const draft = draftRow?.data || null
  const categories = useMemo(() => {
    void snap
    return listCategories({ status: 'active' })
  }, [snap])
  const brands = useMemo(() => {
    void snap
    return listBrands({ status: 'active' })
  }, [snap])
  const suppliers = useMemo(() => {
    void snap
    return listSuppliers({ status: 'active' })
  }, [snap])
  const localSuppliers = useMemo(
    () => suppliers.filter((s) => (s.supplierType === 'local' ? 'local' : 'wholesale') === 'local'),
    [suppliers],
  )

  const [customerName, setCustomerName] = useState(draft?.customerName ?? '')
  const [customerPhone, setCustomerPhone] = useState(draft?.customerPhone ?? '')
  const [customerAddress, setCustomerAddress] = useState(draft?.customerAddress ?? '')
  const [discount, setDiscount] = useState(draft?.discount ?? '0')
  const [initial, setInitial] = useState(draft?.initial ?? '0')
  const [exchange, setExchange] = useState(draft?.exchange ?? '0')
  const [exchangeMode, setExchangeMode] = useState(Boolean(draft?.exchangeMode))
  const [exchangeDevice, setExchangeDevice] = useState(draft?.exchangeDevice ?? '')
  const [exchangeImei, setExchangeImei] = useState(draft?.exchangeImei ?? '')
  const [exchangeCondition, setExchangeCondition] = useState(draft?.exchangeCondition ?? 'Good')
  const [exchangeNotes, setExchangeNotes] = useState(draft?.exchangeNotes ?? '')
  const [cash, setCash] = useState(draft?.cash ?? '0')
  const [online, setOnline] = useState(draft?.online ?? '0')
  const [emi, setEmi] = useState(draft?.emi ?? '0')
  const [busy, setBusy] = useState(false)

  const [lineCatId, setLineCatId] = useState(draft?.lineCatId ?? categories[0]?.id ?? '')
  const [lineBrandId, setLineBrandId] = useState(draft?.lineBrandId ?? brands[0]?.id ?? '')
  const [lineProductId, setLineProductId] = useState(draft?.lineProductId ?? '')
  const [lineSupplierId, setLineSupplierId] = useState(draft?.lineSupplierId ?? '')
  const [lineName, setLineName] = useState(draft?.lineName ?? '')
  const [lineQty, setLineQty] = useState(draft?.lineQty ?? '1')
  const [linePrice, setLinePrice] = useState(draft?.linePrice ?? '')
  const [linePhoneCondition, setLinePhoneCondition] = useState(draft?.linePhoneCondition === 'second_hand' ? 'second_hand' : 'new')
  const [lineSourceTab, setLineSourceTab] = useState(draft?.lineSourceTab === 'near_shop' ? 'near_shop' : 'myself')
  const [manualCategory, setManualCategory] = useState(draft?.manualCategory ?? '')
  const [manualBrand, setManualBrand] = useState(draft?.manualBrand ?? '')
  const [manualProduct, setManualProduct] = useState(draft?.manualProduct ?? '')
  const [lineColor, setLineColor] = useState(draft?.lineColor ?? '')
  const [lineImei1, setLineImei1] = useState(draft?.lineImei1 ?? '')
  const [lineImei2, setLineImei2] = useState(draft?.lineImei2 ?? '')
  const [lines, setLines] = useState(Array.isArray(draft?.lines) ? draft.lines : [])

  const [quickAdd, setQuickAdd] = useState(null)
  const [quickAddName, setQuickAddName] = useState('')
  const [selectKeyCat, setSelectKeyCat] = useState(0)
  const [selectKeyBrand, setSelectKeyBrand] = useState(0)
  const [selectKeySup, setSelectKeySup] = useState(0)

  const brandsForCategory = useMemo(() => {
    void snap
    let list = brands
    if (lineCatId) {
      const inCat = listProducts({ status: 'active', categoryId: lineCatId })
      const ids = new Set(inCat.map((p) => p.brandId).filter(Boolean))
      if (ids.size > 0) list = brands.filter((b) => ids.has(b.id))
    }
    if (lineBrandId) {
      const picked = brands.find((b) => b.id === lineBrandId)
      if (picked && !list.some((b) => b.id === lineBrandId)) {
        list = [...list, picked].sort((a, b) => a.name.localeCompare(b.name))
      }
    }
    return list
  }, [snap, lineCatId, brands, lineBrandId])

  useEffect(() => {
    if (lineSourceTab !== 'myself') return
    if (!lineBrandId || !brandsForCategory.some((b) => b.id === lineBrandId)) {
      setLineBrandId(brandsForCategory[0]?.id ?? '')
    }
  }, [lineSourceTab, lineCatId, brandsForCategory, lineBrandId])

  const filteredProducts = useMemo(() => {
    void snap
    return listProducts({ status: 'active', categoryId: lineCatId || undefined, brandId: lineBrandId || undefined })
  }, [snap, lineCatId, lineBrandId])

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0), [lines])
  const gstAmount = Math.round(subtotal * 0.18)
  const totalBeforeDiscount = subtotal + gstAmount
  const discountApplied = Math.max(0, Math.min(parseAmt(discount), totalBeforeDiscount))
  const afterDiscount = totalBeforeDiscount - discountApplied
  const exchangeApplied = exchangeMode ? Math.max(0, Math.min(parseAmt(exchange), afterDiscount)) : 0
  const grandTotal = Math.max(0, afterDiscount - exchangeApplied)
  const cashAmt = parseAmt(cash)
  const onlineAmt = parseAmt(online)
  const emiAmt = parseAmt(emi)
  const initialAmt = parseAmt(initial)

  function onPickProduct(id) {
    setLineProductId(id)
    if (!id) {
      setLineColor('')
      setLineImei1('')
      setLineImei2('')
      return
    }
    const p = filteredProducts.find((x) => x.id === id)
    if (!p) return
    setLineName(p.name)
    setLinePrice(String(Math.round(Number(p.sellingPrice) || 0)))
    setLineSupplierId(p.supplierId || '')
    setLinePhoneCondition(p.phoneCondition === 'second_hand' ? 'second_hand' : 'new')
    setLineColor(p.color || '')
    setLineImei1(p.imei1 || '')
    setLineImei2(p.imei2 || '')
  }

  function closeQuickAdd() {
    setQuickAdd(null)
    setQuickAddName('')
  }

  function submitQuickAdd() {
    const name = quickAddName.trim()
    if (!name) {
      toast.error('Enter a name')
      return
    }
    try {
      if (quickAdd === 'category') {
        const row = createCategory({ name, active: true })
        setLineCatId(row.id)
        setLineProductId('')
        setSelectKeyCat((k) => k + 1)
        toast.success(`Category “${row.name}” added`)
      } else if (quickAdd === 'brand') {
        const row = createBrand({ name, active: true })
        setLineBrandId(row.id)
        setSelectKeyBrand((k) => k + 1)
        toast.success(`Brand “${row.name}” added`)
      } else if (quickAdd === 'supplier') {
        const row = createSupplier({
          name,
          active: true,
          supplierType: lineSourceTab === 'near_shop' ? 'local' : 'wholesale',
        })
        setLineSupplierId(row.id)
        setSelectKeySup((k) => k + 1)
        toast.success(`Supplier “${row.name}” added`)
      }
      closeQuickAdd()
    } catch (e) {
      toast.error(e?.message || 'Could not add')
    }
  }

  function addLine() {
    const sourceIsNearShop = lineSourceTab === 'near_shop'
    const nearCategoryId = guessCategoryIdFromManual(manualCategory)
    const productName = sourceIsNearShop ? manualProduct.trim() || lineName.trim() || '—' : lineName.trim() || '—'
    const quantity = Math.max(1, parseAmt(lineQty || 1))
    const unitPrice = Math.max(0, parseAmt(linePrice || 0))
    const picked = lineProductId ? filteredProducts.find((x) => x.id === lineProductId) : null
    const categoryId = sourceIsNearShop ? nearCategoryId : lineCatId || ''
    let phoneCondition = 'new'
    if (categoryId === 'cat_phones') {
      if (picked) phoneCondition = picked.phoneCondition === 'second_hand' ? 'second_hand' : 'new'
      else phoneCondition = linePhoneCondition === 'second_hand' ? 'second_hand' : 'new'
    }
    setLines((x) => [
      ...x,
      {
        productId: picked ? picked.id : null,
        productName,
        quantity,
        unitPrice,
        supplierId: lineSupplierId || '',
        categoryId,
        phoneCondition,
        color: String(lineColor || '').trim(),
        imei1: String(lineImei1 || '').trim(),
        imei2: String(lineImei2 || '').trim(),
      },
    ])
    setLineProductId('')
    setLineName('')
    setLineQty('1')
    setLinePrice('')
    setLineColor('')
    setLineImei1('')
    setLineImei2('')
    setManualCategory('')
    setManualBrand('')
    setManualProduct('')
  }

  function saveDraft() {
    const payload = {
      customerName,
      customerPhone,
      customerAddress,
      discount,
      initial,
      exchange,
      exchangeMode,
      exchangeDevice,
      exchangeImei,
      exchangeCondition,
      exchangeNotes,
      cash,
      online,
      emi,
      lineCatId,
      lineBrandId,
      lineProductId,
      lineSupplierId,
      lineName,
      lineQty,
      linePrice,
      linePhoneCondition,
      lineSourceTab,
      manualCategory,
      manualBrand,
      manualProduct,
      lineColor,
      lineImei1,
      lineImei2,
      lines,
    }
    try {
      const row = saveBillDraft({
        type: 'sales',
        draftId,
        title: customerName?.trim() || lineName?.trim() || 'Sales draft',
        data: payload,
      })
      toast.success('Sales bill draft saved')
      navigate(`/service-income/new-mobile/draft/${row.id}`)
    } catch {
      toast.error('Could not save draft')
    }
  }

  async function onSave() {
    setBusy(true)
    try {
      const resolvedInitial = initialAmt > 0 ? initialAmt : cashAmt + onlineAmt
      const resolvedEmi = emiAmt
      const imeiDigits = exchangeImei.replace(/\D/g, '')
      const exchangeDetailsJson = exchangeMode
        ? JSON.stringify({
            deviceDescription: exchangeDevice.trim() || '—',
            imei: imeiDigits.length === 15 ? exchangeImei.trim() : null,
            condition: exchangeCondition,
            notes: exchangeNotes.trim() || null,
          })
        : ''
      createMobileBillingTransaction({
        lines: lines.map((l) => ({
          productId: l.productId,
          productName: l.productName,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          categoryId: l.categoryId,
          phoneCondition: l.phoneCondition,
          color: l.color,
          imei1: l.imei1,
          imei2: l.imei2,
        })),
        discountAmount: parseAmt(discount),
        gstRate: 18,
        exchangeCredit: exchangeMode ? parseAmt(exchange) : 0,
        exchangeDetailsJson,
        paidCash: cashAmt,
        paidOnline: onlineAmt,
        paidEmi: resolvedEmi,
        paidInitial: resolvedInitial,
        customerName,
        customerPhone,
        customerAddress,
        billCategory: 'Mobile & accessories',
      })
      if (draftId) deleteBillDraft('sales', draftId)
      toast.success('Mobile bill saved')
      navigate('/service-income')
    } catch (e) {
      toast.error(e?.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <>
            <Link to="/service-income/drafts" className="app-btn-secondary w-full sm:w-auto">
              View drafts
            </Link>
            <Link to="/service-income" className="app-btn-secondary w-full sm:w-auto">
              Back to sales & service
            </Link>
          </>
        }
      />

      <SectionCard eyebrow="Billing" title="New sales bill" description="Matches Flutter mobile-bill inputs with exchange + initial/EMI model.">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Customer name (optional)</span>
              <input className="app-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Phone (optional)</span>
              <input className="app-input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className="app-label">Address (optional)</span>
            <input className="app-input" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} />
          </label>

          <div className="rounded-xl border border-white/50 bg-white/30 p-3">
            <div className="mb-3 inline-flex rounded-lg border border-white/50 bg-white/70 p-1 text-sm">
              <button
                type="button"
                className={`rounded-md px-3 py-1.5 font-semibold ${lineSourceTab === 'myself' ? 'bg-brand text-white' : 'text-ink'}`}
                onClick={() => setLineSourceTab('myself')}
              >
                Myself
              </button>
              <button
                type="button"
                className={`rounded-md px-3 py-1.5 font-semibold ${lineSourceTab === 'near_shop' ? 'bg-brand text-white' : 'text-ink'}`}
                onClick={() => setLineSourceTab('near_shop')}
              >
                Near shop
              </button>
            </div>

            {lineSourceTab === 'myself' ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block">
                    <span className="app-label">Category</span>
                    <select
                      key={`sk-cat-${selectKeyCat}`}
                      className="app-input"
                      value={lineCatId}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v === ADD_CAT) {
                          setQuickAdd('category')
                          setQuickAddName('')
                          setSelectKeyCat((k) => k + 1)
                          return
                        }
                        setLineCatId(v)
                        setLineProductId('')
                      }}
                    >
                      {categories.length === 0 ? (
                        <option value="" disabled>
                          No categories yet — use Add below
                        </option>
                      ) : (
                        categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))
                      )}
                      <option value={ADD_CAT}>+ Add new category…</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="app-label">Brand</span>
                    <select
                      key={`sk-br-${selectKeyBrand}`}
                      className="app-input"
                      value={lineBrandId}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v === ADD_BRAND) {
                          setQuickAdd('brand')
                          setQuickAddName('')
                          setSelectKeyBrand((k) => k + 1)
                          return
                        }
                        setLineBrandId(v)
                      }}
                    >
                      {brandsForCategory.length === 0 ? (
                        <option value="" disabled>
                          No brands match yet — use Add below
                        </option>
                      ) : (
                        brandsForCategory.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))
                      )}
                      <option value={ADD_BRAND}>+ Add new brand…</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2 lg:col-span-1">
                    <span className="app-label">Supplier</span>
                    <select
                      key={`sk-sup-${selectKeySup}`}
                      className="app-input"
                      value={lineSupplierId}
                      onChange={(e) => {
                        const v = e.target.value
                        if (v === ADD_SUP) {
                          setQuickAdd('supplier')
                          setQuickAddName('')
                          setSelectKeySup((k) => k + 1)
                          return
                        }
                        setLineSupplierId(v)
                      }}
                    >
                      <option value="">None</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                      <option value={ADD_SUP}>+ Add new supplier…</option>
                    </select>
                  </label>
                </div>
                <label className="block">
                  <span className="app-label">Product</span>
                  <select className="app-input" value={lineProductId} onChange={(e) => onPickProduct(e.target.value)}>
                    <option value="">Select…</option>
                    {filteredProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block">
                  <span className="app-label">Category (manual)</span>
                  <input className="app-input" value={manualCategory} onChange={(e) => setManualCategory(e.target.value)} placeholder="Type category" />
                </label>
                <label className="block">
                  <span className="app-label">Brand (manual)</span>
                  <input className="app-input" value={manualBrand} onChange={(e) => setManualBrand(e.target.value)} placeholder="Type brand" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="app-label">Product (manual)</span>
                  <input className="app-input" value={manualProduct} onChange={(e) => setManualProduct(e.target.value)} placeholder="Type product name" />
                </label>
              </div>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <label className="block lg:col-span-2">
                <span className="app-label">Line item name</span>
                <input className="app-input" value={lineName} onChange={(e) => setLineName(e.target.value)} />
              </label>
              <label className="block">
                <span className="app-label">Qty</span>
                <input className="app-input" value={lineQty} onChange={(e) => setLineQty(e.target.value)} />
              </label>
              <label className="block">
                <span className="app-label">Unit price</span>
                <input className="app-input" value={linePrice} onChange={(e) => setLinePrice(e.target.value)} />
              </label>
              {(lineSourceTab === 'myself' ? lineCatId === 'cat_phones' : guessCategoryIdFromManual(manualCategory) === 'cat_phones') ? (
                <label className="block">
                  <span className="app-label">Phone stock</span>
                  <select
                    className="app-input"
                    value={linePhoneCondition}
                    onChange={(e) => setLinePhoneCondition(e.target.value)}
                    disabled={Boolean(lineProductId)}
                  >
                    <option value="new">New</option>
                    <option value="second_hand">Second hand</option>
                  </select>
                </label>
              ) : null}
              {lineSourceTab === 'near_shop' ? (
                <label className="block">
                  <span className="app-label">Supplier</span>
                  <select
                    key={`sk-sup-ns-${selectKeySup}`}
                    className="app-input"
                    value={lineSupplierId}
                    onChange={(e) => {
                      const v = e.target.value
                      if (v === ADD_SUP) {
                        setQuickAdd('supplier')
                        setQuickAddName('')
                        setSelectKeySup((k) => k + 1)
                        return
                      }
                      setLineSupplierId(v)
                    }}
                  >
                    <option value="">None</option>
                    {localSuppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                    <option value={ADD_SUP}>+ Add new supplier…</option>
                  </select>
                </label>
              ) : null}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="app-label">Color (optional)</span>
                <input className="app-input" value={lineColor} onChange={(e) => setLineColor(e.target.value)} placeholder="e.g. Blue" />
              </label>
              <label className="block">
                <span className="app-label">IMEI number 1 (optional)</span>
                <input
                  className="app-input font-mono"
                  inputMode="numeric"
                  autoComplete="off"
                  value={lineImei1}
                  onChange={(e) => setLineImei1(e.target.value)}
                />
              </label>
              <label className="block">
                <span className="app-label">IMEI number 2 (optional)</span>
                <input
                  className="app-input font-mono"
                  inputMode="numeric"
                  autoComplete="off"
                  value={lineImei2}
                  onChange={(e) => setLineImei2(e.target.value)}
                />
              </label>
            </div>
            <div className="mt-3">
              <button type="button" className="app-btn-secondary" onClick={addLine}>
                Add line
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-white/50 bg-white/30 p-3">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">Invoice lines</div>
            {lines.length === 0 ? (
              <p className="text-sm text-muted">No lines added yet.</p>
            ) : (
              lines.map((l, i) => {
                const meta = [l.color, l.imei1 ? `IMEI ${l.imei1}` : '', l.imei2 ? `IMEI 2 ${l.imei2}` : '']
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <div key={`${l.productName}-${i}`} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{l.productName}</div>
                      {meta ? <div className="mt-0.5 font-mono text-[11px] text-muted">{meta}</div> : null}
                    </div>
                    <span className="shrink-0 tabular-nums text-muted">
                      {l.quantity} × {formatInr(l.unitPrice)} = {formatInr(l.quantity * l.unitPrice)}
                    </span>
                  </div>
                )
              })
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="app-label">Discount</span>
              <input className="app-input" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </label>
            <label className="flex items-end gap-2 rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <input type="checkbox" checked={exchangeMode} onChange={(e) => setExchangeMode(e.target.checked)} />
              <span className="text-sm font-semibold text-ink">Enable exchange</span>
            </label>
            <div className="rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <div className="text-xs text-muted">Grand total</div>
              <div className="font-bold tabular-nums text-ink">{formatInr(grandTotal)}</div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <div className="text-xs text-muted">Subtotal</div>
              <div className="font-bold tabular-nums text-ink">{formatInr(subtotal)}</div>
            </div>
            <div className="rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <div className="text-xs text-muted">GST (18%)</div>
              <div className="font-bold tabular-nums text-ink">{formatInr(gstAmount)}</div>
            </div>
            <div className="rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <div className="text-xs text-muted">Total before discount</div>
              <div className="font-bold tabular-nums text-ink">{formatInr(totalBeforeDiscount)}</div>
            </div>
          </div>
          {exchangeMode ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block lg:col-span-2">
                <span className="app-label">Old device (brand / model)</span>
                <input className="app-input" value={exchangeDevice} onChange={(e) => setExchangeDevice(e.target.value)} />
              </label>
              <label className="block">
                <span className="app-label">IMEI (optional)</span>
                <input className="app-input" value={exchangeImei} onChange={(e) => setExchangeImei(e.target.value)} />
              </label>
              <label className="block">
                <span className="app-label">Condition</span>
                <select className="app-input" value={exchangeCondition} onChange={(e) => setExchangeCondition(e.target.value)}>
                  <option value="Excellent">Excellent</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Poor">Poor</option>
                  <option value="Not working">Not working</option>
                </select>
              </label>
              <label className="block">
                <span className="app-label">Exchange credit</span>
                <input className="app-input" value={exchange} onChange={(e) => setExchange(e.target.value)} />
              </label>
              <label className="block sm:col-span-2 lg:col-span-5">
                <span className="app-label">Exchange notes</span>
                <input className="app-input" value={exchangeNotes} onChange={(e) => setExchangeNotes(e.target.value)} />
              </label>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="block">
              <span className="app-label">Initial / down payment</span>
              <input className="app-input" value={initial} onChange={(e) => setInitial(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Cash</span>
              <input className="app-input" value={cash} onChange={(e) => setCash(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Online</span>
              <input className="app-input" value={online} onChange={(e) => setOnline(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">EMI</span>
              <input className="app-input" value={emi} onChange={(e) => setEmi(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="app-btn-secondary text-xs"
              onClick={() => {
                setInitial(String(grandTotal))
                setCash(String(grandTotal))
                setOnline('0')
                setEmi('0')
              }}
            >
              Full cash
            </button>
            <button
              type="button"
              className="app-btn-secondary text-xs"
              onClick={() => {
                setInitial(String(grandTotal))
                setCash('0')
                setOnline(String(grandTotal))
                setEmi('0')
              }}
            >
              Full online
            </button>
            <button
              type="button"
              className="app-btn-secondary text-xs"
              onClick={() => {
                setInitial('0')
                setCash('0')
                setOnline('0')
                setEmi(String(grandTotal))
              }}
            >
              Full EMI
            </button>
          </div>

          <p className="text-xs text-muted">
            All fields optional. You can save with no invoice lines (a placeholder line is stored). If cash + online +
            EMI exceed the grand total, amounts are trimmed to match when saving.
          </p>

          <div className="flex justify-end gap-2">
            <button type="button" className="app-btn-secondary" onClick={saveDraft} disabled={busy}>
              Save draft
            </button>
            <button type="button" className="app-btn-primary" onClick={onSave} disabled={busy}>
              {busy ? 'Saving…' : 'Save sales bill'}
            </button>
          </div>

          <Modal
            open={quickAdd != null}
            onClose={closeQuickAdd}
            size="sm"
            title={
              quickAdd === 'category' ? 'Add category' : quickAdd === 'brand' ? 'Add brand' : quickAdd === 'supplier' ? 'Add supplier' : ''
            }
            description="Saved to your catalog and selected here. You can edit full details anytime from the sidebar."
            footer={
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className="app-btn-secondary" onClick={closeQuickAdd}>
                  Cancel
                </button>
                <button type="button" className="app-btn-primary" onClick={submitQuickAdd}>
                  Add
                </button>
              </div>
            }
          >
            <label className="block">
              <span className="app-label">Name</span>
              <input
                className="app-input"
                value={quickAddName}
                onChange={(e) => setQuickAddName(e.target.value)}
                placeholder={
                  quickAdd === 'category'
                    ? 'e.g. Smart TVs'
                    : quickAdd === 'brand'
                      ? 'e.g. Samsung'
                      : 'e.g. Accessory Hub'
                }
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    submitQuickAdd()
                  }
                }}
              />
            </label>
          </Modal>
        </div>
      </SectionCard>
    </div>
  )
}

