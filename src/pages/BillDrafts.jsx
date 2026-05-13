import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { deleteBillDraft, listBillDrafts } from '../lib/billDrafts'

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return '—'
  }
}

export function BillDrafts() {
  const [tick, setTick] = useState(0)
  const [q, setQ] = useState('')
  const salesDraftsAll = useMemo(() => {
    void tick
    return listBillDrafts('sales')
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
