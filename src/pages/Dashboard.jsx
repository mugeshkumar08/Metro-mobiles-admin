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
} from '../lib/store'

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

  const [openBalanceDraft, setOpenBalanceDraft] = useState(() => String(getOpenBalance()))

  useEffect(() => {
    setOpenBalanceDraft(String(getOpenBalance()))
  }, [snap])

  function commitOpenBalance() {
    const raw = String(openBalanceDraft).replace(/,/g, '').trim()
    const n = Number(raw)
    if (Number.isFinite(n)) {
      setOpenBalance(n)
      setOpenBalanceDraft(String(n))
    } else {
      setOpenBalanceDraft(String(getOpenBalance()))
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
          title="New mobiles sales total amount"
          value={formatInr(metrics.newMobilesSales)}
          hint="Phones (new) — from product master or bill line type"
        />
        <KpiCard
          title="Second hand mobiles sales total amount"
          value={formatInr(metrics.secondHandMobilesSales)}
          hint="Phones (second hand) — from product master or bill line type"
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
                <col className="w-[6.75rem]" />
                <col className="w-[6.75rem]" />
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
                  <th className="px-2 py-2 pr-3 text-right text-rose-900">Expenses</th>
                </tr>
              </thead>
              <tbody>
                {unifiedDetailRows.length === 0 ? (
                  <tr>
                    <td className="px-3 py-10 text-center text-sm text-muted" colSpan={8}>
                      No activity in this date range.
                    </td>
                  </tr>
                ) : (
                  unifiedDetailRows.map((r, i) => (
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
                      <td className="px-2 py-2 pr-3 text-right tabular-nums align-middle">
                        {r.expenses != null ? (
                          <span className="font-semibold text-rose-800">{formatInr(r.expenses)}</span>
                        ) : (
                          <span className="text-slate-200" aria-hidden>
                            ·
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
                {unifiedDetailRows.length > 0 ? (
                  <tr className="border-t border-slate-200 bg-slate-100/90 text-[12px] font-semibold text-ink">
                    <td className="px-2 py-2 pl-3" colSpan={5}>
                      Totals
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-sky-950">{formatInr(detailTotals.salesSum)}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-emerald-900">{formatInr(detailTotals.serviceSum)}</td>
                    <td className="px-2 py-2 pr-3 text-right tabular-nums text-rose-900">{formatInr(detailTotals.expenseSum)}</td>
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
    </div>
  )
}
