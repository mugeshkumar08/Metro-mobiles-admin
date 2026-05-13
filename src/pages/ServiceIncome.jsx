import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { formatInr, formatInr2 } from '../lib/format'
import {
  buildServiceInvoiceHtml,
  buildTransactionInvoiceHtml,
  downloadServiceInvoicePdf,
  downloadTransactionInvoicePdf,
  openHtmlInNewWindow,
} from '../lib/invoiceHtml'
import {
  appendServiceIncomeDemoSample,
  createMobileBillingTransaction,
  createServiceBillingIncome,
  deleteServiceIncome,
  deleteTransaction,
  getBalanceAdjustments,
  getCashAndOnlineBalance,
  getSalesCashOnlineIn,
  getServiceCashOnlineIn,
  getWorkspaceLedgerCashOnline,
  listBrands,
  listCategories,
  listServiceIncomes,
  listProducts,
  recordServiceIncomePayment,
  recordTransactionPayment,
  listTransactions,
  setBalanceAdjustments,
  updateServiceIncome,
  updateTransaction,
} from '../lib/store'

const PAGE_SIZE = 20

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n) : 0
}

function emptyMobileLine() {
  return { productName: '', quantity: '1', unitPrice: '', lineSalesKind: 'new_phone', color: '', imei1: '', imei2: '' }
}

const mobileLineKindMap = {
  accessories: { categoryId: 'cat_accessories', phoneCondition: 'new' },
  new_phone: { categoryId: 'cat_phones', phoneCondition: 'new' },
  second_hand_phone: { categoryId: 'cat_phones', phoneCondition: 'second_hand' },
}

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

/** e.g. Friday, 24 Apr 2026 · 8:20 pm */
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
  if (t.grandTotal == null && t.gstAmount == null && t.gstRate == null) {
    return {
      subtotal,
      gstRate: null,
      gstAmount: 0,
      grandTotal: subtotal,
      legacy: true,
    }
  }
  const gstRate = t.gstRate != null && Number.isFinite(Number(t.gstRate)) ? Number(t.gstRate) : 18
  const gstAmount = t.gstAmount != null ? Math.round(Number(t.gstAmount)) : Math.round(subtotal * (gstRate / 100))
  const grandTotal = t.grandTotal != null ? Math.round(Number(t.grandTotal)) : subtotal + gstAmount
  return { subtotal, gstRate, gstAmount, grandTotal, legacy: false }
}

function saleRemainingAmount(t) {
  const bill = getSaleBillDisplay(t)
  const paid = (Math.round(Number(t.cashIn)) || 0) + (Math.round(Number(t.onlineIn)) || 0) + (Math.round(Number(t.paidEmi)) || 0)
  return Math.max(0, bill.grandTotal - paid)
}

function serviceRemainingAmount(s) {
  const total = Math.round(Number(s.amount)) || 0
  const paid = (Math.round(Number(s.cashIn)) || 0) + (Math.round(Number(s.onlineIn)) || 0)
  return Math.max(0, total - paid)
}

function inDateRange(iso, fromStr, toStr) {
  if (!fromStr && !toStr) return true
  const t = new Date(iso).getTime()
  if (fromStr) {
    const a = new Date(`${fromStr}T00:00:00`).getTime()
    if (t < a) return false
  }
  if (toStr) {
    const b = new Date(`${toStr}T23:59:59.999`).getTime()
    if (t > b) return false
  }
  return true
}

export function ServiceIncome() {
  const snap = useStore()
  const [tab, setTab] = useState('sales')
  const allSales = useMemo(() => {
    void snap
    return listTransactions()
  }, [snap])
  const allService = useMemo(() => {
    void snap
    return listServiceIncomes()
  }, [snap])
  const sales = useMemo(() => {
    void snap
    return getSalesCashOnlineIn()
  }, [snap])
  const serviceOnly = useMemo(() => {
    void snap
    return getServiceCashOnlineIn()
  }, [snap])
  const ledger = useMemo(() => {
    void snap
    return getWorkspaceLedgerCashOnline()
  }, [snap])
  const adjustments = useMemo(() => {
    void snap
    return getBalanceAdjustments()
  }, [snap])
  const balance = useMemo(() => {
    void snap
    return getCashAndOnlineBalance()
  }, [snap])

  const productById = useMemo(() => {
    void snap
    return Object.fromEntries(listProducts({}).map((p) => [p.id, p]))
  }, [snap])
  const categoryById = useMemo(() => {
    void snap
    return Object.fromEntries(listCategories({}).map((c) => [c.id, c]))
  }, [snap])
  const brandById = useMemo(() => {
    void snap
    return Object.fromEntries(listBrands({}).map((b) => [b.id, b]))
  }, [snap])

  const [saleDetail, setSaleDetail] = useState(null)
  const [serviceDetail, setServiceDetail] = useState(null)

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjCash, setAdjCash] = useState('0')
  const [adjOnline, setAdjOnline] = useState('0')
  const [adjNote, setAdjNote] = useState('')
  const [adjBusy, setAdjBusy] = useState(false)

  const [saleSortKey, setSaleSortKey] = useState('at')
  const [saleSortDir, setSaleSortDir] = useState('desc')
  const [serviceSortKey, setServiceSortKey] = useState('at')
  const [serviceSortDir, setServiceSortDir] = useState('desc')
  const [confirmDeleteTx, setConfirmDeleteTx] = useState(null)
  const [deleteTxBusy, setDeleteTxBusy] = useState(false)
  const [confirmDeleteService, setConfirmDeleteService] = useState(null)
  const [deleteServiceBusy, setDeleteServiceBusy] = useState(false)

  const [salesQ, setSalesQ] = useState('')
  const [salesFrom, setSalesFrom] = useState('')
  const [salesTo, setSalesTo] = useState('')
  const [salesBrand, setSalesBrand] = useState('')
  const [salesPaymentStatus, setSalesPaymentStatus] = useState('')
  const [salesPage, setSalesPage] = useState(1)

  const [serviceQ, setServiceQ] = useState('')
  const [serviceFrom, setServiceFrom] = useState('')
  const [serviceTo, setServiceTo] = useState('')
  const [servicePaymentStatus, setServicePaymentStatus] = useState('')
  const [servicePage, setServicePage] = useState(1)

  const [editingTx, setEditingTx] = useState(null)
  const [editSaleForm, setEditSaleForm] = useState(null)
  const [editSaleBusy, setEditSaleBusy] = useState(false)
  const [paySaleRow, setPaySaleRow] = useState(null)
  const [paySaleForm, setPaySaleForm] = useState(null)
  const [paySaleBusy, setPaySaleBusy] = useState(false)

  const [editingService, setEditingService] = useState(null)
  const [editServiceForm, setEditServiceForm] = useState(null)
  const [editServiceBusy, setEditServiceBusy] = useState(false)
  const [payServiceRow, setPayServiceRow] = useState(null)
  const [payServiceForm, setPayServiceForm] = useState(null)
  const [payServiceBusy, setPayServiceBusy] = useState(false)

  const [newMobileOpen, setNewMobileOpen] = useState(false)
  const [newMobileBusy, setNewMobileBusy] = useState(false)
  const [newMobileCustomerName, setNewMobileCustomerName] = useState('')
  const [newMobileCustomerPhone, setNewMobileCustomerPhone] = useState('')
  const [newMobileCustomerAddress, setNewMobileCustomerAddress] = useState('')
  const [newMobileLines, setNewMobileLines] = useState([emptyMobileLine()])
  const [newMobileDiscount, setNewMobileDiscount] = useState('0')
  const [newMobileExchange, setNewMobileExchange] = useState('0')
  const [newMobileCash, setNewMobileCash] = useState('0')
  const [newMobileOnline, setNewMobileOnline] = useState('0')
  const [newMobileEmi, setNewMobileEmi] = useState('0')

  const [newServiceOpen, setNewServiceOpen] = useState(false)
  const [newServiceBusy, setNewServiceBusy] = useState(false)
  const [newServiceDesc, setNewServiceDesc] = useState('')
  const [newServiceMode, setNewServiceMode] = useState('self')
  const [newServiceSupplier, setNewServiceSupplier] = useState('')
  const [newServiceSupplierTotal, setNewServiceSupplierTotal] = useState('0')
  const [newServiceTotal, setNewServiceTotal] = useState('')
  const [newServiceCash, setNewServiceCash] = useState('0')
  const [newServiceOnline, setNewServiceOnline] = useState('0')
  const [newServiceCustomerName, setNewServiceCustomerName] = useState('')
  const [newServiceCustomerPhone, setNewServiceCustomerPhone] = useState('')
  const [newServiceCustomerAddress, setNewServiceCustomerAddress] = useState('')

  const allBrands = useMemo(() => {
    void snap
    return listBrands({ status: 'active' })
  }, [snap])

  const adjPreview = {
    cash: ledger.cash + parseAmt(adjCash),
    online: ledger.online + parseAmt(adjOnline),
  }

  const salesFiltered = useMemo(() => {
    let rows = allSales
    const q = salesQ.trim().toLowerCase()
    if (q) {
      rows = rows.filter((t) => {
        const p = productById[t.productId]
        return (
          t.id.toLowerCase().includes(q) ||
          (p?.name && p.name.toLowerCase().includes(q)) ||
          (p?.sku && p.sku.toLowerCase().includes(q)) ||
          (t.title && String(t.title).toLowerCase().includes(q)) ||
          (t.invoiceLinesJson && String(t.invoiceLinesJson).toLowerCase().includes(q)) ||
          (t.customerName && String(t.customerName).toLowerCase().includes(q)) ||
          (t.customerPhone && String(t.customerPhone).includes(salesQ.trim()))
        )
      })
    }
    if (salesBrand) {
      rows = rows.filter((t) => t.brandId === salesBrand)
    }
    rows = rows.filter((t) => inDateRange(t.at, salesFrom, salesTo))
    if (salesPaymentStatus === 'pending') rows = rows.filter((t) => saleRemainingAmount(t) > 0)
    if (salesPaymentStatus === 'paid') rows = rows.filter((t) => saleRemainingAmount(t) <= 0)
    return rows
  }, [allSales, salesQ, salesBrand, salesFrom, salesTo, salesPaymentStatus, productById])

  const sortedSales = useMemo(() => {
    const dir = saleSortDir === 'asc' ? 1 : -1
    const copy = [...salesFiltered]
    copy.sort((a, b) => {
      if (saleSortKey === 'at') {
        return (new Date(a.at).getTime() - new Date(b.at).getTime()) * dir
      }
      if (saleSortKey === 'revenue') {
        const av = a.grandTotal != null || a.gstAmount != null ? a.grandTotal ?? a.revenue : a.revenue
        const bv = b.grandTotal != null || b.gstAmount != null ? b.grandTotal ?? b.revenue : b.revenue
        return (av - bv) * dir
      }
      if (saleSortKey === 'productId') {
        const na = productById[a.productId]?.name || ''
        const nb = productById[b.productId]?.name || ''
        return na.localeCompare(nb) * dir
      }
      return 0
    })
    return copy
  }, [salesFiltered, saleSortKey, saleSortDir, productById])

  const pagedSales = useMemo(() => {
    const start = (salesPage - 1) * PAGE_SIZE
    return sortedSales.slice(start, start + PAGE_SIZE)
  }, [sortedSales, salesPage])

  const serviceFiltered = useMemo(() => {
    let rows = allService
    const q = serviceQ.trim().toLowerCase()
    if (q) {
      rows = rows.filter(
        (s) => s.id.toLowerCase().includes(q) || (s.note && s.note.toLowerCase().includes(q)),
      )
    }
    rows = rows.filter((s) => inDateRange(s.at, serviceFrom, serviceTo))
    if (servicePaymentStatus === 'pending') rows = rows.filter((s) => serviceRemainingAmount(s) > 0)
    if (servicePaymentStatus === 'paid') rows = rows.filter((s) => serviceRemainingAmount(s) <= 0)
    return rows
  }, [allService, serviceQ, serviceFrom, serviceTo, servicePaymentStatus])

  const sortedService = useMemo(() => {
    const dir = serviceSortDir === 'asc' ? 1 : -1
    const copy = [...serviceFiltered]
    copy.sort((a, b) => {
      if (serviceSortKey === 'at') {
        return (new Date(a.at).getTime() - new Date(b.at).getTime()) * dir
      }
      if (serviceSortKey === 'amount') {
        return ((a.amount || 0) - (b.amount || 0)) * dir
      }
      return 0
    })
    return copy
  }, [serviceFiltered, serviceSortKey, serviceSortDir])

  const pagedService = useMemo(() => {
    const start = (servicePage - 1) * PAGE_SIZE
    return sortedService.slice(start, start + PAGE_SIZE)
  }, [sortedService, servicePage])

  useEffect(() => {
    setSalesPage(1)
  }, [salesQ, salesFrom, salesTo, salesBrand, salesPaymentStatus])
  useEffect(() => {
    setServicePage(1)
  }, [serviceQ, serviceFrom, serviceTo, servicePaymentStatus])

  function onSortSale(key) {
    if (saleSortKey !== key) {
      setSaleSortKey(key)
      setSaleSortDir(key === 'at' || key === 'revenue' ? 'desc' : 'asc')
    } else {
      setSaleSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    }
  }

  function onSortService(key) {
    if (serviceSortKey !== key) {
      setServiceSortKey(key)
      setServiceSortDir(key === 'at' || key === 'amount' ? 'desc' : 'asc')
    } else {
      setServiceSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    }
  }

  const saleColumns = useMemo(
    () => [
      { key: 'at', header: 'Date & time', sortable: true, render: (r) => formatWhen(r.at) },
      {
        key: 'productId',
        header: 'Product',
        sortable: true,
        render: (r) => (
          <span className="max-w-[12rem] truncate" title={productById[r.productId]?.name || r.title || '—'}>
            {productById[r.productId]?.name || r.title || '—'}
          </span>
        ),
      },
      { key: 'sku', header: 'SKU', render: (r) => productById[r.productId]?.sku || '—' },
      {
        key: 'revenue',
        header: 'Total',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.grandTotal != null || r.gstAmount != null ? (r.grandTotal ?? r.revenue) : r.revenue),
      },
      {
        key: 'cashIn',
        header: 'Cash',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.cashIn),
      },
      {
        key: 'onlineIn',
        header: 'Online',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.onlineIn),
      },
      {
        key: 'remaining',
        header: 'Remaining',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(saleRemainingAmount(r)),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => {
          const rem = saleRemainingAmount(r)
          return rem > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Partial</span>
          ) : (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">Paid</span>
          )
        },
      },
    ],
    [productById],
  )

  const serviceColumns = useMemo(
    () => [
      { key: 'at', header: 'Date & time', sortable: true, render: (r) => formatWhen(r.at) },
      {
        key: 'note',
        header: 'Description',
        render: (r) => (r.note ? <span className="max-w-[18rem] truncate" title={r.note}>{r.note}</span> : '—'),
      },
      {
        key: 'amount',
        header: 'Total',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.amount),
      },
      {
        key: 'cashIn',
        header: 'Cash',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.cashIn),
      },
      {
        key: 'onlineIn',
        header: 'Online',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.onlineIn),
      },
      {
        key: 'remaining',
        header: 'Remaining',
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(serviceRemainingAmount(r)),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => {
          const rem = serviceRemainingAmount(r)
          return rem > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Partial</span>
          ) : (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">Paid</span>
          )
        },
      },
    ],
    [],
  )

  function openAdjust() {
    const a = getBalanceAdjustments()
    setAdjCash(String(a.cash))
    setAdjOnline(String(a.online))
    setAdjNote(a.note || '')
    setAdjustOpen(true)
  }

  function onSaveAdjust() {
    setAdjBusy(true)
    try {
      setBalanceAdjustments({ cash: parseAmt(adjCash), online: parseAmt(adjOnline), note: adjNote })
      toast.success('Workspace balances updated')
      setAdjustOpen(false)
    } catch (err) {
      toast.error(err?.message || 'Could not save')
    } finally {
      setAdjBusy(false)
    }
  }

  function runSaleInvoice(t, mode) {
    const bill = getSaleBillDisplay(t)
    const product = productById[t.productId]
    const html = buildTransactionInvoiceHtml(t, { product, bill, formatSaleHeaderDate })
    if (mode === 'view') {
      if (!openHtmlInNewWindow(html)) {
        toast.error('Pop-up blocked. Allow pop-ups, then try again.')
      } else {
        toast.message('Use your browser’s Print to save or print a copy.')
      }
    } else {
      downloadTransactionInvoicePdf(t, { product, bill, formatSaleHeaderDate })
      toast.success('Invoice downloaded (PDF).')
    }
  }

  function runServiceInvoice(s, mode) {
    const html = buildServiceInvoiceHtml(s, { formatWhen })
    if (mode === 'view') {
      if (!openHtmlInNewWindow(html)) toast.error('Pop-up blocked. Allow pop-ups, then try again.')
    } else {
      downloadServiceInvoicePdf(s, { formatWhen })
      toast.success('Receipt downloaded (PDF).')
    }
  }

  function openEditSale(t) {
    if (!t) return
    const billCat = t.billCategory || categoryById[productById[t.productId]?.categoryId]?.name || 'Mobile & accessories'
    setEditSaleForm({
      customerName: t.customerName != null ? String(t.customerName) : '',
      customerPhone: t.customerPhone != null ? String(t.customerPhone) : '',
      cashIn: String(t.cashIn ?? 0),
      onlineIn: String(t.onlineIn ?? 0),
      billCategory: billCat,
    })
    setEditingTx(t)
  }

  function saveEditSale() {
    if (!editingTx || !editSaleForm) return
    setEditSaleBusy(true)
    try {
      const next = updateTransaction(editingTx.id, {
        customerName: editSaleForm.customerName,
        customerPhone: editSaleForm.customerPhone,
        cashIn: parseAmt(editSaleForm.cashIn),
        onlineIn: parseAmt(editSaleForm.onlineIn),
        billCategory: editSaleForm.billCategory,
      })
      toast.success('Sale updated')
      setEditingTx(null)
      setEditSaleForm(null)
      if (saleDetail?.id === next.id) setSaleDetail({ ...next })
    } catch (e) {
      toast.error(e?.message || 'Could not save')
    } finally {
      setEditSaleBusy(false)
    }
  }

  function openEditService(s) {
    setEditingService(s)
    setEditServiceForm({
      note: s.note || '',
      cashIn: String(s.cashIn ?? 0),
      onlineIn: String(s.onlineIn ?? 0),
      at: (() => {
        const d = new Date(s.at)
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
        return d.toISOString().slice(0, 16)
      })(),
    })
  }

  function saveEditService() {
    if (!editingService || !editServiceForm) return
    setEditServiceBusy(true)
    try {
      const c = parseAmt(editServiceForm.cashIn)
      const o = parseAmt(editServiceForm.onlineIn)
      const amount = c + o
      const next = updateServiceIncome(editingService.id, {
        note: editServiceForm.note,
        amount,
        cashIn: c,
        onlineIn: o,
        at: new Date(editServiceForm.at).toISOString(),
      })
      toast.success('Service line updated')
      setEditingService(null)
      setEditServiceForm(null)
      if (serviceDetail?.id === next.id) setServiceDetail({ ...next })
    } catch (e) {
      toast.error(e?.message || 'Could not save')
    } finally {
      setEditServiceBusy(false)
    }
  }

  function openPaySaleRemaining(t) {
    if (!t) return
    setPaySaleRow(t)
    setPaySaleForm({ cashIn: '0', onlineIn: '0' })
  }

  function savePaySaleRemaining() {
    if (!paySaleRow || !paySaleForm) return
    setPaySaleBusy(true)
    try {
      const next = recordTransactionPayment(paySaleRow.id, {
        cashIn: parseAmt(paySaleForm.cashIn),
        onlineIn: parseAmt(paySaleForm.onlineIn),
      })
      toast.success('Remaining sale payment added')
      setPaySaleBusy(false)
      setPaySaleRow(null)
      setPaySaleForm(null)
      if (saleDetail?.id === next.id) setSaleDetail({ ...next })
    } catch (e) {
      toast.error(e?.message || 'Could not add payment')
      setPaySaleBusy(false)
    }
  }

  function openPayServiceRemaining(s) {
    if (!s) return
    setPayServiceRow(s)
    setPayServiceForm({ cashIn: '0', onlineIn: '0' })
  }

  function savePayServiceRemaining() {
    if (!payServiceRow || !payServiceForm) return
    setPayServiceBusy(true)
    try {
      const next = recordServiceIncomePayment(payServiceRow.id, {
        cashIn: parseAmt(payServiceForm.cashIn),
        onlineIn: parseAmt(payServiceForm.onlineIn),
      })
      toast.success('Remaining service payment added')
      setPayServiceBusy(false)
      setPayServiceRow(null)
      setPayServiceForm(null)
      if (serviceDetail?.id === next.id) setServiceDetail({ ...next })
    } catch (e) {
      toast.error(e?.message || 'Could not add payment')
      setPayServiceBusy(false)
    }
  }

  const mobileLinesParsed = useMemo(
    () =>
      newMobileLines.map((l) => {
        const kind = mobileLineKindMap[l.lineSalesKind] || mobileLineKindMap.new_phone
        return {
          productName: l.productName.trim(),
          quantity: Math.max(1, parseAmt(l.quantity || 1)),
          unitPrice: Math.max(0, parseAmt(l.unitPrice || 0)),
          categoryId: kind.categoryId,
          phoneCondition: kind.phoneCondition,
          color: String(l.color || '').trim(),
          imei1: String(l.imei1 || '').trim(),
          imei2: String(l.imei2 || '').trim(),
        }
      }),
    [newMobileLines],
  )
  const mobileSubtotal = useMemo(
    () => mobileLinesParsed.reduce((s, l) => s + l.quantity * l.unitPrice, 0),
    [mobileLinesParsed],
  )
  const mobileGstAmount = Math.round(mobileSubtotal * 0.18)
  const mobileBeforeDiscount = mobileSubtotal + mobileGstAmount
  const mobileDiscountApplied = Math.max(0, Math.min(parseAmt(newMobileDiscount), mobileBeforeDiscount))
  const mobileAfterDiscount = Math.max(0, mobileBeforeDiscount - mobileDiscountApplied)
  const mobileExchangeApplied = Math.max(0, Math.min(parseAmt(newMobileExchange), mobileAfterDiscount))
  const mobileGrandTotal = Math.max(0, mobileAfterDiscount - mobileExchangeApplied)

  function resetNewMobile() {
    setNewMobileCustomerName('')
    setNewMobileCustomerPhone('')
    setNewMobileCustomerAddress('')
    setNewMobileLines([emptyMobileLine()])
    setNewMobileDiscount('0')
    setNewMobileExchange('0')
    setNewMobileCash('0')
    setNewMobileOnline('0')
    setNewMobileEmi('0')
  }

  function addMobileLine() {
    setNewMobileLines((x) => [...x, emptyMobileLine()])
  }
  function removeMobileLine(i) {
    setNewMobileLines((x) => (x.length <= 1 ? x : x.filter((_, idx) => idx !== i)))
  }

  function saveNewMobileBill() {
    setNewMobileBusy(true)
    try {
      const lines = mobileLinesParsed
      const row = createMobileBillingTransaction({
        lines,
        discountAmount: parseAmt(newMobileDiscount),
        gstRate: 18,
        exchangeCredit: parseAmt(newMobileExchange),
        paidCash: parseAmt(newMobileCash),
        paidOnline: parseAmt(newMobileOnline),
        paidEmi: parseAmt(newMobileEmi),
        customerName: newMobileCustomerName,
        customerPhone: newMobileCustomerPhone,
        customerAddress: newMobileCustomerAddress,
        billCategory: 'Mobile & accessories',
      })
      toast.success('Mobile bill recorded')
      setNewMobileOpen(false)
      resetNewMobile()
      setSaleDetail(row)
      setTab('sales')
    } catch (e) {
      toast.error(e?.message || 'Could not save mobile bill')
    } finally {
      setNewMobileBusy(false)
    }
  }

  function resetNewService() {
    setNewServiceDesc('')
    setNewServiceMode('self')
    setNewServiceSupplier('')
    setNewServiceSupplierTotal('0')
    setNewServiceTotal('')
    setNewServiceCash('0')
    setNewServiceOnline('0')
    setNewServiceCustomerName('')
    setNewServiceCustomerPhone('')
    setNewServiceCustomerAddress('')
  }

  function saveNewServiceBill() {
    setNewServiceBusy(true)
    try {
      const row = createServiceBillingIncome({
        description: newServiceDesc,
        workMode: newServiceMode,
        supplierId: '',
        supplierName: newServiceSupplier,
        supplierTotal: parseAmt(newServiceSupplierTotal),
        jobTotal: parseAmt(newServiceTotal),
        paidCash: parseAmt(newServiceCash),
        paidOnline: parseAmt(newServiceOnline),
        customerName: newServiceCustomerName,
        customerPhone: newServiceCustomerPhone,
        customerAddress: newServiceCustomerAddress,
      })
      toast.success('Service bill recorded')
      setNewServiceOpen(false)
      resetNewService()
      setServiceDetail(row)
      setTab('service')
    } catch (e) {
      toast.error(e?.message || 'Could not save service bill')
    } finally {
      setNewServiceBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Sales (products)</div>
          <p className="mt-0.5 text-xs text-muted">From recorded sale transactions</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>
              <span className="text-muted">Cash: </span>
              <span className="font-bold tabular-nums text-ink">{formatInr(sales.cash)}</span>
            </span>
            <span>
              <span className="text-muted">Online: </span>
              <span className="font-bold tabular-nums text-ink">{formatInr(sales.online)}</span>
            </span>
          </div>
        </div>
        <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Service & other</div>
          <p className="mt-0.5 text-xs text-muted">Service lines recorded in this admin</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>
              <span className="text-muted">Cash: </span>
              <span className="font-bold tabular-nums text-ink">{formatInr(serviceOnly.cash)}</span>
            </span>
            <span>
              <span className="text-muted">Online: </span>
              <span className="font-bold tabular-nums text-ink">{formatInr(serviceOnly.online)}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="app-glass-panel flex flex-col justify-between rounded-2xl border border-white/50 p-4 shadow-lift-sm sm:min-h-[7.5rem]">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Workspace cash (total)</div>
            <p className="mt-0.5 text-xs text-muted">After supplier & expense payments, with optional correction</p>
            <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">{formatInr(balance.cash)}</div>
            {(adjustments.cash !== 0 || adjustments.online !== 0) && (
              <div className="mt-1 text-xs text-muted">
                Ledger {formatInr(ledger.cash)} + correction {formatInr(adjustments.cash)}
              </div>
            )}
          </div>
          <div className="mt-3">
            <button type="button" className="app-btn-secondary text-sm" onClick={openAdjust}>
              Edit cash & online correction
            </button>
          </div>
        </div>
        <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm sm:min-h-[7.5rem]">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Workspace online (total)</div>
            <p className="mt-0.5 text-xs text-muted">Use the button on the left to adjust the correction for both.</p>
            <div className="mt-1 text-2xl font-bold tabular-nums text-sky-900">{formatInr(balance.online)}</div>
            {(adjustments.cash !== 0 || adjustments.online !== 0) && (
              <div className="mt-1 text-xs text-muted">
                Ledger {formatInr(ledger.online)} + correction {formatInr(adjustments.online)}
              </div>
            )}
          </div>
        </div>
      </div>
      {adjustments.note ? (
        <p className="text-sm text-muted">
          <span className="font-semibold text-ink/80">Correction note: </span>
          {adjustments.note}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link to="/service-income/drafts" className="app-btn-secondary">
          Drafts
        </Link>
        <Link to="/service-income/new-mobile" className="app-btn-secondary">
          New sales bill
        </Link>
        <Link to="/service-income/new-service" className="app-btn-primary">
          New service bill
        </Link>
      </div>

      <div className="app-glass-panel relative overflow-hidden rounded-2xl border border-white/55 bg-white/55 p-1 shadow-card ring-1 ring-slate-900/[0.04]">
        <div
          className="flex w-full flex-wrap gap-1 rounded-2xl bg-slate-100/60 p-1 sm:w-auto sm:inline-flex"
          role="tablist"
          aria-label="Sales or service"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sales'}
            className={`min-w-0 flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition sm:flex-none ${
              tab === 'sales'
                ? 'bg-white text-brand shadow-sm ring-1 ring-brand/15'
                : 'text-muted hover:bg-white/50 hover:text-ink'
            }`}
            onClick={() => setTab('sales')}
          >
            Sales
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'service'}
            className={`min-w-0 flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition sm:flex-none ${
              tab === 'service'
                ? 'bg-white text-brand shadow-sm ring-1 ring-brand/15'
                : 'text-muted hover:bg-white/50 hover:text-ink'
            }`}
            onClick={() => setTab('service')}
          >
            Service
          </button>
        </div>

        <div className="border-t border-white/40 px-2 pb-1 pt-3 sm:px-4" role="tabpanel">
          {tab === 'sales' ? (
            <div>
              <p className="mb-3 px-1 text-sm text-muted">Product sale lines. Click a row for details, invoice, and actions.</p>
              <div className="app-glass-panel mb-3 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block sm:col-span-2">
                  <span className="app-label">Search</span>
                  <input
                    className="app-input"
                    value={salesQ}
                    onChange={(e) => {
                      setSalesQ(e.target.value)
                    }}
                    placeholder="Product, SKU, customer, or line id…"
                  />
                </label>
                <label className="block">
                  <span className="app-label">From date</span>
                  <input className="app-input" type="date" value={salesFrom} onChange={(e) => setSalesFrom(e.target.value)} />
                </label>
                <label className="block">
                  <span className="app-label">To date</span>
                  <input className="app-input" type="date" value={salesTo} onChange={(e) => setSalesTo(e.target.value)} />
                </label>
                <label className="block sm:col-span-2 lg:col-span-2">
                  <span className="app-label">Brand</span>
                  <select
                    className="app-input"
                    value={salesBrand}
                    onChange={(e) => {
                      setSalesBrand(e.target.value)
                    }}
                  >
                    <option value="">All brands</option>
                    {allBrands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block sm:col-span-2 lg:col-span-1">
                  <span className="app-label">Payment status</span>
                  <select
                    className="app-input"
                    value={salesPaymentStatus}
                    onChange={(e) => {
                      setSalesPaymentStatus(e.target.value)
                    }}
                  >
                    <option value="">All</option>
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                  </select>
                </label>
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="button"
                    className="app-btn-ghost"
                    onClick={() => {
                      setSalesQ('')
                      setSalesFrom('')
                      setSalesTo('')
                      setSalesBrand('')
                      setSalesPaymentStatus('')
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              </div>
              <DataTable
                columns={saleColumns}
                rows={pagedSales}
                getRowKey={(r) => r.id}
                sortKey={saleSortKey}
                sortDir={saleSortDir}
                onSort={onSortSale}
                onRowClick={(row) => setSaleDetail(row)}
                emptyTitle="No sales match"
                emptyDescription="Change filters or clear search."
              />
              {sortedSales.length > 0 ? (
                <div className="app-table-shell overflow-hidden">
                  <Pagination page={salesPage} pageSize={PAGE_SIZE} total={sortedSales.length} onChange={setSalesPage} />
                </div>
              ) : null}
            </div>
          ) : (
            <div>
              <p className="mb-3 px-1 text-sm text-muted">Service and other income. Click a row for detail and actions.</p>
              <div className="app-glass-panel mb-3 grid gap-3 p-3 sm:grid-cols-3">
                <label className="block sm:col-span-1">
                  <span className="app-label">Search</span>
                  <input
                    className="app-input"
                    value={serviceQ}
                    onChange={(e) => setServiceQ(e.target.value)}
                    placeholder="Description or id…"
                  />
                </label>
                <label className="block">
                  <span className="app-label">From date</span>
                  <input
                    className="app-input"
                    type="date"
                    value={serviceFrom}
                    onChange={(e) => setServiceFrom(e.target.value)}
                  />
                </label>
                <label className="block">
                  <span className="app-label">To date</span>
                  <input
                    className="app-input"
                    type="date"
                    value={serviceTo}
                    onChange={(e) => setServiceTo(e.target.value)}
                  />
                </label>
                <label className="block">
                  <span className="app-label">Payment status</span>
                  <select className="app-input" value={servicePaymentStatus} onChange={(e) => setServicePaymentStatus(e.target.value)}>
                    <option value="">All</option>
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                  </select>
                </label>
                <div className="flex items-end sm:col-span-3">
                  <button
                    type="button"
                    className="app-btn-ghost"
                    onClick={() => {
                      setServiceQ('')
                      setServiceFrom('')
                      setServiceTo('')
                      setServicePaymentStatus('')
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              </div>
              {allService.length === 0 ? (
                <div className="app-table-shell relative px-6 py-14 text-center sm:py-16">
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(37,99,235,0.06),transparent_55%)]" />
                  <div className="relative mx-auto max-w-md">
                    <div className="text-base font-bold tracking-tight text-ink">No service lines yet</div>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">
                      This workspace has no service / other income saved. Load sample data to try filters and receipts, or
                      add lines elsewhere in the app.
                    </p>
                    <button
                      type="button"
                      className="app-btn-primary mt-4"
                      onClick={() => {
                        const n = appendServiceIncomeDemoSample()
                        toast.success(`Added ${n} sample lines`)
                      }}
                    >
                      Load sample data
                    </button>
                  </div>
                </div>
              ) : (
                <DataTable
                  columns={serviceColumns}
                  rows={pagedService}
                  getRowKey={(r) => r.id}
                  sortKey={serviceSortKey}
                  sortDir={serviceSortDir}
                  onSort={onSortService}
                  onRowClick={(row) => setServiceDetail(row)}
                  emptyTitle="No service lines match"
                  emptyDescription="Change filters or clear search."
                />
              )}
              {sortedService.length > 0 ? (
                <div className="app-table-shell overflow-hidden">
                  <Pagination page={servicePage} pageSize={PAGE_SIZE} total={sortedService.length} onChange={setServicePage} />
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={adjustOpen}
        title="Workspace balance correction"
        description="Corrections add to the calculated ledger. Use negative values to reduce. The top bar uses these totals."
        onClose={() => setAdjustOpen(false)}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="app-btn-secondary" onClick={() => setAdjustOpen(false)} disabled={adjBusy}>
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={onSaveAdjust} disabled={adjBusy}>
              {adjBusy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-white/50 bg-white/30 p-3 text-ink">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">Ledger (before correction)</div>
            <div className="mt-1 tabular-nums">
              Cash {formatInr(ledger.cash)} · Online {formatInr(ledger.online)}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Cash correction (INR)</span>
              <input
                className="app-input tabular-nums"
                value={adjCash}
                onChange={(e) => setAdjCash(e.target.value)}
                inputMode="numeric"
                placeholder="0"
              />
            </label>
            <label className="block">
              <span className="app-label">Online correction (INR)</span>
              <input
                className="app-input tabular-nums"
                value={adjOnline}
                onChange={(e) => setAdjOnline(e.target.value)}
                inputMode="numeric"
                placeholder="0"
              />
            </label>
          </div>
          <div className="rounded-xl border border-emerald-200/50 bg-emerald-50/40 p-3">
            <div className="text-xs font-bold uppercase text-emerald-900">Resulting workspace totals</div>
            <div className="mt-1 font-medium tabular-nums text-ink">
              Cash {formatInr(adjPreview.cash)} · Online {formatInr(adjPreview.online)}
            </div>
          </div>
          <label className="block">
            <span className="app-label">Note (optional)</span>
            <input
              className="app-input"
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="e.g. Matched to cash drawer 24 Apr"
            />
          </label>
        </div>
      </Modal>

      <Modal
        open={newMobileOpen}
        size="lg"
        title="New sales bill"
        onClose={() => {
          setNewMobileOpen(false)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="app-btn-secondary" onClick={() => setNewMobileOpen(false)} disabled={newMobileBusy}>
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={saveNewMobileBill} disabled={newMobileBusy}>
              {newMobileBusy ? 'Saving…' : 'Save mobile bill'}
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Customer name (optional)</span>
              <input className="app-input" value={newMobileCustomerName} onChange={(e) => setNewMobileCustomerName(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Phone (optional)</span>
              <input className="app-input" value={newMobileCustomerPhone} onChange={(e) => setNewMobileCustomerPhone(e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className="app-label">Address (optional)</span>
            <input className="app-input" value={newMobileCustomerAddress} onChange={(e) => setNewMobileCustomerAddress(e.target.value)} />
          </label>
          <div className="space-y-2 rounded-xl border border-white/50 bg-white/30 p-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-muted">Invoice lines</div>
              <button type="button" className="app-btn-secondary px-2 py-1 text-xs" onClick={addMobileLine}>
                + Add line
              </button>
            </div>
            {newMobileLines.map((line, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border border-white/40 bg-white/20 p-2">
                <div className="grid gap-2 sm:grid-cols-12">
                  <select
                    className="app-input sm:col-span-3"
                    value={line.lineSalesKind || 'new_phone'}
                    onChange={(e) =>
                      setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, lineSalesKind: e.target.value } : r)))
                    }
                    aria-label="Line type"
                  >
                    <option value="accessories">Accessories</option>
                    <option value="new_phone">New phone</option>
                    <option value="second_hand_phone">Second hand phone</option>
                  </select>
                  <input
                    className="app-input sm:col-span-4"
                    placeholder="Item name"
                    value={line.productName}
                    onChange={(e) =>
                      setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)))
                    }
                  />
                  <input
                    className="app-input sm:col-span-2"
                    placeholder="Qty"
                    value={line.quantity}
                    onChange={(e) => setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))}
                  />
                  <input
                    className="app-input sm:col-span-2"
                    placeholder="Unit price"
                    value={line.unitPrice}
                    onChange={(e) => setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r)))}
                  />
                  <button
                    type="button"
                    className="app-btn-ghost sm:col-span-1"
                    onClick={() => removeMobileLine(idx)}
                    disabled={newMobileLines.length <= 1}
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    className="app-input"
                    placeholder="Color (optional)"
                    value={line.color || ''}
                    onChange={(e) => setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, color: e.target.value } : r)))}
                  />
                  <input
                    className="app-input font-mono"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="IMEI 1 (optional)"
                    value={line.imei1 || ''}
                    onChange={(e) => setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, imei1: e.target.value } : r)))}
                  />
                  <input
                    className="app-input font-mono"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="IMEI 2 (optional)"
                    value={line.imei2 || ''}
                    onChange={(e) => setNewMobileLines((x) => x.map((r, i) => (i === idx ? { ...r, imei2: e.target.value } : r)))}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="app-label">Discount (INR)</span>
              <input className="app-input" value={newMobileDiscount} onChange={(e) => setNewMobileDiscount(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Exchange credit (INR)</span>
              <input className="app-input" value={newMobileExchange} onChange={(e) => setNewMobileExchange(e.target.value)} />
            </label>
            <div className="rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <div className="text-xs text-muted">Grand total</div>
              <div className="font-bold tabular-nums text-ink">{formatInr(mobileGrandTotal)}</div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="app-label">Cash (INR)</span>
              <input className="app-input" value={newMobileCash} onChange={(e) => setNewMobileCash(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Online (INR)</span>
              <input className="app-input" value={newMobileOnline} onChange={(e) => setNewMobileOnline(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">EMI (INR)</span>
              <input className="app-input" value={newMobileEmi} onChange={(e) => setNewMobileEmi(e.target.value)} />
            </label>
          </div>
          <p className="text-xs text-muted">
            All fields optional. If cash + online + EMI exceeds the grand total, amounts are trimmed to match when saving.
          </p>
        </div>
      </Modal>

      <Modal
        open={newServiceOpen}
        title="New service bill"
        onClose={() => setNewServiceOpen(false)}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="app-btn-secondary" onClick={() => setNewServiceOpen(false)} disabled={newServiceBusy}>
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={saveNewServiceBill} disabled={newServiceBusy}>
              {newServiceBusy ? 'Saving…' : 'Save service bill'}
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <label className="block">
            <span className="app-label">Service description (optional)</span>
            <input className="app-input" value={newServiceDesc} onChange={(e) => setNewServiceDesc(e.target.value)} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Work mode</span>
              <select className="app-input" value={newServiceMode} onChange={(e) => setNewServiceMode(e.target.value)}>
                <option value="self">Self service</option>
                <option value="thirdParty">Third party</option>
              </select>
            </label>
            <label className="block">
              <span className="app-label">Supplier / partner</span>
              <input className="app-input" value={newServiceSupplier} onChange={(e) => setNewServiceSupplier(e.target.value)} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="app-label">Job total (INR, optional)</span>
              <input className="app-input" value={newServiceTotal} onChange={(e) => setNewServiceTotal(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Supplier amount (INR, optional)</span>
              <input className="app-input" value={newServiceSupplierTotal} onChange={(e) => setNewServiceSupplierTotal(e.target.value)} />
            </label>
            <div className="rounded-lg border border-white/50 bg-white/30 px-3 py-2">
              <div className="text-xs text-muted">Customer total</div>
              <div className="font-bold tabular-nums text-ink">{formatInr(parseAmt(newServiceTotal))}</div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Cash received (INR, optional)</span>
              <input className="app-input" value={newServiceCash} onChange={(e) => setNewServiceCash(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Online received (INR, optional)</span>
              <input className="app-input" value={newServiceOnline} onChange={(e) => setNewServiceOnline(e.target.value)} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Customer name (optional)</span>
              <input className="app-input" value={newServiceCustomerName} onChange={(e) => setNewServiceCustomerName(e.target.value)} />
            </label>
            <label className="block">
              <span className="app-label">Phone (optional)</span>
              <input className="app-input" value={newServiceCustomerPhone} onChange={(e) => setNewServiceCustomerPhone(e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className="app-label">Address (optional)</span>
            <input className="app-input" value={newServiceCustomerAddress} onChange={(e) => setNewServiceCustomerAddress(e.target.value)} />
          </label>
          <p className="text-xs text-muted">
            All fields optional. Empty description is stored as “—”. If cash + online exceed the job total, or supplier
            amount exceeds the job total, values are adjusted to fit when saving.
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(saleDetail)}
        size="lg"
        title="Sale details"
        onClose={() => setSaleDetail(null)}
        footer={
          <div className="flex w-full flex-col gap-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => saleDetail && openPaySaleRemaining(saleDetail)}
              >
                + Pay remaining
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => {
                  if (saleDetail) {
                    openEditSale(saleDetail)
                    setSaleDetail(null)
                  }
                }}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" d="M4 20h4l9.5-9.5a2.5 2.5 0 00-2.3-2.3L6 16v4z" />
                </svg>
                Edit
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 border-red-200 text-sm text-danger hover:border-red-300 hover:bg-red-50/80"
                onClick={() => saleDetail && setConfirmDeleteTx(saleDetail.id)}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6" />
                </svg>
                Delete
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => {
                  if (saleDetail) runSaleInvoice(saleDetail, 'view')
                }}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 4.5h5l1.5 3h8a1 1 0 011 1v8a1 1 0 01-1 1H4a1 1 0 01-1-1v-8a1 1 0 011-1" />
                </svg>
                View invoice
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => {
                  if (saleDetail) runSaleInvoice(saleDetail, 'download')
                }}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 4v11" />
                </svg>
                Download
              </button>
            </div>
            <button type="button" className="app-btn-primary w-full" onClick={() => setSaleDetail(null)}>
              Close
            </button>
          </div>
        }
      >
        {saleDetail ? (
          (() => {
            const t = saleDetail
            const bill = getSaleBillDisplay(t)
            const prod = productById[t.productId]
            const catPill = t.billCategory || categoryById[prod?.categoryId]?.name || '—'
            const invoiceLines = (() => {
              try {
                const arr = JSON.parse(t.invoiceLinesJson || '[]')
                return Array.isArray(arr) ? arr : []
              } catch {
                return []
              }
            })()
            const unit = t.unitPrice
            const lineLine = `${t.qty} × ${formatInr2(unit)} · ${formatInr2(t.qty * unit)}`
            const cashPaid = parseAmt(t.cashIn)
            const onlinePaid = parseAmt(t.onlineIn)
            const initialPaid = t.paidInitial != null ? parseAmt(t.paidInitial) : cashPaid + onlinePaid
            const emiPaid = t.paidEmi != null ? parseAmt(t.paidEmi) : 0
            const payTotal = initialPaid + emiPaid
            const remaining = Math.max(0, bill.grandTotal - payTotal)
            const upfrontMismatch = Math.abs(cashPaid + onlinePaid - initialPaid) > 1
            const payMismatch = Math.abs(payTotal - bill.grandTotal) > 1
            return (
              <div className="space-y-5 text-sm text-ink">
                <p className="text-[15px] font-medium leading-snug text-ink/90">{formatSaleHeaderDate(t.at)}</p>
                <div>
                  <span className="inline-block rounded-full bg-sky-100/90 px-3 py-1 text-xs font-bold text-sky-900 ring-1 ring-sky-200/80">
                    {catPill}
                  </span>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Customer details</h3>
                  <div className="mt-2 space-y-1.5 rounded-xl border border-white/50 bg-white/35 px-3 py-2.5">
                    <div className="flex justify-between gap-3">
                      <span className="text-muted">Name</span>
                      <span className="font-medium text-ink text-right">
                        {t.customerName && String(t.customerName).trim() ? t.customerName : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-muted">Phone</span>
                      <span className="font-medium tabular-nums text-ink text-right">
                        {t.customerPhone && String(t.customerPhone).trim() ? t.customerPhone : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Line items</h3>
                  <div className="mt-2 rounded-xl border border-white/50 bg-white/35 px-3 py-2.5">
                    {invoiceLines.length > 0 ? (
                      <div className="space-y-2">
                        {invoiceLines.map((ln, i) => {
                          const meta = [ln.color, ln.imei1 ? `IMEI ${ln.imei1}` : '', ln.imei2 ? `IMEI 2 ${ln.imei2}` : '']
                            .filter(Boolean)
                            .join(' · ')
                          return (
                            <div key={`${ln.productName}-${i}`} className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-medium text-ink">{ln.productName || '—'}</div>
                                {meta ? <div className="mt-0.5 font-mono text-[11px] text-muted">{meta}</div> : null}
                              </div>
                              <span className="shrink-0 text-right text-xs text-muted sm:text-sm">
                                {Number(ln.quantity) || 0} × {formatInr2(Number(ln.unitPrice) || 0)} ·{' '}
                                {formatInr2((Number(ln.quantity) || 0) * (Number(ln.unitPrice) || 0))}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 font-medium text-ink">{prod?.name || t.title || '—'}</span>
                          <span className="shrink-0 text-right text-xs text-muted sm:text-sm">{lineLine}</span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-muted">SKU: {prod?.sku || '—'}</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-3">
                  <div className="flex justify-between text-ink">
                    <span>Subtotal</span>
                    <span className="tabular-nums font-medium">{formatInr2(bill.subtotal)}</span>
                  </div>
                  {bill.legacy ? (
                    <p className="text-xs text-muted">Tax breakdown not stored for this line (older record).</p>
                  ) : (
                    <div className="flex justify-between text-ink">
                      <span>GST ({bill.gstRate}%)</span>
                      <span className="tabular-nums font-medium">{formatInr2(bill.gstAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200/80 pt-2 text-base font-bold text-ink">
                    <span>Grand total</span>
                    <span className="tabular-nums">{formatInr2(bill.grandTotal)}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Customer payment</h3>
                  <div className="mt-2 space-y-1.5 rounded-xl border border-white/50 bg-white/35 px-3 py-2.5">
                    <div className="flex justify-between">
                      <span className="text-muted">Initial / down payment</span>
                      <span className="font-semibold tabular-nums text-indigo-900">{formatInr2(initialPaid)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">EMI</span>
                      <span className="font-semibold tabular-nums text-violet-900">{formatInr2(emiPaid)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Cash</span>
                      <span className="font-semibold tabular-nums text-emerald-900">{formatInr2(cashPaid)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Online</span>
                      <span className="font-semibold tabular-nums text-sky-900">{formatInr2(onlinePaid)}</span>
                    </div>
                    <div className="flex justify-between border-t border-white/50 pt-1.5">
                      <span className="font-semibold text-muted">Remaining</span>
                      <span className="font-semibold tabular-nums text-amber-900">{formatInr2(remaining)}</span>
                    </div>
                  </div>
                  {upfrontMismatch ? (
                    <p className="mt-1.5 text-xs text-amber-800">
                      Cash + online ({formatInr2(cashPaid + onlinePaid)}) does not match initial ({formatInr2(initialPaid)}).
                    </p>
                  ) : null}
                  {payMismatch ? (
                    <p className="mt-1.5 text-xs text-amber-800">
                      Initial + EMI ({formatInr2(payTotal)}) does not match grand total in this record — was imported or
                      adjusted separately.
                    </p>
                  ) : null}
                </div>

                <div className="rounded-xl border border-dashed border-slate-200/90 bg-slate-50/40 px-3 py-2 text-xs text-muted">
                  <div className="font-mono text-[11px] text-ink/80">Line ID: {t.id}</div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>COGS: {formatInr(t.cogs)}</span>
                    {t.expense ? <span>Alloc. expense: {formatInr(t.expense)}</span> : null}
                    <span>Brand: {brandById[prod?.brandId]?.name || '—'}</span>
                  </div>
                </div>
              </div>
            )
          })()
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeleteTx)}
        title="Remove this sale from the ledger?"
        description="This only deletes the row in this admin app. It does not change your bill app. Cash/online workspace totals will update."
        danger
        busy={deleteTxBusy}
        onClose={() => setConfirmDeleteTx(null)}
        onConfirm={() => {
          if (!confirmDeleteTx) return
          setDeleteTxBusy(true)
          try {
            deleteTransaction(confirmDeleteTx)
            toast.success('Sale removed from workspace')
            setConfirmDeleteTx(null)
            setSaleDetail(null)
          } catch (e) {
            toast.error(e?.message || 'Could not delete')
          } finally {
            setDeleteTxBusy(false)
          }
        }}
      />

      <Modal
        open={Boolean(serviceDetail)}
        title="Service / other income"
        onClose={() => setServiceDetail(null)}
        footer={
          <div className="flex w-full flex-col gap-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => serviceDetail && openPayServiceRemaining(serviceDetail)}
              >
                + Pay remaining
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => {
                  if (serviceDetail) {
                    openEditService(serviceDetail)
                    setServiceDetail(null)
                  }
                }}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" d="M4 20h4l9.5-9.5a2.5 2.5 0 00-2.3-2.3L6 16v4z" />
                </svg>
                Edit
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 border-red-200 text-sm text-danger hover:border-red-300 hover:bg-red-50/80"
                onClick={() => serviceDetail && setConfirmDeleteService(serviceDetail.id)}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6" />
                </svg>
                Delete
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => {
                  if (serviceDetail) runServiceInvoice(serviceDetail, 'view')
                }}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 4.5h5l1.5 3h8a1 1 0 011 1v8a1 1 0 01-1 1H4a1 1 0 01-1-1v-8a1 1 0 011-1" />
                </svg>
                View
              </button>
              <button
                type="button"
                className="app-btn-secondary flex items-center justify-center gap-1.5 text-sm"
                onClick={() => {
                  if (serviceDetail) runServiceInvoice(serviceDetail, 'download')
                }}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 4v11" />
                </svg>
                Download
              </button>
            </div>
            <button type="button" className="app-btn-primary w-full" onClick={() => setServiceDetail(null)}>
              Close
            </button>
          </div>
        }
      >
        {serviceDetail ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="app-label !mb-1">Line ID</dt>
              <dd className="font-mono text-xs text-ink">{serviceDetail.id}</dd>
            </div>
            <div>
              <dt className="app-label !mb-1">Date & time</dt>
              <dd className="text-ink">{formatWhen(serviceDetail.at)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="app-label !mb-1">Description</dt>
              <dd className="whitespace-pre-wrap text-ink">{serviceDetail.note || '—'}</dd>
            </div>
            <div>
              <dt className="app-label !mb-1">Total</dt>
              <dd className="font-semibold tabular-nums text-ink">{formatInr(serviceDetail.amount)}</dd>
            </div>
            <div>
              <dt className="app-label !mb-1">Cash in</dt>
              <dd className="font-semibold tabular-nums text-emerald-900">{formatInr(serviceDetail.cashIn)}</dd>
            </div>
            <div>
              <dt className="app-label !mb-1">Online in</dt>
              <dd className="font-semibold tabular-nums text-sky-900">{formatInr(serviceDetail.onlineIn)}</dd>
            </div>
            <div>
              <dt className="app-label !mb-1">Remaining</dt>
              <dd className="font-semibold tabular-nums text-amber-900">
                {formatInr(Math.max(0, parseAmt(serviceDetail.amount) - (parseAmt(serviceDetail.cashIn) + parseAmt(serviceDetail.onlineIn))))}
              </dd>
            </div>
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingTx && editSaleForm)}
        title="Edit sale (ledger)"
        description="Changes apply only in this admin workspace. Customer, category label, and payment split can be updated."
        onClose={() => {
          setEditingTx(null)
          setEditSaleForm(null)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary"
              onClick={() => {
                setEditingTx(null)
                setEditSaleForm(null)
              }}
              disabled={editSaleBusy}
            >
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={saveEditSale} disabled={editSaleBusy}>
              {editSaleBusy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        {editSaleForm ? (
          <div className="space-y-3 text-sm">
            <label className="block">
              <span className="app-label">Category label (bill)</span>
              <input
                className="app-input"
                value={editSaleForm.billCategory}
                onChange={(e) => setEditSaleForm({ ...editSaleForm, billCategory: e.target.value })}
                placeholder="e.g. Mobile & accessories"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="app-label">Customer name</span>
                <input
                  className="app-input"
                  value={editSaleForm.customerName}
                  onChange={(e) => setEditSaleForm({ ...editSaleForm, customerName: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="app-label">Phone</span>
                <input
                  className="app-input"
                  value={editSaleForm.customerPhone}
                  onChange={(e) => setEditSaleForm({ ...editSaleForm, customerPhone: e.target.value })}
                  inputMode="numeric"
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="app-label">Cash in (INR)</span>
                <input
                  className="app-input"
                  value={editSaleForm.cashIn}
                  onChange={(e) => setEditSaleForm({ ...editSaleForm, cashIn: e.target.value })}
                  inputMode="numeric"
                />
              </label>
              <label className="block">
                <span className="app-label">Online in (INR)</span>
                <input
                  className="app-input"
                  value={editSaleForm.onlineIn}
                  onChange={(e) => setEditSaleForm({ ...editSaleForm, onlineIn: e.target.value })}
                  inputMode="numeric"
                />
              </label>
            </div>
            <p className="text-xs text-muted">Product, qty, and tax lines are not edited here. Use your bill app for product changes, then re-sync if needed.</p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(paySaleRow && paySaleForm)}
        title="Pay remaining (sale)"
        description="Add additional received amount later. This updates workspace cash/online balances."
        onClose={() => {
          setPaySaleRow(null)
          setPaySaleForm(null)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary"
              onClick={() => {
                setPaySaleRow(null)
                setPaySaleForm(null)
              }}
              disabled={paySaleBusy}
            >
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={savePaySaleRemaining} disabled={paySaleBusy}>
              {paySaleBusy ? 'Saving…' : 'Add payment'}
            </button>
          </div>
        }
      >
        {paySaleRow && paySaleForm ? (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-muted">
              Remaining:{' '}
              <span className="font-semibold text-ink">
                {formatInr(
                  Math.max(
                    0,
                    getSaleBillDisplay(paySaleRow).grandTotal -
                      (parseAmt(paySaleRow.cashIn) + parseAmt(paySaleRow.onlineIn) + parseAmt(paySaleRow.paidEmi)),
                  ),
                )}
              </span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="app-label">Cash in (INR)</span>
                <input
                  className="app-input"
                  value={paySaleForm.cashIn}
                  onChange={(e) => setPaySaleForm({ ...paySaleForm, cashIn: e.target.value })}
                  inputMode="numeric"
                />
              </label>
              <label className="block">
                <span className="app-label">Online in (INR)</span>
                <input
                  className="app-input"
                  value={paySaleForm.onlineIn}
                  onChange={(e) => setPaySaleForm({ ...paySaleForm, onlineIn: e.target.value })}
                  inputMode="numeric"
                />
              </label>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingService && editServiceForm)}
        title="Edit service / other income"
        onClose={() => {
          setEditingService(null)
          setEditServiceForm(null)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary"
              onClick={() => {
                setEditingService(null)
                setEditServiceForm(null)
              }}
              disabled={editServiceBusy}
            >
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={saveEditService} disabled={editServiceBusy}>
              {editServiceBusy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        {editServiceForm ? (
          <div className="space-y-3 text-sm">
            <label className="block">
              <span className="app-label">Description</span>
              <input
                className="app-input"
                value={editServiceForm.note}
                onChange={(e) => setEditServiceForm({ ...editServiceForm, note: e.target.value })}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="app-label">Cash (INR)</span>
                <input
                  className="app-input"
                  value={editServiceForm.cashIn}
                  onChange={(e) => setEditServiceForm({ ...editServiceForm, cashIn: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="app-label">Online (INR)</span>
                <input
                  className="app-input"
                  value={editServiceForm.onlineIn}
                  onChange={(e) => setEditServiceForm({ ...editServiceForm, onlineIn: e.target.value })}
                />
              </label>
            </div>
            <p className="text-xs text-muted">Total: {formatInr(parseAmt(editServiceForm.cashIn) + parseAmt(editServiceForm.onlineIn))}</p>
            <label className="block">
              <span className="app-label">Received at</span>
              <input
                className="app-input"
                type="datetime-local"
                value={editServiceForm.at}
                onChange={(e) => setEditServiceForm({ ...editServiceForm, at: e.target.value })}
              />
            </label>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(payServiceRow && payServiceForm)}
        title="Pay remaining (service)"
        description="Add additional received amount later. This updates workspace cash/online balances."
        onClose={() => {
          setPayServiceRow(null)
          setPayServiceForm(null)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary"
              onClick={() => {
                setPayServiceRow(null)
                setPayServiceForm(null)
              }}
              disabled={payServiceBusy}
            >
              Cancel
            </button>
            <button type="button" className="app-btn-primary" onClick={savePayServiceRemaining} disabled={payServiceBusy}>
              {payServiceBusy ? 'Saving…' : 'Add payment'}
            </button>
          </div>
        }
      >
        {payServiceRow && payServiceForm ? (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-muted">
              Remaining:{' '}
              <span className="font-semibold text-ink">
                {formatInr(Math.max(0, parseAmt(payServiceRow.amount) - (parseAmt(payServiceRow.cashIn) + parseAmt(payServiceRow.onlineIn))))}
              </span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="app-label">Cash in (INR)</span>
                <input
                  className="app-input"
                  value={payServiceForm.cashIn}
                  onChange={(e) => setPayServiceForm({ ...payServiceForm, cashIn: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="app-label">Online in (INR)</span>
                <input
                  className="app-input"
                  value={payServiceForm.onlineIn}
                  onChange={(e) => setPayServiceForm({ ...payServiceForm, onlineIn: e.target.value })}
                />
              </label>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeleteService)}
        title="Delete this service line?"
        description="This removes it from the workspace ledger. Cash/online balances will update."
        danger
        busy={deleteServiceBusy}
        onClose={() => setConfirmDeleteService(null)}
        onConfirm={() => {
          if (!confirmDeleteService) return
          setDeleteServiceBusy(true)
          try {
            deleteServiceIncome(confirmDeleteService)
            toast.success('Removed')
            setConfirmDeleteService(null)
            setServiceDetail(null)
          } catch (e) {
            toast.error(e?.message || 'Failed')
          } finally {
            setDeleteServiceBusy(false)
          }
        }}
      />
    </div>
  )
}
