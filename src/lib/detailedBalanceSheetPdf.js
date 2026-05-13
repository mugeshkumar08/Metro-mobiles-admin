import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import logoUrl from '../assets/logo.png'

/**
 * jsPDF built-in fonts do not support the Unicode rupee sign (₹). Use ASCII "Rs." + en-IN grouping.
 */
function formatInrPdf(amount) {
  const n = Math.round(Number(amount) || 0)
  return `Rs. ${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

const COLOR = {
  ink: [15, 23, 42],
  muted: [71, 85, 105],
  sale: [30, 64, 175],
  saleBg: [219, 234, 254],
  service: [22, 101, 52],
  serviceBg: [220, 252, 231],
  expense: [185, 28, 28],
  expenseBg: [254, 226, 226],
  headerBar: [241, 245, 249],
  headerBlue: [30, 64, 175],
  tableHead: [30, 58, 138],
  profitBg: [236, 253, 245],
  profitText: [21, 128, 61],
  grid: [226, 232, 240],
}

function formatCellDate(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return ''
  }
}

function formatDetailForPdf(row) {
  const d = String(row.details ?? '')
  const m = row.detailsMeta ? String(row.detailsMeta) : ''
  return m ? `${d} — ${m}` : d
}

function kindLabel(row) {
  if (row.rowKind === 'sale') return 'Sale'
  if (row.rowKind === 'service') return 'Service'
  if (row.rowKind === 'expense') return row.expenseSource === 'sale_line' ? 'Expense / Line' : 'Expense / Shop'
  return ''
}

function kindBadgeCell(row) {
  const label = kindLabel(row)
  if (row.rowKind === 'sale') {
    return { content: label, styles: { fillColor: COLOR.saleBg, textColor: COLOR.sale, fontStyle: 'bold', halign: 'center' } }
  }
  if (row.rowKind === 'service') {
    return { content: label, styles: { fillColor: COLOR.serviceBg, textColor: COLOR.service, fontStyle: 'bold', halign: 'center' } }
  }
  if (row.rowKind === 'expense') {
    return { content: label, styles: { fillColor: COLOR.expenseBg, textColor: COLOR.expense, fontStyle: 'bold', halign: 'center' } }
  }
  return { content: label, styles: { fontStyle: 'bold', halign: 'center' } }
}

function moneyCell(val, rgb) {
  if (val == null || val === '') return ''
  return {
    content: formatInrPdf(val),
    styles: { textColor: rgb, fontStyle: 'bold' },
  }
}

function buildBodyRows(rows, totals) {
  if (rows.length === 0) {
    return [
      [
        {
          content: 'No activity in this period.',
          colSpan: 8,
          styles: { halign: 'center', textColor: [120, 120, 120], fillColor: [255, 255, 255] },
        },
      ],
    ]
  }

  const body = rows.map((r) => [
    formatCellDate(r.at),
    kindBadgeCell(r),
    formatDetailForPdf(r),
    r.party ? String(r.party) : '-',
    r.qty != null ? String(r.qty) : '-',
    moneyCell(r.sales, COLOR.sale),
    moneyCell(r.service, COLOR.service),
    moneyCell(r.expenses, COLOR.expense),
  ])

  body.push([
    {
      content: 'Totals',
      colSpan: 5,
      styles: { fontStyle: 'bold', halign: 'right', fillColor: [248, 250, 252], textColor: COLOR.ink },
    },
    moneyCell(totals.salesSum, COLOR.sale),
    moneyCell(totals.serviceSum, COLOR.service),
    moneyCell(totals.expenseSum, COLOR.expense),
  ])

  return body
}

function drawColoredSummary(doc, margin, y, rows, totals) {
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  let x = margin
  const parts = [
    { text: 'Lines: ', color: COLOR.muted },
    { text: String(rows.length), color: COLOR.ink, bold: true },
    { text: '  |  Sales ', color: COLOR.muted },
    { text: formatInrPdf(totals.salesSum), color: COLOR.sale, bold: true },
    { text: '  |  Service ', color: COLOR.muted },
    { text: formatInrPdf(totals.serviceSum), color: COLOR.service, bold: true },
    { text: '  |  Expenses ', color: COLOR.muted },
    { text: formatInrPdf(totals.expenseSum), color: COLOR.expense, bold: true },
  ]
  for (const p of parts) {
    doc.setFont('helvetica', p.bold ? 'bold' : 'normal')
    doc.setTextColor(...p.color)
    doc.text(p.text, x, y)
    x += doc.getTextWidth(p.text)
  }
  doc.setTextColor(...COLOR.ink)
  doc.setFont('helvetica', 'normal')
}

/**
 * Download the dashboard detailed balance sheet as a PDF (landscape A4).
 */
export function downloadDetailedBalanceSheetPdf({
  shopName = 'Mobile Shop',
  periodLabel,
  presetLabel,
  rows,
  totals,
  netProfit,
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 14
  const headerH = 36
  const logoSize = 14
  let y = margin

  doc.setFillColor(...COLOR.headerBar)
  doc.rect(0, 0, pageW, headerH, 'F')
  doc.setDrawColor(...COLOR.grid)
  doc.setLineWidth(0.4)
  doc.line(0, headerH, pageW, headerH)

  try {
    doc.addImage(logoUrl, 'PNG', margin, 9, logoSize, logoSize)
  } catch {
    /* logo optional if asset fails */
  }

  const textLeft = margin + logoSize + 4
  doc.setFontSize(17)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COLOR.headerBlue)
  doc.text(String(shopName), textLeft, 17)

  doc.setFontSize(11.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COLOR.ink)
  doc.text('Detailed balance sheet', textLeft, 24)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...COLOR.muted)
  let metaY = 29.5
  doc.text(`Period: ${periodLabel}`, textLeft, metaY)
  metaY += 4
  if (presetLabel) {
    doc.text(`Selection: ${presetLabel}`, textLeft, metaY)
    metaY += 4
  }
  const gen = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  doc.text(`Generated: ${gen}`, textLeft, presetLabel ? metaY : metaY)
  doc.setTextColor(...COLOR.ink)

  y = headerH + 6
  drawColoredSummary(doc, margin, y, rows, totals)
  y += 8

  const head = [['Date', 'Kind', 'Detail', 'Party', 'Qty', 'Sales', 'Service', 'Expenses']]
  const body = buildBodyRows(rows, totals)

  autoTable(doc, {
    startY: y,
    head,
    body,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: COLOR.ink,
      lineColor: COLOR.grid,
      lineWidth: 0.05,
    },
    headStyles: {
      fillColor: COLOR.tableHead,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: { fillColor: [252, 252, 253] },
    columnStyles: {
      0: { cellWidth: 36 },
      1: { cellWidth: 28 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 34 },
      4: { cellWidth: 11, halign: 'right' },
      5: { cellWidth: 28, halign: 'right' },
      6: { cellWidth: 28, halign: 'right' },
      7: { cellWidth: 28, halign: 'right' },
    },
    margin: { left: margin, right: margin },
    didParseCell(data) {
      if (data.section === 'body' && rows.length > 0) {
        const isTotalRow = data.row.index === rows.length
        if (!isTotalRow && data.column.index !== 1) {
          data.cell.styles.fillColor = data.row.index % 2 === 1 ? [252, 252, 253] : [255, 255, 255]
        }
        if (isTotalRow) {
          data.cell.styles.fillColor = [241, 245, 249]
        }
      }
    },
  })

  const after = doc.lastAutoTable?.finalY ?? y + 20
  const barH = 11
  const profitY = Math.min(after + 8, pageH - margin - barH - 2)

  doc.setFillColor(...COLOR.profitBg)
  doc.setDrawColor(...COLOR.grid)
  doc.roundedRect(margin, profitY, pageW - 2 * margin, barH, 1.5, 1.5, 'FD')

  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COLOR.profitText)
  const sign = netProfit >= 0 ? '+' : '-'
  const profitLabel = 'Net profit (Sales + Service - Expenses)'
  const profitVal = `${sign}${formatInrPdf(Math.abs(netProfit))}`
  doc.text(profitLabel, margin + 3, profitY + 7)
  doc.text(profitVal, pageW - margin - 3, profitY + 7, { align: 'right' })

  doc.setTextColor(...COLOR.ink)

  const safeFile = String(periodLabel)
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 80)
  doc.save(`balance-sheet_${safeFile || 'export'}.pdf`)
}
