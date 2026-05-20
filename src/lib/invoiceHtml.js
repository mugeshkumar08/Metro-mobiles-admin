import { formatInr2 } from './format'
import logoUrl from '../assets/logo.png'
import { jsPDF } from 'jspdf'

const SHOP = 'Sri Metro Mobiles'
const GSTIN = '33DBCPR0025Q1ZK'
const SHOP_PHONE_PRIMARY = '9500700797'
const SHOP_PHONE_SECONDARY = '9500700764'
const SHOP_ADDRESS = '866, Near Arunachala Easwarar Kovil, Gandhi Silai, RAJAPALAYAM - 626 117.'

function getInvoiceLogoUrl() {
  try {
    if (!logoUrl) return ''
    if (/^https?:\/\//i.test(logoUrl) || logoUrl.startsWith('data:')) return logoUrl
    if (typeof window !== 'undefined' && window.location?.origin) {
      return new URL(logoUrl, window.location.origin).toString()
    }
    return logoUrl
  } catch {
    return logoUrl || ''
  }
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function invoiceLineMetaHtml(ln) {
  const parts = []
  const col = String(ln.color || '').trim()
  if (col) parts.push(`<span class="muted">Color</span> ${esc(col)}`)
  const i1 = String(ln.imei1 || '').trim()
  if (i1) parts.push(`<span class="muted">IMEI 1</span> ${esc(i1)}`)
  const i2 = String(ln.imei2 || '').trim()
  if (i2) parts.push(`<span class="muted">IMEI 2</span> ${esc(i2)}`)
  if (!parts.length) return ''
  return `<div class="ln-meta">${parts.join(' · ')}</div>`
}

/**
 * @param {object} t transaction row
 * @param {object} ctx { product, bill, formatSaleHeaderDate }
 */
export function buildTransactionInvoiceHtml(t, { product, bill, formatSaleHeaderDate }) {
  const invoiceLogoUrl = getInvoiceLogoUrl()
  const parsedLines = (() => {
    try {
      const arr = JSON.parse(t.invoiceLinesJson || '[]')
      return Array.isArray(arr) ? arr : []
    } catch {
      return []
    }
  })()
  const hasInvoiceLines = parsedLines.length > 0
  const prodName = product?.name || '—'
  const sku = product?.sku || '—'
  const sub = formatInr2(bill.subtotal)
  const gstLine = bill.legacy
    ? '<p><strong>GST</strong> — (not in record)</p>'
    : `<p><strong>GST (${bill.gstRate}%)</strong> ${formatInr2(bill.gstAmount)}</p>`
  const total = formatInr2(bill.grandTotal)
  const initial = Number.isFinite(Number(t.paidInitial)) ? Math.round(Number(t.paidInitial)) : Math.round(Number(t.cashIn || 0) + Number(t.onlineIn || 0))
  const emi = Number.isFinite(Number(t.paidEmi)) ? Math.round(Number(t.paidEmi)) : 0
  const cash = Math.round(Number(t.cashIn) || 0)
  const online = Math.round(Number(t.onlineIn) || 0)
  const payTotal = initial + emi
  const upfront = cash + online
  const showInitialRow = emi > 0 || initial !== upfront
  const upfrontSplitMismatch = cash + online !== initial
  const totalMismatch = payTotal !== Math.round(Number(bill.grandTotal) || 0)
  const name = t.customerName && String(t.customerName).trim() ? t.customerName : '—'
  const phone = t.customerPhone && String(t.customerPhone).trim() ? t.customerPhone : '—'
  const address = t.customerAddress && String(t.customerAddress).trim() ? t.customerAddress : '—'
  const cat = t.billCategory || '—'
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${t.id}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, sans-serif;
      margin: 0;
      color: #0b1220;
      background: radial-gradient(circle at 8% 0%, #eef2ff 0%, #f8fafc 40%, #f0f9ff 100%);
    }
    .wrap {
      max-width: 760px;
      margin: 0 auto;
      padding: 22px;
      background: #fff;
      border: 1px solid #dbe4f0;
      border-radius: 18px;
      box-shadow: 0 24px 70px rgba(15, 23, 42, 0.08);
    }
    .hero {
      border-radius: 16px;
      padding: 16px 18px;
      color: #fff;
      background: linear-gradient(120deg, #1d4ed8 0%, #5b21b6 52%, #0284c7 100%);
      box-shadow: 0 12px 34px rgba(30, 64, 175, 0.27);
    }
    .hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .hero-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .logo {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.95);
      object-fit: contain;
      padding: 5px;
      border: 1px solid rgba(255, 255, 255, 0.85);
      flex-shrink: 0;
    }
    .logo-fallback {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(255, 255, 255, 0.94);
      color: #1e40af;
      font-weight: 800;
      border: 1px solid rgba(255, 255, 255, 0.85);
      flex-shrink: 0;
    }
    h1 { font-size: 1.15rem; margin: 0 0 3px; line-height: 1.2; }
    .hero-meta { font-size: 0.79rem; opacity: 0.95; margin: 0; }
    .tag {
      display: inline-block;
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.45);
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    h2 { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin: 20px 0 8px; }
    .box { border: 1px solid #d8e3f3; border-radius: 12px; padding: 13px 16px; font-size: 0.9rem; background: linear-gradient(180deg, #fbfdff 0%, #f8fbff 100%); }
    .row { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0; }
    .muted { color: #64748b; }
    .total { display: flex; justify-content: space-between; font-size: 1.2rem; font-weight: 800; margin-top: 12px; padding-top: 12px; border-top: 1px solid #dbe7fb; color: #0f3bb8; }
    .ln-meta { font-size: 0.78rem; color: #475569; margin-top: 4px; line-height: 1.35; }
    .shop-details {
      margin-top: 10px;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 14px;
      font-size: 0.76rem;
      line-height: 1.4;
    }
    .shop-details .full { grid-column: 1 / -1; }
    .ref { margin: 10px 0 0; color: #475569; font-size: 0.8rem; }
    .ref code { font-size: 0.78rem; }
    .grid-2 {
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin-top: 12px;
    }
    .panel-title {
      font-size: 0.68rem;
      text-transform: uppercase;
      letter-spacing: 0.11em;
      color: #64748b;
      margin: 0 0 8px;
      font-weight: 700;
    }
    .line-item {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 8px 12px;
      padding: 8px 0;
      border-bottom: 1px dashed #dbe6f3;
    }
    .line-item:last-child { border-bottom: none; }
    .line-right { text-align: right; white-space: nowrap; }
    @media print {
      body { background: #fff; }
      .wrap { padding: 12px; border: none; border-radius: 0; }
      .hero { box-shadow: none; }
    }
    @media (max-width: 620px) {
      .grid-2, .shop-details { grid-template-columns: 1fr; }
      .tag { margin-top: 2px; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div class="hero-top">
        <div class="hero-left">
          <img class="logo" src="${esc(invoiceLogoUrl)}" alt="Shop logo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
          <div class="logo-fallback">SM</div>
          <div>
            <h1>${SHOP}</h1>
            <p class="hero-meta">Tax invoice</p>
          </div>
        </div>
        <span class="tag">${esc(cat)}</span>
      </div>
      <div class="shop-details">
        <div><strong>GSTIN:</strong> ${esc(GSTIN)}</div>
        <div><strong>Date:</strong> ${esc(formatSaleHeaderDate(t.at))}</div>
        <div><strong>Cell:</strong> ${esc(SHOP_PHONE_PRIMARY)}</div>
        <div><strong>Alt:</strong> ${esc(SHOP_PHONE_SECONDARY)}</div>
        <div class="full"><strong>Address:</strong> ${esc(SHOP_ADDRESS)}</div>
      </div>
    </div>
    <p class="ref"><strong>Ref:</strong> <code>${esc(t.id)}</code></p>
    <div class="grid-2">
      <div class="box">
        <p class="panel-title">Customer</p>
        <div class="row"><span class="muted">Name</span><span>${esc(name)}</span></div>
        <div class="row"><span class="muted">Phone</span><span>${esc(phone)}</span></div>
        <div class="row"><span class="muted">Address</span><span style="text-align:right;">${esc(address)}</span></div>
      </div>
      <div class="box">
        <p class="panel-title">Invoice summary</p>
        <div class="row"><span class="muted">Category</span><span>${esc(cat)}</span></div>
        <div class="row"><span class="muted">Date</span><span>${esc(formatSaleHeaderDate(t.at))}</span></div>
        <div class="row"><span class="muted">Invoice ID</span><span>${esc(t.id)}</span></div>
      </div>
    </div>
    <h2>Line items</h2>
    <div class="box">
      ${
        hasInvoiceLines
          ? parsedLines
              .map(
                (ln) => `<div class="line-item">
        <div><strong>${esc(ln.productName || '—')}</strong>${invoiceLineMetaHtml(ln)}</div>
        <div class="line-right">${Number(ln.quantity) || 0} × ${formatInr2(Number(ln.unitPrice) || 0)}<br/>${formatInr2((Number(ln.quantity) || 0) * (Number(ln.unitPrice) || 0))}</div>
      </div>`,
              )
              .join('')
          : `<div class="line-item">
        <div><strong>${esc(prodName)}</strong><br /><span class="muted" style="font-size:0.8rem;">SKU ${esc(sku)}</span>${product ? invoiceLineMetaHtml({ color: product.color, imei1: product.imei1, imei2: product.imei2 }) : ''}</div>
        <div class="line-right">${t.qty} × ${formatInr2(t.unitPrice)}<br/>${formatInr2(t.qty * t.unitPrice)}</div>
      </div>`
      }
    </div>
    <div class="box" style="margin-top: 12px; border-color:#bfdbfe; background: linear-gradient(180deg, #f9fbff 0%, #f2f8ff 100%);">
      <div class="row"><span>Subtotal</span><span>${sub}</span></div>
      ${bill.legacy ? '<p class="muted" style="margin:8px 0 0;">GST breakdown not in record (legacy).</p>' : gstLine}
      <div class="total"><span>Grand total</span><span>${total}</span></div>
    </div>
    <h2>Payment</h2>
    <div class="box">
      ${showInitialRow ? `<div class="row"><span class="muted">Initial / down payment</span><span>${formatInr2(initial)}</span></div>` : ''}
      <div class="row"><span class="muted">EMI</span><span>${formatInr2(emi)}</span></div>
      <div class="row"><span class="muted">Cash</span><span>${formatInr2(cash)}</span></div>
      <div class="row"><span class="muted">Online</span><span>${formatInr2(online)}</span></div>
      ${upfrontSplitMismatch ? `<p class="muted" style="margin:8px 0 0;">Cash + online (${formatInr2(cash + online)}) does not match initial ${formatInr2(initial)}.</p>` : ''}
      ${totalMismatch ? `<p class="muted" style="margin:6px 0 0;">Initial + EMI (${formatInr2(payTotal)}) does not match grand total ${formatInr2(bill.grandTotal)}.</p>` : ''}
    </div>
  </div>
</body>
</html>`
}

export function buildServiceInvoiceHtml(s, { formatWhen }) {
  const d = s.note && String(s.note).trim() ? s.note : 'Service / other'
  const cash = Math.round(Number(s.cashIn) || 0)
  const online = Math.round(Number(s.onlineIn) || 0)
  const total = Math.round(Number(s.amount) || 0)
  const remaining = Math.max(0, total - (cash + online))
  const customer = s.customerName && String(s.customerName).trim() ? String(s.customerName).trim() : '—'
  const phone = s.customerPhone && String(s.customerPhone).trim() ? String(s.customerPhone).trim() : '—'
  const address = s.customerAddress && String(s.customerAddress).trim() ? String(s.customerAddress).trim() : '—'
  const invoiceLogoUrl = getInvoiceLogoUrl()
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Receipt ${s.id}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, sans-serif;
      margin: 0;
      color: #0b1220;
      background: radial-gradient(circle at 8% 0%, #eef2ff 0%, #f8fafc 40%, #f0f9ff 100%);
    }
    .wrap {
      max-width: 760px;
      margin: 0 auto;
      padding: 22px;
      background: #fff;
      border: 1px solid #dbe4f0;
      border-radius: 18px;
      box-shadow: 0 24px 70px rgba(15, 23, 42, 0.08);
    }
    .hero {
      border-radius: 16px;
      padding: 16px 18px;
      color: #fff;
      background: linear-gradient(120deg, #1d4ed8 0%, #5b21b6 52%, #0284c7 100%);
      box-shadow: 0 12px 34px rgba(30, 64, 175, 0.27);
    }
    .hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .hero-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .logo {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.95);
      object-fit: contain;
      padding: 5px;
      border: 1px solid rgba(255, 255, 255, 0.85);
      flex-shrink: 0;
    }
    .logo-fallback {
      width: 56px;
      height: 56px;
      border-radius: 12px;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(255, 255, 255, 0.94);
      color: #1e40af;
      font-weight: 800;
      border: 1px solid rgba(255, 255, 255, 0.85);
      flex-shrink: 0;
    }
    h1 { font-size: 1.15rem; margin: 0 0 3px; line-height: 1.2; }
    .hero-meta { font-size: 0.79rem; opacity: 0.95; margin: 0; }
    .tag {
      display: inline-block;
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.45);
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    .shop-details {
      margin-top: 10px;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 14px;
      font-size: 0.76rem;
      line-height: 1.4;
    }
    .shop-details .full { grid-column: 1 / -1; }
    .ref { margin: 10px 0 0; color: #475569; font-size: 0.8rem; }
    .ref code { font-size: 0.78rem; }
    h2 { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin: 20px 0 8px; }
    .box { border: 1px solid #d8e3f3; border-radius: 12px; padding: 13px 16px; font-size: 0.9rem; background: linear-gradient(180deg, #fbfdff 0%, #f8fbff 100%); }
    .row { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0; }
    .muted { color: #64748b; }
    .grid-2 {
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin-top: 12px;
    }
    .panel-title {
      font-size: 0.68rem;
      text-transform: uppercase;
      letter-spacing: 0.11em;
      color: #64748b;
      margin: 0 0 8px;
      font-weight: 700;
    }
    .total {
      display: flex;
      justify-content: space-between;
      font-size: 1.2rem;
      font-weight: 800;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid #dbe7fb;
      color: #0f3bb8;
    }
    @media print {
      body { background: #fff; }
      .wrap { padding: 12px; border: none; border-radius: 0; }
      .hero { box-shadow: none; }
    }
    @media (max-width: 620px) {
      .grid-2, .shop-details { grid-template-columns: 1fr; }
      .tag { margin-top: 2px; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div class="hero-top">
        <div class="hero-left">
          <img class="logo" src="${esc(invoiceLogoUrl)}" alt="Shop logo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
          <div class="logo-fallback">SM</div>
          <div>
            <h1>${SHOP}</h1>
            <p class="hero-meta">Service receipt</p>
          </div>
        </div>
        <span class="tag">Service</span>
      </div>
      <div class="shop-details">
        <div><strong>GSTIN:</strong> ${esc(GSTIN)}</div>
        <div><strong>Date:</strong> ${esc(formatWhen(s.at))}</div>
        <div><strong>Cell:</strong> ${esc(SHOP_PHONE_PRIMARY)}</div>
        <div><strong>Alt:</strong> ${esc(SHOP_PHONE_SECONDARY)}</div>
        <div class="full"><strong>Address:</strong> ${esc(SHOP_ADDRESS)}</div>
      </div>
    </div>
    <p class="ref"><strong>Ref:</strong> <code>${esc(s.id)}</code></p>

    <div class="grid-2">
      <div class="box">
        <p class="panel-title">Customer</p>
        <div class="row"><span class="muted">Name</span><span>${esc(customer)}</span></div>
        <div class="row"><span class="muted">Phone</span><span>${esc(phone)}</span></div>
        <div class="row"><span class="muted">Address</span><span style="text-align:right;">${esc(address)}</span></div>
      </div>
      <div class="box">
        <p class="panel-title">Service summary</p>
        <div class="row"><span class="muted">Date</span><span>${esc(formatWhen(s.at))}</span></div>
        <div class="row"><span class="muted">Receipt ID</span><span>${esc(s.id)}</span></div>
      </div>
    </div>

    <h2>Service details</h2>
    <div class="box">
      <div><strong>Description</strong></div>
      <div style="margin-top:6px;">${esc(d)}</div>
    </div>

    <div class="box" style="margin-top: 12px; border-color:#bfdbfe; background: linear-gradient(180deg, #f9fbff 0%, #f2f8ff 100%);">
      <div class="row"><span>Total</span><span>${formatInr2(total)}</span></div>
      <div class="row"><span>Cash</span><span>${formatInr2(cash)}</span></div>
      <div class="row"><span>Online</span><span>${formatInr2(online)}</span></div>
      <div class="total"><span>Remaining</span><span>${formatInr2(remaining)}</span></div>
    </div>
  </div>

  <div class="wrap" style="page-break-before: always; margin-top: 20px; box-shadow: none; border: none; background: transparent;">
    <h2 style="text-align: center; font-size: 1.1rem; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 16px;">Terms &amp; Conditions</h2>
    <div style="display: flex; gap: 20px; font-size: 0.8rem; line-height: 1.6;">
      <div style="flex: 1;">
        <ol style="padding-left: 20px; margin: 0; color: #334155;">
          <li style="margin-bottom: 6px;">Please bring this receipt when you came to collect the equipment.</li>
          <li style="margin-bottom: 6px;">We are not responsible for the delay due to the non availability of spares.</li>
          <li style="margin-bottom: 6px;">We are not responsible for any complaint if the set is not collected within one month on the Date receipt.</li>
          <li style="margin-bottom: 6px;">We are not responsible for any damage due to the abnormal reasons at the time of repairing and the change in the model number during upgration.</li>
          <li style="margin-bottom: 6px;">We cannot give guarantee for any electronic components replace.</li>
          <li style="margin-bottom: 6px;">Extra amount will be charged for any additional repairs / services rendered other than those specified above.</li>
          <li style="margin-bottom: 6px;">Please check the equipment before delivery</li>
        </ol>
      </div>
      <div style="flex: 1;">
        <ol style="padding-left: 20px; margin: 0; color: #334155;">
          <li style="margin-bottom: 6px;">பொருள் வாங்க வரும் பொழுது கண்டிப்பாக இந்த ரசீதை கொண்டு வரவும்.</li>
          <li style="margin-bottom: 6px;">உதிரிப் பாகங்கள் கிடைக்காததால் ஏற்படும் தாமதத்திற்கு நாங்கள் பொறுப்பல்ல.</li>
          <li style="margin-bottom: 6px;">பொருளை பில் தேதியிலிருந்து 1 மாதத்திற்குள் பெறாவிட்டால் கம்பெனி பொறுப்பல்ல.</li>
          <li style="margin-bottom: 6px;">பழுது நீக்கும்பொழுது ஏற்படும் இழப்பிற்கு நாங்கள் பொறுப்பல்ல.</li>
          <li style="margin-bottom: 6px;">நாங்கள் மாற்றித் தரும் எலக்ட்ரானிக் உதிரி பாகங்களுக்கு உத்திரவாதம் கிடையாது.</li>
          <li style="margin-bottom: 6px;">மேலே குறிப்பிட்டதை தவிர ஏற்படும் வேலைகளுக்கு கூடுதலான சர்வீஸ் சார்ஜ் மற்றும் உதிரி பாகங்களுக்கு உண்டான விலை சேர்க்கப்படும்.</li>
          <li style="margin-bottom: 6px;">பொருள்களை பெற்றுக்கொள்ளும் பொழுது சரிபார்த்து பெற்றுக் கொள்ளவும்</li>
        </ol>
      </div>
    </div>
    <div style="margin-top: 50px; display: flex; justify-content: space-between; font-size: 0.85rem; font-weight: 600; color: #475569;">
      <div>Received Customer Sign : ..............................................</div>
      <div>Date : .....................................</div>
    </div>
  </div>
</body>
</html>`
}

/**
 * Open HTML in a new tab. Avoids:
 * - `window.open('')` + `document.write` (often blocked as a pop-up)
 * - `window.open(..., 'noopener')` (many browsers return `null` for the opener ref)
 * Uses a blob: URL, which loads like a normal navigation.
 */
export function openHtmlInNewWindow(html, printFlag = false) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  let url = URL.createObjectURL(blob)
  if (printFlag) {
    url += '#print'
  }
  const releaseLater = () => window.setTimeout(() => URL.revokeObjectURL(url), 90_000)

  const w = window.open(url, '_blank', 'noreferrer')
  if (w) {
    releaseLater()
    return true
  }

  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  a.setAttribute('aria-hidden', 'true')
  a.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  releaseLater()
  return true
}

export function downloadHtmlFile(filename, html) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function formatInrPdf(amount) {
  const n = Math.round(Number(amount) || 0)
  return `Rs. ${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

export function downloadTransactionInvoicePdf(t, { product, bill, formatSaleHeaderDate }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 10
  const contentW = pageW - margin * 2
  let y = margin

  const parsedLines = (() => {
    try {
      const arr = JSON.parse(t.invoiceLinesJson || '[]')
      return Array.isArray(arr) ? arr : []
    } catch {
      return []
    }
  })()
  const hasInvoiceLines = parsedLines.length > 0
  const invoiceLines = hasInvoiceLines
    ? parsedLines
    : [
        {
          productName: product?.name || '—',
          quantity: t.qty || 0,
          unitPrice: t.unitPrice || 0,
          color: product?.color || '',
          imei1: product?.imei1 || '',
          imei2: product?.imei2 || '',
        },
      ]
  const initial = Number.isFinite(Number(t.paidInitial))
    ? Math.round(Number(t.paidInitial))
    : Math.round(Number(t.cashIn || 0) + Number(t.onlineIn || 0))
  const emi = Number.isFinite(Number(t.paidEmi)) ? Math.round(Number(t.paidEmi)) : 0
  const cash = Math.round(Number(t.cashIn) || 0)
  const online = Math.round(Number(t.onlineIn) || 0)
  const upfront = cash + online
  const showInitialRow = emi > 0 || initial !== upfront

  doc.setFillColor(245, 248, 255)
  doc.rect(0, 0, pageW, 297, 'F')

  const cardX = margin
  const cardY = margin
  const cardW = contentW
  const cardH = 277
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(216, 226, 239)
  doc.roundedRect(cardX, cardY, cardW, cardH, 3, 3, 'FD')

  const safeLeft = cardX + 6
  const safeRight = cardX + cardW - 6
  const safeW = cardW - 12
  y = cardY + 6

  doc.setFillColor(37, 99, 235)
  doc.roundedRect(safeLeft, y, safeW, 34, 3, 3, 'F')
  try {
    const imgY = y + 4
    doc.addImage(getInvoiceLogoUrl(), 'PNG', safeLeft + 3, imgY, 12, 12)
  } catch {
    // optional
  }
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(SHOP, safeLeft + 18, y + 9)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  doc.text(`GSTIN: ${GSTIN}`, safeLeft + 18, y + 15)
  doc.text(`Cell: ${SHOP_PHONE_PRIMARY} | Alt: ${SHOP_PHONE_SECONDARY}`, safeLeft + 18, y + 20)
  doc.text(SHOP_ADDRESS, safeLeft + 18, y + 25, { maxWidth: safeW - 24 })
  doc.setFont('helvetica', 'bold')
  doc.text(String(t.billCategory || 'Mobile & accessories'), safeRight - 1, y + 9, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text(formatSaleHeaderDate(t.at), safeRight - 1, y + 15, { align: 'right' })
  doc.text(`Ref: ${t.id}`, safeRight - 1, y + 20, { align: 'right' })
  y += 40

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Customer', safeLeft, y)
  y += 5
  doc.setFillColor(249, 251, 255)
  doc.setDrawColor(219, 234, 254)
  doc.roundedRect(safeLeft, y - 2.5, safeW, 18, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.2)
  doc.text(`Name: ${String(t.customerName || '—')}`, safeLeft + 2, y + 2.5)
  doc.text(`Phone: ${String(t.customerPhone || '—')}`, safeLeft + safeW / 2, y + 2.5)
  doc.text(`Address: ${String(t.customerAddress || '—')}`, safeLeft + 2, y + 8)
  y += 20

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Line items', safeLeft, y)
  y += 5

  doc.setFillColor(241, 245, 255)
  doc.setDrawColor(199, 210, 254)
  doc.roundedRect(safeLeft, y - 3.5, safeW, 8, 1.5, 1.5, 'FD')
  doc.setTextColor(55, 65, 81)
  doc.setFontSize(8.5)
  doc.text('Description', safeLeft + 2, y + 1.4)
  doc.text('Qty x Rate', safeRight - 38, y + 1.4)
  doc.text('Amount', safeRight - 2, y + 1.4, { align: 'right' })
  y += 8

  for (const ln of invoiceLines) {
    y += 3
    doc.setDrawColor(226, 232, 240)
    doc.line(safeLeft, y, safeRight, y)
    y += 4.5
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(15, 23, 42)
    doc.text(String(ln.productName || '—'), safeLeft, y, { maxWidth: safeW - 54 })
    doc.setFont('helvetica', 'normal')
    const qty = Number(ln.quantity) || 0
    const unit = Number(ln.unitPrice) || 0
    const lineTotal = qty * unit
    doc.setTextColor(55, 65, 81)
    doc.text(`${qty} x ${formatInrPdf(unit)}`, safeRight - 2, y, { align: 'right' })
    y += 4
    const metaParts = []
    if (ln.color) metaParts.push(`Color ${ln.color}`)
    if (ln.imei1) metaParts.push(`IMEI 1 ${ln.imei1}`)
    if (ln.imei2) metaParts.push(`IMEI 2 ${ln.imei2}`)
    if (metaParts.length) {
      doc.setFontSize(8)
      doc.setTextColor(71, 85, 105)
      doc.text(metaParts.join(' | '), safeLeft, y, { maxWidth: safeW - 54 })
      doc.setTextColor(15, 23, 42)
    }
    doc.setFontSize(9.5)
    doc.setFont('helvetica', 'bold')
    doc.text(formatInrPdf(lineTotal), safeRight - 2, y, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    y += 4
  }

  y += 8
  doc.setFillColor(248, 250, 255)
  doc.setDrawColor(191, 219, 254)
  doc.roundedRect(safeLeft, y, safeW, 28, 2, 2, 'FD')
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(30, 41, 59)
  doc.text('Subtotal', safeLeft + 3, y)
  doc.text(formatInrPdf(bill.subtotal), safeRight - 3, y, { align: 'right' })
  y += 6
  doc.text(`GST ${bill.legacy ? '(legacy)' : `(${bill.gstRate}%)`}`, safeLeft + 3, y)
  doc.text(formatInrPdf(bill.legacy ? 0 : bill.gstAmount), safeRight - 3, y, { align: 'right' })
  y += 6
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(30, 64, 175)
  doc.setFontSize(11.5)
  doc.text('Grand total', safeLeft + 3, y)
  doc.text(formatInrPdf(bill.grandTotal), safeRight - 3, y, { align: 'right' })
  doc.setTextColor(15, 23, 42)
  y += 12

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Payment', safeLeft, y)
  y += 6
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(226, 232, 240)
  doc.roundedRect(safeLeft, y - 3, safeW, showInitialRow ? 24 : 19, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  if (showInitialRow) {
    doc.text('Initial / down payment', safeLeft + 3, y + 2)
    doc.text(formatInrPdf(initial), safeRight - 3, y + 2, { align: 'right' })
    y += 5
  }
  doc.text('EMI', safeLeft + 3, y + 2)
  doc.text(formatInrPdf(emi), safeRight - 3, y + 2, { align: 'right' })
  y += 5
  doc.text('Cash', safeLeft + 3, y + 2)
  doc.setTextColor(22, 101, 52)
  doc.setFont('helvetica', 'bold')
  doc.text(formatInrPdf(cash), safeRight - 3, y + 2, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  y += 5
  doc.text('Online', safeLeft + 3, y + 2)
  doc.setTextColor(3, 105, 161)
  doc.setFont('helvetica', 'bold')
  doc.text(formatInrPdf(online), safeRight - 3, y + 2, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)

  const footerY = cardY + cardH - 8
  doc.setDrawColor(226, 232, 240)
  doc.line(safeLeft, footerY - 3, safeRight, footerY - 3)
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text('Thank you for shopping with us.', safeLeft, footerY)
  doc.text('Generated from Mobile Shop Admin', safeRight, footerY, { align: 'right' })

  doc.save(`Invoice-${t.id}.pdf`)
}

export function downloadServiceInvoicePdf(s, { formatWhen }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 10
  const contentW = pageW - margin * 2

  const total = Math.round(Number(s.amount) || 0)
  const cash = Math.round(Number(s.cashIn) || 0)
  const online = Math.round(Number(s.onlineIn) || 0)
  const remaining = Math.max(0, total - (cash + online))
  const customer = s.customerName && String(s.customerName).trim() ? String(s.customerName).trim() : '—'
  const phone = s.customerPhone && String(s.customerPhone).trim() ? String(s.customerPhone).trim() : '—'
  const address = s.customerAddress && String(s.customerAddress).trim() ? String(s.customerAddress).trim() : '—'
  const description = s.note && String(s.note).trim() ? String(s.note).trim() : 'Service / other'

  doc.setFillColor(245, 248, 255)
  doc.rect(0, 0, pageW, 297, 'F')

  const cardX = margin
  const cardY = margin
  const cardW = contentW
  const cardH = 277
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(216, 226, 239)
  doc.roundedRect(cardX, cardY, cardW, cardH, 3, 3, 'FD')

  const safeLeft = cardX + 6
  const safeRight = cardX + cardW - 6
  const safeW = cardW - 12
  let y = cardY + 6

  doc.setFillColor(37, 99, 235)
  doc.roundedRect(safeLeft, y, safeW, 34, 3, 3, 'F')
  try {
    const imgY = y + 4
    doc.addImage(getInvoiceLogoUrl(), 'PNG', safeLeft + 3, imgY, 12, 12)
  } catch {
    // optional
  }
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(SHOP, safeLeft + 18, y + 9)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  doc.text(`GSTIN: ${GSTIN}`, safeLeft + 18, y + 15)
  doc.text(`Cell: ${SHOP_PHONE_PRIMARY} | Alt: ${SHOP_PHONE_SECONDARY}`, safeLeft + 18, y + 20)
  doc.text(SHOP_ADDRESS, safeLeft + 18, y + 25, { maxWidth: safeW - 24 })
  doc.setFont('helvetica', 'bold')
  doc.text('Service', safeRight - 1, y + 9, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text(formatWhen(s.at), safeRight - 1, y + 15, { align: 'right' })
  doc.text(`Ref: ${s.id}`, safeRight - 1, y + 20, { align: 'right' })
  y += 40

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Customer', safeLeft, y)
  y += 5
  doc.setFillColor(249, 251, 255)
  doc.setDrawColor(219, 234, 254)
  doc.roundedRect(safeLeft, y - 2.5, safeW, 18, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.2)
  doc.text(`Name: ${customer}`, safeLeft + 2, y + 2.5)
  doc.text(`Phone: ${phone}`, safeLeft + safeW / 2, y + 2.5)
  doc.text(`Address: ${address}`, safeLeft + 2, y + 8)
  y += 20

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Service summary', safeLeft, y)
  y += 5
  doc.setFillColor(251, 253, 255)
  doc.setDrawColor(216, 227, 243)
  doc.roundedRect(safeLeft, y - 3, safeW, 22, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text('Service details', safeLeft + 3, y + 2)
  doc.text(description, safeRight - 3, y + 2, { align: 'right', maxWidth: safeW * 0.62 })
  y += 10

  doc.setFillColor(248, 250, 255)
  doc.setDrawColor(191, 219, 254)
  doc.roundedRect(safeLeft, y, safeW, 28, 2, 2, 'FD')
  y += 6
  doc.setTextColor(30, 41, 59)
  doc.text('Total', safeLeft + 3, y)
  doc.text(formatInrPdf(total), safeRight - 3, y, { align: 'right' })
  y += 6
  doc.text('Cash', safeLeft + 3, y)
  doc.setTextColor(22, 101, 52)
  doc.setFont('helvetica', 'bold')
  doc.text(formatInrPdf(cash), safeRight - 3, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  y += 6
  doc.setTextColor(30, 41, 59)
  doc.text('Online', safeLeft + 3, y)
  doc.setTextColor(3, 105, 161)
  doc.setFont('helvetica', 'bold')
  doc.text(formatInrPdf(online), safeRight - 3, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  y += 6
  doc.setTextColor(30, 64, 175)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.text('Remaining', safeLeft + 3, y)
  doc.text(formatInrPdf(remaining), safeRight - 3, y, { align: 'right' })

  const footerY = cardY + cardH - 8
  doc.setDrawColor(226, 232, 240)
  doc.line(safeLeft, footerY - 3, safeRight, footerY - 3)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text('Thank you for choosing us for service.', safeLeft, footerY)
  doc.text('Generated from Mobile Shop Admin', safeRight, footerY, { align: 'right' })

  // Back side: Terms & Conditions
  doc.addPage()
  
  doc.setFillColor(255, 255, 255)
  doc.rect(0, 0, pageW, 297, 'F')

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Terms & Conditions', pageW / 2, 20, { align: 'center' })
  
  doc.setDrawColor(226, 232, 240)
  doc.line(margin, 25, pageW - margin, 25)
  
  const termsEnglish = [
    '1. Please bring this receipt when you came to collect the equipment.',
    '2. We are not responsible for the delay due to the non availability of spares.',
    '3. We are not responsible for any complaint if the set is not collected within one month on the Date receipt.',
    '4. We are not responsible for any damage due to the abnormal reasons at the time of repairing',
    '   and the change in the model number during upgration.',
    '5. We cannot give guarantee for any electronic components replace.',
    '6. Extra amount will be charged for any additional repairs / services rendered other than those specified above.',
    '7. Please check the equipment before delivery'
  ]

  let currentY = 35
  
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(51, 65, 85)
  for (const t of termsEnglish) {
    doc.text(t, margin + 5, currentY, { maxWidth: pageW - margin * 2 - 10 })
    currentY += 8
  }

  currentY += 10
  
  // Use browser canvas to perfectly render complex Tamil script (ligatures) as an image
  if (typeof document !== 'undefined') {
    const termsTamil = [
      '1. பொருள் வாங்க வரும் பொழுது கண்டிப்பாக இந்த ரசீதை கொண்டு வரவும்.',
      '2. உதிரிப் பாகங்கள் கிடைக்காததால் ஏற்படும் தாமதத்திற்கு நாங்கள் பொறுப்பல்ல.',
      '3. பொருளை பில் தேதியிலிருந்து 1 மாதத்திற்குள் பெறாவிட்டால் கம்பெனி பொறுப்பல்ல.',
      '4. பழுது நீக்கும்பொழுது ஏற்படும் இழப்பிற்கு நாங்கள் பொறுப்பல்ல.',
      '5. நாங்கள் மாற்றித் தரும் எலக்ட்ரானிக் உதிரி பாகங்களுக்கு உத்திரவாதம் கிடையாது.',
      '6. மேலே குறிப்பிட்டதை தவிர ஏற்படும் வேலைகளுக்கு கூடுதலான சர்வீஸ் சார்ஜ் மற்றும் உதிரி',
      '   பாகங்களுக்கு உண்டான விலை சேர்க்கப்படும்.',
      '7. பொருள்களை பெற்றுக்கொள்ளும் பொழுது சரிபார்த்து பெற்றுக் கொள்ளவும்'
    ]
    const pxPerMm = 3.78
    const usableWidthMm = pageW - margin * 2 - 10
    const w = usableWidthMm * pxPerMm
    const lineHeightMm = 8
    const h = termsTamil.length * lineHeightMm * pxPerMm
    
    const scale = 3
    const canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')
    ctx.scale(scale, scale)
    
    ctx.fillStyle = '#334155'
    ctx.font = '14px system-ui, -apple-system, sans-serif'
    ctx.textBaseline = 'top'
    
    let y = 0
    for (const t of termsTamil) {
      ctx.fillText(t, 0, y)
      y += lineHeightMm * pxPerMm
    }
    
    const heightMm = termsTamil.length * lineHeightMm
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', margin + 5, currentY - 2, usableWidthMm, heightMm)
    currentY += heightMm
  }
  
  currentY += 20
  doc.setFont('helvetica', 'bold')
  doc.text('Received Customer Sign : ..............................................', margin + 5, currentY)
  doc.text('Date : .....................................', pageW - margin - 5, currentY, { align: 'right' })

  doc.save(`Service-receipt-${s.id}.pdf`)
}

// ─── EXCHANGE INVOICE ──────────────────────────────────────────────────────────

export function buildExchangeInvoiceHtml(ex, { formatWhen }) {
  const invoiceLogoUrl = getInvoiceLogoUrl()
  const customer = ex.customerName || '—'
  const phone = ex.customerPhone || '—'
  const address = ex.customerAddress || '—'
  const device = ex.deviceDetails || '—'
  const color = ex.deviceColor || '—'
  const imei1 = ex.imei1 || '—'
  const imei2 = ex.imei2 || '—'
  const amount = Math.round(Number(ex.amount) || 0)
  const cashOut = Math.round(Number(ex.cashOut) || 0)
  const onlineOut = Math.round(Number(ex.onlineOut) || 0)
  const totalPaid = cashOut + onlineOut
  const balance = Math.max(0, amount - totalPaid)
  const isExchange = ex.isExchange !== false
  const typeLabel = isExchange ? 'Exchange' : 'Buy Old Device'
  const idProofLabels = { aadhar: 'Aadhar Card', driving_licence: 'Driving Licence', voter_id: 'Voter ID', passport: 'Passport' }
  const idProofLabel = idProofLabels[ex.idProofType] || ex.idProofType || '—'
  const dateStr = formatWhen(ex.at || new Date().toISOString())

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Exchange Receipt ${ex.id || ''}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, sans-serif;
      margin: 0;
      color: #0b1220;
      background: radial-gradient(circle at 8% 0%, #eef2ff 0%, #f8fafc 40%, #f0f9ff 100%);
    }
    .wrap { max-width: 780px; margin: 0 auto; padding: 24px; background: #fff; border: 1px solid #dbe4f0; border-radius: 18px; box-shadow: 0 24px 70px rgba(15,23,42,0.08); }
    .hero { border-radius: 16px; padding: 18px; color: #fff; background: linear-gradient(120deg, #1d4ed8 0%, #5b21b6 52%, #0284c7 100%); box-shadow: 0 12px 34px rgba(30, 64, 175, 0.27); }
    .hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .hero-left { display: flex; align-items: center; gap: 10px; }
    .logo { width: 56px; height: 56px; border-radius: 12px; background: rgba(255,255,255,0.95); object-fit: contain; padding: 5px; border: 1px solid rgba(255,255,255,0.85); flex-shrink: 0; }
    .logo-fallback { width: 56px; height: 56px; border-radius: 12px; display: none; align-items: center; justify-content: center; background: rgba(255,255,255,0.94); color: #1e40af; font-weight: 800; border: 1px solid rgba(255,255,255,0.85); flex-shrink: 0; }
    h1 { font-size: 1.15rem; margin: 0 0 3px; }
    .hero-meta { font-size: 0.79rem; opacity: 0.9; margin: 0; }
    .tag { display: inline-block; background: rgba(255,255,255,0.2); color: #fff; border: 1px solid rgba(255,255,255,0.4); padding: 4px 12px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; }
    .shop-details { margin-top: 10px; display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 6px 14px; font-size: 0.76rem; line-height: 1.4; }
    .shop-details .full { grid-column: 1 / -1; }
    h2 { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin: 20px 0 8px; }
    .box { border: 1px solid #d8e3f3; border-radius: 12px; padding: 13px 16px; font-size: 0.9rem; background: linear-gradient(180deg, #fbfdff 0%, #f8fbff 100%); }
    .row { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0; }
    .muted { color: #64748b; }
    .grid-2 { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0,1fr)); margin-top: 12px; }
    .panel-title { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.11em; color: #64748b; margin: 0 0 8px; font-weight: 700; }
    .total { display: flex; justify-content: space-between; font-size: 1.2rem; font-weight: 800; margin-top: 12px; padding-top: 12px; border-top: 1px solid #dbe7fb; color: #0f3bb8; }
    .photo-box { text-align: center; padding: 8px; }
    .photo-box img { max-height: 100px; border-radius: 10px; object-fit: cover; border: 1px solid #d8e3f3; }
    .sign-block { margin-top: 40px; display: flex; justify-content: space-between; font-size: 0.82rem; font-weight: 600; color: #475569; }
    .legal { margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 14px; font-size: 0.76rem; color: #475569; line-height: 1.6; }
    .legal p { margin: 4px 0; }
    @media print { body { background:#fff; } .wrap { padding:12px; border:none; border-radius:0; } }
    @media (max-width: 620px) { .grid-2, .shop-details { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div class="hero-top">
        <div class="hero-left">
          <img class="logo" src="${esc(invoiceLogoUrl)}" alt="Shop logo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
          <div class="logo-fallback">SM</div>
          <div>
            <h1>${SHOP}</h1>
            <p class="hero-meta">${typeLabel} Receipt</p>
          </div>
        </div>
        <span class="tag">${typeLabel}</span>
      </div>
      <div class="shop-details">
        <div><strong>GSTIN:</strong> ${esc(GSTIN)}</div>
        <div><strong>Date:</strong> ${esc(dateStr)}</div>
        <div><strong>Cell:</strong> ${esc(SHOP_PHONE_PRIMARY)}</div>
        <div><strong>Alt:</strong> ${esc(SHOP_PHONE_SECONDARY)}</div>
        <div class="full"><strong>Address:</strong> ${esc(SHOP_ADDRESS)}</div>
      </div>
    </div>

    <div class="grid-2" style="margin-top:16px;">
      <div class="box">
        <p class="panel-title">Customer details</p>
        <div class="row"><span class="muted">Name</span><span>${esc(customer)}</span></div>
        <div class="row"><span class="muted">Working Status</span><span>${esc(ex.workingStatus || '—')}</span></div>
        <div class="row"><span class="muted">Phone</span><span>${esc(phone)}</span></div>
        <div class="row"><span class="muted">Address</span><span style="text-align:right;">${esc(address)}</span></div>
        <div class="row"><span class="muted">ID Proof</span><span>${esc(idProofLabel)}</span></div>
      </div>
      <div class="box">
        <p class="panel-title">Device & Payment details</p>
        <div class="row"><span class="muted">Device</span><span>${esc(device)}</span></div>
        <div class="row"><span class="muted">Color</span><span>${esc(color)}</span></div>
        <div class="row"><span class="muted">IMEI 1</span><span>${esc(imei1)}</span></div>
        <div class="row"><span class="muted">IMEI 2</span><span>${esc(imei2)}</span></div>
        <div style="border-top: 1px dashed #dbe7fb; margin-top: 8px; padding-top: 8px;">
          <div class="row"><span class="muted">${typeLabel} Value</span><strong>₹${amount.toLocaleString('en-IN')}</strong></div>
          <div class="row"><span class="muted">Paid using Cash</span><span style="color: #166534; font-weight: 600;">₹${cashOut.toLocaleString('en-IN')}</span></div>
          <div class="row"><span class="muted">Paid using Online</span><span style="color: #0369a1; font-weight: 600;">₹${onlineOut.toLocaleString('en-IN')}</span></div>
        </div>
        <div class="total"><span>Balance</span><span>₹${balance.toLocaleString('en-IN')}</span></div>
      </div>
    </div>

    ${(ex.customerImageData || ex.idProofImageData || ex.deviceImageData) ? `
    <h2>Proof images</h2>
    <div class="grid-2">
      ${ex.customerImageData ? `<div class="box photo-box"><p class="panel-title">Customer photo</p><img src="${ex.customerImageData}" alt="Customer" /></div>` : ''}
      ${ex.idProofImageData ? `<div class="box photo-box"><p class="panel-title">${esc(idProofLabel)}</p><img src="${ex.idProofImageData}" alt="ID Proof" /></div>` : ''}
      ${ex.deviceImageData ? `<div class="box photo-box"><p class="panel-title">Device photo</p><img src="${ex.deviceImageData}" alt="Device" /></div>` : ''}
    </div>` : ''}

    ${ex.note ? `<h2>Notes</h2><div class="box">${esc(ex.note)}</div>` : ''}

    <div class="sign-block">
      <div>Authorized Signature: ________________________________</div>
      <div>Customer Signature: ________________________________</div>
    </div>

    <div class="legal" style="border-top: 1px solid #dbe4f0; padding-top: 16px; margin-top: 24px; font-size: 0.78rem; line-height: 1.6;">
      <p style="margin: 4px 0; font-weight: 600; color: #1e293b;">மேலே குறிப்பிட்டுள்ள விபரங்கள் அனைத்தும் சரியானவை மற்றும் இதில் குறிப்பிட்டுள்ள Mobile Net Work மற்றும் Sim Number கள் நான் உபயோகித்தவை. இதனால் ஏதேனும் சட்டப்பிரச்சனை கள் ஏற்படும் பட்சத்தில் அதற்கு முழு பொறுப்பும் நானே ஏற்பேன்.</p>
      <p style="margin: 4px 0; color: #475569; font-style: italic;">(All the details mentioned above are correct and the Mobile Network and Sim Numbers used on this device were mine. I take full responsibility for any legal issues that may arise.)</p>
      <p style="margin: 12px 0 4px; font-weight: 700; color: #b91c1c;">குறிப்பு: விற்கப்பட்ட பழைய மொபைல்கள் திரும்ப வாங்கப்பட மாட்டாது.</p>
      <p style="margin: 4px 0 8px; color: #b91c1c; font-style: italic; font-size: 0.75rem;">(Note: Exchanged or sold old mobile devices will not be taken back under any circumstances.)</p>
      <p style="margin-top:16px; color:#94a3b8; font-size:0.7rem;">Generated by ${SHOP} — ${dateStr} | Ref: ${esc(ex.id || '—')}</p>
    </div>
  </div>
  <script>
    if (window.location.hash === '#print') {
      window.onload = function() {
        setTimeout(function() {
          window.print();
        }, 300);
      }
    }
  </script>
</body>
</html>`
}

export function downloadExchangeInvoicePdf(ex, { formatWhen }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 10
  const contentW = pageW - margin * 2
  let y = margin

  const isExchange = ex.isExchange !== false
  const typeLabel = isExchange ? 'Exchange' : 'Buy Old Device'
  const amount = Math.round(Number(ex.amount) || 0)
  const cashOut = Math.round(Number(ex.cashOut) || 0)
  const onlineOut = Math.round(Number(ex.onlineOut) || 0)
  const totalPaid = cashOut + onlineOut
  const balance = Math.max(0, amount - totalPaid)
  const dateStr = formatWhen(ex.at || new Date().toISOString())
  const idProofLabels = { aadhar: 'Aadhar Card', driving_licence: 'Driving Licence', voter_id: 'Voter ID', passport: 'Passport' }
  const idProofLabel = idProofLabels[ex.idProofType] || ex.idProofType || '—'

  doc.setFillColor(245, 248, 255)
  doc.rect(0, 0, pageW, 297, 'F')

  const cardX = margin
  const cardY = margin
  const cardW = contentW
  const cardH = 277
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(216, 226, 239)
  doc.roundedRect(cardX, cardY, cardW, cardH, 3, 3, 'FD')

  const safeLeft = cardX + 6
  const safeRight = cardX + cardW - 6
  const safeW = cardW - 12
  y = cardY + 6

  doc.setFillColor(37, 99, 235)
  doc.roundedRect(safeLeft, y, safeW, 34, 3, 3, 'F')
  try {
    doc.addImage(getInvoiceLogoUrl(), 'PNG', safeLeft + 3, y + 4, 12, 12)
  } catch { /* optional */ }
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(SHOP, safeLeft + 18, y + 9)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  doc.text(`GSTIN: ${GSTIN}`, safeLeft + 18, y + 15)
  doc.text(`Cell: ${SHOP_PHONE_PRIMARY} | Alt: ${SHOP_PHONE_SECONDARY}`, safeLeft + 18, y + 20)
  doc.text(SHOP_ADDRESS, safeLeft + 18, y + 25, { maxWidth: safeW - 24 })
  doc.setFont('helvetica', 'bold')
  doc.text(typeLabel, safeRight - 1, y + 9, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text(dateStr, safeRight - 1, y + 15, { align: 'right' })
  doc.text(`Ref: ${ex.id || '—'}`, safeRight - 1, y + 20, { align: 'right' })
  y += 40

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Customer details', safeLeft, y)
  y += 5
  doc.setFillColor(249, 251, 255)
  doc.setDrawColor(219, 234, 254)
  doc.roundedRect(safeLeft, y - 2.5, safeW / 2 - 2, 26, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`Name: ${ex.customerName || '—'}`, safeLeft + 2, y + 2.5)
  doc.text(`Phone: ${ex.customerPhone || '—'}`, safeLeft + 2, y + 8)
  doc.text(`Work: ${ex.workingStatus || '—'}`, safeLeft + 2, y + 14)
  doc.text(`ID: ${idProofLabel}`, safeLeft + 2, y + 20)

  doc.setFillColor(249, 251, 255)
  doc.setDrawColor(219, 234, 254)
  const midX = safeLeft + safeW / 2 + 2
  doc.roundedRect(midX, y - 2.5, safeW / 2 - 2, 26, 2, 2, 'FD')
  doc.text(`Device: ${ex.deviceDetails || '—'}`, midX + 2, y + 2.5, { maxWidth: safeW / 2 - 6 })
  doc.text(`Color: ${ex.deviceColor || '—'}`, midX + 2, y + 8)
  doc.text(`IMEI 1: ${ex.imei1 || '—'}`, midX + 2, y + 14)
  doc.text(`IMEI 2: ${ex.imei2 || '—'}`, midX + 2, y + 20)
  y += 32

  doc.setFillColor(248, 250, 255)
  doc.setDrawColor(191, 219, 254)
  doc.roundedRect(safeLeft, y, safeW, 28, 2, 2, 'FD')
  y += 5.5

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(30, 41, 59)
  doc.text(`${typeLabel} Value`, safeLeft + 3, y)
  doc.text(formatInrPdf(amount), safeRight - 3, y, { align: 'right' })
  y += 5.5

  doc.text('Paid using Cash', safeLeft + 3, y)
  doc.setTextColor(22, 101, 52)
  doc.text(formatInrPdf(cashOut), safeRight - 3, y, { align: 'right' })
  y += 5.5

  doc.setTextColor(30, 41, 59)
  doc.text('Paid using Online', safeLeft + 3, y)
  doc.setTextColor(3, 105, 161)
  doc.text(formatInrPdf(onlineOut), safeRight - 3, y, { align: 'right' })
  y += 5.5

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(30, 64, 175)
  doc.text('Balance', safeLeft + 3, y)
  doc.text(formatInrPdf(balance), safeRight - 3, y, { align: 'right' })
  y += 6.5

  if (ex.note) {
    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(`Notes: ${ex.note}`, safeLeft, y, { maxWidth: safeW })
    y += 10
  }

  // Terms & Conditions block in PDF (rendered via Canvas to perfectly support Tamil unicode)
  y += 2
  doc.setDrawColor(226, 232, 240)
  doc.line(safeLeft, y, safeRight, y)
  y += 5

  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 280
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 1200, 280)
  ctx.textBaseline = 'top'

  // Tamil Main Terms
  ctx.fillStyle = '#1e293b'
  ctx.font = '600 20px "Segoe UI", system-ui, -apple-system, sans-serif'
  ctx.fillText('மேலே குறிப்பிட்டுள்ள விபரங்கள் அனைத்தும் சரியானவை மற்றும் இதில் குறிப்பிட்டுள்ள Mobile', 0, 0)
  ctx.fillText('Net Work மற்றும் Sim Number கள் நான் உபயோகித்தவை. இதனால் ஏதேனும் சட்டப்பிரச்சனை', 0, 28)
  ctx.fillText('கள் ஏற்படும் பட்சத்தில் அதற்கு முழு பொறுப்பும் நானே ஏற்பேன்.', 0, 56)

  // English Main Terms
  ctx.fillStyle = '#475569'
  ctx.font = 'italic 18px "Segoe UI", system-ui, -apple-system, sans-serif'
  ctx.fillText('(All the details mentioned above are correct and the Mobile Network and Sim Numbers used on this device were mine.', 0, 94)
  ctx.fillText('I take full responsibility for any legal issues that may arise.)', 0, 118)

  // Tamil Note
  ctx.fillStyle = '#b91c1c'
  ctx.font = 'bold 20px "Segoe UI", system-ui, -apple-system, sans-serif'
  ctx.fillText('குறிப்பு: விற்கப்பட்ட பழைய மொபைல்கள் திரும்ப வாங்கப்பட மாட்டாது.', 0, 160)

  // English Note
  ctx.fillStyle = '#b91c1c'
  ctx.font = 'italic 18px "Segoe UI", system-ui, -apple-system, sans-serif'
  ctx.fillText('(Note: Exchanged or sold old mobile devices will not be taken back under any circumstances.)', 0, 188)

  try {
    const termsImg = canvas.toDataURL('image/png')
    const imgH = safeW * (280 / 1200)
    doc.addImage(termsImg, 'PNG', safeLeft, y, safeW, imgH)
    y += imgH + 5
  } catch (err) {
    // Fallback if canvas fails
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(71, 85, 105)
    doc.text('Terms & Conditions (Tamil text available on printed invoice):', safeLeft, y)
    y += 4
    doc.text('1. All details mentioned above are correct and Sim Numbers used were mine. I take full responsibility for legal issues.', safeLeft, y)
    y += 4
    doc.text('2. Note: Exchanged/sold old mobile devices will not be taken back under any circumstances.', safeLeft, y)
    y += 8
  }

  const footerY = cardY + cardH - 22
  doc.setDrawColor(216, 226, 239)
  doc.line(safeLeft, footerY - 3, safeRight, footerY - 3)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  doc.text('Authorized Signature: ________________________________', safeLeft, footerY)
  doc.text('Customer Signature: ________________________________', safeLeft, footerY + 8)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(148, 163, 184)
  doc.text(`Generated by ${SHOP} | ${dateStr}`, safeRight, footerY + 14, { align: 'right' })

  doc.save(`Exchange-${ex.id || 'receipt'}.pdf`)
}
