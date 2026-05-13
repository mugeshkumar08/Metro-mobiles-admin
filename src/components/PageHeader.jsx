/** Optional top bar for primary actions (title comes from the route / shell). */
export function PageHeader({ actions }) {
  if (!actions) return null

  return (
    <div className="mb-6 flex justify-end">
      <div className="flex w-full flex-wrap items-center justify-end gap-2">{actions}</div>
    </div>
  )
}
