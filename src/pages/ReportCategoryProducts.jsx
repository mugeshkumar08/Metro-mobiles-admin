import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DateRangeToolbar } from '../components/DateRangeToolbar'
import { SectionCard } from '../components/SectionCard'
import { useDateRange } from '../contexts/DateRangeContext'
import { useStore } from '../hooks/useStore'
import { formatInr, formatNumber } from '../lib/format'
import { transactionsInRange } from '../lib/store'

export function ReportCategoryProducts() {
  const snap = useStore()
  const { categoryId } = useParams()
  const { range } = useDateRange()

  const { categoryName, rows, totalSoldQty, totalSales, totalStockQty } = useMemo(() => {
    const products = snap.products || []
    const categories = snap.categories || []
    const txs = transactionsInRange(range.from, range.to)
    const nameByCategory = Object.fromEntries(categories.map((c) => [c.id, c.name]))
    const categoryLabel = nameByCategory[categoryId] || (categoryId === 'unknown' ? 'Unknown' : categoryId || 'Category')
    const map = new Map()
    let sold = 0
    let sales = 0
    let stock = 0

    for (const p of products) {
      if ((p.categoryId || 'unknown') === categoryId) {
        stock += Math.max(0, Math.round(Number(p.stockQty) || 0))
      }
    }

    const productById = Object.fromEntries(products.map((p) => [p.id, p]))
    for (const t of txs) {
      const p = productById[t.productId]
      if (!p) continue
      if ((p.categoryId || 'unknown') !== categoryId) continue
      const qty = Math.max(0, Math.round(Number(t.qty) || 0))
      const amount = Math.max(0, Math.round(Number(t.revenue) || 0))
      sold += qty
      sales += amount
      const prev = map.get(p.id) || {
        productId: p.id,
        productName: p.name || '—',
        sku: p.sku || '',
        soldQty: 0,
        salesAmount: 0,
      }
      prev.soldQty += qty
      prev.salesAmount += amount
      map.set(p.id, prev)
    }

    return {
      categoryName: categoryLabel,
      rows: [...map.values()].sort((a, b) => b.soldQty - a.soldQty || b.salesAmount - a.salesAmount),
      totalSoldQty: sold,
      totalSales: sales,
      totalStockQty: stock,
    }
  }, [snap, categoryId, range.from, range.to])

  return (
    <div className="space-y-6 pb-4">
      <DateRangeToolbar />
      <SectionCard
        eyebrow="Sales"
        title={`${categoryName} sold products`}
        description="Products sold in this category for the selected date range."
      >
        <div className="space-y-3">
          <div>
            <Link to="/reports" className="app-btn-secondary w-full sm:w-auto">
              Back to reports
            </Link>
          </div>
          <div className="rounded-xl border border-white/50 bg-white/30 px-3 py-2 text-sm">
            <span className="font-semibold text-ink">Total sold qty: </span>
            <span className="tabular-nums">{formatNumber(totalSoldQty)}</span>
            <span className="ml-4 font-semibold text-ink">Total sales: </span>
            <span className="tabular-nums">{formatInr(totalSales)}</span>
            <span className="ml-4 font-semibold text-ink">Current stock qty: </span>
            <span className="tabular-nums">{formatNumber(totalStockQty)}</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/50">
            <table className="min-w-full text-sm">
              <thead className="bg-white/40 text-left">
                <tr className="text-xs uppercase tracking-wider text-muted">
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2 text-right">Sold qty</th>
                  <th className="px-3 py-2 text-right">Sales amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr className="border-t border-white/40">
                    <td className="px-3 py-3 text-muted" colSpan={4}>
                      No sold products found for this category in selected range.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.productId} className="border-t border-white/40">
                      <td className="px-3 py-2 font-semibold text-ink">{r.productName}</td>
                      <td className="px-3 py-2 font-mono text-xs text-muted">{r.sku || '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.soldQty)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatInr(r.salesAmount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}

