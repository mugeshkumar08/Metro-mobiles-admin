import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { SectionCard } from '../components/SectionCard'
import { buildExchangeInvoiceHtml, downloadExchangeInvoicePdf, openHtmlInNewWindow } from '../lib/invoiceHtml'
import { createExchange, getExchange, updateExchange } from '../lib/store'

const MAX_IMAGE_BYTES = 512 * 1024 // 512 KB
const MAX_DEVICE_IMAGES = 5

async function compressImage(file) {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const maxW = 800
      const maxH = 800
      let { width, height } = img
      if (width > maxW || height > maxH) {
        const ratio = Math.min(maxW / width, maxH / height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, width, height)
      let q = 0.85
      let data = canvas.toDataURL('image/jpeg', q)
      while (data.length > MAX_IMAGE_BYTES * 1.37 && q > 0.3) {
        q -= 0.1
        data = canvas.toDataURL('image/jpeg', q)
      }
      resolve(data)
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    img.src = url
  })
}

function emptyForm() {
  return {
    customerName: '',
    customerPhone: '',
    customerAddress: '',
    workingStatus: '',
    deviceDetails: '',
    deviceColor: '',
    imei1: '',
    imei2: '',
    amount: '',
    cashOut: '',
    onlineOut: '',
    isExchange: true,
    note: '',
  }
}

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
}

export function NewExchange() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState(emptyForm)
  const [idProofType, setIdProofType] = useState('aadhar')
  const [customerImageData, setCustomerImageData] = useState(null)
  const [idProofImageData, setIdProofImageData] = useState(null)
  // Up to 5 device images: stored as array of base64 strings
  const [deviceImages, setDeviceImages] = useState([])
  const [saving, setSaving] = useState(false)

  const customerImgRef = useRef()
  const idProofImgRef = useRef()
  const deviceImgInputRef = useRef()

  useEffect(() => {
    if (isEdit) {
      const ex = getExchange(id)
      if (!ex) { toast.error('Exchange record not found'); navigate('/exchanges'); return }
      setForm({
        customerName: ex.customerName || '',
        customerPhone: ex.customerPhone || '',
        customerAddress: ex.customerAddress || '',
        workingStatus: ex.workingStatus || '',
        deviceDetails: ex.deviceDetails || '',
        deviceColor: ex.deviceColor || '',
        imei1: ex.imei1 || '',
        imei2: ex.imei2 || '',
        amount: ex.amount != null ? String(ex.amount) : '',
        cashOut: ex.cashOut != null ? String(ex.cashOut) : '',
        onlineOut: ex.onlineOut != null ? String(ex.onlineOut) : '',
        isExchange: ex.isExchange !== false,
        note: ex.note || '',
      })
      setIdProofType(ex.idProofType || 'aadhar')
      setCustomerImageData(ex.customerImageData || null)
      setIdProofImageData(ex.idProofImageData || null)
      // Support legacy single deviceImageData + new deviceImages array
      if (Array.isArray(ex.deviceImages) && ex.deviceImages.length > 0) {
        setDeviceImages(ex.deviceImages)
      } else if (ex.deviceImageData) {
        setDeviceImages([ex.deviceImageData])
      } else {
        setDeviceImages([])
      }
    }
  }, [id, isEdit, navigate])

  function setField(k, v) { setForm((p) => ({ ...p, [k]: v })) }

  async function handleSingleImageChange(e, setter) {
    const file = e.target.files?.[0]
    if (!file) return
    const data = await compressImage(file)
    setter(data)
  }

  async function handleDeviceImageAdd(e) {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    const remaining = MAX_DEVICE_IMAGES - deviceImages.length
    if (remaining <= 0) {
      toast.error(`Maximum ${MAX_DEVICE_IMAGES} device images allowed`)
      return
    }
    const toProcess = files.slice(0, remaining)
    const compressed = await Promise.all(toProcess.map(compressImage))
    const valid = compressed.filter(Boolean)
    setDeviceImages((prev) => [...prev, ...valid].slice(0, MAX_DEVICE_IMAGES))
    // Reset file input so same file can be re-added
    if (deviceImgInputRef.current) deviceImgInputRef.current.value = ''
  }

  function removeDeviceImage(idx) {
    setDeviceImages((prev) => prev.filter((_, i) => i !== idx))
  }

  function formatWhen(iso) {
    if (!iso) return '—'
    const d = new Date(iso)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  }

  const totalAmount = parseAmt(form.amount)
  const paidCash = parseAmt(form.cashOut)
  const paidOnline = parseAmt(form.onlineOut)
  const totalPaid = paidCash + paidOnline
  const balance = Math.max(0, totalAmount - totalPaid)

  async function handleSubmit(e) {
    e.preventDefault()
    const name = form.customerName.trim()
    const device = form.deviceDetails.trim()
    const amt = totalAmount
    if (!name) { toast.error('Customer name is required'); return }
    if (!device) { toast.error('Device details are required'); return }
    if (!amt || amt <= 0) { toast.error('Enter a valid amount'); return }
    if (!form.isExchange && totalPaid > amt) {
      toast.error('Cash + Online cannot exceed the purchase amount')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        customerName: name,
        customerPhone: form.customerPhone.trim(),
        customerAddress: form.customerAddress.trim(),
        workingStatus: form.workingStatus.trim(),
        deviceDetails: device,
        deviceColor: form.deviceColor.trim(),
        imei1: form.imei1.trim(),
        imei2: form.imei2.trim(),
        amount: amt,
        cashOut: form.isExchange ? 0 : paidCash,
        onlineOut: form.isExchange ? 0 : paidOnline,
        note: form.note.trim(),
        idProofType,
        customerImageData,
        idProofImageData,
        deviceImages,
      }
      if (isEdit) {
        updateExchange({ ...payload, id })
        toast.success('Exchange record updated')
      } else {
        createExchange(payload)
        toast.success('Exchange record saved')
      }
      navigate('/exchanges')
    } catch (err) {
      toast.error(err.message || 'Failed to save exchange')
    } finally {
      setSaving(false)
    }
  }

  function handleViewInvoice() {
    const ex = { ...form, id, idProofType, customerImageData, idProofImageData, deviceImages }
    const html = buildExchangeInvoiceHtml(ex, { formatWhen })
    openHtmlInNewWindow(html)
  }

  function handleDownloadInvoice() {
    const ex = { ...form, id, idProofType, customerImageData, idProofImageData, deviceImages }
    downloadExchangeInvoicePdf(ex, { formatWhen })
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-6 pb-12 pt-2">
      {/* ── Exchange type ─────────────────────────────────────────────────── */}
      <SectionCard
        title="Exchange type"
        description="Select whether this is a direct exchange or you are buying the old device."
      >
        <div className="flex gap-6">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="exchangeType"
              checked={form.isExchange === true}
              onChange={() => setField('isExchange', true)}
              className="accent-brand"
            />
            <span className="text-sm font-semibold text-ink">Exchange</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="exchangeType"
              checked={form.isExchange === false}
              onChange={() => setField('isExchange', false)}
              className="accent-brand"
            />
            <span className="text-sm font-semibold text-ink">Buy old device</span>
          </label>
        </div>
      </SectionCard>

      {/* ── Customer details ─────────────────────────────────────────────── */}
      <SectionCard
        title="Customer details"
        description="Enter the customer's personal information for records."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="app-label">Customer name *</span>
            <input
              className="app-input"
              value={form.customerName}
              onChange={(e) => setField('customerName', e.target.value)}
              placeholder="Full name"
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="app-label">Phone</span>
            <input
              className="app-input"
              value={form.customerPhone}
              onChange={(e) => setField('customerPhone', e.target.value)}
              placeholder="10-digit mobile"
              inputMode="tel"
            />
          </label>
          <label className="block sm:col-span-2 space-y-1.5">
            <span className="app-label">Address</span>
            <textarea
              className="app-input"
              rows={2}
              value={form.customerAddress}
              onChange={(e) => setField('customerAddress', e.target.value)}
              placeholder="Door No, Street, City"
            />
          </label>
          <label className="block sm:col-span-2 space-y-1.5">
            <span className="app-label">Working status &amp; place</span>
            <input
              className="app-input"
              value={form.workingStatus}
              onChange={(e) => setField('workingStatus', e.target.value)}
              placeholder="e.g. Private Employee, TCS Chennai"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="app-label">Customer photo</span>
            <input
              type="file"
              accept="image/*"
              ref={customerImgRef}
              className="block text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand hover:file:bg-brand/20"
              onChange={(e) => handleSingleImageChange(e, setCustomerImageData)}
            />
            {customerImageData && (
              <div className="relative mt-2 inline-block">
                <img src={customerImageData} alt="Customer" className="h-20 w-20 rounded-xl object-cover ring-2 ring-brand/20" />
                <button type="button" onClick={() => setCustomerImageData(null)}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow">✕</button>
              </div>
            )}
          </label>
        </div>
      </SectionCard>

      {/* ── ID proof ─────────────────────────────────────────────────────── */}
      <SectionCard
        title="ID proof"
        description="Select the type of ID proof and upload the image. It will be automatically compressed."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="app-label">ID proof type</span>
            <select className="app-input" value={idProofType} onChange={(e) => setIdProofType(e.target.value)}>
              <option value="aadhar">Aadhar Card</option>
              <option value="driving_licence">Driving Licence</option>
              <option value="voter_id">Voter ID</option>
              <option value="passport">Passport</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="app-label">ID proof image</span>
            <input
              type="file"
              accept="image/*"
              ref={idProofImgRef}
              className="block text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand hover:file:bg-brand/20"
              onChange={(e) => handleSingleImageChange(e, setIdProofImageData)}
            />
            {idProofImageData && (
              <div className="relative mt-2 inline-block">
                <img src={idProofImageData} alt="ID proof" className="h-20 rounded-xl object-cover ring-2 ring-brand/20" />
                <button type="button" onClick={() => setIdProofImageData(null)}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow">✕</button>
              </div>
            )}
          </label>
        </div>
      </SectionCard>

      {/* ── Device & value ───────────────────────────────────────────────── */}
      <SectionCard
        title="Device &amp; value"
        description="Describe the old device being exchanged or purchased."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2 space-y-1.5">
            <span className="app-label">Device details *</span>
            <input
              className="app-input"
              value={form.deviceDetails}
              onChange={(e) => setField('deviceDetails', e.target.value)}
              placeholder="e.g. Samsung A34 128GB"
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="app-label">Device color</span>
            <input
              className="app-input"
              value={form.deviceColor}
              onChange={(e) => setField('deviceColor', e.target.value)}
              placeholder="e.g. Awesome Navy"
            />
          </label>
          <div /> {/* spacer */}
          <label className="block space-y-1.5">
            <span className="app-label">IMEI 1</span>
            <input
              className="app-input"
              value={form.imei1}
              onChange={(e) => setField('imei1', e.target.value)}
              placeholder="15-digit IMEI"
              inputMode="numeric"
              maxLength={15}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="app-label">IMEI 2</span>
            <input
              className="app-input"
              value={form.imei2}
              onChange={(e) => setField('imei2', e.target.value)}
              placeholder="15-digit IMEI (dual-SIM)"
              inputMode="numeric"
              maxLength={15}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="app-label">
              {form.isExchange ? 'Exchange value (₹) *' : 'Purchase amount (₹) *'}
            </span>
            <input
              className="app-input"
              type="number"
              min="1"
              step="1"
              value={form.amount}
              onChange={(e) => setField('amount', e.target.value)}
              placeholder="Enter amount"
              required
            />
          </label>

          {/* ── Buy old device: Cash & Online payout ── */}
          {form.isExchange === false && (
            <>
              <div className="block space-y-1.5">
                <span className="app-label">Cash paid to customer (₹)</span>
                <input
                  className="app-input"
                  type="number"
                  min="0"
                  step="1"
                  value={form.cashOut}
                  onChange={(e) => setField('cashOut', e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="block space-y-1.5">
                <span className="app-label">Online paid to customer (₹)</span>
                <input
                  className="app-input"
                  type="number"
                  min="0"
                  step="1"
                  value={form.onlineOut}
                  onChange={(e) => setField('onlineOut', e.target.value)}
                  placeholder="0"
                />
              </div>

              {/* Payment summary bar */}
              {totalAmount > 0 && (
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
                  <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
                    <span>
                      <span className="text-muted">Purchase amount: </span>
                      <span className="font-bold tabular-nums text-ink">₹{totalAmount.toLocaleString('en-IN')}</span>
                    </span>
                    <span>
                      <span className="text-muted">Cash out: </span>
                      <span className="font-bold tabular-nums text-emerald-700">₹{paidCash.toLocaleString('en-IN')}</span>
                    </span>
                    <span>
                      <span className="text-muted">Online out: </span>
                      <span className="font-bold tabular-nums text-blue-700">₹{paidOnline.toLocaleString('en-IN')}</span>
                    </span>
                    <span>
                      <span className="text-muted">Remaining to pay: </span>
                      <span className={`font-bold tabular-nums ${balance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        ₹{balance.toLocaleString('en-IN')}
                      </span>
                    </span>
                  </div>
                  {totalPaid > totalAmount && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-600">
                      ⚠ Cash + Online exceeds the purchase amount
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-muted">
                    Cash and online amounts will be deducted from your shop balance immediately.
                  </p>
                </div>
              )}
            </>
          )}

          {/* ── Device images (up to 5) ── */}
          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between">
              <span className="app-label">
                Device photos
                <span className="ml-1.5 font-normal text-muted">({deviceImages.length}/{MAX_DEVICE_IMAGES})</span>
              </span>
              {deviceImages.length < MAX_DEVICE_IMAGES && (
                <button
                  type="button"
                  onClick={() => deviceImgInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-brand/25 bg-brand/8 px-3 py-1 text-xs font-semibold text-brand transition hover:bg-brand/15"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  Add photo
                </button>
              )}
            </div>
            <input
              ref={deviceImgInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleDeviceImageAdd}
            />
            {deviceImages.length === 0 ? (
              <button
                type="button"
                onClick={() => deviceImgInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 py-8 text-sm text-muted transition hover:border-brand/30 hover:bg-brand/5 hover:text-brand"
              >
                <svg className="h-8 w-8 opacity-40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M13.5 12h.008v.008H13.5V12zm0 0a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 6.75H4.5A2.25 2.25 0 002.25 9v9a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25z" />
                </svg>
                <span>Click to add up to {MAX_DEVICE_IMAGES} device photos</span>
              </button>
            ) : (
              <div className="flex flex-wrap gap-3">
                {deviceImages.map((img, idx) => (
                  <div key={idx} className="group relative">
                    <img
                      src={img}
                      alt={`Device photo ${idx + 1}`}
                      className="h-24 w-24 rounded-xl object-cover ring-2 ring-slate-200 transition group-hover:ring-rose-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeDeviceImage(idx)}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow opacity-0 transition group-hover:opacity-100"
                    >
                      ✕
                    </button>
                    <span className="absolute bottom-1 left-1 rounded-md bg-black/50 px-1 py-0.5 text-[9px] font-bold text-white">
                      {idx + 1}
                    </span>
                  </div>
                ))}
                {deviceImages.length < MAX_DEVICE_IMAGES && (
                  <button
                    type="button"
                    onClick={() => deviceImgInputRef.current?.click()}
                    className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-muted transition hover:border-brand/40 hover:bg-brand/5 hover:text-brand"
                  >
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    <span className="text-[10px] font-semibold">Add</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <label className="block sm:col-span-2 space-y-1.5">
            <span className="app-label">Notes (optional)</span>
            <textarea
              className="app-input"
              rows={2}
              value={form.note}
              onChange={(e) => setField('note', e.target.value)}
              placeholder="Any additional remarks"
            />
          </label>
        </div>
      </SectionCard>

      {/* ── Action buttons ───────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand/30 transition hover:bg-brand/90 disabled:opacity-60"
        >
          {saving ? 'Saving…' : isEdit ? 'Update record' : 'Save exchange'}
        </button>
        {isEdit && (
          <>
            <button
              type="button"
              onClick={handleViewInvoice}
              className="rounded-xl border border-brand/30 bg-white px-5 py-2.5 text-sm font-semibold text-brand shadow-sm transition hover:bg-brand/5"
            >
              View invoice
            </button>
            <button
              type="button"
              onClick={handleDownloadInvoice}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-ink shadow-sm transition hover:bg-slate-50"
            >
              Download PDF
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => navigate('/exchanges')}
          className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-muted shadow-sm transition hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
