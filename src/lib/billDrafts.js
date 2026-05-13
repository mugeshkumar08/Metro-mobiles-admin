import { createId } from './id'

const DRAFTS_KEY = 'mobile_shop_admin_bill_drafts_v1'

function emptyStore() {
  return { sales: [], service: [] }
}

function sanitizeType(type) {
  return type === 'service' ? 'service' : 'sales'
}

function readStore() {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY)
    if (!raw) return emptyStore()
    const parsed = JSON.parse(raw)
    const sales = Array.isArray(parsed?.sales) ? parsed.sales : []
    const service = Array.isArray(parsed?.service) ? parsed.service : []
    return { sales, service }
  } catch {
    return emptyStore()
  }
}

function writeStore(store) {
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(store))
}

export function listBillDrafts(type) {
  const t = sanitizeType(type)
  return [...readStore()[t]].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
}

export function getBillDraft(type, draftId) {
  if (!draftId) return null
  const t = sanitizeType(type)
  return readStore()[t].find((x) => x.id === draftId) || null
}

export function saveBillDraft({ type, draftId, title, data }) {
  const t = sanitizeType(type)
  const now = new Date().toISOString()
  const store = readStore()
  const list = store[t]
  const idx = draftId ? list.findIndex((x) => x.id === draftId) : -1
  const baseTitle = String(title || '').trim()
  const finalTitle = baseTitle || `${t === 'sales' ? 'Sales' : 'Service'} draft`

  if (idx >= 0) {
    const current = list[idx]
    const next = {
      ...current,
      title: finalTitle,
      data,
      updatedAt: now,
    }
    list[idx] = next
    writeStore(store)
    return next
  }

  const row = {
    id: createId(t === 'sales' ? 'drs' : 'drv'),
    type: t,
    title: finalTitle,
    data,
    createdAt: now,
    updatedAt: now,
  }
  list.push(row)
  writeStore(store)
  return row
}

export function deleteBillDraft(type, draftId) {
  if (!draftId) return
  const t = sanitizeType(type)
  const store = readStore()
  store[t] = store[t].filter((x) => x.id !== draftId)
  writeStore(store)
}
