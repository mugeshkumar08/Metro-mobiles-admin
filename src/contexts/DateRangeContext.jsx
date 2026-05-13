/* eslint-disable react-refresh/only-export-components -- hook colocated with provider for this app size */
import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { DATE_RANGE_PRESETS, resolvePresetRange } from '../lib/dateRange'

const DateRangeContext = createContext(null)

const LS_KEY = 'mobile_shop_admin_date_range_v1'

function loadSaved() {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function DateRangeProvider({ children }) {
  const saved = loadSaved()
  const [presetId, setPresetId] = useState(saved?.presetId || 'last30')
  const [customFrom, setCustomFrom] = useState(saved?.customFrom || '')
  const [customTo, setCustomTo] = useState(saved?.customTo || '')

  const persist = useCallback((next) => {
    localStorage.setItem(LS_KEY, JSON.stringify(next))
  }, [])

  const setPreset = useCallback(
    (id) => {
      if (id === 'custom') {
        const cur = resolvePresetRange(presetId, customFrom, customTo)
        setCustomFrom(cur.from)
        setCustomTo(cur.to)
        setPresetId('custom')
        persist({ presetId: 'custom', customFrom: cur.from, customTo: cur.to })
        return
      }
      setPresetId(id)
      persist({ presetId: id, customFrom, customTo })
    },
    [presetId, customFrom, customTo, persist],
  )

  const setCustomRange = useCallback(
    (from, to) => {
      setPresetId('custom')
      setCustomFrom(from)
      setCustomTo(to)
      persist({ presetId: 'custom', customFrom: from, customTo: to })
    },
    [persist],
  )

  const range = useMemo(
    () => resolvePresetRange(presetId, customFrom, customTo),
    [presetId, customFrom, customTo],
  )

  const presetLabel = useMemo(() => {
    return DATE_RANGE_PRESETS.find((p) => p.id === presetId)?.label || 'Range'
  }, [presetId])

  const value = useMemo(
    () => ({
      presetId,
      presetLabel,
      customFrom,
      customTo,
      range,
      setPreset,
      setCustomRange,
    }),
    [presetId, presetLabel, customFrom, customTo, range, setPreset, setCustomRange],
  )

  return <DateRangeContext.Provider value={value}>{children}</DateRangeContext.Provider>
}

export function useDateRange() {
  const ctx = useContext(DateRangeContext)
  if (!ctx) throw new Error('useDateRange must be used within DateRangeProvider')
  return ctx
}
