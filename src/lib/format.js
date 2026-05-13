export function formatInr(amount) {
  const n = Number(amount) || 0
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(n)
  } catch {
    return `₹${Math.round(n).toLocaleString('en-IN')}`
  }
}

/** Bill-style display with paise (e.g. ₹18,999.00). */
export function formatInr2(amount) {
  const n = Number(amount) || 0
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n)
  } catch {
    return `₹${(Math.round(n * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
  }
}

export function formatNumber(n) {
  const x = Number(n) || 0
  return x.toLocaleString('en-IN')
}
