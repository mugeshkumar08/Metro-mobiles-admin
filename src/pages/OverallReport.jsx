import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DateRangeToolbar } from '../components/DateRangeToolbar'
import { KpiCard } from '../components/KpiCard'
import { SectionCard } from '../components/SectionCard'
import { useDateRange } from '../contexts/DateRangeContext'
import { useStore } from '../hooks/useStore'
import { formatInr, formatNumber } from '../lib/format'
import { dashboardMetrics, expensePaymentsInRange, serviceIncomesInRange, transactionsInRange } from '../lib/store'

function toLocalIsoDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function buildRangePresets() {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const seven = new Date(today)
  seven.setDate(seven.getDate() - 6)
  const thirty = new Date(today)
  thirty.setDate(thirty.getDate() - 29)
  return [
    { key: 'today', label: 'Today', from: toLocalIsoDate(today), to: toLocalIsoDate(today) },
    { key: '7d', label: 'Last 7 days', from: toLocalIsoDate(seven), to: toLocalIsoDate(today) },
    { key: '30d', label: 'Last 30 days', from: toLocalIsoDate(thirty), to: toLocalIsoDate(today) },
    { key: 'all', label: 'All time', from: '2000-01-01', to: toLocalIsoDate(today) },
  ]
}

export function OverallReport() {
  const snap = useStore()
  const { range } = useDateRange()

  const metrics = useMemo(() => {
    void snap
    return dashboardMetrics(range.from, range.to)
  }, [snap, range.from, range.to])
  const salesRows = useMemo(() => {
    void snap
    return transactionsInRange(range.from, range.to)
  }, [snap, range.from, range.to])
  const serviceRows = useMemo(() => {
    void snap
    return serviceIncomesInRange(range.from, range.to)
  }, [snap, range.from, range.to])
  const expenseRows = useMemo(() => {
    void snap
    return expensePaymentsInRange(range.from, range.to)
  }, [snap, range.from, range.to])

  const salesCash = useMemo(
    () => salesRows.reduce((sum, r) => sum + (Math.round(Number(r.cashIn)) || 0), 0),
    [salesRows],
  )
  const salesOnline = useMemo(
    () =>
      salesRows.reduce(
        (sum, r) => sum + (Math.round(Number(r.onlineIn)) || 0) + (Math.round(Number(r.paidEmi)) || 0),
        0,
      ),
    [salesRows],
  )
  const serviceCash = useMemo(
    () => serviceRows.reduce((sum, r) => sum + (Math.round(Number(r.cashIn)) || 0), 0),
    [serviceRows],
  )
  const serviceOnline = useMemo(
    () => serviceRows.reduce((sum, r) => sum + (Math.round(Number(r.onlineIn)) || 0), 0),
    [serviceRows],
  )
  const expenseCash = useMemo(
    () => expenseRows.reduce((sum, r) => sum + (Math.round(Number(r.cashOut)) || 0), 0),
    [expenseRows],
  )
  const expenseOnline = useMemo(
    () => expenseRows.reduce((sum, r) => sum + (Math.round(Number(r.onlineOut)) || 0), 0),
    [expenseRows],
  )
  const categoryWiseRows = useMemo(() => {
    const products = snap.products || []
    const categories = snap.categories || []
    const productById = Object.fromEntries(products.map((p) => [p.id, p]))
    const categoryNameById = Object.fromEntries(categories.map((c) => [c.id, c.name]))

    const stockQtyByCategory = {}
    for (const p of products) {
      const catId = p.categoryId || 'unknown'
      const qty = Math.max(0, Math.round(Number(p.stockQty) || 0))
      stockQtyByCategory[catId] = (stockQtyByCategory[catId] || 0) + qty
    }

    const soldByCategory = {}
    const salesByCategory = {}
    for (const t of salesRows) {
      const p = productById[t.productId]
      if (!p) continue
      const catId = p.categoryId || 'unknown'
      const qty = Math.max(0, Math.round(Number(t.qty) || 0))
      const amount = Math.max(0, Math.round(Number(t.revenue) || 0))
      soldByCategory[catId] = (soldByCategory[catId] || 0) + qty
      salesByCategory[catId] = (salesByCategory[catId] || 0) + amount
    }

    const allCategoryIds = new Set([
      ...Object.keys(stockQtyByCategory),
      ...Object.keys(soldByCategory),
      ...Object.keys(salesByCategory),
    ])
    return [...allCategoryIds]
      .map((catId) => ({
        categoryId: catId,
        categoryName: categoryNameById[catId] || (catId === 'unknown' ? 'Unknown' : catId),
        soldQty: soldByCategory[catId] || 0,
        salesAmount: salesByCategory[catId] || 0,
        stockQty: stockQtyByCategory[catId] || 0,
      }))
      .sort((a, b) => b.soldQty - a.soldQty || b.salesAmount - a.salesAmount)
  }, [salesRows, snap])
  const presetRows = useMemo(
    () =>
      buildRangePresets().map((p) => {
        const m = dashboardMetrics(p.from, p.to)
        const totalExpenses = m.expenses + m.shopExpenses
        const totalProfit = m.revenue + m.serviceIncome - totalExpenses
        return {
          ...p,
          sales: m.revenue,
          service: m.serviceIncome,
          expenses: totalExpenses,
          totalProfit,
        }
      }),
    [snap],
  )

  return (
    <div className="space-y-6 pb-4">
      <DateRangeToolbar />
      <SectionCard
        eyebrow="Dashboard"
        title="Sales"
        description="Sales totals for the selected range."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard title="Total sales" value={formatInr(metrics.revenue)} />
          <KpiCard title="Sold units" value={formatNumber(metrics.salesCount)} />
          <KpiCard title="Cash in" value={formatInr(salesCash)} />
          <KpiCard title="Online in" value={formatInr(salesOnline)} />
        </div>
      </SectionCard>

      <SectionCard
        eyebrow="Dashboard"
        title="Service"
        description="Service totals for the selected range."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard title="Total service" value={formatInr(metrics.serviceIncome)} />
          <KpiCard title="Service lines" value={formatNumber(serviceRows.length)} />
          <KpiCard title="Cash in" value={formatInr(serviceCash)} />
          <KpiCard title="Online in" value={formatInr(serviceOnline)} />
        </div>
      </SectionCard>

      <SectionCard
        eyebrow="Dashboard"
        title="Expense"
        description="Expense payment totals for the selected range."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard title="Total expense" value={formatInr(metrics.shopExpenses)} />
          <KpiCard title="Payments" value={formatNumber(expenseRows.length)} />
          <KpiCard title="Cash out" value={formatInr(expenseCash)} />
          <KpiCard title="Online out" value={formatInr(expenseOnline)} />
        </div>
      </SectionCard>

      <SectionCard
        eyebrow="Summary"
        title="Range preset profit table"
        description="Compare sales, service, expenses, and total profit by common date presets."
      >
        <div className="overflow-x-auto rounded-xl border border-white/50">
          <table className="min-w-full text-sm">
            <thead className="bg-white/40 text-left">
              <tr className="text-xs uppercase tracking-wider text-muted">
                <th className="px-3 py-2">Range</th>
                <th className="px-3 py-2 text-right">Sales</th>
                <th className="px-3 py-2 text-right">Service</th>
                <th className="px-3 py-2 text-right">Expenses</th>
                <th className="px-3 py-2 text-right">Total profit (+/-)</th>
              </tr>
            </thead>
            <tbody>
              {presetRows.map((r) => (
                <tr key={r.key} className="border-t border-white/40">
                  <td className="px-3 py-2 font-semibold text-ink">{r.label}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatInr(r.sales)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatInr(r.service)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatInr(r.expenses)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums font-semibold ${r.totalProfit >= 0 ? 'text-emerald-700' : 'text-danger'}`}>
                    {r.totalProfit >= 0 ? '+' : '-'}
                    {formatInr(Math.abs(r.totalProfit))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        eyebrow="Sales"
        title="Category wise sold history"
        description="For the selected date range: sold quantity and sales amount by category, with current stock quantity."
      >
        <div className="overflow-x-auto rounded-xl border border-white/50">
          <table className="min-w-full text-sm">
            <thead className="bg-white/40 text-left">
              <tr className="text-xs uppercase tracking-wider text-muted">
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2 text-right">Sold qty</th>
                <th className="px-3 py-2 text-right">Sales amount</th>
                <th className="px-3 py-2 text-right">Stock qty</th>
              </tr>
            </thead>
            <tbody>
              {categoryWiseRows.length === 0 ? (
                <tr className="border-t border-white/40">
                  <td className="px-3 py-3 text-muted" colSpan={4}>
                    No category sales found in this range.
                  </td>
                </tr>
              ) : (
                categoryWiseRows.map((r) => (
                  <tr key={r.categoryId} className="border-t border-white/40">
                    <td className="px-3 py-2 font-semibold text-ink">
                      <Link
                        className="text-left underline decoration-dotted underline-offset-2 hover:text-brand"
                        to={`/reports/category/${r.categoryId}`}
                      >
                        {r.categoryName}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.soldQty)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatInr(r.salesAmount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.stockQty)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  )
}
