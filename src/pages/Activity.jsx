import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { DateRangeToolbar } from '../components/DateRangeToolbar'
import { PageHeader } from '../components/PageHeader'
import { DataTable } from '../components/ui/DataTable'
import { Pagination } from '../components/ui/Pagination'
import { useDateRange } from '../contexts/DateRangeContext'
import { useStore } from '../hooks/useStore'
import { downloadCsv, rowsToCsv } from '../lib/csv'
import { listActivity } from '../lib/store'

const PAGE_SIZE = 25

export function Activity() {
  const snap = useStore()
  const { range } = useDateRange()

  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    void snap
    return listActivity({ q, from: range.from, to: range.to })
  }, [snap, q, range.from, range.to])

  const total = filtered.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, safePage])

  function exportCsv() {
    const cols = [
      { header: 'Timestamp', accessor: (r) => r.at },
      { header: 'User', accessor: (r) => r.user },
      { header: 'Action', accessor: (r) => r.action },
      { header: 'Entity', accessor: (r) => r.entity },
      { header: 'EntityId', accessor: (r) => r.entityId },
      { header: 'Summary', accessor: (r) => r.summary },
    ]
    downloadCsv('activity.csv', rowsToCsv(cols, filtered))
    toast.success('CSV downloaded')
  }

  const columns = useMemo(
    () => [
      {
        key: 'at',
        header: 'When',
        render: (r) => (
          <div className="whitespace-nowrap text-xs text-muted">
            {format(new Date(r.at), 'yyyy-MM-dd HH:mm')}
          </div>
        ),
      },
      { key: 'user', header: 'User', render: (r) => <span className="font-medium text-ink">{r.user}</span> },
      {
        key: 'action',
        header: 'Action',
        render: (r) => (
          <span className="inline-flex rounded-md bg-slate-100/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted ring-1 ring-slate-200/80">
            {r.action}
          </span>
        ),
      },
      { key: 'entity', header: 'Entity', render: (r) => <span className="text-sm">{r.entity}</span> },
      {
        key: 'summary',
        header: 'Summary',
        render: (r) => <div className="max-w-[520px] text-sm text-ink">{r.summary}</div>,
      },
    ],
    [],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <button type="button" className="app-btn-secondary w-full lg:w-auto" onClick={exportCsv}>
            Export CSV
          </button>
        }
      />

      <DateRangeToolbar />

      <div className="app-glass-panel p-4">
        <label className="block">
          <span className="app-label">Search</span>
          <input
            className="app-input"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="User, entity, summary…"
          />
        </label>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowKey={(r) => r.id}
        emptyTitle="No activity in this range"
        emptyDescription="Try widening the date range or clearing search."
      />

      {total > 0 ? (
        <div className="app-table-shell overflow-hidden">
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </div>
      ) : null}
    </div>
  )
}
