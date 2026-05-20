import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { deleteBillDraft, listBillDrafts } from '../lib/billDrafts'
import {
  buildServiceInvoiceHtml,
  buildTransactionInvoiceHtml,
  downloadServiceInvoicePdf,
  downloadTransactionInvoicePdf,
  openHtmlInNewWindow,
} from '../lib/invoiceHtml'

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return '—'
  }
}

function formatSaleHeaderDate(iso) {
  try {
    const d = new Date(iso)
    const datePart = d.toLocaleString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    const timePart = d.toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
    return `${datePart} · ${timePart}`
  } catch {
    return formatWhen(iso)
  }
}

function getSaleBillDisplay(t) {
  const subtotal = Math.round(Number(t.subtotal ?? t.revenue)) || 0
  const gstRate = t.gstRate != null ? Number(t.gstRate) : 18
  const gstAmount = t.gstAmount != null ? Math.round(Number(t.gstAmount)) : Math.round(subtotal * (gstRate / 100))
  const grandTotal = t.grandTotal != null ? Math.round(Number(t.grandTotal)) : subtotal + gstAmount
  return { subtotal, gstRate, gstAmount, grandTotal, legacy: false }
}

function runSaleDraftInvoice(d, type, mode) {
  const data = d.data || {}
  const lines = data.lines || []
  
  const subtotal = lines.reduce((s, l) => s + (Number(l.quantity) || 1) * (Number(l.unitPrice) || 0), 0)
  const gstRate = 18
  const gstAmount = Math.round(subtotal * (gstRate / 100))
  const totalBeforeDiscount = subtotal + gstAmount
  const discountAmount = Number(String(data.discount).replace(/,/g, '')) || 0
  const grandTotal = Math.max(0, totalBeforeDiscount - discountAmount)
  
  const t = {
    id: 'DRAFT-' + d.id.slice(0, 4).toUpperCase(),
    at: d.updatedAt || new Date().toISOString(),
    customerName: data.customerName,
    customerPhone: data.customerPhone,
    customerAddress: data.customerAddress,
    invoiceLinesJson: JSON.stringify(lines),
    subtotal,
    gstRate,
    gstAmount,
    discountAmount,
    grandTotal,
    cashIn: Number(String(data.cash).replace(/,/g, '')) || 0,
    onlineIn: Number(String(data.online).replace(/,/g, '')) || 0,
    paidInitial: Number(String(data.initial).replace(/,/g, '')) || 0,
    paidEmi: Number(String(data.emi).replace(/,/g, '')) || 0,
    billCategory: type === 'accessory' ? 'Accessories' : 'Mobile & accessories',
  }
  
  const bill = getSaleBillDisplay(t)
  
  if (mode === 'download') {
    downloadTransactionInvoicePdf(t, { product: null, bill, formatSaleHeaderDate })
  } else {
    const html = buildTransactionInvoiceHtml(t, { product: null, bill, formatSaleHeaderDate })
    openHtmlInNewWindow(html)
  }
}

function runServiceDraftInvoice(d, mode) {
  const data = d.data || {}
  const s = {
    id: 'DRAFT-' + d.id.slice(0, 4).toUpperCase(),
    at: d.updatedAt || new Date().toISOString(),
    customerName: data.customerName,
    customerPhone: data.customerPhone,
    customerAddress: data.customerAddress,
    note: data.desc || 'Service / other',
    amount: Number(String(data.jobTotal).replace(/,/g, '')) || 0,
    cashIn: Number(String(data.cash).replace(/,/g, '')) || 0,
    onlineIn: Number(String(data.online).replace(/,/g, '')) || 0,
  }
  if (mode === 'download') {
    downloadServiceInvoicePdf(s, { formatWhen })
  } else {
    const html = buildServiceInvoiceHtml(s, { formatWhen })
    openHtmlInNewWindow(html)
  }
}

export function BillDrafts() {
  const [tick, setTick] = useState(0)
  const [q, setQ] = useState('')
  const salesDraftsAll = useMemo(() => {
    void tick
    return listBillDrafts('sales')
  }, [tick])
  const accessoryDraftsAll = useMemo(() => {
    void tick
    return listBillDrafts('accessory')
  }, [tick])
  const serviceDraftsAll = useMemo(() => {
    void tick
    return listBillDrafts('service')
  }, [tick])
  const searchNeedle = q.trim().toLowerCase()
  const matchDraft = (d) => {
    if (!searchNeedle) return true
    const customerName = String(d?.data?.customerName || '').toLowerCase()
    const customerPhone = String(d?.data?.customerPhone || '')
    return customerName.includes(searchNeedle) || customerPhone.includes(searchNeedle)
  }
  const salesDrafts = useMemo(() => salesDraftsAll.filter(matchDraft), [salesDraftsAll, searchNeedle])
  const accessoryDrafts = useMemo(() => accessoryDraftsAll.filter(matchDraft), [accessoryDraftsAll, searchNeedle])
  const serviceDrafts = useMemo(() => serviceDraftsAll.filter(matchDraft), [serviceDraftsAll, searchNeedle])

  function onDelete(type, id) {
    try {
      deleteBillDraft(type, id)
      toast.success('Draft deleted')
      setTick((x) => x + 1)
    } catch {
      toast.error('Could not delete draft')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <>
            <Link to="/service-income/new-accessory" className="app-btn-secondary w-full sm:w-auto">
              New accessory bill
            </Link>
            <Link to="/service-income/new-mobile" className="app-btn-secondary w-full sm:w-auto">
              New sales bill
            </Link>
            <Link to="/service-income/new-service" className="app-btn-primary w-full sm:w-auto">
              New service bill
            </Link>
            <Link to="/service-income" className="app-btn-secondary w-full sm:w-auto">
              Back to sales & service
            </Link>
          </>
        }
      />

      <SectionCard eyebrow="Drafts" title="Sales bill drafts" description="Saved sales bill drafts. Open to continue editing.">
        <div className="mb-3">
          <label className="block">
            <span className="app-label">Search drafts</span>
            <input
              className="app-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by customer name or phone number"
            />
          </label>
        </div>
        <div className="space-y-2">
          {salesDrafts.length === 0 ? (
            <p className="text-sm text-muted">No sales drafts yet.</p>
          ) : (
            salesDrafts.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/50 bg-white/30 p-3">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-ink">{d.title || 'Sales draft'}</div>
                  <div className="text-xs text-muted">
                    Customer: {d?.data?.customerName ? String(d.data.customerName) : '—'}
                  </div>
                  <div className="text-xs text-muted">
                    Mobile: {d?.data?.customerPhone ? String(d.data.customerPhone) : '—'}
                  </div>
                  <div className="text-xs text-muted">Updated {formatWhen(d.updatedAt)}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="app-btn-ghost" onClick={() => runSaleDraftInvoice(d, 'sales', 'view')}>
                    View
                  </button>
                  <button type="button" className="app-btn-ghost" onClick={() => runSaleDraftInvoice(d, 'sales', 'download')}>
                    Download
                  </button>
                  <Link to={`/service-income/new-mobile/draft/${d.id}`} className="app-btn-secondary">
                    Open
                  </Link>
                  <button type="button" className="app-btn-ghost" onClick={() => onDelete('sales', d.id)}>
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      <SectionCard eyebrow="Drafts" title="Accessory bill drafts" description="Saved accessory bill drafts. Open to continue editing.">
        <div className="space-y-2">
          {accessoryDrafts.length === 0 ? (
            <p className="text-sm text-muted">No accessory drafts yet.</p>
          ) : (
            accessoryDrafts.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/50 bg-white/30 p-3">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-ink">{d.title || 'Accessory draft'}</div>
                  <div className="text-xs text-muted">
                    Customer: {d?.data?.customerName ? String(d.data.customerName) : '—'}
                  </div>
                  <div className="text-xs text-muted">
                    Mobile: {d?.data?.customerPhone ? String(d.data.customerPhone) : '—'}
                  </div>
                  <div className="text-xs text-muted">Updated {formatWhen(d.updatedAt)}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="app-btn-ghost" onClick={() => runSaleDraftInvoice(d, 'accessory', 'view')}>
                    View
                  </button>
                  <button type="button" className="app-btn-ghost" onClick={() => runSaleDraftInvoice(d, 'accessory', 'download')}>
                    Download
                  </button>
                  <Link to={`/service-income/new-accessory/draft/${d.id}`} className="app-btn-secondary">
                    Open
                  </Link>
                  <button type="button" className="app-btn-ghost" onClick={() => onDelete('accessory', d.id)}>
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>

      <SectionCard eyebrow="Drafts" title="Service bill drafts" description="Saved service bill drafts. Open to continue editing.">
        <div className="space-y-2">
          {serviceDrafts.length === 0 ? (
            <p className="text-sm text-muted">No service drafts yet.</p>
          ) : (
            serviceDrafts.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/50 bg-white/30 p-3">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-ink">{d.title || 'Service draft'}</div>
                  <div className="text-xs text-muted">
                    Customer: {d?.data?.customerName ? String(d.data.customerName) : '—'}
                  </div>
                  <div className="text-xs text-muted">
                    Mobile: {d?.data?.customerPhone ? String(d.data.customerPhone) : '—'}
                  </div>
                  <div className="text-xs text-muted">Updated {formatWhen(d.updatedAt)}</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="app-btn-ghost" onClick={() => runServiceDraftInvoice(d, 'view')}>
                    View
                  </button>
                  <button type="button" className="app-btn-ghost" onClick={() => runServiceDraftInvoice(d, 'download')}>
                    Download
                  </button>
                  <Link to={`/service-income/new-service/draft/${d.id}`} className="app-btn-secondary">
                    Open
                  </Link>
                  <button type="button" className="app-btn-ghost" onClick={() => onDelete('service', d.id)}>
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  )
}
