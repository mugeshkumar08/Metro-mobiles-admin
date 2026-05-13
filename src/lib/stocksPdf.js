import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import logoUrl from '../assets/logo.png'

const SHOP = 'Sri Metro Mobiles'
const GSTIN = '33DBCPR0025Q1ZK'
const SHOP_PHONE = '9500700797, 9500700764'
const SHOP_ADDRESS = '866, Near Arunachala Easwarar Kovil, Gandhi Silai, RAJAPALAYAM - 626 117.'

const COLOR = {
  headerBar: [241, 245, 249],
  headerBlue: [30, 64, 175],
  grid: [226, 232, 240],
  ink: [15, 23, 42],
  muted: [71, 85, 105],
  tableHead: [30, 58, 138],
}

export function downloadStocksPdf(rows, productsById, categories, brands, suppliers, soldQtyByProductId) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 14
  const headerH = 36
  const logoSize = 14

  // Draw header background
  doc.setFillColor(...COLOR.headerBar)
  doc.rect(0, 0, pageW, headerH, 'F')
  doc.setDrawColor(...COLOR.grid)
  doc.setLineWidth(0.4)
  doc.line(0, headerH, pageW, headerH)

  // Add Logo
  try {
    doc.addImage(logoUrl, 'PNG', margin, 9, logoSize, logoSize)
  } catch {
    // Ignore if logo fails
  }

  const textLeft = margin + logoSize + 4

  // Shop Name
  doc.setFontSize(17)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COLOR.headerBlue)
  doc.text(SHOP, textLeft, 17)

  // Report Title
  doc.setFontSize(11.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COLOR.ink)
  doc.text('Stocks Report', textLeft, 24)

  // Generation Date
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...COLOR.muted)
  doc.text(`Generated: ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`, textLeft, 29.5)

  // Shop Details (Right aligned)
  doc.setFontSize(8)
  const rightTextX = pageW - margin
  doc.text(`GSTIN: ${GSTIN}`, rightTextX, 13, { align: 'right' })
  doc.text(`Phone: ${SHOP_PHONE}`, rightTextX, 18, { align: 'right' })
  doc.text(SHOP_ADDRESS, rightTextX, 23, { align: 'right' })

  // Reset text color for table
  doc.setTextColor(...COLOR.ink)

  // Table
  const head = [['Date', 'Product', 'SKU', 'Category', 'Brand', 'Supplier', 'Sold Qty', 'Qty']]
  const body = rows.map((r) => {
    const p = productsById[r.productId]
    let date = r.at
    try {
      date = new Date(r.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    } catch {}
    
    const productName = p ? p.name : '—'
    const sku = p && p.sku ? p.sku : '—'
    const cat = p ? categories[p.categoryId] || '—' : '—'
    const brand = p ? brands[p.brandId] || '—' : '—'
    const supplier = suppliers[r.supplierId] || '—'
    const soldQty = String(soldQtyByProductId[r.productId] || 0)
    const qty = String(Math.max(0, Math.round(Number(p?.stockQty) || 0)))

    return [date, productName, sku, cat, brand, supplier, soldQty, qty]
  })

  autoTable(doc, {
    startY: headerH + 6,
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
      0: { cellWidth: 32 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 26 },
      3: { cellWidth: 28 },
      4: { cellWidth: 26 },
      5: { cellWidth: 36 },
      6: { cellWidth: 16, halign: 'right' },
      7: { cellWidth: 12, halign: 'right' },
    },
    margin: { left: margin, right: margin },
  })

  doc.save('stocks-report.pdf')
}
