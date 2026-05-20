import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Modal } from '../components/ui/Modal'
import { DateRangeToolbar } from '../components/DateRangeToolbar'
import { KpiCard } from '../components/KpiCard'
import { SectionCard } from '../components/SectionCard'
import { useDateRange } from '../contexts/DateRangeContext'
import { useStore } from '../hooks/useStore'
import { formatInr, formatNumber } from '../lib/format'
import {
  breakdownByBrand,
  breakdownByCategory,
  dashboardDetailedBalanceSheet,
  dashboardSalesBreakdown,
  getOpenBalance,
  setOpenBalance,
  getCashAndOnlineBalance,
  getWorkspaceLedgerCashOnline,
  getBalanceAdjustments,
  setBalanceAdjustments,
} from '../lib/store'

function parseAmt(v) {
  const n = Number(String(v || '').replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n) : 0
}

const SHOP_NAME = 'Mobile Shop'

function formatPeriodForPdf(fromIso, toIso) {
  try {
    const a = new Date(`${fromIso}T12:00:00`).toLocaleDateString('en-IN', { dateStyle: 'long' })
    const b = new Date(`${toIso}T12:00:00`).toLocaleDateString('en-IN', { dateStyle: 'long' })
    if (fromIso === toIso) return a
    return `${a} – ${b}`
  } catch {
    return `${fromIso} – ${toIso}`
  }
}

/** Date/time for ledger: one line to keep row height low. */
function SheetDateCell({ iso, oneLine }) {
  let d
  try {
    d = new Date(iso)
  } catch {
    return <span className="text-muted">—</span>
  }
  if (Number.isNaN(d.getTime())) return <span className="text-muted">—</span>
  const day = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  if (oneLine) {
    return (
      <span className="inline-block whitespace-nowrap text-[11px] leading-tight text-muted">
        <span className="font-medium text-ink/90">{day}</span>
        <span className="text-slate-400">, </span>
        <span>{time}</span>
      </span>
    )
  }
  return (
    <div className="flex flex-col gap-0.5">
      <span className="whitespace-nowrap text-xs font-medium text-ink">{day}</span>
      <span className="whitespace-nowrap text-[11px] text-muted">{time}</span>
    </div>
  )
}

export function Dashboard() {
  const snap = useStore()
  const { range, presetLabel } = useDateRange()

  const metrics = useMemo(() => {
    void snap
    return dashboardSalesBreakdown(range.from, range.to)
  }, [snap, range.from, range.to])

  const [openBalanceDraft, setOpenBalanceDraft] = useState(() => String(getOpenBalance(range.from)))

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

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjCash, setAdjCash] = useState('0')
  const [adjOnline, setAdjOnline] = useState('0')
  const [adjNote, setAdjNote] = useState('')
  const [adjBusy, setAdjBusy] = useState(false)

  function openAdjust() {
    setAdjCash(String(balance.cash))
    setAdjOnline(String(balance.online))
    setAdjNote(adjustments.note || '')
    setAdjustOpen(true)
  }

  function onSaveAdjust() {
    setAdjBusy(true)
    try {
      const desiredCash = parseAmt(adjCash)
      const desiredOnline = parseAmt(adjOnline)
      const newCashAdj = desiredCash - ledger.cash
      const newOnlineAdj = desiredOnline - ledger.online
      setBalanceAdjustments({ cash: newCashAdj, online: newOnlineAdj, note: adjNote })
      toast.success('Workspace balances updated')
      setAdjustOpen(false)
    } catch (err) {
      toast.error(err?.message || 'Could not save')
    } finally {
      setAdjBusy(false)
    }
  }

  const adjPreview = {
    cash: parseAmt(adjCash),
    online: parseAmt(adjOnline),
  }

  useEffect(() => {
    setOpenBalanceDraft(String(getOpenBalance(range.from)))
  }, [snap, range.from])

  function commitOpenBalance() {
    const raw = String(openBalanceDraft).replace(/,/g, '').trim()
    const n = Number(raw)
    if (Number.isFinite(n)) {
      setOpenBalance(n, range.from)
      setOpenBalanceDraft(String(n))
    } else {
      setOpenBalanceDraft(String(getOpenBalance(range.from)))
    }
  }

  const byCat = useMemo(() => {
    void snap
    return breakdownByCategory(range.from, range.to)
  }, [snap, range.from, range.to])
  const byBrand = useMemo(() => {
    void snap
    return breakdownByBrand(range.from, range.to)
  }, [snap, range.from, range.to])

  const profitSheet = useMemo(() => {
    const sales = Math.round(Number(metrics.revenue) || 0)
    const service = Math.round(Number(metrics.serviceIncome) || 0)
    const expenses = Math.round(Number(metrics.expensesTotal) || 0)
    const totalProfit = sales + service - expenses
    return { sales, service, expenses, totalProfit }
  }, [metrics.revenue, metrics.serviceIncome, metrics.expensesTotal])

  const detailSheet = useMemo(
    () => {
      void snap
      return dashboardDetailedBalanceSheet(range.from, range.to)
    },
    [snap, range.from, range.to],
  )
  const detailTotals = useMemo(() => {
    const salesSum = detailSheet.saleLines.reduce((s, r) => s + r.amount, 0)
    const serviceSum = detailSheet.serviceLines.reduce((s, r) => s + r.amount, 0)
    const expenseSum = detailSheet.expenseLines.reduce((s, r) => s + r.amount, 0)
    return { salesSum, serviceSum, expenseSum }
  }, [detailSheet])

  /** Single chronological ledger: each line posts to one of Sales / Service / Expenses. */
  const unifiedDetailRows = useMemo(() => {
    const rows = []
    for (const r of detailSheet.saleLines) {
      rows.push({
        id: `sale_${r.id}`,
        rowKind: 'sale',
        at: r.at,
        details: r.productName,
        detailsMeta: r.detailSubtitle || null,
        party: r.customerName || null,
        qty: r.qty,
        sales: r.amount,
        service: null,
        expenses: null,
      })
    }
    for (const r of detailSheet.serviceLines) {
      rows.push({
        id: `svc_${r.id}`,
        rowKind: 'service',
        at: r.at,
        details: r.particularsTitle,
        party: r.particularsSub || null,
        qty: null,
        sales: null,
        service: r.amount,
        expenses: null,
      })
    }
    for (const r of detailSheet.expenseLines) {
      rows.push({
        id: `exp_${r.id}`,
        rowKind: 'expense',
        at: r.at,
        details: r.label,
        party: null,
        expenseSource: r.source,
        qty: null,
        sales: null,
        service: null,
        expenses: r.amount,
      })
    }
    rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    return rows
  }, [detailSheet])

  const rowsWithBalance = useMemo(() => {
    const opening = getOpenBalance(range.from)
    let b = opening
    const reversed = [...unifiedDetailRows].reverse()
    const withB = reversed.map((r) => {
      b += (r.sales || 0) + (r.service || 0) - (r.expenses || 0)
      return { ...r, runningBalance: b }
    })
    
    const sortedDesc = withB.reverse()
    const grouped = []
    let lastDate = null
    
    for (const r of sortedDesc) {
      const dStr = r.at.slice(0, 10)
      if (dStr !== lastDate) {
        grouped.push({
          id: `day_open_${dStr}`,
          rowKind: 'day_opening',
          at: dStr,
          dayBalance: getOpenBalance(dStr),
        })
        lastDate = dStr
      }
      grouped.push(r)
    }
    return grouped
  }, [unifiedDetailRows, range.from])

  const detailLineProfit = detailTotals.salesSum + detailTotals.serviceSum - detailTotals.expenseSum

  const exportBalanceSheetPdf = useCallback(async () => {
    try {
      const { downloadDetailedBalanceSheetPdf } = await import('../lib/detailedBalanceSheetPdf')
      downloadDetailedBalanceSheetPdf({
        shopName: SHOP_NAME,
        periodLabel: formatPeriodForPdf(range.from, range.to),
        presetLabel,
        rows: unifiedDetailRows,
        totals: detailTotals,
        netProfit: detailLineProfit,
      })
      toast.success('PDF downloaded')
    } catch (e) {
      toast.error(e?.message || 'Could not create PDF')
    }
  }, [unifiedDetailRows, detailTotals, detailLineProfit, range.from, range.to, presetLabel])

  return (
    <div className="space-y-8">
      <DateRangeToolbar />

      <div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="app-glass-panel flex flex-col justify-between rounded-2xl border border-white/50 p-4 shadow-lift-sm sm:min-h-[7.5rem]">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Workspace cash (total)</div>
              <p className="mt-0.5 text-xs text-muted">After supplier & expense payments, with optional correction</p>
              <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">{formatInr(balance.cash)}</div>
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
            </div>
          </div>
        </div>
        {adjustments.note ? (
          <p className="mt-3 text-sm text-muted">
            <span className="font-semibold text-ink/80">Correction note: </span>
            {adjustments.note}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title="Open balance"
          value="—"
          hint="Editable — saved locally on this device"
          variant="warning"
          editable
          editValue={openBalanceDraft}
          onEditChange={setOpenBalanceDraft}
          onEditCommit={commitOpenBalance}
          editInputMode="text"
        />
        <KpiCard
          title="Accessories total sales amount"
          value={formatInr(metrics.accessoriesSales)}
          hint="Accessories category — stock sales & billed lines tagged Accessories"
        />
        <KpiCard
          title="Mobiles sales total amount"
          value={formatInr(metrics.mobilesSales)}
          hint="Phones category — from product master or bill line type"
        />
        <KpiCard
          title="Expenses"
          value={formatInr(metrics.expensesTotal)}
          hint="Sale-line expenses + shop payments recorded in range"
          variant="brand"
        />
        <KpiCard
          title="Service total amount"
          value={formatInr(metrics.serviceIncome)}
          hint="Service and other income rows recorded in selected range"
          variant="success"
        />
      </div>

      <SectionCard
        eyebrow="Profit"
        title="Profit balance sheet"
        description="Selected date range: product sales, service income, expenses, and resulting profit."
      >
        <div className="overflow-x-auto rounded-xl border border-white/50">
          <table className="min-w-full text-sm">
            <thead className="bg-white/40 text-left">
              <tr className="text-xs uppercase tracking-wider text-muted">
                <th className="px-3 py-2 text-right">Sales</th>
                <th className="px-3 py-2 text-right">Service</th>
                <th className="px-3 py-2 text-right">Expenses</th>
                <th className="px-3 py-2 text-right">Total profit (+/-)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-white/40">
                <td className="px-3 py-2.5 text-right tabular-nums font-medium text-ink">{formatInr(profitSheet.sales)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums font-medium text-ink">{formatInr(profitSheet.service)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums font-medium text-ink">{formatInr(profitSheet.expenses)}</td>
                <td
                  className={`px-3 py-2.5 text-right tabular-nums font-bold ${profitSheet.totalProfit >= 0 ? 'text-emerald-700' : 'text-danger'}`}
                >
                  {profitSheet.totalProfit >= 0 ? '+' : '-'}
                  {formatInr(Math.abs(profitSheet.totalProfit))}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        eyebrow="Detail"
        title="Detailed balance sheet"
        description="Columns separate kind, line detail, and party (customer / supplier). Amounts sit only in the matching column."
      >
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="app-btn-secondary py-2 text-sm" onClick={exportBalanceSheetPdf}>
            Export PDF
          </button>
        </div>
        <div className="app-table-shell overflow-hidden">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-slate-200/70 bg-slate-50/40 px-3 py-2 text-[12px] sm:gap-x-6">
            <span className="text-muted">
              <span className="font-semibold tabular-nums text-ink">{unifiedDetailRows.length}</span> lines
            </span>
            <span className="text-muted">
              Sales <span className="font-semibold tabular-nums text-sky-800">{formatInr(detailTotals.salesSum)}</span>
            </span>
            <span className="text-muted">
              Service <span className="font-semibold tabular-nums text-emerald-800">{formatInr(detailTotals.serviceSum)}</span>
            </span>
            <span className="text-muted">
              Exp. <span className="font-semibold tabular-nums text-rose-800">{formatInr(detailTotals.expenseSum)}</span>
            </span>

          </div>

          <div className="max-h-[min(56vh,520px)] overflow-x-auto overflow-y-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[780px] table-fixed border-collapse text-[13px]">
              <colgroup>
                <col className="w-[10.5rem]" />
                <col className="w-[4.75rem]" />
                <col />
                <col className="w-[9.5rem]" />
                <col className="w-[3rem]" />
                <col className="w-[6.25rem]" />
                <col className="w-[6.25rem]" />
                <col className="w-[6.25rem]" />
                <col className="w-[6.75rem]" />
              </colgroup>
              <thead className="sticky top-0 z-[1] border-b border-slate-200/90 bg-slate-100/98 text-left text-[10px] font-bold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-2 py-2 pl-3">Date</th>
                  <th className="px-1.5 py-2">Kind</th>
                  <th className="px-2 py-2 pr-3">Detail</th>
                  <th className="px-2 py-2">Party</th>
                  <th className="px-1.5 py-2 text-right">Qty</th>
                  <th className="px-2 py-2 text-right text-sky-900">Sales</th>
                  <th className="px-2 py-2 text-right text-emerald-900">Service</th>
                  <th className="px-2 py-2 text-right text-rose-900">Expenses</th>
                  <th className="px-2 py-2 pr-3 text-right text-amber-900">Balance</th>
                </tr>
              </thead>
              <tbody>
                {rowsWithBalance.length === 0 ? (
                  <tr>
                    <td className="px-3 py-10 text-center text-sm text-muted" colSpan={9}>
                      No activity in this date range.
                    </td>
                  </tr>
                ) : (
                  <>
                    {rowsWithBalance.map((r, i) => {
                      if (r.rowKind === 'day_opening') {
                        return (
                          <tr key={r.id} className="bg-amber-50/30 text-[11px] font-bold text-amber-900 border-y border-amber-100/40">
                            <td className="px-2 py-1.5 pl-3 align-middle" colSpan={5}>
                              <div className="flex items-center gap-2">
                                <span className="uppercase tracking-wider text-[10px] bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-200">Open Balance</span>
                                <span className="text-ink/60">—</span>
                                <span>{new Date(r.at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
                              </div>
                            </td>
                            <td colSpan={3} />
                            <td className="px-2 py-1.5 pr-3 text-right tabular-nums align-middle font-extrabold text-amber-800">
                              {formatInr(r.dayBalance)}
                            </td>
                          </tr>
                        )
                      }
                      return (
                        <tr
                          key={r.id}
                          className={`border-b border-slate-100/80 align-middle ${i % 2 === 1 ? 'bg-slate-50/35' : 'bg-white'}`}
                        >
                          <td className="px-2 py-2 pl-3 align-middle">
                            <SheetDateCell iso={r.at} oneLine />
                          </td>
                          <td className="px-1.5 py-2 align-middle">
                            {r.rowKind === 'sale' ? (
                              <span className="inline-flex rounded border border-sky-200/90 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-900">
                                Sale
                              </span>
                            ) : null}
                            {r.rowKind === 'service' ? (
                              <span className="inline-flex rounded border border-emerald-200/90 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-900">
                                Service
                              </span>
                            ) : null}
                            {r.rowKind === 'expense' ? (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex w-fit rounded border border-rose-200/90 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-900">
                                  Expense
                                </span>
                                <span className="text-[9px] font-semibold uppercase leading-none text-muted">
                                  {r.expenseSource === 'sale_line' ? 'Sale line' : 'Shop'}
                                </span>
                              </div>
                            ) : null}
                          </td>
                          <td className="min-w-0 px-2 py-2 pr-3 align-middle">
                            <span className="break-words font-medium leading-snug text-ink">{r.details}</span>
                            {r.detailsMeta ? (
                              <div className="mt-0.5 text-[11px] leading-snug text-muted">{r.detailsMeta}</div>
                            ) : null}
                          </td>
                          <td className="min-w-0 px-2 py-2 align-middle text-[12px] leading-snug text-muted">
                            {r.party ? <span className="break-words">{r.party}</span> : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-1.5 py-2 text-right tabular-nums text-[11px] text-muted">
                            {r.qty != null ? formatNumber(r.qty) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums align-middle">
                            {r.sales != null ? (
                              <span className="font-semibold text-sky-900">{formatInr(r.sales)}</span>
                            ) : (
                              <span className="text-slate-200" aria-hidden>
                                ·
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums align-middle">
                            {r.service != null ? (
                              <span className="font-semibold text-emerald-800">{formatInr(r.service)}</span>
                            ) : (
                              <span className="text-slate-200" aria-hidden>
                                ·
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums align-middle">
                            {r.expenses != null ? (
                              <span className="font-semibold text-rose-800">{formatInr(r.expenses)}</span>
                            ) : (
                              <span className="text-slate-200" aria-hidden>
                                ·
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 pr-3 text-right tabular-nums align-middle">
                            <span className="font-bold text-amber-700">{formatInr(r.runningBalance)}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </>
                )}
                {rowsWithBalance.length > 0 ? (
                  <tr className="border-t border-slate-200 bg-slate-100/90 text-[12px] font-semibold text-ink">
                    <td className="px-2 py-2 pl-3" colSpan={5}>
                      Totals
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-sky-950">{formatInr(detailTotals.salesSum)}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-emerald-900">{formatInr(detailTotals.serviceSum)}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-rose-900">{formatInr(detailTotals.expenseSum)}</td>
                    <td className="px-2 py-2 pr-3 text-right tabular-nums text-amber-900" />
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div
            className={`grid grid-cols-1 items-center gap-2 border-t border-slate-200/90 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4 ${
              detailLineProfit >= 0 ? 'bg-emerald-50/60' : 'bg-red-50/70'
            }`}
          >
            <span className="min-w-0 text-sm font-medium leading-snug text-ink/90">
              Net profit (Sales + Service − Expenses)
            </span>
            <span
              className={`shrink-0 tabular-nums text-lg font-bold leading-none sm:text-right ${
                detailLineProfit >= 0 ? 'text-emerald-700' : 'text-danger'
              }`}
            >
              {detailLineProfit >= 0 ? '+' : '-'}
              {formatInr(Math.abs(detailLineProfit))}
            </span>
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Party shows customer / supplier when recorded. Amount columns use a light dot when not applicable.
        </p>
      </SectionCard>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          eyebrow="Breakdown"
          title="Revenue by category"
          description="Product sales only — from the product’s category at sale time (service income is separate)."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCat} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="barBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#1D4ED8" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={{ stroke: '#E2E8F0' }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={{ stroke: '#E2E8F0' }} />
                <Tooltip
                  formatter={(v) => formatInr(v)}
                  contentStyle={{ borderRadius: 14, borderColor: '#E2E8F0', boxShadow: '0 12px 40px -12px rgba(15, 23, 42, 0.12)' }}
                />
                <Bar dataKey="revenue" fill="url(#barBlue)" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          eyebrow="Breakdown"
          title="Revenue by brand"
          description="Product sales only — from your product master brand field."
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byBrand} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="barIndigo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366F1" />
                    <stop offset="100%" stopColor="#1E3A8A" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={{ stroke: '#E2E8F0' }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={{ stroke: '#E2E8F0' }} />
                <Tooltip
                  formatter={(v) => formatInr(v)}
                  contentStyle={{ borderRadius: 14, borderColor: '#E2E8F0', boxShadow: '0 12px 40px -12px rgba(15, 23, 42, 0.12)' }}
                />
                <Bar dataKey="revenue" fill="url(#barIndigo)" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <Modal
        open={adjustOpen}
        title="Set final workspace balance"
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
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="app-label">New cash balance (INR)</span>
              <input
                className="app-input tabular-nums"
                value={adjCash}
                onChange={(e) => setAdjCash(e.target.value)}
                inputMode="numeric"
                placeholder="0"
              />
            </label>
            <label className="block">
              <span className="app-label">New online balance (INR)</span>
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
    </div>
  )
}
