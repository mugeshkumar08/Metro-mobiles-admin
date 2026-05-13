import {
  endOfDay,
  endOfMonth,
  formatISO,
  startOfDay,
  startOfMonth,
  subDays,
} from 'date-fns'

export const DATE_RANGE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'thisMonth', label: 'This month' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom range' },
]

function toIsoDate(d) {
  return formatISO(d, { representation: 'date' })
}

export function resolvePresetRange(presetId, customFrom, customTo, now = new Date()) {
  const end = endOfDay(now)
  if (presetId === 'today') {
    return { from: toIsoDate(startOfDay(now)), to: toIsoDate(end) }
  }
  if (presetId === 'yesterday') {
    const y = subDays(now, 1)
    return { from: toIsoDate(startOfDay(y)), to: toIsoDate(endOfDay(y)) }
  }
  if (presetId === 'last7') {
    return { from: toIsoDate(startOfDay(subDays(now, 6))), to: toIsoDate(end) }
  }
  if (presetId === 'last30') {
    return { from: toIsoDate(startOfDay(subDays(now, 29))), to: toIsoDate(end) }
  }
  if (presetId === 'thisMonth') {
    return { from: toIsoDate(startOfMonth(now)), to: toIsoDate(endOfMonth(now)) }
  }
  if (presetId === 'all') {
    return { from: '2000-01-01', to: toIsoDate(end) }
  }
  if (presetId === 'custom') {
    return {
      from: customFrom || toIsoDate(startOfDay(subDays(now, 29))),
      to: customTo || toIsoDate(end),
    }
  }
  return resolvePresetRange('last30', customFrom, customTo, now)
}

export function parseDayStart(isoDate) {
  return startOfDay(new Date(`${isoDate}T00:00:00`))
}

export function parseDayEnd(isoDate) {
  return endOfDay(new Date(`${isoDate}T00:00:00`))
}
