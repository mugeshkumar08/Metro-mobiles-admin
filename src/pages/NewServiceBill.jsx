import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { Modal } from '../components/ui/Modal'
import { useStore } from '../hooks/useStore'
import { deleteBillDraft, getBillDraft, saveBillDraft } from '../lib/billDrafts'
import { createServiceBillingIncome, createSupplier, listSuppliers } from '../lib/store'

const ADD_SUP = '__add_new_supplier__'

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, '').trim())
  return Number.isFinite(n) ? Math.round(n) : 0
}

export function NewServiceBill() {
  const snap = useStore()
  const navigate = useNavigate()
  const { draftId } = useParams()
  const draftRow = useMemo(() => (draftId ? getBillDraft('service', draftId) : null), [draftId])
  const draft = draftRow?.data || null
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
  const [workMode, setWorkMode] = useState(draft?.workMode === 'thirdParty' ? 'thirdParty' : 'self')
  const [description, setDescription] = useState(draft?.description ?? '')
  const [jobTotal, setJobTotal] = useState(draft?.jobTotal ?? '')
  const [supplierId, setSupplierId] = useState(draft?.supplierId ?? localSuppliers[0]?.id ?? '')
  const [supplierOtherName, setSupplierOtherName] = useState(draft?.supplierOtherName ?? '')
  const [supplierAmount, setSupplierAmount] = useState(draft?.supplierAmount ?? '0')
  const [cash, setCash] = useState(draft?.cash ?? '0')
  const [online, setOnline] = useState(draft?.online ?? '0')
  const [busy, setBusy] = useState(false)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddName, setQuickAddName] = useState('')
  const [selectKeySup, setSelectKeySup] = useState(0)

  function closeQuickAdd() {
    setQuickAddOpen(false)
    setQuickAddName('')
  }

  function submitQuickAdd() {
    const name = quickAddName.trim()
    if (!name) {
      toast.error('Enter a supplier name')
      return
    }
    try {
      const row = createSupplier({ name, active: true, supplierType: 'local' })
      setSupplierId(row.id)
      setSelectKeySup((k) => k + 1)
      toast.success(`Supplier “${row.name}” added`)
      closeQuickAdd()
    } catch (e) {
      toast.error(e?.message || 'Could not add supplier')
    }
  }

  function saveDraft() {
    const payload = {
      customerName,
      customerPhone,
      customerAddress,
      workMode,
      description,
      jobTotal,
      supplierId,
      supplierOtherName,
      supplierAmount,
      cash,
      online,
    }
    try {
      const row = saveBillDraft({
        type: 'service',
        draftId,
        title: customerName?.trim() || description?.trim() || 'Service draft',
        data: payload,
      })
      toast.success('Service bill draft saved')
      navigate(`/service-income/new-service/draft/${row.id}`)
    } catch {
      toast.error('Could not save draft')
    }
  }

  async function onSave() {
    setBusy(true)
    try {
      const selectedSupplier = suppliers.find((s) => s.id === supplierId)
      const supplierName = supplierId === 'other' ? supplierOtherName.trim() : selectedSupplier?.name || ''
      createServiceBillingIncome({
        description,
        workMode,
        supplierId: supplierId && supplierId !== 'other' ? supplierId : '',
        supplierName,
        supplierTotal: parseAmt(supplierAmount),
        jobTotal: parseAmt(jobTotal),
        paidCash: parseAmt(cash),
        paidOnline: parseAmt(online),
        customerName,
        customerPhone,
        customerAddress,
      })
      if (draftId) deleteBillDraft('service', draftId)
      toast.success('Service bill saved')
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

      <SectionCard eyebrow="Billing" title="New service bill" description="All fields optional — empty description is stored as “—”. Payments may be adjusted to match totals when saving.">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="app-label">Customer name (optional)</span>
            <input className="app-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </label>
          <label className="block">
            <span className="app-label">Phone (optional)</span>
            <input className="app-input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className="app-label">Address (optional)</span>
            <input className="app-input" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} />
          </label>
          <label className="block sm:col-span-2">
            <span className="app-label">Service details (optional)</span>
            <textarea className="app-input min-h-24" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="block">
            <span className="app-label">Work mode</span>
            <select className="app-input" value={workMode} onChange={(e) => setWorkMode(e.target.value)}>
              <option value="self">Self</option>
              <option value="thirdParty">Third party</option>
            </select>
          </label>
          <label className="block">
            <span className="app-label">Total amount (optional)</span>
            <input className="app-input" value={jobTotal} onChange={(e) => setJobTotal(e.target.value)} />
          </label>
          <label className="block">
            <span className="app-label">Supplier (optional)</span>
            <select
              key={`svc-sup-${selectKeySup}`}
              className="app-input"
              value={supplierId}
              onChange={(e) => {
                const v = e.target.value
                if (v === ADD_SUP) {
                  setQuickAddOpen(true)
                  setQuickAddName('')
                  setSelectKeySup((k) => k + 1)
                  return
                }
                setSupplierId(v)
              }}
            >
              <option value="">None</option>
              {localSuppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              <option value="other">Other</option>
              <option value={ADD_SUP}>+ Add new supplier…</option>
            </select>
          </label>
          {supplierId === 'other' ? (
            <label className="block">
              <span className="app-label">Supplier name (optional)</span>
              <input className="app-input" value={supplierOtherName} onChange={(e) => setSupplierOtherName(e.target.value)} />
            </label>
          ) : null}
          <label className="block">
            <span className="app-label">Supplier amount (optional)</span>
            <input className="app-input" value={supplierAmount} onChange={(e) => setSupplierAmount(e.target.value)} />
          </label>
          <label className="block">
            <span className="app-label">Cash (optional)</span>
            <input className="app-input" value={cash} onChange={(e) => setCash(e.target.value)} />
          </label>
          <label className="block">
            <span className="app-label">Online (optional)</span>
            <input className="app-input" value={online} onChange={(e) => setOnline(e.target.value)} />
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="app-btn-secondary" onClick={saveDraft} disabled={busy}>
            Save draft
          </button>
          <button type="button" className="app-btn-primary" onClick={onSave} disabled={busy}>
            {busy ? 'Saving…' : 'Save service bill'}
          </button>
        </div>

        <Modal
          open={quickAddOpen}
          onClose={closeQuickAdd}
          size="sm"
          title="Add local supplier"
          description="Saved to Suppliers and selected here."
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
            <span className="app-label">Supplier name</span>
            <input
              className="app-input"
              value={quickAddName}
              onChange={(e) => setQuickAddName(e.target.value)}
              placeholder="e.g. Accessory Hub"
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
      </SectionCard>
    </div>
  )
}

