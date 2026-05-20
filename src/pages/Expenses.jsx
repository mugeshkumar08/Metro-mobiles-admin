import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/PageHeader'
import { SectionCard } from '../components/SectionCard'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DataTable } from '../components/ui/DataTable'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { useStore } from '../hooks/useStore'
import { useDirtyBlocker } from '../hooks/useDirtyBlocker'
import { formatInr } from '../lib/format'
import {
  createExpense,
  createExpenseCategory,
  deleteExpense,
  deleteExpenseCategory,
  expensePaidTotalsMap,
  listExpensePayments,
  listExpenses,
  listExpenseCategories,
  listSuppliers,
  recordExpensePayment,
  moveExpenseCategory,
  updateExpense,
  updateExpenseCategory,
  getCashAndOnlineBalance,
  getExpenseDeleteRefundBreakdown,
} from '../lib/store'

const PAGE_SIZE = 15

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n) : 0
}

function formatWhen(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function formatDay(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' })
  } catch {
    return iso
  }
}

function emptyCategoryForm() {
  return { name: '', active: true }
}

function emptyExpenseForm() {
  return {
    categoryId: '',
    amount: '',
    note: '',
    at: new Date().toISOString().slice(0, 10),
    supplierId: '',
  }
}

function toDatetimeLocalDate(iso) {
  if (!iso) return new Date().toISOString().slice(0, 10)
  try {
    return new Date(iso).toISOString().slice(0, 10)
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export function Expenses() {
  const snap = useStore()

  const [catQ, setCatQ] = useState('')
  const [catStatus, setCatStatus] = useState('')
  const [catPage, setCatPage] = useState(1)
  const [expQ, setExpQ] = useState('')
  const [expCategoryId, setExpCategoryId] = useState('')
  const [expStatus, setExpStatus] = useState('')
  const [expPayee, setExpPayee] = useState('')
  const [expPage, setExpPage] = useState(1)

  const allCategories = useMemo(() => {
    void snap
    return listExpenseCategories({ q: catQ, status: catStatus })
  }, [snap, catQ, catStatus])

  const categoryById = useMemo(
    () => Object.fromEntries(listExpenseCategories({}).map((c) => [c.id, c])),
    [snap],
  )

  const supplierById = useMemo(() => {
    void snap
    return Object.fromEntries(listSuppliers({}).map((s) => [s.id, s]))
  }, [snap])

  const paidByExpense = useMemo(() => {
    void snap
    return expensePaidTotalsMap()
  }, [snap])

  const expenseRows = useMemo(() => {
    void snap
    let rows = listExpenses({
      q: expQ,
      categoryId: expCategoryId || undefined,
      status: expStatus || undefined,
    })
    if (expPayee === 'wholesale' || expPayee === 'local') {
      rows = rows.filter((e) => {
        if (!e.supplierId) return false
        const s = supplierById[e.supplierId]
        const t = s ? (s.supplierType === 'local' ? 'local' : 'wholesale') : ''
        return t === expPayee
      })
    } else if (expPayee === 'none') {
      rows = rows.filter((e) => !e.supplierId)
    }
    return rows
  }, [snap, expQ, expCategoryId, expStatus, expPayee, supplierById])

  const pendingTotal = useMemo(
    () => expenseRows.filter((e) => !e.paid).reduce((s, e) => s + (e.amount || 0), 0),
    [expenseRows],
  )

  const [catSortKey, setCatSortKey] = useState('sortOrder')
  const [catSortDir, setCatSortDir] = useState('asc')
  const sortedCategories = useMemo(() => {
    const dir = catSortDir === 'asc' ? 1 : -1
    const copy = [...allCategories]
    copy.sort((a, b) => {
      const av = a[catSortKey]
      const bv = b[catSortKey]
      if (typeof av === 'string') return av.localeCompare(bv) * dir
      if (catSortKey === 'sortOrder' || catSortKey === 'active') return (av - bv) * dir
      return 0
    })
    return copy
  }, [allCategories, catSortKey, catSortDir])

  const catPageCount = Math.max(1, Math.ceil(sortedCategories.length / PAGE_SIZE))
  const safeCatPage = Math.min(catPage, catPageCount)
  const categoryPageRows = useMemo(() => {
    const start = (safeCatPage - 1) * PAGE_SIZE
    return sortedCategories.slice(start, start + PAGE_SIZE)
  }, [sortedCategories, safeCatPage])

  const [expSortKey, setExpSortKey] = useState('at')
  const [expSortDir, setExpSortDir] = useState('desc')
  const sortedExpenses = useMemo(() => {
    const dir = expSortDir === 'asc' ? 1 : -1
    const copy = [...expenseRows]
    copy.sort((a, b) => {
      if (expSortKey === 'at' || expSortKey === 'paidAt') {
        return (new Date(a[expSortKey] || 0).getTime() - new Date(b[expSortKey] || 0).getTime()) * dir
      }
      if (expSortKey === 'amount') return (a.amount - b.amount) * dir
      if (expSortKey === 'pending') {
        const pa = (m, id) => {
          const need = Math.round(Number(m.amount)) || 0
          return Math.max(0, need - (paidByExpense.get(id) || 0))
        }
        return (pa(a, a.id) - pa(b, b.id)) * dir
      }
      if (expSortKey === 'categoryId') {
        const na = categoryById[a.categoryId]?.name || ''
        const nb = categoryById[b.categoryId]?.name || ''
        return na.localeCompare(nb) * dir
      }
      if (expSortKey === 'paid') return (Number(a.paid) - Number(b.paid)) * dir
      return 0
    })
    return copy
  }, [expenseRows, expSortKey, expSortDir, categoryById, paidByExpense])

  const expPageCount = Math.max(1, Math.ceil(sortedExpenses.length / PAGE_SIZE))
  const safeExpPage = Math.min(expPage, expPageCount)
  const expensePageRows = useMemo(() => {
    const start = (safeExpPage - 1) * PAGE_SIZE
    return sortedExpenses.slice(start, start + PAGE_SIZE)
  }, [sortedExpenses, safeExpPage])

  // Category modals
  const [catOpen, setCatOpen] = useState(false)
  const [catMode, setCatMode] = useState('create')
  const [catEditing, setCatEditing] = useState(null)
  const [catForm, setCatForm] = useState(emptyCategoryForm)
  const [catErrors, setCatErrors] = useState({})
  const [catBusy, setCatBusy] = useState(false)

  const catBaseline = catEditing
    ? { name: catEditing.name, active: catEditing.active }
    : { name: '', active: true }
  const catDirty =
    catOpen &&
    catMode !== 'view' &&
    (catForm.name !== catBaseline.name || Boolean(catForm.active) !== Boolean(catBaseline.active))
  useDirtyBlocker(catDirty)

  function openCatCreate() {
    setCatMode('create')
    setCatEditing(null)
    setCatForm(emptyCategoryForm())
    setCatErrors({})
    setCatOpen(true)
  }

  function openCatEdit(row) {
    setCatMode('edit')
    setCatEditing(row)
    setCatForm({ name: row.name, active: row.active })
    setCatErrors({})
    setCatOpen(true)
  }

  function openCatView(row) {
    setCatMode('view')
    setCatEditing(row)
    setCatForm({ name: row.name, active: row.active })
    setCatErrors({})
    setCatOpen(true)
  }

  function validateCat() {
    const next = {}
    if (!catForm.name.trim()) next.name = 'Name is required'
    setCatErrors(next)
    return Object.keys(next).length === 0
  }

  function onSaveCategory() {
    if (catMode === 'view') {
      setCatOpen(false)
      return
    }
    if (!validateCat()) return
    setCatBusy(true)
    try {
      if (catEditing) {
        updateExpenseCategory(catEditing.id, { name: catForm.name, active: catForm.active })
        toast.success('Category updated')
      } else {
        createExpenseCategory({ name: catForm.name, active: catForm.active })
        toast.success('Category created')
      }
      setCatOpen(false)
    } finally {
      setCatBusy(false)
    }
  }

  // Expense modals
  const [expOpen, setExpOpen] = useState(false)
  const [expMode, setExpMode] = useState('create')
  const [expEditing, setExpEditing] = useState(null)
  const [expForm, setExpForm] = useState(() => emptyExpenseForm())
  const [expErrors, setExpErrors] = useState({})
  const [expBusy, setExpBusy] = useState(false)
  const [expCreateBaseline, setExpCreateBaseline] = useState(null)

  const [payOpen, setPayOpen] = useState(false)
  const [payRow, setPayRow] = useState(null)
  const [payCash, setPayCash] = useState('0')
  const [payOnline, setPayOnline] = useState('0')
  const [payNote, setPayNote] = useState('')
  const [payAt, setPayAt] = useState(() => {
    const d = new Date()
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
    return d.toISOString().slice(0, 16)
  })
  const [payBusy, setPayBusy] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const [confirm, setConfirm] = useState(null)

  const payRowLive = useMemo(() => {
    if (!payRow) return null
    void snap
    return listExpenses({}).find((e) => e.id === payRow.id) || payRow
  }, [snap, payRow])

  const paymentHistory = useMemo(() => {
    if (!payRow) return []
    void snap
    return listExpensePayments(payRow.id)
  }, [snap, payRow])

  const totalPaidOnExpense = useMemo(
    () => paymentHistory.reduce((s, p) => s + (Number(p.amount) || 0), 0),
    [paymentHistory],
  )

  const payRemaining = useMemo(() => {
    if (!payRowLive) return 0
    const need = Math.round(Number(payRowLive.amount)) || 0
    return Math.max(0, need - totalPaidOnExpense)
  }, [payRowLive, totalPaidOnExpense])

  const payTotalDraft = useMemo(() => parseAmt(payCash) + parseAmt(payOnline), [payCash, payOnline])

  const workspaceBalance = useMemo(() => {
    void snap
    return getCashAndOnlineBalance()
  }, [snap])

  const editPaymentRemain = useMemo(() => {
    if (expMode !== 'edit' || !expEditing) return 0
    void snap
    const paidSo = listExpensePayments(expEditing.id).reduce((s, p) => s + (Number(p.amount) || 0), 0)
    const need = Math.round(Number(String(expForm.amount || '').replace(/,/g, ''))) || 0
    return Math.max(0, need - paidSo)
  }, [expMode, expEditing, expForm.amount, snap])

  const paymentHistoryChrono = useMemo(
    () => [...paymentHistory].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()),
    [paymentHistory],
  )

  const viewExpensePayments = useMemo(() => {
    if (expMode !== 'view' || !expEditing) return []
    void snap
    return listExpensePayments(expEditing.id)
  }, [snap, expMode, expEditing])

  const expBaseline = useMemo(() => {
    if (expEditing) {
      void snap
      const paidSo = listExpensePayments(expEditing.id).reduce((s, p) => s + (Number(p.amount) || 0), 0)
      const need = Math.round(Number(expEditing.amount)) || 0
      const rem = Math.max(0, need - paidSo)
      return {
        categoryId: expEditing.categoryId,
        amount: String(expEditing.amount),
        note: expEditing.note || '',
        at: toDatetimeLocalDate(expEditing.at),
        supplierId: expEditing.supplierId || '',
        paid: expEditing.paid,
        settleCash: '0',
        settleOnline: !expEditing.paid && rem > 0 ? String(rem) : '0',
      }
    }
    if (expCreateBaseline) return expCreateBaseline
    return null
  }, [expEditing, expCreateBaseline, snap])

  const expFormDirty = useMemo(() => {
    if (!expOpen || expMode === 'view' || !expBaseline) return false
    return (
      expForm.categoryId !== expBaseline.categoryId ||
      String(expForm.amount) !== String(expBaseline.amount) ||
      (expForm.note || '') !== (expBaseline.note || '') ||
      (expForm.at || '') !== (expBaseline.at || '') ||
      (expForm.supplierId || '') !== (expBaseline.supplierId || '') ||
      Boolean(expForm.paid) !== Boolean(expBaseline.paid) ||
      (expForm.settleCash || '') !== (expBaseline.settleCash || '') ||
      (expForm.settleOnline || '') !== (expBaseline.settleOnline || '')
    )
  }, [expOpen, expMode, expForm, expBaseline])

  useDirtyBlocker(expFormDirty)

  const activeSelectCategories = useMemo(
    () => listExpenseCategories({ status: 'active' }),
    [snap],
  )

  const expenseCategoryOptions = useMemo(() => {
    const act = activeSelectCategories
    if (!expEditing) return act
    if (act.some((c) => c.id === expEditing.categoryId)) return act
    const ex = categoryById[expEditing.categoryId]
    return ex ? [...act, ex] : act
  }, [activeSelectCategories, expEditing, categoryById])

  const allExpenseCategories = useMemo(() => {
    void snap
    return listExpenseCategories({})
  }, [snap])

  function openExpCreate() {
    setExpMode('create')
    setExpEditing(null)
    const initial = {
      ...emptyExpenseForm(),
      categoryId: '',
      supplierId: '',
      paid: false,
      settleCash: '0',
      settleOnline: '0',
    }
    setExpCreateBaseline(initial)
    setExpForm(initial)
    setExpErrors({})
    setExpOpen(true)
  }

  function openExpEdit(row) {
    setExpMode('edit')
    setExpCreateBaseline(null)
    setExpEditing(row)
    const paid = listExpensePayments(row.id).reduce((s, p) => s + (Number(p.amount) || 0), 0)
    const need = Math.round(Number(row.amount)) || 0
    const rem = Math.max(0, need - paid)
    setExpForm({
      categoryId: row.categoryId || (row.supplierId ? '__supplier__' : ''),
      amount: String(row.amount),
      note: row.note || '',
      at: toDatetimeLocalDate(row.at),
      supplierId: row.supplierId || '',
      paid: row.paid,
      settleCash: '0',
      settleOnline: !row.paid && rem > 0 ? String(rem) : '0',
    })
    setExpErrors({})
    setExpOpen(true)
  }

  function openExpView(row) {
    setExpMode('view')
    setExpCreateBaseline(null)
    setExpEditing(row)
    setExpForm({
      categoryId: row.categoryId || (row.supplierId ? '__supplier__' : ''),
      amount: String(row.amount),
      note: row.note || '',
      at: toDatetimeLocalDate(row.at),
      supplierId: row.supplierId || '',
      paid: row.paid,
      settleCash: '0',
      settleOnline: '0',
    })
    setExpErrors({})
    setExpOpen(true)
  }

  const wholesaleOptions = useMemo(
    () => listSuppliers({ status: 'active', supplierType: 'wholesale' }),
    [snap],
  )
  const localOptions = useMemo(
    () => listSuppliers({ status: 'active', supplierType: 'local' }),
    [snap],
  )

  const orphanSelectedSupplier = useMemo(() => {
    const id = expForm.supplierId
    if (!id) return null
    if (wholesaleOptions.some((s) => s.id === id) || localOptions.some((s) => s.id === id)) return null
    void snap
    return listSuppliers({}).find((s) => s.id === id) || null
  }, [expForm.supplierId, wholesaleOptions, localOptions, snap])

  function supplierOptionLabel(supplier) {
    return `${supplier.name} (Pending: ${formatInr(supplier.pendingAmount || 0)})`
  }

  function validateExp() {
    const next = {}
    if (!expForm.categoryId) {
      next.categoryId = 'Choose a category'
    }
    if (expForm.categoryId === '__supplier__' && !expForm.supplierId) {
      next.supplierId = 'Choose a supplier'
    }
    const n = Number(String(expForm.amount).replace(/,/g, ''))
    if (!Number.isFinite(n) || n <= 0) next.amount = 'Enter a valid amount'
    if (!String(expForm.at || '').trim()) next.at = 'Date is required'
    if (expMode === 'edit' && expEditing && expForm.paid) {
      const rem = editPaymentRemain
      if (rem > 0) {
        const c = parseAmt(expForm.settleCash)
        const o = parseAmt(expForm.settleOnline)
        if (c + o !== rem) next.settle = 'Cash + online must equal the amount still due'
      }
    } else if (expMode === 'create') {
      const c = parseAmt(expForm.settleCash)
      const o = parseAmt(expForm.settleOnline)
      if (c + o > n) {
        next.settle = 'Total paid cannot exceed the bill amount'
      }
    }
    setExpErrors(next)
    return Object.keys(next).length === 0
  }

  function onSaveExpense() {
    if (expMode === 'view') {
      setExpOpen(false)
      setExpCreateBaseline(null)
      return
    }
    if (!validateExp()) return
    setExpBusy(true)
    try {
      const atIso = new Date(`${expForm.at}T12:00:00`).toISOString()
      const catId = expForm.categoryId === '__supplier__' ? '' : expForm.categoryId
      const finalSupplierId = expForm.categoryId === '__supplier__' ? (expForm.supplierId || '') : ''

      if (expEditing) {
        const rem = editPaymentRemain
        const patch = {
          categoryId: catId,
          amount: expForm.amount,
          note: expForm.note,
          at: atIso,
          paid: expForm.paid,
        }
        if (expForm.paid && rem > 0) {
          patch.cashOut = parseAmt(expForm.settleCash)
          patch.onlineOut = parseAmt(expForm.settleOnline)
        }
        updateExpense(expEditing.id, { ...patch, supplierId: finalSupplierId })
        toast.success('Expense updated')
      } else {
        const newExp = createExpense({
          categoryId: catId,
          amount: expForm.amount,
          note: expForm.note,
          at: atIso,
          supplierId: finalSupplierId || undefined,
        })
        const c = parseAmt(expForm.settleCash)
        const o = parseAmt(expForm.settleOnline)
        if (c + o > 0) {
          recordExpensePayment({
            expenseId: newExp.id,
            amount: c + o,
            cashOut: c,
            onlineOut: o,
            at: atIso,
            note: '',
          })
        }
        toast.success('Expense added')
      }
      setExpOpen(false)
      setExpCreateBaseline(null)
    } catch (e) {
      toast.error(e?.message || 'Could not save')
    } finally {
      setExpBusy(false)
    }
  }

  function openPay(row) {
    setPayRow(row)
    setPayNote('')
    const d = new Date()
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
    setPayAt(d.toISOString().slice(0, 16))
    const paid = listExpensePayments(row.id).reduce((s, p) => s + (Number(p.amount) || 0), 0)
    const rem = Math.max(0, (Math.round(Number(row.amount)) || 0) - paid)
    setPayCash('0')
    setPayOnline(rem > 0 ? String(rem) : '0')
    setPayOpen(true)
  }

  function onAddPayment() {
    if (!payRow) return
    setPayBusy(true)
    try {
      const c = parseAmt(payCash)
      const o = parseAmt(payOnline)
      const n = c + o
      if (n <= 0) {
        toast.error('Enter cash and/or online so the total is greater than zero')
        return
      }
      if (n > payRemaining) {
        toast.error('Total cannot exceed the remaining balance')
        return
      }
      const atIso = payAt ? new Date(payAt).toISOString() : new Date().toISOString()
      recordExpensePayment({
        expenseId: payRow.id,
        amount: n,
        cashOut: c,
        onlineOut: o,
        at: atIso,
        note: payNote,
      })
      toast.success('Payment recorded')
      const e = listExpenses({}).find((x) => x.id === payRow.id)
      const newPaid = listExpensePayments(payRow.id).reduce((s, p) => s + (Number(p.amount) || 0), 0)
      const need = Math.round(Number(e?.amount)) || 0
      const nextRem = Math.max(0, need - newPaid)
      setPayCash('0')
      setPayOnline(nextRem > 0 ? String(nextRem) : '0')
      setPayNote('')
    } catch (e) {
      toast.error(e?.message || 'Could not record payment')
    } finally {
      setPayBusy(false)
    }
  }

  const categoryColumns = useMemo(
    () => [
      { key: 'name', header: 'Name', sortable: true },
      {
        key: 'sortOrder',
        header: 'Order',
        sortable: true,
        render: (r) => <span className="font-mono text-xs text-muted">{r.sortOrder}</span>,
      },
      {
        key: 'active',
        header: 'Status',
        sortable: true,
        align: 'center',
        render: (r) => (
          <span
            className={`inline-flex rounded-md px-2 py-px text-[11px] font-bold leading-tight ${
              r.active
                ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/25'
                : 'bg-slate-100/90 text-muted ring-1 ring-slate-200/80'
            }`}
          >
            {r.active ? 'Active' : 'Archived'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        tdClassName: 'w-[1%] max-w-[min(100%,24rem)]',
        render: (r) => (
          <div className="inline-flex max-w-full flex-nowrap items-center justify-end gap-0.5 overflow-x-auto sm:gap-1">
            <button
              type="button"
              className="app-btn-secondary shrink-0 px-2 py-0.5 text-xs leading-tight"
              onClick={() => openCatView(r)}
            >
              View
            </button>
            <button
              type="button"
              className="app-btn-secondary shrink-0 px-2 py-0.5 text-xs leading-tight"
              onClick={() => openCatEdit(r)}
            >
              Edit
            </button>
            <button
              type="button"
              className="app-btn-secondary shrink-0 px-2 py-0.5 text-xs leading-tight"
              onClick={() => moveExpenseCategory(r.id, 'up')}
              title="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              className="app-btn-secondary shrink-0 px-2 py-0.5 text-xs leading-tight"
              onClick={() => moveExpenseCategory(r.id, 'down')}
              title="Move down"
            >
              ↓
            </button>
            <button
              type="button"
              className="app-btn-ghost shrink-0 px-2 py-0.5 text-xs leading-tight text-danger hover:bg-danger-soft"
              onClick={() => setConfirm({ type: 'cat', row: r })}
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [],
  )

  const expenseColumns = useMemo(
    () => [
      {
        key: 'at',
        header: 'Date',
        sortable: true,
        render: (r) => formatDay(r.at),
      },
      {
        key: 'categoryId',
        header: 'Category',
        sortable: true,
        render: (r) => categoryById[r.categoryId]?.name || '—',
      },
      {
        key: 'supplierId',
        header: 'Supplier',
        render: (r) => {
          if (!r.supplierId) return <span className="text-muted">—</span>
          const s = supplierById[r.supplierId]
          if (!s) return '—'
          return (
            <div className="min-w-0 max-w-[11rem]">
              <div className="truncate font-medium" title={s.name}>
                {s.name}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted">
                {s.supplierType === 'local' ? 'Local' : 'Wholesale'}
              </div>
            </div>
          )
        },
      },
      {
        key: 'note',
        header: 'Description',
        render: (r) => {
          if (!r.note) return '—'
          const match = r.note.match(/^(Exchange|Buy old device):\s*(.*)$/i)
          if (match) {
            const [_, type, rest] = match
            const isEx = type.toLowerCase() === 'exchange'
            return (
              <div className="flex items-center gap-1.5 min-w-0" title={r.note}>
                <span
                  className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider leading-none ${
                    isEx
                      ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-amber-100 text-amber-700 ring-1 ring-amber-200'
                  }`}
                >
                  {type}
                </span>
                <span className="truncate text-sm text-ink">{rest}</span>
              </div>
            )
          }
          return <span className="max-w-[10rem] truncate" title={r.note}>{r.note}</span>
        },
      },
      {
        key: 'amount',
        header: 'Bill',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => formatInr(r.amount),
      },
      {
        key: 'pending',
        header: 'Pending',
        sortable: true,
        align: 'right',
        tdClassName: 'tabular-nums',
        render: (r) => {
          if ((r.note || '').toLowerCase().startsWith('exchange:')) {
            return <span className="text-muted text-xs">—</span>
          }
          const need = Math.round(Number(r.amount)) || 0
          const paid = paidByExpense.get(r.id) || 0
          const left = Math.max(0, need - paid)
          return <span className={left > 0 ? 'font-medium text-amber-900' : 'text-emerald-800'}>{formatInr(left)}</span>
        },
      },
      {
        key: 'paid',
        header: 'Status',
        sortable: true,
        align: 'center',
        render: (r) => {
          if ((r.note || '').toLowerCase().startsWith('exchange:')) {
            return <span className="text-muted text-xs">—</span>
          }
          return (
            <span
              className={`inline-flex rounded-md px-2 py-px text-[11px] font-bold leading-tight ${
                r.paid
                  ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/25'
                  : 'bg-amber-500/12 text-amber-900 ring-1 ring-amber-500/25'
              }`}
            >
              {r.paid ? 'Paid' : 'Unpaid'}
            </span>
          )
        },
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        tdClassName: 'w-[1%] max-w-[min(100%,28rem)]',
        render: (r) => (
          <div className="inline-flex max-w-full flex-nowrap items-center justify-end gap-0.5 overflow-x-auto sm:gap-1">
            <button
              type="button"
              className="app-btn-secondary shrink-0 px-2 py-0.5 text-xs leading-tight"
              onClick={() => openExpView(r)}
            >
              View
            </button>
            {!r.isDirectSupplierPayment && (
              <button
                type="button"
                className="app-btn-secondary shrink-0 px-2 py-0.5 text-xs leading-tight"
                onClick={() => openExpEdit(r)}
              >
                Edit
              </button>
            )}
            {!r.isDirectSupplierPayment && (
              <button
                type="button"
                className="app-btn-ghost shrink-0 px-2 py-0.5 text-xs leading-tight text-danger hover:bg-danger-soft"
                onClick={() => setConfirm({ type: 'exp', row: r })}
              >
                Delete
              </button>
            )}
          </div>
        ),
      },
    ],
    [categoryById, supplierById, paidByExpense],
  )

  function onSortCat(key) {
    if (catSortKey !== key) {
      setCatSortKey(key)
      setCatSortDir('asc')
    } else {
      setCatSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    }
  }

  function onSortExp(key) {
    if (expSortKey !== key) {
      setExpSortKey(key)
      setExpSortDir(key === 'at' || key === 'amount' || key === 'paid' || key === 'pending' ? 'desc' : 'asc')
    } else {
      setExpSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button type="button" className="app-btn-secondary w-full sm:w-auto" onClick={openCatCreate}>
              New category
            </button>
            <button type="button" className="app-btn-primary w-full sm:w-auto" onClick={openExpCreate}>
              New expense
            </button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Unpaid in current list</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">{formatInr(pendingTotal)}</div>
        </div>
        <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Total rows</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">{sortedExpenses.length}</div>
        </div>
        <div className="app-glass-panel rounded-2xl border border-white/50 p-4 shadow-lift-sm sm:col-span-2 lg:col-span-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Workspace balances</div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink">
            <span>
              <span className="text-muted">Cash: </span>
              <span className="font-bold tabular-nums">{formatInr(workspaceBalance.cash)}</span>
            </span>
            <span>
              <span className="text-muted">Online: </span>
              <span className="font-bold tabular-nums">{formatInr(workspaceBalance.online)}</span>
            </span>
          </div>
        </div>
      </div>

      <SectionCard
        eyebrow="Setup"
        title="Expense categories"
        description="Create buckets like rent, utilities, and payroll. Reorder with the arrow buttons."
      >
        <div className="app-glass-panel grid gap-3 p-4 sm:grid-cols-3">
          <label className="block sm:col-span-2">
            <span className="app-label">Search</span>
            <input
              className="app-input"
              value={catQ}
              onChange={(e) => {
                setCatQ(e.target.value)
                setCatPage(1)
              }}
              placeholder="Category name…"
            />
          </label>
          <label className="block">
            <span className="app-label">Status</span>
            <select
              className="app-input"
              value={catStatus}
              onChange={(e) => {
                setCatStatus(e.target.value)
                setCatPage(1)
              }}
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Archived</option>
            </select>
          </label>
        </div>

        <DataTable
          columns={categoryColumns}
          rows={categoryPageRows}
          getRowKey={(r) => r.id}
          sortKey={catSortKey}
          sortDir={catSortDir}
          onSort={onSortCat}
          emptyTitle="No categories"
          emptyDescription="Add a category, then create expenses under it."
        />

        {sortedCategories.length > 0 ? (
          <div className="app-table-shell overflow-hidden">
            <Pagination page={safeCatPage} pageSize={PAGE_SIZE} total={sortedCategories.length} onChange={setCatPage} />
          </div>
        ) : null}
      </SectionCard>

      <SectionCard
        eyebrow="Ledger"
        title="Expenses"
        description="Filter by supplier type or pending status. Open Payments to split cash/online; workspace totals update when you pay. Delete reverses those payments to the same cash/online pots."
      >
        <div className="app-glass-panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block sm:col-span-2 lg:col-span-1">
            <span className="app-label">Search</span>
            <input
              className="app-input"
              value={expQ}
              onChange={(e) => {
                setExpQ(e.target.value)
                setExpPage(1)
              }}
              placeholder="Description…"
            />
          </label>
          <label className="block">
            <span className="app-label">Category</span>
            <select
              className="app-input"
              value={expCategoryId}
              onChange={(e) => {
                setExpCategoryId(e.target.value)
                setExpPage(1)
              }}
            >
              <option value="">All</option>
              {allExpenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="app-label">Payment</span>
            <select
              className="app-input"
              value={expStatus}
              onChange={(e) => {
                setExpStatus(e.target.value)
                setExpPage(1)
              }}
            >
              <option value="">All</option>
              <option value="pending">Unpaid</option>
              <option value="paid">Paid</option>
            </select>
          </label>
          <label className="block">
            <span className="app-label">Payee</span>
            <select
              className="app-input"
              value={expPayee}
              onChange={(e) => {
                setExpPayee(e.target.value)
                setExpPage(1)
              }}
            >
              <option value="">All</option>
              <option value="wholesale">Wholesale supplier</option>
              <option value="local">Local supplier</option>
              <option value="none">No supplier</option>
            </select>
          </label>
        </div>

        <DataTable
          columns={expenseColumns}
          rows={expensePageRows}
          getRowKey={(r) => r.id}
          sortKey={expSortKey}
          sortDir={expSortDir}
          onSort={onSortExp}
          emptyTitle="No expenses"
          emptyDescription="Add an expense and assign it to a category."
        />

        {sortedExpenses.length > 0 ? (
          <div className="app-table-shell overflow-hidden">
            <Pagination page={safeExpPage} pageSize={PAGE_SIZE} total={sortedExpenses.length} onChange={setExpPage} />
          </div>
        ) : null}
      </SectionCard>

      <Modal
        open={catOpen}
        title={catMode === 'view' ? 'Category' : catEditing ? 'Edit category' : 'New category'}
        description={catMode === 'view' ? 'Read-only details.' : 'Names should be short and easy to pick when logging bills.'}
        onClose={() => setCatOpen(false)}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary w-full sm:w-auto"
              onClick={() => setCatOpen(false)}
              disabled={catBusy}
            >
              {catMode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {catMode !== 'view' ? (
              <button
                type="button"
                className="app-btn-primary w-full sm:w-auto"
                onClick={onSaveCategory}
                disabled={catBusy}
              >
                {catBusy ? 'Saving…' : 'Save'}
              </button>
            ) : null}
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="app-label">Name</span>
            <input
              className="app-input"
              value={catForm.name}
              readOnly={catMode === 'view'}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            />
            {catErrors.name ? <div className="mt-1 text-xs text-danger">{catErrors.name}</div> : null}
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              disabled={catMode === 'view'}
              checked={catForm.active}
              onChange={(e) => setCatForm({ ...catForm, active: e.target.checked })}
            />
            Active (available when adding expenses)
          </label>
        </div>
      </Modal>

      <Modal
        open={expOpen}
        title={
          expMode === 'view' ? 'Expense' : expEditing ? 'Edit expense' : 'New expense'
        }
        description={
          expMode === 'view' ? 'Full record for this line item.' : 'Use the date the expense was incurred.'
        }
        onClose={() => {
          setExpOpen(false)
          setExpCreateBaseline(null)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary w-full sm:w-auto"
              onClick={() => {
                setExpOpen(false)
                setExpCreateBaseline(null)
              }}
              disabled={expBusy}
            >
              {expMode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {expMode !== 'view' ? (
              <button
                type="button"
                className="app-btn-primary w-full sm:w-auto"
                onClick={onSaveExpense}
                disabled={expBusy}
              >
                {expBusy ? 'Saving…' : 'Save'}
              </button>
            ) : null}
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block">
            <span className="app-label">Category</span>
            <select
              className="app-input"
              value={expForm.categoryId}
              disabled={expMode === 'view'}
              onChange={(e) => {
                const val = e.target.value
                if (val === '__new__') {
                  openCatCreate()
                  return
                }
                setExpForm({ 
                  ...expForm, 
                  categoryId: val, 
                  supplierId: val === '__supplier__' ? expForm.supplierId : '' 
                })
              }}
            >
              <option value="">Select…</option>
              {expenseCategoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__supplier__">Supplier</option>
              <option value="__new__">+ Add new category</option>
            </select>
            {expErrors.categoryId ? <div className="mt-1 text-xs text-danger">{expErrors.categoryId}</div> : null}
          </label>
          
          {expForm.categoryId === '__supplier__' && (
            <label className="block">
              <span className="app-label">Supplier (wholesale or local)</span>
              <select
                className="app-input"
                disabled={expMode === 'view'}
                value={expForm.supplierId || ''}
                onChange={(e) => {
                  setExpForm({ ...expForm, supplierId: e.target.value })
                }}
              >
                <option value="">— None —</option>
                <optgroup label="Wholesale">
                  {wholesaleOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {supplierOptionLabel(s)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Local">
                  {localOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {supplierOptionLabel(s)}
                    </option>
                  ))}
                </optgroup>
                {orphanSelectedSupplier ? (
                  <optgroup label="Other (archived or inactive)">
                    <option value={orphanSelectedSupplier.id}>
                      {supplierOptionLabel(orphanSelectedSupplier)} (
                      {orphanSelectedSupplier.supplierType === 'local' ? 'Local' : 'Wholesale'})
                    </option>
                  </optgroup>
                ) : null}
              </select>
              {expErrors.supplierId ? <div className="mt-1 text-xs text-danger">{expErrors.supplierId}</div> : null}
              <p className="mt-1 text-xs text-muted">Choose a supplier from your Suppliers page; their type (wholesale vs local) is set there.</p>
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">Amount (INR)</span>
              <input
                className="app-input"
                value={expForm.amount}
                readOnly={expMode === 'view'}
                onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                inputMode="decimal"
              />
              {expErrors.amount ? <div className="mt-1 text-xs text-danger">{expErrors.amount}</div> : null}
            </label>
            <label className="block">
              <span className="app-label">Date</span>
              <input
                type="date"
                className="app-input"
                value={expForm.at}
                readOnly={expMode === 'view'}
                onChange={(e) => setExpForm({ ...expForm, at: e.target.value })}
              />
              {expErrors.at ? <div className="mt-1 text-xs text-danger">{expErrors.at}</div> : null}
            </label>
          </div>
          {expMode === 'create' && (
            <div className="space-y-3 rounded-xl border border-white/50 bg-white/30 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="app-label">Paid Cash (INR)</span>
                  <input
                    className="app-input"
                    value={expForm.settleCash ?? '0'}
                    onChange={(e) => setExpForm({ ...expForm, settleCash: e.target.value })}
                    inputMode="numeric"
                  />
                </label>
                <label className="block">
                  <span className="app-label">Paid Online (INR)</span>
                  <input
                    className="app-input"
                    value={expForm.settleOnline ?? '0'}
                    onChange={(e) => setExpForm({ ...expForm, settleOnline: e.target.value })}
                    inputMode="numeric"
                  />
                </label>
              </div>
              {expErrors.settle ? <div className="mt-1 text-xs text-danger">{expErrors.settle}</div> : null}
            </div>
          )}
          <label className="block">
            <span className="app-label">Description</span>
            <input
              className="app-input"
              value={expForm.note}
              readOnly={expMode === 'view'}
              onChange={(e) => setExpForm({ ...expForm, note: e.target.value })}
              placeholder="Optional note"
            />
          </label>
          {expMode === 'view' && expEditing ? (
            <div className="space-y-3 rounded-xl border border-white/60 bg-white/40 p-3 text-sm">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">Summary</div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-ink">
                  <span>
                    <span className="text-muted">Settled: </span>
                    {formatInr(viewExpensePayments.reduce((s, p) => s + (Number(p.amount) || 0), 0))}
                  </span>
                  <span>
                    <span className="text-muted">Of bill: </span>
                    {formatInr(expEditing.amount)}
                  </span>
                  <span>
                    <span className="text-muted">Pending: </span>
                    {formatInr(
                      Math.max(
                        0,
                        (Math.round(Number(expEditing.amount)) || 0) -
                          viewExpensePayments.reduce((s, p) => s + (Number(p.amount) || 0), 0),
                      ),
                    )}
                  </span>
                </div>
                {expEditing.supplierId && supplierById[expEditing.supplierId] ? (
                  <p className="mt-2 text-ink">
                    <span className="text-muted">Supplier: </span>
                    <span className="font-medium">{supplierById[expEditing.supplierId].name}</span>
                    <span className="ml-2 text-xs font-bold uppercase tracking-wider text-muted">
                      ({supplierById[expEditing.supplierId].supplierType === 'local' ? 'Local' : 'Wholesale'})
                    </span>
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-muted">No supplier linked</p>
                )}
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">Pay history</div>
                {viewExpensePayments.length === 0 ? (
                  <p className="mt-1 text-muted">No payments yet. Use Payments in the list to add one.</p>
                ) : (
                  <div className="app-table-shell mt-2 max-h-48 overflow-auto overflow-x-auto">
                    <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-muted">
                          <th className="py-1.5 pr-2 font-semibold">Date</th>
                          <th className="py-1.5 pr-2 text-right font-semibold">Amount</th>
                          <th className="py-1.5 pr-2 text-right font-semibold">Cash</th>
                          <th className="py-1.5 pr-2 text-right font-semibold">Online</th>
                          <th className="py-1.5 font-semibold">Note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...viewExpensePayments]
                          .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
                          .map((p) => (
                            <tr key={p.id} className="border-b border-slate-100/80">
                              <td className="py-1.5 pr-2 text-ink">{formatWhen(p.at)}</td>
                              <td className="py-1.5 pr-2 text-right font-medium tabular-nums">{formatInr(p.amount)}</td>
                              <td className="py-1.5 pr-2 text-right tabular-nums">{formatInr(p.cashOut ?? 0)}</td>
                              <td className="py-1.5 pr-2 text-right tabular-nums">{formatInr(p.onlineOut ?? 0)}</td>
                              <td className="max-w-[8rem] truncate py-1.5" title={p.note || undefined}>
                                {p.note || '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
          {expMode === 'edit' ? (
            <>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={Boolean(expForm.paid)}
                  onChange={(e) => {
                    const paid = e.target.checked
                    if (!expEditing) return
                    if (paid) {
                      const paidSo = listExpensePayments(expEditing.id).reduce((s, p) => s + (Number(p.amount) || 0), 0)
                      const need = Math.round(Number(String(expForm.amount).replace(/,/g, ''))) || 0
                      const rem = Math.max(0, need - paidSo)
                      setExpForm({
                        ...expForm,
                        paid: true,
                        settleCash: '0',
                        settleOnline: rem > 0 ? String(rem) : '0',
                      })
                    } else {
                      setExpForm({ ...expForm, paid: false, settleCash: '0', settleOnline: '0' })
                    }
                  }}
                />
                Mark as paid
              </label>
              {expForm.paid && editPaymentRemain > 0 ? (
                <div className="space-y-3 rounded-xl border border-white/50 bg-white/30 p-3">
                  <p className="text-xs text-muted">
                    Still due: {formatInr(editPaymentRemain)}. Split between cash and online; they must add up to this amount.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="app-label">Cash (INR)</span>
                      <input
                        className="app-input"
                        value={expForm.settleCash ?? '0'}
                        onChange={(e) => setExpForm({ ...expForm, settleCash: e.target.value })}
                        inputMode="numeric"
                      />
                    </label>
                    <label className="block">
                      <span className="app-label">Online (INR)</span>
                      <input
                        className="app-input"
                        value={expForm.settleOnline ?? '0'}
                        onChange={(e) => setExpForm({ ...expForm, settleOnline: e.target.value })}
                        inputMode="numeric"
                      />
                    </label>
                  </div>
                  {expErrors.settle ? <div className="text-xs text-danger">{expErrors.settle}</div> : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={payOpen}
        title="Payments"
        description={
          payRowLive
            ? `Bill: ${formatInr(payRowLive.amount)} · Settled: ${formatInr(totalPaidOnExpense)} · Remaining: ${formatInr(payRemaining)}${
                payRowLive.note ? ` — ${payRowLive.note}` : ''
              }`
            : ''
        }
        onClose={() => {
          setPayOpen(false)
          setPayRow(null)
        }}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="app-btn-secondary w-full sm:w-auto"
              onClick={() => {
                setPayOpen(false)
                setPayRow(null)
              }}
            >
              Close
            </button>
          </div>
        }
      >
        {payRow ? (
          <div className="space-y-5">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted">Pay history</div>
              {paymentHistoryChrono.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No payments recorded for this expense yet.</p>
              ) : (
                <div className="app-table-shell mt-2 max-h-56 overflow-auto">
                  <table className="w-full min-w-[32rem] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-200/90 text-xs text-muted">
                        <th className="py-2 pr-2 font-semibold">Date and time</th>
                        <th className="w-[1%] py-2 pr-2 text-right font-semibold">Amount</th>
                        <th className="py-2 pr-2 text-right font-semibold">Cash</th>
                        <th className="py-2 pr-2 text-right font-semibold">Online</th>
                        <th className="py-2 font-semibold">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentHistoryChrono.map((p) => (
                        <tr key={p.id} className="border-b border-slate-100/90">
                          <td className="py-2 pr-2 text-ink">{formatWhen(p.at)}</td>
                          <td className="py-2 pr-2 text-right font-medium tabular-nums">{formatInr(p.amount)}</td>
                          <td className="py-2 pr-2 text-right tabular-nums">{formatInr(p.cashOut ?? 0)}</td>
                          <td className="py-2 pr-2 text-right tabular-nums">{formatInr(p.onlineOut ?? 0)}</td>
                          <td className="max-w-[10rem] truncate py-2" title={p.note || undefined}>
                            {p.note || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {payRemaining > 0 ? (
              <div className="rounded-xl border border-white/50 bg-gradient-to-b from-white/50 to-white/20 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-muted">Add payment</div>
                <p className="mt-1 text-xs text-muted">
                  Remaining: {formatInr(payRemaining)}. Enter cash and/or online; the sum is this payment. Partial payments are
                  allowed.
                </p>
                <div className="mt-2 text-sm font-medium tabular-nums text-ink">
                  This payment total: {formatInr(payTotalDraft)}
                  {payTotalDraft > payRemaining ? (
                    <span className="ml-2 text-xs font-normal text-danger">exceeds remaining</span>
                  ) : null}
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="app-label">Cash (INR)</span>
                    <input
                      className="app-input"
                      value={payCash}
                      onChange={(e) => setPayCash(e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                  <label className="block">
                    <span className="app-label">Online (INR)</span>
                    <input
                      className="app-input"
                      value={payOnline}
                      onChange={(e) => setPayOnline(e.target.value)}
                      inputMode="numeric"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="app-label">Paid at</span>
                    <input
                      type="datetime-local"
                      className="app-input"
                      value={payAt}
                      onChange={(e) => setPayAt(e.target.value)}
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="app-label">Note (optional)</span>
                    <input
                      className="app-input"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="e.g. reference, invoice"
                    />
                  </label>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="app-btn-primary"
                    onClick={onAddPayment}
                    disabled={payBusy}
                  >
                    {payBusy ? 'Saving…' : 'Add payment'}
                  </button>
                  <button
                    type="button"
                    className="app-btn-secondary"
                    onClick={() => {
                      setPayCash('0')
                      setPayOnline(String(payRemaining))
                    }}
                    disabled={payBusy || payRemaining <= 0}
                  >
                    Use full remaining (online)
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-emerald-800">This bill is fully paid. History is above.</p>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.type === 'cat' ? 'Delete category?' : 'Delete expense?'}
        description={
          confirm?.type === 'cat' && confirm.row
            ? `This will remove “${confirm.row.name}” if it is not used.`
            : confirm?.type === 'exp' && confirm.row
              ? (() => {
                  const { cash, online } = getExpenseDeleteRefundBreakdown(confirm.row.id)
                  if (cash <= 0 && online <= 0) {
                    return 'This removes the bill from the list. It was not paid (or had no payment rows), so workspace cash/online are unchanged.'
                  }
                  const bits = []
                  if (cash > 0) bits.push(`cash +${formatInr(cash)}`)
                  if (online > 0) bits.push(`online +${formatInr(online)}`)
                  return `Recorded payments for this bill will be reversed: workspace balances increase by ${bits.join(' and ')} (same split as when you paid).`
                })()
              : confirm?.row
                ? 'This will remove the expense from the ledger.'
                : ''
        }
        danger
        busy={deleteBusy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return
          if (confirm.type === 'cat' && confirm.row) {
            setDeleteBusy(true)
            try {
              deleteExpenseCategory(confirm.row.id)
              toast.success('Category deleted')
              setConfirm(null)
            } catch (e) {
              toast.error(e?.message || 'Could not delete')
            } finally {
              setDeleteBusy(false)
            }
            return
          }
          if (confirm.type === 'exp' && confirm.row) {
            setDeleteBusy(true)
            try {
              const { refund } = deleteExpense(confirm.row.id)
              const parts = []
              if (refund.cash > 0) parts.push(`Cash +${formatInr(refund.cash)}`)
              if (refund.online > 0) parts.push(`Online +${formatInr(refund.online)}`)
              toast.success(parts.length ? `Deleted. ${parts.join(' · ')}` : 'Expense deleted')
              setConfirm(null)
            } catch (e) {
              toast.error(e?.message || 'Could not delete')
            } finally {
              setDeleteBusy(false)
            }
          }
        }}
      />
    </div>
  )
}
