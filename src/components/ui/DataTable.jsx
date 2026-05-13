import { IconSpark } from '../icons'
import { TableSkeletonRows } from './Skeleton'

function SortIndicator({ active, dir }) {
  if (!active) {
    return (
      <span className="inline-flex shrink-0 text-slate-400 opacity-80 transition group-hover:text-slate-600">
        <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M8 9l4-4 4 4M16 15l-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    )
  }
  return (
    <span className="inline-flex shrink-0 rounded bg-brand/15 px-0.5 text-brand-deep">
      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
        {dir === 'asc' ? (
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
        ) : (
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        )}
      </svg>
    </span>
  )
}

const cellBase =
  'border-b border-r border-slate-200/90 px-3 py-2 align-middle first:font-medium last:border-r-0'
const headCell =
  'sticky top-0 z-[1] border-b-2 border-slate-300/90 border-r border-slate-200/90 bg-slate-100/98 px-3 py-2 text-left text-xs font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-sm last:border-r-0'

export function DataTable({
  columns,
  rows,
  getRowKey,
  sortKey,
  sortDir,
  onSort,
  onRowClick,
  emptyTitle = 'Nothing here yet',
  emptyDescription = 'Try adjusting filters or create a new record.',
  isLoading,
}) {
  if (isLoading) {
    return (
      <div className="app-table-shell overflow-hidden">
        <TableSkeletonRows cols={Math.min(columns.length, 6)} rows={8} />
      </div>
    )
  }

  if (!rows.length) {
    return (
      <div className="app-table-shell relative px-6 py-14 text-center sm:py-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(37,99,235,0.06),transparent_55%)]" />
        <div className="relative mx-auto max-w-md">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl border border-slate-200/80 bg-white text-brand shadow-sm">
            <IconSpark className="h-7 w-7" />
          </div>
          <div className="text-base font-bold tracking-tight text-ink">{emptyTitle}</div>
          <div className="mt-1.5 text-sm leading-relaxed text-muted">{emptyDescription}</div>
        </div>
      </div>
    )
  }

  return (
    <div className="app-table-shell overflow-hidden">
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <table className="min-w-[560px] w-full border-collapse text-left text-[13px] leading-tight text-ink">
          <thead>
            <tr>
              {columns.map((col) => {
                const active = sortKey === col.key
                const sortable = Boolean(col.sortable && onSort)
                const align = col.align === 'center' || col.align === 'right' ? col.align : 'left'
                const headAlign =
                  align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
                const sortBtnAlign =
                  align === 'center'
                    ? 'justify-center gap-2'
                    : align === 'right'
                      ? 'justify-end gap-2'
                      : 'justify-between gap-1.5'
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={`${headCell} first:rounded-tl-xl last:rounded-tr-xl ${headAlign} ${col.thClassName || ''}`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        className={`group inline-flex w-full min-w-0 items-center rounded py-0.5 transition-colors ${sortBtnAlign} ${
                          active ? 'text-brand-deep' : 'text-slate-700 hover:text-ink'
                        }`}
                        onClick={() => onSort(col.key)}
                      >
                        <span className="min-w-0 truncate">{col.header}</span>
                        <SortIndicator active={active} dir={sortDir} />
                      </button>
                    ) : (
                      <span className={`block text-slate-700 ${headAlign}`}>{col.header || '\u00A0'}</span>
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="bg-white/90">
            {rows.map((row) => (
              <tr
                key={getRowKey(row)}
                className={`transition-colors hover:bg-slate-50/95 ${onRowClick ? 'cursor-pointer' : ''}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => {
                  const align = col.align === 'center' || col.align === 'right' ? col.align : 'left'
                  const tdAlign =
                    align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : ''
                  return (
                    <td
                      key={col.key}
                      className={`${cellBase} ${tdAlign} ${col.tdClassName || ''}`}
                    >
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
