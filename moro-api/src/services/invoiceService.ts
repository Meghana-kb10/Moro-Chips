import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'
import { extractFivePercentGst } from './gstService.js'

const rs = (paise: number) => `Rs. ${(paise / 100).toFixed(2)}`

export async function generateGstInvoicePdf(orderId: string, requesterUserId?: string, allowStaff = false) {
  const order = await prisma.orders.findFirst({
    where: {
      OR: [{ id: orderId }, { order_number: orderId }],
    },
    include: {
      order_items: {
        include: { products: { select: { name: true, sku: true } } },
      },
      users: { select: { name: true, phone: true } },
    },
  })

  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')
  if (!allowStaff && requesterUserId && order.user_id !== requesterUserId) {
    throw new AppError(403, 'FORBIDDEN', 'Not permitted to access this invoice')
  }

  const sellerSetting = await prisma.platform_settings.findUnique({ where: { key: 'gst.seller' } })
  const seller = (sellerSetting?.value as Record<string, string> | undefined) || {}
  const legalName = seller.legalName || 'Moro Foods India Pvt. Ltd.'
  const gstin = seller.gstin || '29AABCM0000F1Z5'
  const fssai = seller.fssaiRelabellerLicense || '10026043001842'

  const addr = (order.shipping_address_snapshot || {}) as Record<string, string>
  const stateCode = addr.stateCode || 'KA'
  const split = extractFivePercentGst(order.total_paise / 100, stateCode)

  const doc = await PDFDocument.create()
  const page = doc.addPage([595.28, 841.89]) // A4
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  let y = 790
  page.drawText('TAX INVOICE (5% GST)', { x: 48, y, size: 18, font: bold, color: rgb(0.09, 0.08, 0.07) })
  page.drawText(`Invoice #: ${order.invoice_number || order.order_number}`, { x: 360, y: y + 4, size: 11, font: bold })
  y -= 18
  page.drawText(`Order #: ${order.order_number}   Date: ${order.created_at.toISOString().slice(0, 10)}`, {
    x: 360,
    y,
    size: 9.5,
    font,
  })

  y -= 28
  page.drawText(`Seller: ${legalName}`, { x: 48, y, size: 10.5, font: bold })
  y -= 14
  page.drawText(`GSTIN: ${gstin}   |   FSSAI: ${fssai}   |   Origin State: KA`, { x: 48, y, size: 9, font })

  y -= 26
  page.drawText('Bill To / Ship To:', { x: 48, y, size: 10.5, font: bold })
  y -= 14
  page.drawText(`${addr.recipientName || order.users?.name || 'Valued Customer'} (${addr.phone || order.users?.phone || ''})`, {
    x: 48,
    y,
    size: 9.5,
    font,
  })
  y -= 13
  page.drawText(`${addr.addressLine || ''}, ${addr.city || ''}, ${addr.state || ''} ${addr.pincode || ''} [${stateCode}]`, {
    x: 48,
    y,
    size: 9.5,
    font,
  })

  y -= 30
  page.drawRectangle({ x: 48, y: y - 4, width: 499, height: 20, color: rgb(0.95, 0.92, 0.88) })
  page.drawText('Description', { x: 54, y: y + 2, size: 9.5, font: bold })
  page.drawText('HSN', { x: 265, y: y + 2, size: 9.5, font: bold })
  page.drawText('Qty', { x: 335, y: y + 2, size: 9.5, font: bold })
  page.drawText('Rate', { x: 390, y: y + 2, size: 9.5, font: bold })
  page.drawText('Line Total', { x: 470, y: y + 2, size: 9.5, font: bold })

  y -= 20
  for (const item of order.order_items) {
    page.drawText(`${item.products.name} (${item.products.sku})`.slice(0, 42), { x: 54, y, size: 9.5, font })
    page.drawText(item.hsn_code_snapshot, { x: 265, y, size: 9.5, font })
    page.drawText(String(item.quantity), { x: 338, y, size: 9.5, font })
    page.drawText(rs(item.unit_price_paise), { x: 390, y, size: 9.5, font })
    page.drawText(rs(item.line_total_paise), { x: 470, y, size: 9.5, font })
    y -= 16
  }

  y -= 14
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 0.7, color: rgb(0.75, 0.7, 0.65) })
  y -= 18

  const summaryRows: [string, string][] = [
    ['Subtotal (MRP Inclusive)', rs(order.subtotal_paise)],
    ['Discounts & Box/Prepaid Savings', `-${rs(order.discount_paise)}`],
    ['Shipping Charges (5-Ply Carton)', order.shipping_paise === 0 ? 'FREE' : rs(order.shipping_paise)],
    ...(order.cod_fee_paise > 0 ? [['COD Handling Fee', rs(order.cod_fee_paise)] as [string, string]] : []),
    ['Taxable Value', rs(split.taxablePaise)],
    ...(split.isIntraState
      ? [
          ['CGST (2.5%)', rs(split.cgstPaise)] as [string, string],
          ['SGST (2.5%)', rs(split.sgstPaise)] as [string, string],
        ]
      : [['IGST (5.0%)', rs(split.igstPaise)] as [string, string]]),
    ['Grand Total Payable', rs(order.total_paise)],
  ]

  for (const [label, val] of summaryRows) {
    const isTotal = label === 'Grand Total Payable'
    page.drawText(label, { x: 280, y, size: isTotal ? 11 : 9.5, font: isTotal ? bold : font })
    page.drawText(val, { x: 470, y, size: isTotal ? 11 : 9.5, font: isTotal ? bold : font })
    y -= 16
  }

  return doc.save()
}
