export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded bg-slate-200/90 ${className}`} />
}

export function TableSkeletonRows({ cols = 6, rows = 8 }) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <tbody className="bg-white/90">
        {Array.from({ length: rows }).map((_, r) => (
          <tr key={r} className="hover:bg-slate-50/50">
            {Array.from({ length: cols }).map((__, c) => (
              <td
                key={c}
                className="border-b border-r border-slate-200/90 px-3 py-2 align-middle last:border-r-0"
              >
                <Skeleton className="h-3 w-full max-w-[8rem]" />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
