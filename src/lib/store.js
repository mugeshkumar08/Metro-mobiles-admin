import { createId } from './id'
import { parseDayEnd, parseDayStart } from './dateRange'

const STORAGE_KEY = 'mobile_shop_admin_state_v1'

/** Default display colors for built-in seed catalog products (by id). Must load before `loadOrSeed()`. */
const SEED_CATALOG_DEFAULT_COLORS = {
  pr_1: 'Awesome Navy',
  pr_2: 'Black',
  pr_3: 'Graphite Black',
  pr_4: 'Black',
  pr_5: 'Graphite',
  pr_6: 'Blue',
  pr_7: 'Silky Black',
  pr_8: 'Black',
  pr_9: 'Midnight',
  pr_10: 'Standard',
}

/** Demo IMEIs for seed catalog (15 digits each). Distinct per unit / dual-slot. Must load before `loadOrSeed()`. */
const SEED_CATALOG_DEFAULT_IMEIS = {
  pr_1: { imei1: '359876542101234', imei2: '359876542101235' },
  pr_2: { imei1: '351234567890123', imei2: '351234567890124' },
  pr_3: { imei1: '868912034567891', imei2: '868912034567892' },
  pr_4: { imei1: '359111222333444', imei2: '359111222333445' },
  pr_5: { imei1: '359222333444555', imei2: '359222333444556' },
  pr_6: { imei1: '354456789012301', imei2: '354456789012302' },
  pr_7: { imei1: '867530912345678', imei2: '867530912345679' },
  pr_8: { imei1: '359333444555666', imei2: '359333444555667' },
  pr_9: { imei1: '358912345678901', imei2: '358912345678902' },
  pr_10: { imei1: '359444555666777', imei2: '359444555666778' },
}

const listeners = new Set()

function notify() {
  listeners.forEach((fn) => fn())
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSnapshot() {
  return state
}

const _initialLoad = loadOrSeed()
let state = _initialLoad.data
if (_initialLoad.shouldPersist) persist()

function applyImeiDefaults(p) {
  return {
    ...p,
    imei1: p.imei1 != null ? String(p.imei1).trim() : '',
    imei2: p.imei2 != null ? String(p.imei2).trim() : '',
  }
}

function migrateProductRow(p) {
  let next
  if (p.sellingPrice != null && p.costPrice != null) {
    const { unitPrice: _u, imageUrl: _i, ...rest } = p
    next = { ...rest, sellingPrice: Number(p.sellingPrice), costPrice: Number(p.costPrice) }
  } else {
    const oldSelling = Number(p.unitPrice) || 0
    const { unitPrice: _u, imageUrl: _i, ...rest } = p
    next = {
      ...rest,
      sellingPrice: oldSelling,
      costPrice: Math.round(oldSelling * 0.65),
    }
  }
  const sq = p.stockQty
  const stockQty =
    sq != null && Number.isFinite(Number(sq)) ? Math.max(0, Math.round(Number(sq))) : 0
  const phoneCondition = p.phoneCondition === 'second_hand' ? 'second_hand' : 'new'
  return {
    ...applyImeiDefaults(next),
    color: p.color != null ? String(p.color).trim() : '',
    supplierId: typeof p.supplierId === 'string' ? p.supplierId : '',
    stockQty,
    phoneCondition,
  }
}

function migrateSupplierRow(s) {
  const pa = s.pendingAmount
  const pendingAmount =
    pa != null && Number.isFinite(Number(pa)) ? Math.max(0, Math.round(Number(pa))) : 0
  return {
    ...s,
    supplierType: s.supplierType === 'local' ? 'local' : 'wholesale',
    pendingAmount,
  }
}

function migrateState(data) {
  if (!data) return data
  let next = data
  if (Array.isArray(data.products)) {
    next = {
      ...next,
      products: data.products.map((p) => {
        let m = migrateProductRow(p)
        if (!m.color || !String(m.color).trim()) {
          const c = SEED_CATALOG_DEFAULT_COLORS[p.id]
          if (c) m = { ...m, color: c }
        }
        const im = SEED_CATALOG_DEFAULT_IMEIS[p.id]
        if (im) {
          const has1 = String(m.imei1 || '').trim()
          const has2 = String(m.imei2 || '').trim()
          if (!has1 && !has2) {
            m = { ...m, imei1: im.imei1, imei2: im.imei2 }
          }
        }
        return m
      }),
    }
  }
  if (Array.isArray(data.suppliers)) {
    next = { ...next, suppliers: data.suppliers.map(migrateSupplierRow) }
  }
  if (!Array.isArray(next.supplierPayments)) {
    next = { ...next, supplierPayments: [] }
  }
  if (!Array.isArray(next.stockEntries)) {
    next = { ...next, stockEntries: [] }
  }
  if (!Array.isArray(next.expenseCategories)) {
    next = { ...next, expenseCategories: defaultMigratedExpenseCategories() }
  }
  if (!Array.isArray(next.expenses)) {
    next = { ...next, expenses: [] }
  }
  if (!Array.isArray(next.expensePayments)) {
    next = { ...next, expensePayments: [] }
  }
  if (!Array.isArray(next.localSupplierProducts)) {
    next = { ...next, localSupplierProducts: [] }
  } else {
    next = {
      ...next,
      localSupplierProducts: next.localSupplierProducts.map((r) => ({
        id: String(r.id || createId('lsp')),
        supplierId: String(r.supplierId || ''),
        name: String(r.name || '').trim(),
        note: r.note != null ? String(r.note).trim() : '',
        approxCost: Math.max(0, Math.round(Number(r.approxCost) || 0)),
        at: r.at || new Date().toISOString(),
      })),
    }
  }
  if (Array.isArray(next.expenses)) {
    next = {
      ...next,
      expenses: next.expenses.map((e) => ({ ...e, supplierId: e.supplierId != null ? String(e.supplierId) : '' })),
    }
  }
  if (!Array.isArray(next.serviceIncomes)) {
    next = { ...next, serviceIncomes: [] }
  }
  if (!Array.isArray(next.exchanges)) {
    next = { ...next, exchanges: [] }
  }
  // Ensure the 'Exchanges' expense category exists in persisted state
  if (Array.isArray(next.expenseCategories) && !next.expenseCategories.find((c) => c.id === 'excat_exchange')) {
    const maxOrder = Math.max(4, ...next.expenseCategories.map((c) => c.sortOrder ?? 0))
    next = {
      ...next,
      expenseCategories: [...next.expenseCategories, { id: 'excat_exchange', name: 'Exchanges', sortOrder: maxOrder + 1, active: true }],
    }
  }
  // Re-categorize existing expense records linked to exchange records and strip IMEI numbers from notes
  if (Array.isArray(next.exchanges) && Array.isArray(next.expenses)) {
    const exchangeExpenseIds = new Set(next.exchanges.map((x) => x.expenseId).filter(Boolean))
    if (exchangeExpenseIds.size > 0) {
      next = {
        ...next,
        expenses: next.expenses.map((e) => {
          if (exchangeExpenseIds.has(e.id)) {
            return {
              ...e,
              categoryId: 'excat_exchange',
              note: (e.note || '').replace(/\s*IMEI:.*$/gi, '').trim()
            }
          }
          return e
        }),
      }
    }
  }
  if (next.openBalance == null || !Number.isFinite(Number(next.openBalance))) {
    next = { ...next, openBalance: 0 }
  } else {
    next = { ...next, openBalance: Math.round(Number(next.openBalance)) || 0 }
  }
  if (!next.balanceAdjustments || typeof next.balanceAdjustments !== 'object') {
    next = { ...next, balanceAdjustments: { cash: 0, online: 0, note: '' } }
  } else {
    const c = Math.round(Number(next.balanceAdjustments.cash)) || 0
    const o = Math.round(Number(next.balanceAdjustments.online)) || 0
    const note = typeof next.balanceAdjustments.note === 'string' ? next.balanceAdjustments.note : ''
    next = { ...next, balanceAdjustments: { cash: c, online: o, note } }
  }
  next = migrateLegacyExpensePayments(next)
  next = migrateCashOnlineFields(next)
  if (!next.dailyOpenBalances || typeof next.dailyOpenBalances !== 'object') {
    next = { ...next, dailyOpenBalances: {} }
  }
  if (Array.isArray(next.serviceIncomes) && next.serviceIncomes.length === 0 && !next._serviceSampleV1) {
    next = {
      ...next,
      serviceIncomes: buildServiceIncomeDemoRows(new Date(), 90),
      _serviceSampleV1: true,
    }
  }
  return next
}

function migrateCashOnlineFields(data) {
  if (!data) return data
  const serviceIncomes = Array.isArray(data.serviceIncomes) ? data.serviceIncomes : []
  const transactions = (data.transactions || []).map((t) => {
    let n
    if (t.cashIn != null && t.onlineIn != null) {
      n = {
        ...t,
        cashIn: Math.round(Number(t.cashIn)) || 0,
        onlineIn: Math.round(Number(t.onlineIn)) || 0,
      }
    } else {
      const rev = Math.round(Number(t.revenue)) || 0
      const cashIn = Math.round(rev * 0.35)
      n = { ...t, cashIn, onlineIn: Math.max(0, rev - cashIn) }
    }
    return {
      ...n,
      customerName: n.customerName != null ? String(n.customerName) : '',
      customerPhone: n.customerPhone != null ? String(n.customerPhone) : '',
      billCategory: n.billCategory != null && n.billCategory !== '' ? String(n.billCategory) : null,
      subtotal: n.subtotal != null ? Math.round(Number(n.subtotal)) : null,
      gstRate: n.gstRate != null && Number.isFinite(Number(n.gstRate)) ? Number(n.gstRate) : null,
      gstAmount: n.gstAmount != null ? Math.round(Number(n.gstAmount)) : null,
      grandTotal: n.grandTotal != null ? Math.round(Number(n.grandTotal)) : null,
    }
  })
  const mapPayOut = (p, amountField = 'amount') => {
    if (p.cashOut != null && p.onlineOut != null) {
      return {
        ...p,
        cashOut: Math.round(Number(p.cashOut)) || 0,
        onlineOut: Math.round(Number(p.onlineOut)) || 0,
      }
    }
    const amt = Math.round(Number(p[amountField])) || 0
    const m = String(p.method || '').toLowerCase()
    const isCash = m === 'cash' || m.includes('cod') || m.includes('cash on')
    return { ...p, cashOut: isCash ? amt : 0, onlineOut: isCash ? 0 : amt }
  }
  const supplierPayments = (data.supplierPayments || []).map((p) => mapPayOut(p, 'amount'))
  const expensePayments = (data.expensePayments || []).map((p) => mapPayOut(p, 'amount'))
  return { ...data, serviceIncomes, transactions, supplierPayments, expensePayments }
}

/** One-time: legacy expenses used paid+paidAt on the row; copy into expensePayments. */
function migrateLegacyExpensePayments(data) {
  if (!data || !Array.isArray(data.expenses) || !Array.isArray(data.expensePayments)) return data
  const paymentIds = new Set(data.expensePayments.map((p) => p.expenseId))
  const extra = []
  for (const e of data.expenses) {
    if (!e.paid || paymentIds.has(e.id)) continue
    const amt = Math.round(Number(e.amount)) || 0
    if (amt <= 0) continue
    const m = String(e.paymentMethod || '').toLowerCase()
    const isCash = m === 'cash' || m.includes('cod')
    extra.push({
      id: createId('epay'),
      expenseId: e.id,
      amount: amt,
      cashOut: isCash ? amt : 0,
      onlineOut: isCash ? 0 : amt,
      note: '',
      at: e.paidAt || e.at || new Date().toISOString(),
    })
  }
  if (extra.length === 0) return data
  return { ...data, expensePayments: [...data.expensePayments, ...extra] }
}

function defaultMigratedExpenseCategories() {
  return [
    { id: 'excat_rent', name: 'Rent & lease', sortOrder: 0, active: true },
    { id: 'excat_util', name: 'Utilities', sortOrder: 1, active: true },
    { id: 'excat_staff', name: 'Staff & payroll', sortOrder: 2, active: true },
    { id: 'excat_mkt', name: 'Marketing', sortOrder: 3, active: true },
    { id: 'excat_exchange', name: 'Exchanges', sortOrder: 5, active: true },
  ]
}

function loadOrSeed() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      const migrated = migrateState(parsed)
      const shouldPersist = Boolean(migrated._serviceSampleV1 && !parsed._serviceSampleV1)
      return { data: migrated, shouldPersist }
    }
  } catch {
    /* ignore */
  }
  return { data: buildSeed(), shouldPersist: false }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    /* ignore */
  }
  notify()
}

function pushActivity(entry) {
  state = {
    ...state,
    activity: [
      {
        id: createId('act'),
        at: new Date().toISOString(),
        ...entry,
      },
      ...state.activity,
    ].slice(0, 500),
  }
}

function rebuildIndexes() {
  const categoryById = Object.fromEntries(state.categories.map((c) => [c.id, c]))
  const brandById = Object.fromEntries(state.brands.map((b) => [b.id, b]))
  const productById = Object.fromEntries(state.products.map((p) => [p.id, p]))
  return { categoryById, brandById, productById }
}

export function resetDemoData() {
  state = buildSeed()
  persist()
}

/** Random service / repair lines for demo (last `dayCount` days from `anchorDate`). */
function buildServiceIncomeDemoRows(anchorDate, dayCount = 90) {
  const serviceNoteTemplates = [
    'Screen & glass replacement',
    'Battery replacement',
    'Charging port / flex repair',
    'Software & OS service',
    'Water-damage check & clean',
    'Data backup + transfer',
    'Back / housing repair',
    'Camera module service',
    'Speaker / mic repair',
    'Accessories & install',
  ]
  const d0 = new Date(anchorDate)
  const out = []
  for (let d = 0; d < dayCount; d += 1) {
    const day = new Date(d0)
    day.setDate(day.getDate() - d)
    const lines = 1 + Math.floor(Math.random() * 2)
    for (let i = 0; i < lines; i += 1) {
      const amount = 200 + Math.floor(Math.random() * 14800)
      const cashIn = Math.round(amount * (0.2 + Math.random() * 0.55))
      const onlineIn = amount - cashIn
      const noteBase = serviceNoteTemplates[Math.floor(Math.random() * serviceNoteTemplates.length)]
      const note = Math.random() < 0.15 ? `${noteBase} (walk-in)` : noteBase
      const at = new Date(day)
      at.setHours(9 + Math.floor(Math.random() * 8), 10 + ((i * 17 + d) % 45), 0, 0)
      out.push({
        id: createId('svc'),
        note,
        amount,
        cashIn,
        onlineIn,
        at: at.toISOString(),
      })
    }
  }
  return out
}

function buildSeed() {
  const categories = [
    { id: 'cat_phones', name: 'Phones', sortOrder: 0, active: true },
    { id: 'cat_accessories', name: 'Accessories', sortOrder: 1, active: true },
    { id: 'cat_repair', name: 'Repair parts', sortOrder: 2, active: true },
    { id: 'cat_tablets', name: 'Tablets', sortOrder: 3, active: true },
    { id: 'cat_wearables', name: 'Wearables', sortOrder: 4, active: true },
    { id: 'cat_clearance', name: 'Clearance', sortOrder: 5, active: false },
  ]

  const brands = [
    { id: 'br_samsung', name: 'Samsung', active: true },
    { id: 'br_apple', name: 'Apple', active: true },
    { id: 'br_xiaomi', name: 'Xiaomi', active: true },
    { id: 'br_oneplus', name: 'OnePlus', active: true },
    { id: 'br_jbl', name: 'JBL', active: true },
  ]

  const productRows = [
    {
      id: 'pr_1',
      name: 'Galaxy A55 5G',
      sku: 'SAM-A55-128',
      categoryId: 'cat_phones',
      brandId: 'br_samsung',
      costPrice: 18844,
      sellingPrice: 28990,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_1,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_1.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_1.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_1',
    },
    {
      id: 'pr_2',
      name: 'iPhone 15',
      sku: 'APL-IP15-128',
      categoryId: 'cat_phones',
      brandId: 'br_apple',
      costPrice: 51935,
      sellingPrice: 79900,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_2,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_2.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_2.imei2,
      stockLow: true,
      active: true,
      supplierId: 'sup_2',
    },
    {
      id: 'pr_3',
      name: 'Redmi Note 13',
      sku: 'XIA-RN13-256',
      categoryId: 'cat_phones',
      brandId: 'br_xiaomi',
      costPrice: 11049,
      sellingPrice: 16999,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_3,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_3.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_3.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_3',
      phoneCondition: 'new',
    },
    {
      id: 'pr_4',
      name: 'USB-C Cable 2m',
      sku: 'ACC-USBC-2M',
      categoryId: 'cat_accessories',
      brandId: 'br_samsung',
      costPrice: 389,
      sellingPrice: 599,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_4,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_4.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_4.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_1',
    },
    {
      id: 'pr_5',
      name: 'Galaxy Buds FE',
      sku: 'SAM-BUDSFE',
      categoryId: 'cat_accessories',
      brandId: 'br_samsung',
      costPrice: 3244,
      sellingPrice: 4990,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_5,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_5.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_5.imei2,
      stockLow: true,
      active: true,
      supplierId: 'sup_1',
    },
    {
      id: 'pr_6',
      name: 'iPad 10th Gen',
      sku: 'APL-IPAD10-64',
      categoryId: 'cat_tablets',
      brandId: 'br_apple',
      costPrice: 25935,
      sellingPrice: 39900,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_6,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_6.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_6.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_2',
    },
    {
      id: 'pr_7',
      name: 'OnePlus 12',
      sku: 'OP12-256',
      categoryId: 'cat_phones',
      brandId: 'br_oneplus',
      costPrice: 42249,
      sellingPrice: 64999,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_7,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_7.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_7.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_4',
    },
    {
      id: 'pr_8',
      name: 'Go 3 Speaker',
      sku: 'JBL-GO3-BLK',
      categoryId: 'cat_accessories',
      brandId: 'br_jbl',
      costPrice: 2274,
      sellingPrice: 3499,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_8,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_8.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_8.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_3',
    },
    {
      id: 'pr_9',
      name: 'Watch Series 9',
      sku: 'APL-W9-45',
      categoryId: 'cat_wearables',
      brandId: 'br_apple',
      costPrice: 29835,
      sellingPrice: 45900,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_9,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_9.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_9.imei2,
      stockLow: false,
      active: false,
      supplierId: 'sup_2',
    },
    {
      id: 'pr_10',
      name: 'LCD Assembly (Universal)',
      sku: 'REP-LCD-GEN',
      categoryId: 'cat_repair',
      brandId: 'br_xiaomi',
      costPrice: 780,
      sellingPrice: 1200,
      color: SEED_CATALOG_DEFAULT_COLORS.pr_10,
      imei1: SEED_CATALOG_DEFAULT_IMEIS.pr_10.imei1,
      imei2: SEED_CATALOG_DEFAULT_IMEIS.pr_10.imei2,
      stockLow: false,
      active: true,
      supplierId: 'sup_3',
    },
  ]

  const seedNow = Date.now()
  const stockEntriesSeed = [
    {
      id: 'stk_1',
      productId: 'pr_1',
      supplierId: 'sup_1',
      quantity: 12,
      at: new Date(seedNow - 86400000 * 4).toISOString(),
    },
    {
      id: 'stk_2',
      productId: 'pr_1',
      supplierId: 'sup_1',
      quantity: 8,
      at: new Date(seedNow - 86400000 * 2).toISOString(),
    },
    {
      id: 'stk_3',
      productId: 'pr_4',
      supplierId: 'sup_1',
      quantity: 50,
      at: new Date(seedNow - 86400000 * 1).toISOString(),
    },
  ]
  const qtyByProduct = {}
  for (const e of stockEntriesSeed) {
    qtyByProduct[e.productId] = (qtyByProduct[e.productId] || 0) + e.quantity
  }
  const products = productRows.map((p) =>
    migrateProductRow({
      ...p,
      stockQty: qtyByProduct[p.id] ?? 0,
    }),
  )

  const suppliers = [
    {
      id: 'sup_1',
      name: 'Metro Distributors',
      email: 'orders@metrodist.example',
      phone: '+91 90000 11111',
      gst: '27AAAAA0000A1Z5',
      notes: 'Net 15. Preferred for Samsung.',
      supplierType: 'wholesale',
      active: true,
      pendingAmount: 125000,
    },
    {
      id: 'sup_2',
      name: 'Apple Authorized Channel',
      email: 'b2b@aac.example',
      phone: '+91 90000 22222',
      gst: '29BBBBB0000B1Z1',
      notes: '',
      supplierType: 'wholesale',
      active: true,
      pendingAmount: 0,
    },
    {
      id: 'sup_3',
      name: 'Accessory Hub',
      email: 'sales@achub.example',
      phone: '+91 90000 33333',
      gst: '',
      notes: 'Small accessories; COD only.',
      supplierType: 'local',
      active: true,
      pendingAmount: 4500,
    },
    {
      id: 'sup_4',
      name: 'Legacy Wholesale',
      email: 'legacy@oldco.example',
      phone: '+91 90000 44444',
      gst: '33CCCCC0000C1Z2',
      notes: 'Inactive partner.',
      supplierType: 'wholesale',
      active: false,
      pendingAmount: 89000,
    },
  ]

  const now = Date.now()
  const supplierPayments = [
    {
      id: 'spay_1',
      supplierId: 'sup_1',
      amount: 50000,
      note: 'Part settlement',
      cashOut: 0,
      onlineOut: 50000,
      at: new Date(now - 86400000 * 5).toISOString(),
    },
    {
      id: 'spay_2',
      supplierId: 'sup_1',
      amount: 25000,
      note: '',
      cashOut: 0,
      onlineOut: 25000,
      at: new Date(now - 86400000 * 12).toISOString(),
    },
    {
      id: 'spay_3',
      supplierId: 'sup_2',
      amount: 100000,
      note: 'Invoice INV-2024-091',
      cashOut: 0,
      onlineOut: 100000,
      at: new Date(now - 86400000 * 20).toISOString(),
    },
    {
      id: 'spay_4',
      supplierId: 'sup_3',
      amount: 2000,
      note: 'COD adjustment',
      cashOut: 2000,
      onlineOut: 0,
      at: new Date(now - 86400000 * 2).toISOString(),
    },
  ]

  const transactions = []
  const productIds = products.map((p) => p.id)
  const today = new Date()
  const demoCustomerNames = ['Walk-in', 'Mugesh', 'Priya Sharma', 'R. Kumar', 'K. Dinesh']
  for (let d = 0; d < 120; d += 1) {
    const day = new Date(today)
    day.setDate(day.getDate() - d)
    const count = 3 + Math.floor(Math.random() * 9)
    for (let i = 0; i < count; i += 1) {
      const productId = productIds[Math.floor(Math.random() * productIds.length)]
      const p = products.find((x) => x.id === productId)
      const qty = 1 + Math.floor(Math.random() * 3)
      const unitPrice = p.sellingPrice
      const subtotal = unitPrice * qty
      const costRatio = 0.62 + Math.random() * 0.18
      const cogs = Math.round(subtotal * costRatio)
      const expense = Math.random() < 0.12 ? Math.round(150 + Math.random() * 900) : 0
      const gstRate = 18
      const gstAmount = Math.round(subtotal * (gstRate / 100))
      const grandTotal = subtotal + gstAmount
      const cashIn = Math.round(grandTotal * (0.2 + Math.random() * 0.25))
      const onlineIn = Math.max(0, grandTotal - cashIn)
      const catName = categories.find((c) => c.id === p.categoryId)?.name || 'General'
      const billCategory = catName === 'Phones' ? 'Mobile & accessories' : `${catName} & related`
      const customerName = demoCustomerNames[Math.floor(Math.random() * demoCustomerNames.length)]
      const customerPhone =
        Math.random() < 0.88 ? `6${String(Math.floor(100000000 + Math.random() * 899999999))}` : ''
      transactions.push({
        id: createId('tx'),
        at: day.toISOString(),
        productId,
        categoryId: p.categoryId,
        brandId: p.brandId,
        qty,
        unitPrice,
        revenue: subtotal,
        subtotal,
        gstRate,
        gstAmount,
        grandTotal,
        cogs,
        expense,
        cashIn,
        onlineIn,
        customerName,
        customerPhone,
        billCategory,
      })
    }
  }

  const activity = [
    {
      id: createId('act'),
      at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
      user: 'system',
      action: 'seed',
      entity: 'workspace',
      entityId: '',
      summary: 'Demo dataset initialized',
    },
  ]

  const expenseCategories = [
    { id: 'excat_rent', name: 'Rent & lease', sortOrder: 0, active: true },
    { id: 'excat_util', name: 'Utilities', sortOrder: 1, active: true },
    { id: 'excat_staff', name: 'Staff & payroll', sortOrder: 2, active: true },
    { id: 'excat_mkt', name: 'Marketing', sortOrder: 3, active: true },
    { id: 'excat_misc', name: 'Miscellaneous', sortOrder: 4, active: true },
    { id: 'excat_exchange', name: 'Exchanges', sortOrder: 5, active: true },
  ]

  const expenses = [
    {
      id: 'exp_demo_1',
      categoryId: 'excat_rent',
      amount: 45000,
      note: 'Shop rent — March',
      at: new Date(seedNow - 86400000 * 18).toISOString(),
      paid: true,
      paidAt: new Date(seedNow - 86400000 * 17).toISOString(),
      paymentMethod: 'NEFT',
      supplierId: 'sup_1',
    },
    {
      id: 'exp_demo_2',
      categoryId: 'excat_util',
      amount: 4800,
      note: 'Electricity',
      at: new Date(seedNow - 86400000 * 6).toISOString(),
      paid: true,
      paidAt: new Date(seedNow - 86400000 * 5).toISOString(),
      paymentMethod: 'UPI',
      supplierId: 'sup_3',
    },
    {
      id: 'exp_demo_3',
      categoryId: 'excat_staff',
      amount: 22000,
      note: 'Part-time help',
      at: new Date(seedNow - 86400000 * 3).toISOString(),
      paid: false,
      paidAt: null,
      paymentMethod: '',
      supplierId: '',
    },
    {
      id: 'exp_demo_4',
      categoryId: 'excat_mkt',
      amount: 5000,
      note: 'Local ads',
      at: new Date(seedNow - 86400000 * 1).toISOString(),
      paid: false,
      paidAt: null,
      paymentMethod: '',
      supplierId: 'sup_3',
    },
  ]

  const expensePayments = [
    {
      id: 'epay_seed_1',
      expenseId: 'exp_demo_1',
      amount: 45000,
      cashOut: 0,
      onlineOut: 45000,
      note: '',
      at: new Date(seedNow - 86400000 * 17).toISOString(),
    },
    {
      id: 'epay_seed_2',
      expenseId: 'exp_demo_2',
      amount: 4800,
      cashOut: 4800,
      onlineOut: 0,
      note: '',
      at: new Date(seedNow - 86400000 * 5).toISOString(),
    },
  ]

  const serviceIncomes = buildServiceIncomeDemoRows(today, 90)
  const localSupplierProducts = [
    {
      id: 'lsp_seed_1',
      supplierId: 'sup_3',
      name: 'Mobile display (generic)',
      note: 'Common Android models',
      approxCost: 1200,
      at: new Date(seedNow - 86400000 * 8).toISOString(),
    },
    {
      id: 'lsp_seed_2',
      supplierId: 'sup_3',
      name: 'Battery pack (service)',
      note: '3000mAh–5000mAh',
      approxCost: 650,
      at: new Date(seedNow - 86400000 * 5).toISOString(),
    },
    {
      id: 'lsp_seed_3',
      supplierId: 'sup_3',
      name: 'Rear camera module',
      note: '',
      approxCost: 900,
      at: new Date(seedNow - 86400000 * 2).toISOString(),
    },
  ]

  return {
    categories,
    brands,
    products,
    suppliers,
    supplierPayments,
    stockEntries: stockEntriesSeed,
    transactions,
    activity,
    expenseCategories,
    expenses,
    expensePayments,
    serviceIncomes,
    localSupplierProducts,
    balanceAdjustments: { cash: 0, online: 0, note: '' },
    openBalance: 0,
  }
}

export function listCategories(filters = {}) {
  const { q, status } = filters
  let rows = [...state.categories]
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter((c) => c.name.toLowerCase().includes(needle))
  }
  if (status === 'active') rows = rows.filter((c) => c.active)
  if (status === 'inactive') rows = rows.filter((c) => !c.active)
  return rows.sort((a, b) => a.sortOrder - b.sortOrder)
}

export function createCategory({ name, active }) {
  const maxOrder = Math.max(0, ...state.categories.map((c) => c.sortOrder))
  const row = {
    id: createId('cat'),
    name: name.trim(),
    sortOrder: maxOrder + 1,
    active: Boolean(active),
  }
  state = { ...state, categories: [...state.categories, row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'category',
    entityId: row.id,
    summary: `Created category "${row.name}"`,
  })
  return row
}

export function updateCategory(id, patch) {
  state = {
    ...state,
    categories: state.categories.map((c) =>
      c.id === id ? { ...c, ...patch, name: patch.name != null ? patch.name.trim() : c.name } : c,
    ),
  }
  persist()
  const row = state.categories.find((c) => c.id === id)
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'category',
    entityId: id,
    summary: row ? `Updated category "${row.name}"` : `Updated category ${id}`,
  })
}

export function archiveCategory(id) {
  updateCategory(id, { active: false })
}

export function deleteCategory(id) {
  const used = state.products.some((p) => p.categoryId === id)
  if (used) throw new Error('Category is in use by products')
  state = { ...state, categories: state.categories.filter((c) => c.id !== id) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'category',
    entityId: id,
    summary: 'Deleted category',
  })
}

export function moveCategory(id, direction) {
  const list = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder)
  const idx = list.findIndex((c) => c.id === id)
  const swapWith = direction === 'up' ? idx - 1 : idx + 1
  if (idx < 0 || swapWith < 0 || swapWith >= list.length) return
  const a = list[idx]
  const b = list[swapWith]
  state = {
    ...state,
    categories: state.categories.map((c) => {
      if (c.id === a.id) return { ...c, sortOrder: b.sortOrder }
      if (c.id === b.id) return { ...c, sortOrder: a.sortOrder }
      return c
    }),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'reorder',
    entity: 'category',
    entityId: id,
    summary: 'Reordered categories',
  })
}

let actorName = 'Admin'

export function setActorName(name) {
  actorName = name || 'Admin'
}

function currentActor() {
  return actorName
}

export function listBrands(filters = {}) {
  const { q, status } = filters
  let rows = [...state.brands]
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter((b) => b.name.toLowerCase().includes(needle))
  }
  if (status === 'active') rows = rows.filter((b) => b.active)
  if (status === 'inactive') rows = rows.filter((b) => !b.active)
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export function createBrand({ name, active }) {
  const row = { id: createId('br'), name: name.trim(), active: Boolean(active) }
  state = { ...state, brands: [...state.brands, row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'brand',
    entityId: row.id,
    summary: `Created brand "${row.name}"`,
  })
  return row
}

export function updateBrand(id, patch) {
  state = {
    ...state,
    brands: state.brands.map((b) =>
      b.id === id ? { ...b, ...patch, name: patch.name != null ? patch.name.trim() : b.name } : b,
    ),
  }
  persist()
  const row = state.brands.find((b) => b.id === id)
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'brand',
    entityId: id,
    summary: row ? `Updated brand "${row.name}"` : `Updated brand ${id}`,
  })
}

export function archiveBrand(id) {
  updateBrand(id, { active: false })
}

export function deleteBrand(id) {
  const used = state.products.some((p) => p.brandId === id)
  if (used) throw new Error('Brand is in use by products')
  state = { ...state, brands: state.brands.filter((b) => b.id !== id) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'brand',
    entityId: id,
    summary: 'Deleted brand',
  })
}

export function listProducts(filters = {}) {
  const { q, categoryId, brandId, status, supplierId } = filters
  let rows = [...state.products]
  if (supplierId) rows = rows.filter((p) => p.supplierId === supplierId)
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter((p) => {
      const im1 = (p.imei1 || '').toLowerCase()
      const im2 = (p.imei2 || '').toLowerCase()
      return (
        p.name.toLowerCase().includes(needle) ||
        p.sku.toLowerCase().includes(needle) ||
        im1.includes(needle) ||
        im2.includes(needle)
      )
    })
  }
  if (categoryId) rows = rows.filter((p) => p.categoryId === categoryId)
  if (brandId) rows = rows.filter((p) => p.brandId === brandId)
  if (status === 'active') rows = rows.filter((p) => p.active)
  if (status === 'inactive') rows = rows.filter((p) => !p.active)
  return rows
}

export function getProduct(id) {
  return state.products.find((p) => p.id === id)
}

export function createProduct(payload) {
  const row = {
    id: createId('pr'),
    name: payload.name.trim(),
    sku: payload.sku.trim(),
    categoryId: payload.categoryId,
    brandId: payload.brandId,
    costPrice: Number(payload.costPrice),
    sellingPrice: Number(payload.sellingPrice),
    imei1: payload.imei1 != null ? String(payload.imei1).trim() : '',
    imei2: payload.imei2 != null ? String(payload.imei2).trim() : '',
    color: payload.color != null ? String(payload.color).trim() : '',
    stockLow: Boolean(payload.stockLow),
    active: Boolean(payload.active),
    supplierId: typeof payload.supplierId === 'string' && payload.supplierId ? payload.supplierId : '',
    stockQty: 0,
    phoneCondition: payload.phoneCondition === 'second_hand' ? 'second_hand' : 'new',
  }
  state = { ...state, products: [...state.products, row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'product',
    entityId: row.id,
    summary: `Created product "${row.name}" (${row.sku})`,
  })
  return row
}

export function updateProduct(id, patch) {
  state = {
    ...state,
    products: state.products.map((p) => {
      if (p.id !== id) return p
      return {
        ...p,
        ...patch,
        name: patch.name != null ? patch.name.trim() : p.name,
        sku: patch.sku != null ? patch.sku.trim() : p.sku,
        costPrice: patch.costPrice != null ? Number(patch.costPrice) : p.costPrice,
        sellingPrice: patch.sellingPrice != null ? Number(patch.sellingPrice) : p.sellingPrice,
        imei1: patch.imei1 != null ? String(patch.imei1).trim() : p.imei1,
        imei2: patch.imei2 != null ? String(patch.imei2).trim() : p.imei2,
        color: patch.color != null ? String(patch.color).trim() : p.color ?? '',
        supplierId:
          patch.supplierId != null
            ? typeof patch.supplierId === 'string'
              ? patch.supplierId
              : ''
            : p.supplierId ?? '',
        phoneCondition:
          patch.phoneCondition != null
            ? patch.phoneCondition === 'second_hand'
              ? 'second_hand'
              : 'new'
            : p.phoneCondition === 'second_hand'
              ? 'second_hand'
              : 'new',
      }
    }),
  }
  persist()
  const row = state.products.find((p) => p.id === id)
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'product',
    entityId: id,
    summary: row ? `Updated product "${row.name}"` : `Updated product ${id}`,
  })
}

export function deleteProduct(id) {
  state = {
    ...state,
    products: state.products.filter((p) => p.id !== id),
    transactions: state.transactions.filter((t) => t.productId !== id),
    stockEntries: state.stockEntries.filter((e) => e.productId !== id),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'product',
    entityId: id,
    summary: 'Deleted product',
  })
}

export function listStockEntries(filters = {}) {
  const { productId, supplierId } = filters
  let rows = [...state.stockEntries]
  if (productId) rows = rows.filter((e) => e.productId === productId)
  if (supplierId) rows = rows.filter((e) => e.supplierId === supplierId)
  return rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

export function createStockEntry({ productId, supplierId, quantity }) {
  const qty = Math.round(Number(quantity))
  if (!productId || !supplierId) throw new Error('Product and supplier are required')
  if (!Number.isFinite(qty) || qty <= 0) throw new Error('Enter a positive quantity')
  const product = state.products.find((p) => p.id === productId)
  if (!product) throw new Error('Product not found')
  const supplier = state.suppliers.find((s) => s.id === supplierId)
  if (!supplier) throw new Error('Supplier not found')
  const row = {
    id: createId('stk'),
    productId,
    supplierId,
    quantity: qty,
    at: new Date().toISOString(),
  }
  state = {
    ...state,
    stockEntries: [...state.stockEntries, row],
    products: state.products.map((p) =>
      p.id === productId ? { ...p, stockQty: (p.stockQty ?? 0) + qty } : p,
    ),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'stock_entry',
    entityId: row.id,
    summary: `Stock +${qty} for "${product.name}" from ${supplier.name}`,
  })
  return row
}

export function listSuppliers(filters = {}) {
  let rows = [...state.suppliers]
  const { q, status, supplierType } = filters
  if (supplierType === 'wholesale' || supplierType === 'local') {
    rows = rows.filter((s) => (s.supplierType === 'local' ? 'local' : 'wholesale') === supplierType)
  }
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter(
      (s) => s.name.toLowerCase().includes(needle) || (s.phone && s.phone.toLowerCase().includes(needle)),
    )
  }
  if (status === 'active') rows = rows.filter((s) => s.active)
  if (status === 'inactive') rows = rows.filter((s) => !s.active)
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export function getSupplier(id) {
  return state.suppliers.find((s) => s.id === id)
}

function normalizePendingAmount(value) {
  if (value == null || value === '') return 0
  const n = Number(String(value).replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.round(n)
}

export function createSupplier(payload) {
  const row = {
    id: createId('sup'),
    name: payload.name.trim(),
    email: payload.email?.trim() || '',
    phone: payload.phone?.trim() || '',
    gst: payload.gst?.trim() || '',
    notes: payload.notes?.trim() || '',
    supplierType: payload.supplierType === 'local' ? 'local' : 'wholesale',
    active: Boolean(payload.active),
    pendingAmount: normalizePendingAmount(payload.pendingAmount),
  }
  state = { ...state, suppliers: [...state.suppliers, row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'supplier',
    entityId: row.id,
    summary: `Created supplier "${row.name}"`,
  })
  return row
}

export function updateSupplier(id, patch) {
  state = {
    ...state,
    suppliers: state.suppliers.map((s) => {
      if (s.id !== id) return s
      return {
        ...s,
        ...patch,
        name: patch.name != null ? patch.name.trim() : s.name,
        email: patch.email != null ? patch.email.trim() : s.email,
        phone: patch.phone != null ? patch.phone.trim() : s.phone,
        gst: patch.gst != null ? patch.gst.trim() : s.gst,
        notes: patch.notes != null ? patch.notes.trim() : s.notes,
        pendingAmount:
          patch.pendingAmount != null ? normalizePendingAmount(patch.pendingAmount) : s.pendingAmount ?? 0,
        supplierType:
          patch.supplierType != null
            ? patch.supplierType === 'local'
              ? 'local'
              : 'wholesale'
            : s.supplierType === 'local'
              ? 'local'
              : 'wholesale',
      }
    }),
  }
  persist()
  const row = state.suppliers.find((s) => s.id === id)
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'supplier',
    entityId: id,
    summary: row ? `Updated supplier "${row.name}"` : `Updated supplier ${id}`,
  })
}

export function deleteSupplier(id) {
  state = {
    ...state,
    suppliers: state.suppliers.filter((s) => s.id !== id),
    supplierPayments: state.supplierPayments.filter((p) => p.supplierId !== id),
    stockEntries: state.stockEntries.filter((e) => e.supplierId !== id),
    localSupplierProducts: (state.localSupplierProducts || []).filter((r) => r.supplierId !== id),
    products: state.products.map((p) => (p.supplierId === id ? { ...p, supplierId: '' } : p)),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'supplier',
    entityId: id,
    summary: 'Deleted supplier',
  })
}

export function listLocalSupplierProducts(supplierId) {
  if (!supplierId) return []
  return [...(state.localSupplierProducts || [])]
    .filter((r) => r.supplierId === supplierId)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

export function createLocalSupplierProduct({ supplierId, name, note, approxCost }) {
  if (!supplierId) throw new Error('Supplier is required')
  const s = state.suppliers.find((x) => x.id === supplierId)
  if (!s) throw new Error('Supplier not found')
  if (s.supplierType !== 'local') throw new Error('Only local suppliers support this list')
  const nm = String(name || '').trim()
  if (!nm) throw new Error('Product name is required')
  const row = {
    id: createId('lsp'),
    supplierId,
    name: nm,
    note: String(note || '').trim(),
    approxCost: Math.max(0, Math.round(Number(approxCost) || 0)),
    at: new Date().toISOString(),
  }
  state = { ...state, localSupplierProducts: [...(state.localSupplierProducts || []), row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'local_supplier_product',
    entityId: row.id,
    summary: `Added local item "${row.name}" for supplier "${s.name}"`,
  })
  return row
}

export function deleteLocalSupplierProduct(id) {
  const row = (state.localSupplierProducts || []).find((r) => r.id === id)
  if (!row) throw new Error('Item not found')
  state = { ...state, localSupplierProducts: (state.localSupplierProducts || []).filter((r) => r.id !== id) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'local_supplier_product',
    entityId: id,
    summary: `Removed local item "${row.name}"`,
  })
}

export function listSupplierPayments(supplierId) {
  if (!supplierId) return []
  const supPays = state.supplierPayments.filter((p) => p.supplierId === supplierId)
  const supExpenses = state.expenses.filter((e) => e.supplierId === supplierId)
  const supExpenseIds = new Set(supExpenses.map((e) => e.id))
  const expPays = state.expensePayments
    .filter((p) => supExpenseIds.has(p.expenseId))
    .map((p) => {
      const exp = supExpenses.find((e) => e.id === p.expenseId)
      const cat = exp.categoryId ? state.expenseCategories.find((c) => c.id === exp.categoryId) : null
      return {
        ...p,
        supplierId,
        note: p.note || (cat ? `Expense: ${cat.name}` : 'Supplier bill payment'),
      }
    })
  return [...supPays, ...expPays].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

function assertSufficientPayout(cashOut, onlineOut) {
  const c = Math.round(Number(cashOut)) || 0
  const o = Math.round(Number(onlineOut)) || 0
  if (c < 0 || o < 0) throw new Error('Cash and online amounts cannot be negative')
  const { cash, online } = getCashAndOnlineBalance()
  if (c > cash) throw new Error('Insufficient cash balance')
  if (o > online) throw new Error('Insufficient online balance')
}

/** Cash/online from product sales (transactions) only. */
export function getSalesCashOnlineIn() {
  let cash = 0
  let online = 0
  for (const t of state.transactions) {
    cash += Math.round(Number(t.cashIn)) || 0
    const onlineIn = Math.round(Number(t.onlineIn)) || 0
    const paidEmi = Math.round(Number(t.paidEmi)) || 0
    // Billing parity: EMI collections are treated as online balance.
    online += onlineIn + paidEmi
  }
  return { cash, online }
}

/** Cash/online from service & other income lines only. */
export function getServiceCashOnlineIn() {
  let cash = 0
  let online = 0
  for (const s of state.serviceIncomes || []) {
    cash += Math.round(Number(s.cashIn)) || 0
    online += Math.round(Number(s.onlineIn)) || 0
  }
  return { cash, online }
}

/** Full ledger (sales + service − suppliers − expenses), before manual corrections. */
export function getWorkspaceLedgerCashOnline() {
  let cash = 0
  let online = 0
  for (const t of state.transactions) {
    cash += Math.round(Number(t.cashIn)) || 0
    const onlineIn = Math.round(Number(t.onlineIn)) || 0
    const paidEmi = Math.round(Number(t.paidEmi)) || 0
    online += onlineIn + paidEmi
  }
  for (const s of state.serviceIncomes || []) {
    cash += Math.round(Number(s.cashIn)) || 0
    online += Math.round(Number(s.onlineIn)) || 0
  }
  for (const p of state.supplierPayments) {
    cash -= Math.round(Number(p.cashOut)) || 0
    online -= Math.round(Number(p.onlineOut)) || 0
  }
  for (const p of state.expensePayments) {
    cash -= Math.round(Number(p.cashOut)) || 0
    online -= Math.round(Number(p.onlineOut)) || 0
  }
  return { cash, online }
}

export function getBalanceAdjustments() {
  const a = state.balanceAdjustments || { cash: 0, online: 0, note: '' }
  return {
    cash: Math.round(Number(a.cash)) || 0,
    online: Math.round(Number(a.online)) || 0,
    note: typeof a.note === 'string' ? a.note : '',
  }
}

export function setBalanceAdjustments({ cash, online, note = '' }) {
  const c = Math.round(Number(cash)) || 0
  const o = Math.round(Number(online)) || 0
  const n = String(note || '').trim()
  state = { ...state, balanceAdjustments: { cash: c, online: o, note: n } }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'balance_adjustment',
    entityId: 'workspace',
    summary: `Balance correction cash ${c >= 0 ? '+' : ''}${c} INR, online ${o >= 0 ? '+' : ''}${o} INR`,
  })
}

export function getCashAndOnlineBalance() {
  const b = getWorkspaceLedgerCashOnline()
  const adj = getBalanceAdjustments()
  return { cash: b.cash + adj.cash, online: b.online + adj.online }
}

export function listServiceIncomes() {
  return [...(state.serviceIncomes || [])].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

/** Service bills linked to one supplier (for supplier detail page). */
export function listServiceIncomesBySupplier(supplierId) {
  if (!supplierId) return []
  const sid = String(supplierId).trim()
  if (!sid) return []
  return [...(state.serviceIncomes || [])]
    .filter((s) => String(s.supplierId || '').trim() === sid)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

export function createServiceIncome({ note, amount, at, cashIn, onlineIn }) {
  const total = normalizePendingAmount(amount)
  const c = Math.round(Number(cashIn)) || 0
  const o = Math.round(Number(onlineIn)) || 0
  if (total <= 0) throw new Error('Enter a positive amount')
  if (c + o !== total) throw new Error('Cash + online must equal the total amount')
  if (c < 0 || o < 0) throw new Error('Invalid split')
  const row = {
    id: createId('svc'),
    note: (note || '').trim(),
    amount: total,
    cashIn: c,
    onlineIn: o,
    at: at || new Date().toISOString(),
  }
  state = { ...state, serviceIncomes: [...(state.serviceIncomes || []), row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'service_income',
    entityId: row.id,
    summary: `Service / other income ${total} INR`,
  })
  return row
}

/** Appends ~30 days of sample service / repair lines (for an empty list). */
export function appendServiceIncomeDemoSample() {
  const batch = buildServiceIncomeDemoRows(new Date(), 30)
  state = { ...state, serviceIncomes: [...(state.serviceIncomes || []), ...batch] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'service_income',
    entityId: '',
    summary: `Sample: added ${batch.length} service / other income lines`,
  })
  return batch.length
}

export function deleteServiceIncome(id) {
  state = { ...state, serviceIncomes: (state.serviceIncomes || []).filter((s) => s.id !== id) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'service_income',
    entityId: id,
    summary: 'Removed service income',
  })
}

export function updateServiceIncome(id, patch) {
  const list = state.serviceIncomes || []
  const e = list.find((s) => s.id === id)
  if (!e) throw new Error('Entry not found')
  const amount = patch.amount != null ? normalizePendingAmount(patch.amount) : e.amount
  const c = patch.cashIn != null ? Math.round(Number(patch.cashIn)) : Math.round(Number(e.cashIn)) || 0
  const o = patch.onlineIn != null ? Math.round(Number(patch.onlineIn)) : Math.round(Number(e.onlineIn)) || 0
  const note = patch.note != null ? String(patch.note).trim() : e.note
  const at = patch.at != null ? patch.at : e.at
  if (amount <= 0) throw new Error('Enter a positive amount')
  if (c < 0 || o < 0) throw new Error('Invalid split')
  if (c + o !== amount) throw new Error('Cash + online must equal the total')
  const nextRow = { ...e, amount, cashIn: c, onlineIn: o, note, at }
  state = { ...state, serviceIncomes: list.map((s) => (s.id === id ? nextRow : s)) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'service_income',
    entityId: id,
    summary: `Updated service income ${amount} INR`,
  })
  return nextRow
}

/** Add later customer payment to an existing sale without changing bill total. */
export function recordTransactionPayment(id, { cashIn = 0, onlineIn = 0 }) {
  const idx = state.transactions.findIndex((t) => t.id === id)
  if (idx < 0) throw new Error('Sale not found')
  const t = state.transactions[idx]
  const addCash = Math.max(0, Math.round(Number(cashIn)) || 0)
  const addOnline = Math.max(0, Math.round(Number(onlineIn)) || 0)
  const addTotal = addCash + addOnline
  if (addTotal <= 0) throw new Error('Enter cash and/or online payment amount')

  const grandTotal = t.grandTotal != null ? Math.round(Number(t.grandTotal)) || 0 : Math.round(Number(t.revenue)) || 0
  const alreadyPaid = (Math.round(Number(t.cashIn)) || 0) + (Math.round(Number(t.onlineIn)) || 0) + (Math.round(Number(t.paidEmi)) || 0)
  const remaining = Math.max(0, grandTotal - alreadyPaid)
  if (remaining <= 0) throw new Error('No remaining amount for this sale')
  if (addTotal > remaining) throw new Error(`Payment exceeds remaining amount (${remaining} INR)`)

  const next = {
    ...t,
    cashIn: (Math.round(Number(t.cashIn)) || 0) + addCash,
    onlineIn: (Math.round(Number(t.onlineIn)) || 0) + addOnline,
  }
  state = { ...state, transactions: state.transactions.map((x, i) => (i === idx ? next : x)) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'transaction_payment',
    entityId: id,
    summary: `Sale payment +${addTotal} INR (cash ${addCash}, online ${addOnline})`,
  })
  return next
}

/** Add later customer payment to an existing service bill without changing bill total. */
export function recordServiceIncomePayment(id, { cashIn = 0, onlineIn = 0 }) {
  const list = state.serviceIncomes || []
  const idx = list.findIndex((s) => s.id === id)
  if (idx < 0) throw new Error('Service line not found')
  const row = list[idx]
  const addCash = Math.max(0, Math.round(Number(cashIn)) || 0)
  const addOnline = Math.max(0, Math.round(Number(onlineIn)) || 0)
  const addTotal = addCash + addOnline
  if (addTotal <= 0) throw new Error('Enter cash and/or online payment amount')

  const total = Math.round(Number(row.amount)) || 0
  const paid = (Math.round(Number(row.cashIn)) || 0) + (Math.round(Number(row.onlineIn)) || 0)
  const remaining = Math.max(0, total - paid)
  if (remaining <= 0) throw new Error('No remaining amount for this service bill')
  if (addTotal > remaining) throw new Error(`Payment exceeds remaining amount (${remaining} INR)`)

  const nextRow = {
    ...row,
    cashIn: (Math.round(Number(row.cashIn)) || 0) + addCash,
    onlineIn: (Math.round(Number(row.onlineIn)) || 0) + addOnline,
  }
  state = { ...state, serviceIncomes: list.map((x, i) => (i === idx ? nextRow : x)) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'service_income_payment',
    entityId: id,
    summary: `Service payment +${addTotal} INR (cash ${addCash}, online ${addOnline})`,
  })
  return nextRow
}

export function recordSupplierPayment({ supplierId, amount, note, at, cashOut, onlineOut }) {
  const sup = state.suppliers.find((s) => s.id === supplierId)
  if (!sup) throw new Error('Supplier not found')
  const payAmt = normalizePendingAmount(amount)
  const c = Math.round(Number(cashOut)) || 0
  const o = Math.round(Number(onlineOut)) || 0
  if (payAmt <= 0) throw new Error('Enter a positive amount')
  if (c + o !== payAmt) throw new Error('Cash + online must equal the payment amount')
  assertSufficientPayout(c, o)
  const row = {
    id: createId('spay'),
    supplierId,
    amount: payAmt,
    note: (note || '').trim(),
    cashOut: c,
    onlineOut: o,
    at: at || new Date().toISOString(),
  }
  const prev = sup.pendingAmount ?? 0
  const newPending = Math.max(0, prev - payAmt)

  // Allocate supplier payment into linked service bills (oldest-first) so
  // each service row can show "given to supplier" and pending per job.
  let remainingCash = c
  let remainingOnline = o
  const serviceRows = [...(state.serviceIncomes || [])].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  const serviceUpdates = new Map()
  for (const s of serviceRows) {
    if (remainingCash + remainingOnline <= 0) break
    if (String(s.supplierId || '') !== String(supplierId)) continue
    const supplierTotal = normalizePendingAmount(s.supplierTotal)
    if (supplierTotal <= 0) continue
    const alreadyPaid = normalizePendingAmount((s.supplierPaidCash || 0) + (s.supplierPaidOnline || 0))
    const due = Math.max(0, supplierTotal - alreadyPaid)
    if (due <= 0) continue
    const alloc = Math.min(due, remainingCash + remainingOnline)
    let allocCash = Math.min(remainingCash, alloc)
    let allocOnline = Math.min(remainingOnline, alloc - allocCash)
    // If only online (or only cash) remains, fill the allocation from that side.
    if (allocCash + allocOnline < alloc) {
      if (remainingCash > allocCash) allocCash = Math.min(remainingCash, alloc - allocOnline)
      if (remainingOnline > allocOnline) allocOnline = Math.min(remainingOnline, alloc - allocCash)
    }
    remainingCash -= allocCash
    remainingOnline -= allocOnline
    serviceUpdates.set(s.id, {
      supplierPaidCash: normalizePendingAmount((s.supplierPaidCash || 0) + allocCash),
      supplierPaidOnline: normalizePendingAmount((s.supplierPaidOnline || 0) + allocOnline),
    })
  }

  state = {
    ...state,
    supplierPayments: [...state.supplierPayments, row],
    serviceIncomes: (state.serviceIncomes || []).map((s) => {
      const u = serviceUpdates.get(s.id)
      return u ? { ...s, ...u } : s
    }),
    suppliers: state.suppliers.map((s) => (s.id === supplierId ? { ...s, pendingAmount: newPending } : s)),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'supplier_payment',
    entityId: row.id,
    summary: `Supplier payment ${payAmt} INR (cash ${c}, online ${o}) to "${sup.name}"`,
  })
  return row
}

export function listActivity(filters = {}) {
  const { q, from, to } = filters
  let rows = [...state.activity]
  if (from) {
    const start = parseDayStart(from).getTime()
    rows = rows.filter((a) => new Date(a.at).getTime() >= start)
  }
  if (to) {
    const end = parseDayEnd(to).getTime()
    rows = rows.filter((a) => new Date(a.at).getTime() <= end)
  }
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter(
      (a) =>
        a.user.toLowerCase().includes(needle) ||
        a.action.toLowerCase().includes(needle) ||
        a.entity.toLowerCase().includes(needle) ||
        a.summary.toLowerCase().includes(needle),
    )
  }
  return rows
}

export function transactionsInRange(fromIsoDate, toIsoDate) {
  const start = parseDayStart(fromIsoDate).getTime()
  const end = parseDayEnd(toIsoDate).getTime()
  return state.transactions.filter((t) => {
    const x = new Date(t.at).getTime()
    return x >= start && x <= end
  })
}

export function serviceIncomesInRange(fromIsoDate, toIsoDate) {
  const start = parseDayStart(fromIsoDate).getTime()
  const end = parseDayEnd(toIsoDate).getTime()
  return (state.serviceIncomes || []).filter((s) => {
    const x = new Date(s.at).getTime()
    return x >= start && x <= end
  })
}

/** All product sale lines, newest first (for Sales & service history). */
export function listTransactions() {
  return [...state.transactions].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

export function deleteTransaction(id) {
  const t = state.transactions.find((x) => x.id === id)
  if (!t) throw new Error('Sale not found')
  
  const stockIncrements = new Map()
  if (t.invoiceLinesJson) {
    try {
      const lines = JSON.parse(t.invoiceLinesJson)
      for (const l of lines) {
        if (l.productId && l.quantity > 0) {
           stockIncrements.set(l.productId, (stockIncrements.get(l.productId) || 0) + l.quantity)
        }
      }
    } catch {}
  } else if (t.productId && t.qty > 0) {
    stockIncrements.set(t.productId, t.qty)
  }

  state = { 
    ...state, 
    transactions: state.transactions.filter((x) => x.id !== id),
    products: state.products.map(p => {
      const inc = stockIncrements.get(p.id)
      return inc ? { ...p, stockQty: (p.stockQty || 0) + inc } : p
    })
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'transaction',
    entityId: id,
    summary: 'Removed sale from ledger',
  })
}

export function updateTransaction(id, patch) {
  const idx = state.transactions.findIndex((t) => t.id === id)
  if (idx < 0) throw new Error('Sale not found')
  const t = state.transactions[idx]
  const next = { ...t }
  if (patch.customerName != null) next.customerName = String(patch.customerName).trim()
  if (patch.customerPhone != null) {
    const d = String(patch.customerPhone).replace(/\D/g, '').slice(0, 15)
    next.customerPhone = d
  }
  if (patch.cashIn != null) next.cashIn = Math.round(Number(patch.cashIn)) || 0
  if (patch.onlineIn != null) next.onlineIn = Math.round(Number(patch.onlineIn)) || 0
  if (patch.billCategory != null) {
    const b = String(patch.billCategory).trim()
    next.billCategory = b || null
  }
  if (patch.at != null) next.at = patch.at
  if (next.cashIn < 0 || next.onlineIn < 0) throw new Error('Cash and online cannot be negative')
  state = { ...state, transactions: state.transactions.map((x, i) => (i === idx ? next : x)) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'transaction',
    entityId: id,
    summary: 'Updated sale in ledger',
  })
  return next
}

function parseMoneyInt(v) {
  const n = Number(String(v ?? '').replace(/,/g, '').trim())
  if (!Number.isFinite(n)) return 0
  return Math.round(n)
}

function clampNonNegativeInt(v) {
  return Math.max(0, parseMoneyInt(v))
}

/** When payments exceed bill total, trim EMI then online then cash so nothing is rejected. */
function capCashOnlineEmiToTotal(cash, online, emi, grandTotal) {
  let c = clampNonNegativeInt(cash)
  let o = clampNonNegativeInt(online)
  let e = clampNonNegativeInt(emi)
  let sum = c + o + e
  const cap = clampNonNegativeInt(grandTotal)
  if (sum <= cap) return { cash: c, online: o, emi: e }
  let over = sum - cap
  const trim = (x) => {
    const cut = Math.min(x, over)
    over -= cut
    return x - cut
  }
  e = trim(e)
  o = trim(o)
  c = trim(c)
  return { cash: c, online: o, emi: e }
}

function capCashOnlineToTotal(cash, online, amount) {
  const { cash: c, online: o } = capCashOnlineEmiToTotal(cash, online, 0, amount)
  return { cash: c, online: o }
}

/**
 * Exact billing-style mobile sale entry (multi-line + GST/discount + upfront+EMI model).
 * Mirrors mobile app semantics while storing into admin transactions ledger.
 */
export function createMobileBillingTransaction({
  lines,
  discountAmount = 0,
  gstRate = 18,
  paidCash = 0,
  paidOnline = 0,
  paidEmi = 0,
  paidInitial = 0,
  customerName,
  customerPhone,
  customerAddress,
  billCategory = 'Mobile & accessories',
  at,
}) {
  let arr = Array.isArray(lines) ? lines : []
  if (arr.length === 0) arr = [{ productName: '', quantity: 1, unitPrice: 0 }]
  const normalized = arr.map((x) => {
    let productName = String(x.productName || '').trim()
    if (!productName) productName = '—'
    const quantity = Math.max(1, parseMoneyInt(x.quantity || 1))
    const unitPrice = clampNonNegativeInt(x.unitPrice || 0)
    const categoryId = x.categoryId != null && String(x.categoryId).trim() ? String(x.categoryId).trim() : ''
    const productId = x.productId != null && String(x.productId).trim() ? String(x.productId).trim() : null
    const phoneCondition = x.phoneCondition === 'second_hand' ? 'second_hand' : 'new'
    const color = x.color != null ? String(x.color).trim() : ''
    const imei1 = x.imei1 != null ? String(x.imei1).trim() : ''
    const imei2 = x.imei2 != null ? String(x.imei2).trim() : ''
    return { productId, productName, quantity, unitPrice, categoryId, phoneCondition, color, imei1, imei2 }
  })

  const subtotal = normalized.reduce((s, x) => s + x.quantity * x.unitPrice, 0)
  const rate = Number.isFinite(Number(gstRate)) ? Number(gstRate) : 18
  const gstAmount = Math.round(subtotal * (rate / 100))
  const totalBeforeDiscount = subtotal + gstAmount
  const discount = Math.max(0, Math.min(clampNonNegativeInt(discountAmount), totalBeforeDiscount))
  const netAfterDiscount = totalBeforeDiscount - discount
  const grandTotal = Math.max(0, netAfterDiscount)

  let cash = clampNonNegativeInt(paidCash)
  let online = clampNonNegativeInt(paidOnline)
  let emi = clampNonNegativeInt(paidEmi)
  if (grandTotal === 0) {
    cash = 0
    online = 0
    emi = 0
  } else {
    const capped = capCashOnlineEmiToTotal(cash, online, emi, grandTotal)
    cash = capped.cash
    online = capped.online
    emi = capped.emi
  }
  const upfront = cash + online
  const initial = upfront
  const paidNow = upfront + emi

  const row = {
    id: createId('tx'),
    at: at || new Date().toISOString(),
    kind: 'mobile_accessory',
    title:
      normalized.length === 1
        ? normalized[0].productName
        : `${normalized[0].productName} + ${normalized.length - 1} more`,
    productId: normalized.length === 1 ? normalized[0].productId : null,
    categoryId: normalized.length === 1 ? normalized[0].categoryId : null,
    brandId: null,
    qty: normalized.length === 1 ? normalized[0].quantity : 0,
    unitPrice: normalized.length === 1 ? normalized[0].unitPrice : 0,
    revenue: subtotal,
    subtotal,
    gstRate: rate,
    gstAmount,
    discountAmount: discount,
    grandTotal,
    cogs: 0,
    expense: 0,
    cashIn: cash,
    onlineIn: online,
    paidEmi: emi,
    paidInitial: initial,
    pendingAmount: Math.max(0, grandTotal - paidNow),
    customerName: customerName != null ? String(customerName).trim() : '',
    customerPhone: customerPhone != null ? String(customerPhone).replace(/\D/g, '').slice(0, 15) : '',
    customerAddress: customerAddress != null ? String(customerAddress).trim() : '',
    invoiceLinesJson: JSON.stringify(normalized),
    billCategory: String(billCategory || '').trim() || 'Mobile & accessories',
  }

  const stockDecrements = new Map()
  for (const l of normalized) {
    if (l.productId && l.quantity > 0) {
      stockDecrements.set(l.productId, (stockDecrements.get(l.productId) || 0) + l.quantity)
    }
  }

  state = { 
    ...state, 
    transactions: [...state.transactions, row],
    products: state.products.map(p => {
      const dec = stockDecrements.get(p.id)
      return dec ? { ...p, stockQty: Math.max(0, (p.stockQty || 0) - dec) } : p
    })
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'transaction',
    entityId: row.id,
    summary: `Recorded mobile bill ${grandTotal} INR`,
  })
  return row
}

/**
 * Exact billing-style service sale (job total + customer split + supplier payable metadata).
 * Stored in serviceIncomes (service tab) and reflected in workspace cash/online.
 */
export function createServiceBillingIncome({
  description,
  workMode,
  supplierId,
  supplierName,
  supplierTotal = 0,
  jobTotal,
  paidCash = 0,
  paidOnline = 0,
  customerName,
  customerPhone,
  customerAddress,
  at,
}) {
  const note = String(description || '').trim() || '—'
  const amount = clampNonNegativeInt(jobTotal)

  let cash = clampNonNegativeInt(paidCash)
  let online = clampNonNegativeInt(paidOnline)
  if (amount === 0) {
    cash = 0
    online = 0
  } else if (cash + online > amount) {
    const capped = capCashOnlineToTotal(cash, online, amount)
    cash = capped.cash
    online = capped.online
  }

  let supTotal = clampNonNegativeInt(supplierTotal)
  if (supTotal > amount) supTotal = amount

  const sidRaw = supplierId != null ? String(supplierId).trim() : ''
  const supplierRef = sidRaw ? state.suppliers.find((s) => s.id === sidRaw) : null
  const sid = supplierRef ? sidRaw : ''
  const supplierLabel = String(supplierName || '').trim() || supplierRef?.name || ''
  const paidNow = cash + online

  const row = {
    id: createId('svc'),
    at: at || new Date().toISOString(),
    note,
    amount,
    cashIn: cash,
    onlineIn: online,
    pendingAmount: Math.max(0, amount - paidNow),
    kind: 'service',
    serviceMode: workMode === 'thirdParty' ? 'thirdParty' : 'self',
    supplierId: sid || '',
    supplierName: supplierLabel,
    supplierTotal: supTotal,
    supplierPaidCash: 0,
    supplierPaidOnline: 0,
    customerName: customerName != null ? String(customerName).trim() : '',
    customerPhone: customerPhone != null ? String(customerPhone).replace(/\D/g, '').slice(0, 15) : '',
    customerAddress: customerAddress != null ? String(customerAddress).trim() : '',
  }

  const shouldIncreaseLocalPending =
    Boolean(supplierRef) && (supplierRef.supplierType === 'local' || supplierRef.supplierType === 'Local') && supTotal > 0
  state = {
    ...state,
    serviceIncomes: [...(state.serviceIncomes || []), row],
    suppliers: shouldIncreaseLocalPending
      ? state.suppliers.map((s) =>
          s.id === supplierRef.id ? { ...s, pendingAmount: normalizePendingAmount((s.pendingAmount || 0) + supTotal) } : s,
        )
      : state.suppliers,
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'service_income',
    entityId: row.id,
    summary: shouldIncreaseLocalPending
      ? `Recorded service bill ${amount} INR (local supplier pending +${supTotal})`
      : `Recorded service bill ${amount} INR`,
  })
  return row
}

/** Expense-ledger payment rows in range (by payment date). */
export function expensePaymentsInRange(fromIsoDate, toIsoDate) {
  const start = parseDayStart(fromIsoDate).getTime()
  const end = parseDayEnd(toIsoDate).getTime()
  return state.expensePayments.filter((p) => {
    const x = new Date(p.at).getTime()
    return x >= start && x <= end
  })
}

export function shopExpensesTotalInRange(fromIsoDate, toIsoDate) {
  return expensePaymentsInRange(fromIsoDate, toIsoDate).reduce(
    (s, p) => s + (Math.round(Number(p.amount)) || 0),
    0,
  )
}

/** Group ledger payments in range by expense category (e.g. rent, utilities). */
export function shopExpensesByCategory(fromIsoDate, toIsoDate) {
  const nameById = Object.fromEntries(state.expenseCategories.map((c) => [c.id, c.name]))
  const map = new Map()
  for (const p of expensePaymentsInRange(fromIsoDate, toIsoDate)) {
    const exp = state.expenses.find((e) => e.id === p.expenseId)
    const catId = exp?.categoryId || 'unknown'
    const add = Math.round(Number(p.amount)) || 0
    map.set(catId, (map.get(catId) || 0) + add)
  }
  return [...map.entries()]
    .map(([id, amount]) => ({ id, name: nameById[id] || (id === 'unknown' ? 'Unlinked' : 'Unknown'), amount }))
    .sort((a, b) => b.amount - a.amount)
}

export function dashboardMetrics(fromIsoDate, toIsoDate) {
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const serviceRows = serviceIncomesInRange(fromIsoDate, toIsoDate)
  const salesCount = txs.reduce((sum, t) => sum + t.qty, 0)
  const revenue = txs.reduce((sum, t) => sum + t.revenue, 0)
  const serviceIncome = serviceRows.reduce((sum, s) => sum + (Math.round(Number(s.amount)) || 0), 0)
  const combinedRevenue = revenue + serviceIncome
  const cogs = txs.reduce((sum, t) => sum + t.cogs, 0)
  const expenses = txs.reduce((sum, t) => sum + (t.expense || 0), 0)
  const shopExpenses = shopExpensesTotalInRange(fromIsoDate, toIsoDate)
  const grossProfit = revenue - cogs
  // Service is modeled as 100% margin (no separate COGS); add after product net-of-expenses, then shop bills.
  const netAfterExpenses = grossProfit - expenses + serviceIncome
  const netAfterAll = grossProfit - expenses - shopExpenses + serviceIncome
  return {
    salesCount,
    revenue,
    serviceIncome,
    combinedRevenue,
    cogs,
    expenses,
    shopExpenses,
    grossProfit,
    netAfterExpenses,
    netAfterAll,
    txnCount: txs.length,
    serviceCount: serviceRows.length,
  }
}

const CAT_ACCESSORIES = 'cat_accessories'
const CAT_PHONES = 'cat_phones'

/** Second line for balance-sheet Detail: category name + new/second-hand for phones. */
function saleBalanceDetailSubtitle(categoryId, phoneCondition, categoryById) {
  if (!categoryId) return null
  const name = categoryById[categoryId]?.name
  const bits = []
  if (name) bits.push(name)
  if (categoryId === CAT_PHONES) {
    bits.push('Mobile')
  }
  return bits.length ? bits.join(' · ') : null
}

/** Append color / IMEI from an invoice line or product row for dashboard subtitles. */
function appendColorImeiSubtitle(base, row) {
  if (!row) return base
  const bits = []
  const c = typeof row.color === 'string' ? row.color.trim() : ''
  if (c) bits.push(c)
  const i1 = typeof row.imei1 === 'string' ? row.imei1.trim() : ''
  if (i1) bits.push(`IMEI ${i1}`)
  const i2 = typeof row.imei2 === 'string' ? row.imei2.trim() : ''
  if (i2) bits.push(`IMEI 2 ${i2}`)
  if (!bits.length) return base
  const s = bits.join(' · ')
  return base ? `${base} · ${s}` : s
}

function invoiceLineSubtotal(line) {
  const qty = Math.max(1, Math.round(Number(line.quantity || 1)) || 1)
  const unit = Math.round(Number(line.unitPrice || 0)) || 0
  return qty * unit
}

/** Empty description often persists as "—" or "-"; treat as missing so we fall back to customer/supplier context. */
function isPlaceholderServiceNote(text) {
  const t = String(text ?? '').trim()
  if (!t) return true
  const n = t.replace(/\u2014/g, '-').replace(/\u2013/g, '-').trim()
  return n === '-' || n === '—' || /^n\/?a$/i.test(n)
}

/**
 * Label for a service income row in reports (note/description, or customer/supplier/mode).
 */
export function serviceIncomeParticulars(s) {
  if (!s) return 'Service income'
  for (const key of ['note', 'description']) {
    const raw = s[key]
    const t = String(raw ?? '').trim()
    if (t && !isPlaceholderServiceNote(t)) return t
  }
  const customer = String(s.customerName || '').trim()
  const sup = String(s.supplierName || '').trim()
  const modeLabel =
    s.serviceMode === 'thirdParty' ? 'Third party' : s.serviceMode === 'self' || s.kind === 'service' ? 'In-house' : ''
  if (customer && sup) return `${customer} · ${sup}`
  if (customer) return customer
  if (sup) return `Supplier · ${sup}`
  if (modeLabel) return `Service (${modeLabel})`
  return 'Service income'
}

/** Title + optional subtitle (customer · supplier) for balance-sheet UI when a real work note exists. */
function serviceBalanceSheetLine(s) {
  const raw = String(s.note ?? s.description ?? '').trim()
  const hasWork = raw && !isPlaceholderServiceNote(raw)
  const customer = String(s.customerName || '').trim()
  const sup = String(s.supplierName || '').trim()
  const contextLine = [customer, sup].filter(Boolean).join(' · ')
  const amount = Math.round(Number(s.amount)) || 0
  if (amount <= 0) return null
  if (hasWork) {
    return {
      id: s.id,
      at: s.at,
      amount,
      particularsTitle: raw,
      particularsSub: contextLine || null,
    }
  }
  if (contextLine) {
    return {
      id: s.id,
      at: s.at,
      amount,
      particularsTitle: 'Service',
      particularsSub: contextLine,
    }
  }
  return {
    id: s.id,
    at: s.at,
    amount,
    particularsTitle: serviceIncomeParticulars(s),
    particularsSub: null,
  }
}

/** Accessories / new phones / second-hand phones revenue for product lines + mobile bill invoice lines (date range). */
export function dashboardSalesBreakdown(fromIsoDate, toIsoDate) {
  const { productById } = rebuildIndexes()
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  let accessoriesSales = 0
  let mobilesSales = 0

  for (const t of txs) {
    if (t.kind === 'mobile_accessory' && t.invoiceLinesJson) {
      let lines = []
      try {
        lines = JSON.parse(t.invoiceLinesJson)
      } catch {
        lines = []
      }
      if (!Array.isArray(lines)) continue
      for (const line of lines) {
        const amt = invoiceLineSubtotal(line)
        const cat = typeof line.categoryId === 'string' ? line.categoryId.trim() : ''
        if (cat === CAT_ACCESSORIES) accessoriesSales += amt
        else if (cat === CAT_PHONES) mobilesSales += amt
        else mobilesSales += amt
      }
      continue
    }
    const pid = t.productId
    if (!pid) {
      const rev = Math.round(Number(t.revenue)) || 0
      if (t.kind === 'new_phone' || t.kind === 'second_hand_phone') mobilesSales += rev
      else if (t.kind === 'accessories') accessoriesSales += rev
      continue
    }
    const p = productById[pid]
    if (!p) continue
    const rev = Math.round(Number(t.revenue)) || 0
    if (p.categoryId === CAT_ACCESSORIES) accessoriesSales += rev
    else if (p.categoryId === CAT_PHONES) mobilesSales += rev
  }

  const base = dashboardMetrics(fromIsoDate, toIsoDate)
  const expensesTotal = base.expenses + base.shopExpenses
  return {
    ...base,
    accessoriesSales,
    mobilesSales,
    expensesTotal,
    overallProfitAfterExpenses: base.netAfterAll,
  }
}

/**
 * Per-line rows for the dashboard detailed balance sheet: product sales, service income, and expenses
 * (sale-line expenses + shop expense payments) in the given date range.
 */
export function dashboardDetailedBalanceSheet(fromIsoDate, toIsoDate) {
  const { productById, categoryById } = rebuildIndexes()
  const catNameById = Object.fromEntries(state.expenseCategories.map((c) => [c.id, c.name]))
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const saleLines = []

  for (const t of txs) {
    let mobileLines = null
    if (t.invoiceLinesJson) {
      try {
        const parsed = JSON.parse(t.invoiceLinesJson)
        if (Array.isArray(parsed) && parsed.length > 0) mobileLines = parsed
      } catch {
        mobileLines = null
      }
    }

    if (mobileLines && mobileLines.length > 0) {
      mobileLines.forEach((line, idx) => {
        const name = String(line.productName || '').trim() || '—'
        const qty = Math.max(1, Math.round(Number(line.quantity || 1)) || 1)
        const amt = invoiceLineSubtotal(line)
        if (amt <= 0) return
        const catId = typeof line.categoryId === 'string' ? line.categoryId.trim() : ''
        const phoneCondition = line.phoneCondition === 'second_hand' ? 'second_hand' : 'new'
        saleLines.push({
          id: `${t.id}_ln_${idx}`,
          at: t.at,
          productName: name,
          qty,
          amount: amt,
          customerName: String(t.customerName || '').trim() || null,
          categoryId: catId || null,
          detailSubtitle: appendColorImeiSubtitle(
            saleBalanceDetailSubtitle(catId, phoneCondition, categoryById),
            line,
          ),
        })
      })
      continue
    }

    const amt = Math.round(Number(t.revenue)) || 0
    if (amt <= 0) continue
    const p = t.productId ? productById[t.productId] : null
    const productName = (p && p.name) || String(t.title || '').trim() || 'Product sale'
    const qty = Math.max(1, Math.round(Number(t.qty) || 0) || 1)
    const catId = p?.categoryId ? String(p.categoryId) : ''
    const phoneCondition =
      catId === CAT_PHONES ? (p?.phoneCondition === 'second_hand' ? 'second_hand' : 'new') : null
    saleLines.push({
      id: t.id,
      at: t.at,
      productName,
      qty,
      amount: amt,
      customerName: String(t.customerName || '').trim() || null,
      categoryId: catId || null,
      detailSubtitle: appendColorImeiSubtitle(saleBalanceDetailSubtitle(catId, phoneCondition, categoryById), p),
    })
  }

  saleLines.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  const serviceRows = serviceIncomesInRange(fromIsoDate, toIsoDate)
  const serviceLines = serviceRows
    .map((s) => serviceBalanceSheetLine(s))
    .filter(Boolean)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  const expenseLines = []
  for (const t of txs) {
    const expAmt = Math.round(Number(t.expense)) || 0
    if (expAmt <= 0) continue
    const title = String(t.title || '').trim()
    const p = t.productId ? productById[t.productId] : null
    const label = title
      ? `Sale line — ${title}`
      : p?.name
        ? `Sale line — ${p.name}`
        : 'Sale line expense'
    expenseLines.push({
      id: `txexp_${t.id}`,
      at: t.at,
      source: 'sale_line',
      label,
      amount: expAmt,
    })
  }
  for (const p of expensePaymentsInRange(fromIsoDate, toIsoDate)) {
    const exp = state.expenses.find((e) => e.id === p.expenseId)
    const payNote = String(p.note || '').trim()
    const expNote = String(exp?.note || '').trim()
    const catLabel = exp?.categoryId ? catNameById[exp.categoryId] : ''
    const label =
      payNote ||
      (expNote && catLabel ? `${expNote} (${catLabel})` : expNote || catLabel || 'Shop expense payment')
    expenseLines.push({
      id: p.id,
      at: p.at,
      source: 'shop',
      label,
      amount: Math.round(Number(p.amount)) || 0,
    })
  }
  expenseLines.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  return { saleLines, serviceLines, expenseLines }
}

export function getOpenBalance(dateStr) {
  if (!dateStr) return Math.round(Number(state.openBalance)) || 0
  
  if (state.dailyOpenBalances && state.dailyOpenBalances[dateStr] != null) {
    return Math.round(Number(state.dailyOpenBalances[dateStr]))
  }
  
  if (state.dailyOpenBalances) {
    const dates = Object.keys(state.dailyOpenBalances).sort()
    let closest = null
    for (const d of dates) {
      if (d < dateStr) {
        closest = d
      } else {
        break
      }
    }
    if (closest) {
      return Math.round(Number(state.dailyOpenBalances[closest]))
    }
  }

  return Math.round(Number(state.openBalance)) || 0
}

export function setOpenBalance(amount, dateStr) {
  const n = Math.round(Number(amount))
  if (!Number.isFinite(n)) return
  if (dateStr) {
    state = { 
      ...state, 
      dailyOpenBalances: { ...(state.dailyOpenBalances || {}), [dateStr]: n },
      openBalance: n
    }
  } else {
    state = { ...state, openBalance: n }
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'workspace',
    entityId: 'open_balance',
    summary: `Open balance set to ${n} INR`,
  })
}

export function salesTrendByDay(fromIsoDate, toIsoDate) {
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const serviceRows = serviceIncomesInRange(fromIsoDate, toIsoDate)
  const map = new Map()
  for (const t of txs) {
    const day = t.at.slice(0, 10)
    const prev = map.get(day) || { revenue: 0, profit: 0, expenses: 0, shopExpenses: 0, serviceIncome: 0 }
    map.set(day, {
      revenue: prev.revenue + t.revenue,
      profit: prev.profit + (t.revenue - t.cogs),
      expenses: prev.expenses + (t.expense || 0),
      shopExpenses: prev.shopExpenses,
      serviceIncome: prev.serviceIncome,
    })
  }
  for (const s of serviceRows) {
    const day = s.at.slice(0, 10)
    const add = Math.round(Number(s.amount)) || 0
    const prev = map.get(day) || { revenue: 0, profit: 0, expenses: 0, shopExpenses: 0, serviceIncome: 0 }
    map.set(day, { ...prev, serviceIncome: prev.serviceIncome + add, profit: prev.profit + add })
  }
  for (const p of expensePaymentsInRange(fromIsoDate, toIsoDate)) {
    const day = p.at.slice(0, 10)
    const prev = map.get(day) || { revenue: 0, profit: 0, expenses: 0, shopExpenses: 0, serviceIncome: 0 }
    const add = Math.round(Number(p.amount)) || 0
    map.set(day, { ...prev, shopExpenses: prev.shopExpenses + add })
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({ date, ...v }))
}

export function breakdownByCategory(fromIsoDate, toIsoDate) {
  const { categoryById } = rebuildIndexes()
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const map = new Map()
  for (const t of txs) {
    const id = t.categoryId
    const prev = map.get(id) || { revenue: 0, qty: 0 }
    map.set(id, { revenue: prev.revenue + t.revenue, qty: prev.qty + t.qty })
  }
  return [...map.entries()].map(([id, v]) => ({
    id,
    name: categoryById[id]?.name || 'Unknown',
    ...v,
  }))
}

export function breakdownByBrand(fromIsoDate, toIsoDate) {
  const { brandById } = rebuildIndexes()
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const map = new Map()
  for (const t of txs) {
    const id = t.brandId
    const prev = map.get(id) || { revenue: 0, qty: 0 }
    map.set(id, { revenue: prev.revenue + t.revenue, qty: prev.qty + t.qty })
  }
  return [...map.entries()].map(([id, v]) => ({
    id,
    name: brandById[id]?.name || 'Unknown',
    ...v,
  }))
}

/** Category-level revenue, COGS, units, gross profit, and margin % */
export function categoryMarginDetailed(fromIsoDate, toIsoDate) {
  const { categoryById } = rebuildIndexes()
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const map = new Map()
  for (const t of txs) {
    const id = t.categoryId
    const prev = map.get(id) || { revenue: 0, qty: 0, cogs: 0 }
    map.set(id, {
      revenue: prev.revenue + t.revenue,
      qty: prev.qty + t.qty,
      cogs: prev.cogs + t.cogs,
    })
  }
  return [...map.entries()].map(([id, v]) => {
    const grossProfit = v.revenue - v.cogs
    return {
      id,
      name: categoryById[id]?.name || 'Unknown',
      ...v,
      grossProfit,
      marginPct: v.revenue ? (grossProfit / v.revenue) * 100 : 0,
    }
  })
}

/** Brand-level revenue, COGS, units, gross profit, and margin % */
export function brandMarginDetailed(fromIsoDate, toIsoDate) {
  const { brandById } = rebuildIndexes()
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const map = new Map()
  for (const t of txs) {
    const id = t.brandId
    const prev = map.get(id) || { revenue: 0, qty: 0, cogs: 0 }
    map.set(id, {
      revenue: prev.revenue + t.revenue,
      qty: prev.qty + t.qty,
      cogs: prev.cogs + t.cogs,
    })
  }
  return [...map.entries()].map(([id, v]) => {
    const grossProfit = v.revenue - v.cogs
    return {
      id,
      name: brandById[id]?.name || 'Unknown',
      ...v,
      grossProfit,
      marginPct: v.revenue ? (grossProfit / v.revenue) * 100 : 0,
    }
  })
}

/** Per-SKU sales in range — for top-product and margin tables */
export function breakdownByProduct(fromIsoDate, toIsoDate) {
  const { productById } = rebuildIndexes()
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  const map = new Map()
  for (const t of txs) {
    const id = t.productId
    const prev = map.get(id) || { revenue: 0, qty: 0, cogs: 0 }
    map.set(id, {
      revenue: prev.revenue + t.revenue,
      qty: prev.qty + t.qty,
      cogs: prev.cogs + t.cogs,
    })
  }
  return [...map.entries()].map(([id, v]) => {
    const p = productById[id]
    const grossProfit = v.revenue - v.cogs
    return {
      id,
      name: p?.name || 'Unknown',
      sku: p?.sku || '',
      ...v,
      grossProfit,
      marginPct: v.revenue ? (grossProfit / v.revenue) * 100 : 0,
    }
  })
}

/** Best day, averages, AOV — for executive summary */
export function reportPeriodInsights(fromIsoDate, toIsoDate) {
  const m = dashboardMetrics(fromIsoDate, toIsoDate)
  const trend = salesTrendByDay(fromIsoDate, toIsoDate)
  const txs = transactionsInRange(fromIsoDate, toIsoDate)
  let bestDay = ''
  let bestCombined = 0
  for (const d of trend) {
    const combined = d.revenue + (d.serviceIncome || 0)
    if (combined > bestCombined) {
      bestCombined = combined
      bestDay = d.date
    }
  }
  const daysWithActivity = trend.filter((d) => d.revenue > 0 || (d.serviceIncome || 0) > 0).length
  const calendarDays = trend.length
  const avgDailyRevenue = calendarDays ? m.combinedRevenue / calendarDays : 0
  const avgDailyRevenueOnSellingDays = daysWithActivity ? m.combinedRevenue / daysWithActivity : 0
  const linesWithExpense = txs.filter((t) => (t.expense || 0) > 0).length
  const aovPerLine = m.txnCount ? m.revenue / m.txnCount : 0
  const avgUnitsPerLine = m.txnCount ? m.salesCount / m.txnCount : 0
  const netMarginPct = m.combinedRevenue ? (m.netAfterAll / m.combinedRevenue) * 100 : 0
  return {
    bestDay,
    bestDayRevenue: bestCombined,
    daysWithSales: daysWithActivity,
    calendarDays,
    avgDailyRevenue,
    avgDailyRevenueOnSellingDays,
    linesWithExpense,
    aovPerLine,
    avgUnitsPerLine,
    netMarginPct,
  }
}

// --- Operational expenses (separate from product categories) ---

export function listExpenseCategories(filters = {}) {
  const { q, status } = filters
  let rows = [...state.expenseCategories]
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter((c) => c.name.toLowerCase().includes(needle))
  }
  if (status === 'active') rows = rows.filter((c) => c.active)
  if (status === 'inactive') rows = rows.filter((c) => !c.active)
  return rows.sort((a, b) => a.sortOrder - b.sortOrder)
}

export function createExpenseCategory({ name, active }) {
  const maxOrder = Math.max(-1, ...state.expenseCategories.map((c) => c.sortOrder))
  const row = {
    id: createId('excat'),
    name: name.trim(),
    sortOrder: maxOrder + 1,
    active: active !== false,
  }
  state = { ...state, expenseCategories: [...state.expenseCategories, row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'expense_category',
    entityId: row.id,
    summary: `Created expense category "${row.name}"`,
  })
  return row
}

export function updateExpenseCategory(id, patch) {
  state = {
    ...state,
    expenseCategories: state.expenseCategories.map((c) =>
      c.id === id ? { ...c, ...patch, name: patch.name != null ? patch.name.trim() : c.name } : c,
    ),
  }
  persist()
  const row = state.expenseCategories.find((c) => c.id === id)
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'expense_category',
    entityId: id,
    summary: row ? `Updated expense category "${row.name}"` : `Updated expense category ${id}`,
  })
}

export function moveExpenseCategory(id, direction) {
  const list = [...state.expenseCategories].sort((a, b) => a.sortOrder - b.sortOrder)
  const idx = list.findIndex((c) => c.id === id)
  const swapWith = direction === 'up' ? idx - 1 : idx + 1
  if (idx < 0 || swapWith < 0 || swapWith >= list.length) return
  const a = list[idx]
  const b = list[swapWith]
  state = {
    ...state,
    expenseCategories: state.expenseCategories.map((c) => {
      if (c.id === a.id) return { ...c, sortOrder: b.sortOrder }
      if (c.id === b.id) return { ...c, sortOrder: a.sortOrder }
      return c
    }),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'reorder',
    entity: 'expense_category',
    entityId: id,
    summary: 'Reordered expense categories',
  })
}

export function deleteExpenseCategory(id) {
  const used = state.expenses.some((e) => e.categoryId === id)
  if (used) throw new Error('Category is in use by expenses')
  state = { ...state, expenseCategories: state.expenseCategories.filter((c) => c.id !== id) }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'expense_category',
    entityId: id,
    summary: 'Deleted expense category',
  })
}

function normalizeExpenseAmount(value) {
  if (value == null || value === '') return 0
  const n = Number(String(value).replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.round(n)
}

export function listExpenses(filters = {}) {
  const { q, categoryId, status } = filters
  let rows = [...state.expenses]
  const supRows = state.supplierPayments.map((sp) => ({
    id: sp.id,
    categoryId: '',
    amount: sp.amount,
    note: sp.note || 'Direct supplier payment',
    at: sp.at,
    paid: true,
    paidAt: sp.at,
    paymentMethod: [Number(sp.cashOut) > 0 ? `Cash ${Math.round(Number(sp.cashOut))}` : null, Number(sp.onlineOut) > 0 ? `Online ${Math.round(Number(sp.onlineOut))}` : null].filter(Boolean).join(' · '),
    supplierId: sp.supplierId,
    isDirectSupplierPayment: true,
  }))
  rows = [...rows, ...supRows]

  if (categoryId) rows = rows.filter((e) => e.categoryId === categoryId)
  if (status === 'paid') rows = rows.filter((e) => e.paid)
  if (status === 'pending') rows = rows.filter((e) => !e.paid)
  if (q) {
    const needle = q.toLowerCase()
    rows = rows.filter((e) => (e.note || '').toLowerCase().includes(needle))
  }
  return rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

function totalPaidForExpense(expenseId) {
  return state.expensePayments
    .filter((p) => p.expenseId === expenseId)
    .reduce((s, p) => s + (Math.round(Number(p.amount)) || 0), 0)
}

function syncExpenseFromPayments(expenseId) {
  const e = state.expenses.find((x) => x.id === expenseId)
  if (!e) return
  const total = totalPaidForExpense(expenseId)
  const need = Math.round(Number(e.amount)) || 0
  const paid = need > 0 && total >= need
  const payRows = state.expensePayments
    .filter((p) => p.expenseId === expenseId)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  const last = payRows[0]
  const payLabel =
    paid && last
      ? [Number(last.cashOut) > 0 ? `Cash ${Math.round(Number(last.cashOut))}` : null, Number(last.onlineOut) > 0 ? `Online ${Math.round(Number(last.onlineOut))}` : null]
          .filter(Boolean)
          .join(' · ')
      : ''
  state = {
    ...state,
    expenses: state.expenses.map((x) =>
      x.id === expenseId
        ? {
            ...x,
            paid,
            paidAt: paid && last ? last.at : null,
            paymentMethod: payLabel,
          }
        : x,
    ),
  }
}

export function listExpensePayments(expenseId) {
  if (!expenseId) return []
  if (expenseId.startsWith('spay_')) {
    const sp = state.supplierPayments.find((p) => p.id === expenseId)
    if (sp) {
      return [{ ...sp, expenseId: sp.id }]
    }
  }
  return [...state.expensePayments]
    .filter((p) => p.expenseId === expenseId)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

/** Sum of payment amounts per expense id (for pending balance in UI). */
export function expensePaidTotalsMap() {
  const m = new Map()
  for (const p of state.expensePayments) {
    const id = p.expenseId
    m.set(id, (m.get(id) || 0) + (Math.round(Number(p.amount)) || 0))
  }
  for (const sp of state.supplierPayments) {
    m.set(sp.id, Math.round(Number(sp.amount)) || 0)
  }
  return m
}

export function createExpense({ categoryId, amount, note, at, supplierId: supplierIdRaw }) {
  const sid = supplierIdRaw != null ? String(supplierIdRaw).trim() : ''
  if (!categoryId && !sid) throw new Error('Category or supplier is required')
  let catName = 'Supplier bill'
  if (categoryId) {
    const cat = state.expenseCategories.find((c) => c.id === categoryId)
    if (!cat) throw new Error('Category not found')
    catName = cat.name
  }
  const amt = normalizeExpenseAmount(amount)
  if (amt <= 0) throw new Error('Enter a positive amount')
  if (sid) {
    const sup = state.suppliers.find((s) => s.id === sid)
    if (!sup) throw new Error('Supplier not found')
  }
  const row = {
    id: createId('exp'),
    categoryId,
    amount: amt,
    note: (note || '').trim(),
    at: at || new Date().toISOString(),
    paid: false,
    paidAt: null,
    paymentMethod: '',
    supplierId: sid || '',
  }
  state = { ...state, expenses: [...state.expenses, row] }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'expense',
    entityId: row.id,
    summary: `Recorded expense ${amt} INR (${catName})`,
  })
  return row
}

export function updateExpense(id, patch) {
  const prev = state.expenses.find((e) => e.id === id)
  if (!prev) throw new Error('Expense not found')
  const nextSid = patch.supplierId !== undefined 
    ? (patch.supplierId != null ? String(patch.supplierId).trim() : '') 
    : prev.supplierId
  const nextCatId = patch.categoryId !== undefined ? patch.categoryId : prev.categoryId

  if (!nextCatId && !nextSid) throw new Error('Category or supplier is required')

  if (patch.categoryId != null && patch.categoryId !== '') {
    const cat = state.expenseCategories.find((c) => c.id === patch.categoryId)
    if (!cat) throw new Error('Category not found')
  }
  if (patch.supplierId !== undefined) {
    const sid = patch.supplierId != null ? String(patch.supplierId).trim() : ''
    if (sid) {
      const sup = state.suppliers.find((s) => s.id === sid)
      if (!sup) throw new Error('Supplier not found')
    }
  }
  const nextAmount = patch.amount != null ? normalizeExpenseAmount(patch.amount) : prev.amount
  if (patch.amount != null && nextAmount <= 0) throw new Error('Enter a positive amount')

  if (patch.supplierId !== undefined && nextSid !== prev.supplierId) {
    const paidAlready = totalPaidForExpense(id)
    if (paidAlready > 0) {
      state = {
        ...state,
        suppliers: state.suppliers.map((s) => {
          if (s.id === prev.supplierId) {
            return { ...s, pendingAmount: Math.round(Number(s.pendingAmount || 0)) + paidAlready }
          }
          if (s.id === nextSid) {
            return { ...s, pendingAmount: Math.max(0, Math.round(Number(s.pendingAmount || 0)) - paidAlready) }
          }
          return s
        }),
      }
    }
  }

  if (patch.paid === false) {
    const pays = state.expensePayments.filter((p) => p.expenseId === id)
    const totalRemoved = pays.reduce((sum, p) => sum + (Math.round(Number(p.amount)) || 0), 0)
    state = { ...state, expensePayments: state.expensePayments.filter((p) => p.expenseId !== id) }
    if (totalRemoved > 0 && nextSid) {
      state = {
        ...state,
        suppliers: state.suppliers.map((s) =>
          s.id === nextSid ? { ...s, pendingAmount: Math.round(Number(s.pendingAmount || 0)) + totalRemoved } : s,
        ),
      }
    }
  }

  const paidSoFar = totalPaidForExpense(id)
  if (nextAmount < paidSoFar) {
    throw new Error('New amount is less than the total already paid. Adjust payment history first.')
  }

  if (patch.paid === true) {
    const remaining = nextAmount - totalPaidForExpense(id)
    if (remaining > 0) {
      const c = Math.round(Number(patch.cashOut ?? 0)) || 0
      const o = Math.round(Number(patch.onlineOut ?? 0)) || 0
      if (c + o !== remaining) throw new Error('When marking paid, cash + online must equal the amount still due')
      assertSufficientPayout(c, o)
      const row = {
        id: createId('epay'),
        expenseId: id,
        amount: remaining,
        cashOut: c,
        onlineOut: o,
        note: '',
        at: patch.paidAt != null ? patch.paidAt : new Date().toISOString(),
      }
      state = { ...state, expensePayments: [...state.expensePayments, row] }
      if (nextSid) {
        state = {
          ...state,
          suppliers: state.suppliers.map((s) =>
            s.id === nextSid ? { ...s, pendingAmount: Math.max(0, Math.round(Number(s.pendingAmount || 0)) - remaining) } : s,
          ),
        }
      }
    }
  }

  state = {
    ...state,
    expenses: state.expenses.map((e) => {
      if (e.id !== id) return e
      return {
        ...e,
        categoryId: patch.categoryId != null ? patch.categoryId : e.categoryId,
        amount: nextAmount,
        note: patch.note != null ? String(patch.note).trim() : e.note,
        at: patch.at != null ? patch.at : e.at,
        supplierId: patch.supplierId !== undefined ? String(patch.supplierId || '').trim() : e.supplierId || '',
      }
    }),
  }
  syncExpenseFromPayments(id)
  persist()
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'expense',
    entityId: id,
    summary: 'Updated expense',
  })
}

function sumCashOnlineForExpensePayments(expenseId) {
  return state.expensePayments
    .filter((p) => p.expenseId === expenseId)
    .reduce(
      (acc, p) => ({
        cash: acc.cash + (Math.round(Number(p.cashOut)) || 0),
        online: acc.online + (Math.round(Number(p.onlineOut)) || 0),
      }),
      { cash: 0, online: 0 },
    )
}

export function getExpenseDeleteRefundBreakdown(id) {
  return sumCashOnlineForExpensePayments(id)
}

export function deleteExpense(id) {
  const e = state.expenses.find((x) => x.id === id)
  const pays = state.expensePayments.filter((p) => p.expenseId === id)
  const totalRemoved = pays.reduce((sum, p) => sum + (Math.round(Number(p.amount)) || 0), 0)
  const refund = sumCashOnlineForExpensePayments(id)
  state = {
    ...state,
    expenses: state.expenses.filter((e) => e.id !== id),
    expensePayments: state.expensePayments.filter((p) => p.expenseId !== id),
  }
  if (e && e.supplierId && totalRemoved > 0) {
    state = {
      ...state,
      suppliers: state.suppliers.map((s) =>
        s.id === e.supplierId ? { ...s, pendingAmount: Math.round(Number(s.pendingAmount || 0)) + totalRemoved } : s,
      ),
    }
  }
  persist()
  const refundBits = []
  if (refund.cash > 0) refundBits.push(`cash +${refund.cash} INR`)
  if (refund.online > 0) refundBits.push(`online +${refund.online} INR`)
  const refundSummary =
    refundBits.length > 0 ? ` Workspace balances restored: ${refundBits.join(', ')}.` : ' No payments to reverse.'
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'expense',
    entityId: id,
    summary: `Deleted expense.${refundSummary}`,
  })
  return { refund }
}

export function recordExpensePayment({ expenseId, amount, at, note, cashOut, onlineOut }) {
  const e = state.expenses.find((x) => x.id === expenseId)
  if (!e) throw new Error('Expense not found')
  const need = Math.round(Number(e.amount)) || 0
  const already = totalPaidForExpense(expenseId)
  const payAmt = normalizeExpenseAmount(amount)
  const c = Math.round(Number(cashOut)) || 0
  const o = Math.round(Number(onlineOut)) || 0
  if (payAmt <= 0) throw new Error('Enter a positive amount')
  if (c + o !== payAmt) throw new Error('Cash + online must equal the payment amount')
  const remaining = need - already
  if (remaining <= 0) throw new Error('This expense is already fully paid')
  if (payAmt > remaining) throw new Error('Amount cannot exceed the remaining balance')
  assertSufficientPayout(c, o)
  const row = {
    id: createId('epay'),
    expenseId,
    amount: payAmt,
    cashOut: c,
    onlineOut: o,
    note: (note || '').trim(),
    at: at || new Date().toISOString(),
  }
  state = { ...state, expensePayments: [...state.expensePayments, row] }
  if (e.supplierId) {
    state = {
      ...state,
      suppliers: state.suppliers.map((s) =>
        s.id === e.supplierId ? { ...s, pendingAmount: Math.max(0, Math.round(Number(s.pendingAmount || 0)) - payAmt) } : s,
      ),
    }
  }
  syncExpenseFromPayments(expenseId)
  persist()
  const cat = state.expenseCategories.find((c) => c.id === e.categoryId)
  pushActivity({
    user: currentActor(),
    action: 'pay',
    entity: 'expense',
    entityId: expenseId,
    summary: `Expense payment ${payAmt} INR (cash ${c}, online ${o})${cat ? ` — ${cat.name}` : ''}`,
  })
  return row
}

// ─── EXCHANGE CRUD ─────────────────────────────────────────────────────────────

export function listExchanges(s) {
  const st = s || state
  const rows = Array.isArray(st.exchanges) ? st.exchanges : []
  return [...rows].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
}

export function getExchange(id) {
  const rows = Array.isArray(state.exchanges) ? state.exchanges : []
  return rows.find((x) => x.id === id) || null
}

export function createExchange(payload) {
  const id = createId('exch')
  const typeLabel = payload.isExchange ? 'Exchange' : 'Buy old device'
  const details = [
    payload.deviceDetails,
    payload.deviceColor ? `(${payload.deviceColor})` : '',
  ].filter(Boolean).join(' ')
  const note = `${typeLabel}: ${details}`
  const amt = Math.round(Number(payload.amount) || 0)
  const cashOut = payload.isExchange ? 0 : Math.round(Number(payload.cashOut) || 0)
  const onlineOut = payload.isExchange ? 0 : Math.round(Number(payload.onlineOut) || 0)
  const totalPaid = cashOut + onlineOut

  const expId = createId('exp')
  const expRow = {
    id: expId,
    categoryId: 'excat_exchange',
    amount: amt,
    note,
    at: new Date().toISOString(),
    paid: payload.isExchange ? true : (totalPaid >= amt),
    paidAt: (payload.isExchange || totalPaid >= amt) ? new Date().toISOString() : null,
    paymentMethod: payload.isExchange ? 'Exchange' : (cashOut > 0 && onlineOut > 0 ? 'Cash + Online' : cashOut > 0 ? 'Cash' : onlineOut > 0 ? 'Online' : ''),
    supplierId: '',
    cashOut: payload.isExchange ? 0 : cashOut,
    onlineOut: payload.isExchange ? 0 : onlineOut,
  }

  // Resolve device images — support array (new) or legacy single image
  const deviceImages = Array.isArray(payload.deviceImages) && payload.deviceImages.length > 0
    ? payload.deviceImages
    : payload.deviceImageData ? [payload.deviceImageData] : []

  const exchRow = {
    id,
    at: new Date().toISOString(),
    expenseId: expId,
    isExchange: payload.isExchange !== false,
    customerName: String(payload.customerName || '').trim(),
    customerPhone: String(payload.customerPhone || '').trim(),
    customerAddress: String(payload.customerAddress || '').trim(),
    workingStatus: String(payload.workingStatus || '').trim(),
    deviceDetails: String(payload.deviceDetails || '').trim(),
    deviceColor: String(payload.deviceColor || '').trim(),
    imei1: String(payload.imei1 || '').trim(),
    imei2: String(payload.imei2 || '').trim(),
    amount: amt,
    cashOut,
    onlineOut,
    note: String(payload.note || '').trim(),
    idProofType: payload.idProofType || 'aadhar',
    customerImageData: payload.customerImageData || null,
    idProofImageData: payload.idProofImageData || null,
    deviceImages,
    // legacy compat: keep first image in deviceImageData too
    deviceImageData: deviceImages[0] || null,
  }

  state = {
    ...state,
    exchanges: [...(Array.isArray(state.exchanges) ? state.exchanges : []), exchRow],
    expenses: [...state.expenses, expRow],
  }

  // Create expense payment record if any amount was paid (to reduce shop balance)
  if (!payload.isExchange && totalPaid > 0) {
    const payRow = {
      id: createId('epay'),
      expenseId: expId,
      amount: totalPaid,
      cashOut,
      onlineOut,
      note: `Paid to customer for old device`,
      at: new Date().toISOString(),
    }
    state = { ...state, expensePayments: [...state.expensePayments, payRow] }
    syncExpenseFromPayments(expId)
  }

  persist()
  pushActivity({
    user: currentActor(),
    action: 'create',
    entity: 'exchange',
    entityId: id,
    summary: `${typeLabel}: ${payload.deviceDetails} — ${amt} INR${totalPaid > 0 ? ` (paid ${totalPaid})` : ''}`,
  })
  return exchRow
}

export function updateExchange(payload) {
  const exchanges = Array.isArray(state.exchanges) ? state.exchanges : []
  const existing = exchanges.find((x) => x.id === payload.id)
  if (!existing) throw new Error('Exchange record not found')

  // Resolve device images
  const deviceImages = Array.isArray(payload.deviceImages) && payload.deviceImages.length > 0
    ? payload.deviceImages
    : payload.deviceImageData ? [payload.deviceImageData] : (existing.deviceImages || [])

  const updated = {
    ...existing,
    ...payload,
    id: existing.id,
    at: existing.at,
    expenseId: existing.expenseId,
    deviceImages,
    deviceImageData: deviceImages[0] || null,
  }

  const typeLabel = updated.isExchange ? 'Exchange' : 'Buy old device'
  const details = [
    updated.deviceDetails,
    updated.deviceColor ? `(${updated.deviceColor})` : '',
  ].filter(Boolean).join(' ')
  const note = `${typeLabel}: ${details}`
  const amt = Math.round(Number(updated.amount) || 0)
  const cashOut = updated.isExchange ? 0 : Math.round(Number(updated.cashOut) || 0)
  const onlineOut = updated.isExchange ? 0 : Math.round(Number(updated.onlineOut) || 0)

  state = {
    ...state,
    exchanges: state.exchanges.map((x) => (x.id === payload.id ? { ...updated, cashOut, onlineOut } : x)),
    expenses: state.expenses.map((e) => {
      if (e.id !== existing.expenseId) return e
      return { ...e, amount: amt, note, cashOut, onlineOut }
    }),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'update',
    entity: 'exchange',
    entityId: payload.id,
    summary: `Updated ${typeLabel}: ${updated.deviceDetails}`,
  })
}

export function deleteExchange(id) {
  const exchanges = Array.isArray(state.exchanges) ? state.exchanges : []
  const ex = exchanges.find((x) => x.id === id)
  if (!ex) throw new Error('Exchange record not found')
  state = {
    ...state,
    exchanges: state.exchanges.filter((x) => x.id !== id),
    expenses: state.expenses.filter((e) => e.id !== ex.expenseId),
    expensePayments: state.expensePayments.filter((p) => p.expenseId !== ex.expenseId),
  }
  persist()
  pushActivity({
    user: currentActor(),
    action: 'delete',
    entity: 'exchange',
    entityId: id,
    summary: `Deleted exchange: ${ex.deviceDetails || id}`,
  })
}
