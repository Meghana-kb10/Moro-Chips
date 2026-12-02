import { createHash } from 'node:crypto'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'
import { newId } from '../utils/orderNo.js'
import { recordAuditLog } from './auditService.js'
import { recommendCartonForOrder } from './cartonMatchService.js'
import { assessCodRisk } from './codRiskService.js'

export function estimateServiceability(pincode: string, weightG = 1000) {
  const clean = pincode.replace(/\D/g, '').slice(0, 6)
  if (!/^\d{6}$/.test(clean)) {
    throw new AppError(400, 'INVALID_PINCODE', 'Enter a valid 6-digit Indian pincode')
  }
  const assessment = assessCodRisk({
    pincode: clean,
    street: '10 Main Road Check',
    orderTotalRs: 700,
  })
  const slabs = Math.max(1, Math.ceil(weightG / 500))
  const estimatedFreightPaise = (55 + (slabs - 1) * 28) * 100

  return {
    serviceable: true,
    pincode: clean,
    city: assessment.city,
    state: assessment.state,
    stateCode: assessment.stateCode,
    etaDays: assessment.etaDays,
    codEligible: assessment.codAllowed,
    estimatedFreightPaise,
    recommendedCourier: clean.startsWith('560') ? 'Delhivery Express Surface' : 'BlueDart Air-5Ply',
  }
}

export async function createShipmentForOrder(params: {
  orderId: string
  actorUserId: string
  overrideCartonCode?: string
  courierName?: string
  ipAddress?: string
}) {
  const match = await recommendCartonForOrder(params.orderId, params.overrideCartonCode)
  const order = await prisma.orders.findUnique({ where: { id: params.orderId } })
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found')

  const awbNumber = `SRK${Date.now().toString().slice(-8)}${Math.floor(10 + Math.random() * 89)}`
  const courier = params.courierName || 'Delhivery Surface 5-Ply'
  const now = new Date()

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipments.create({
      data: {
        id: newId('shp'),
        order_id: order.id,
        courier_name: courier,
        awb_number: awbNumber,
        shipment_status: 'AWB_GENERATED',
        tracking_url: `https://shiprocket.co/tracking/${awbNumber}`,
        carton_id: match.selectedCarton.id,
        billed_weight_g: match.billedWeightG,
        shipping_cost_paise: Math.round(
          (65 + Math.max(0, match.billedWeightG / 500 - 1) * 32) * 100,
        ),
        updated_at: now,
      },
    })

    await tx.orders.update({
      where: { id: order.id },
      data: { order_status: 'SHIPPED', updated_at: now },
    })

    if (match.wasOverridden) {
      await recordAuditLog(
        {
          userId: params.actorUserId,
          action: 'CARTON_OVERRIDE',
          entityType: 'SHIPMENT',
          entityId: shipment.id,
          previousValues: { recommendedCarton: match.recommendedCartonCode },
          newValues: { overrideCarton: match.selectedCarton.code },
          ipAddress: params.ipAddress,
        },
        tx,
      )
    }

    await recordAuditLog(
      {
        userId: params.actorUserId,
        action: 'SHIPMENT_BOOKED',
        entityType: 'ORDER',
        entityId: order.id,
        newValues: { awbNumber, cartonCode: match.selectedCarton.code, billedWeightG: match.billedWeightG },
        ipAddress: params.ipAddress,
      },
      tx,
    )

    return { shipment, cartonMatch: match }
  })
}

export async function processShippingWebhook(params: {
  externalEventId: string
  awbNumber: string
  eventStatus: 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'NDR_RAISED' | 'RTO_INITIATED' | 'RTO_DELIVERED'
  ndrReason?: string
  rawPayload: unknown
}) {
  const existing = await prisma.webhook_events.findUnique({
    where: {
      provider_external_event_id: {
        provider: 'SHIPROCKET',
        external_event_id: params.externalEventId,
      },
    },
  })
  if (existing) {
    return { processed: false, duplicate: true, eventId: existing.id }
  }

  const shipment = await prisma.shipments.findUnique({
    where: { awb_number: params.awbNumber },
  })
  if (!shipment) throw new AppError(404, 'SHIPMENT_NOT_FOUND', `AWB ${params.awbNumber} not found`)

  const payloadHash = createHash('sha256')
    .update(JSON.stringify(params.rawPayload ?? {}))
    .digest('hex')

  const orderStatusMap: Record<string, string> = {
    IN_TRANSIT: 'SHIPPED',
    OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
    DELIVERED: 'DELIVERED',
    NDR_RAISED: 'FAILED_DELIVERY',
    RTO_INITIATED: 'RETURN_INITIATED',
    RTO_DELIVERED: 'RETURNED',
  }

  return prisma.$transaction(async (tx) => {
    await tx.webhook_events.create({
      data: {
        id: newId('whk'),
        provider: 'SHIPROCKET',
        external_event_id: params.externalEventId,
        event_type: params.eventStatus,
        payload_hash: payloadHash,
      },
    })

    const updatedShipment = await tx.shipments.update({
      where: { id: shipment.id },
      data: {
        shipment_status: params.eventStatus,
        ...(params.eventStatus === 'NDR_RAISED' && { ndr_count: { increment: 1 } }),
        updated_at: new Date(),
      },
    })

    await tx.orders.update({
      where: { id: shipment.order_id },
      data: {
        order_status: orderStatusMap[params.eventStatus] as never,
        updated_at: new Date(),
      },
    })

    return { processed: true, duplicate: false, shipment: updatedShipment }
  })
}

export async function generateShippingLabelPdf(shipmentId: string) {
  const shipment = await prisma.shipments.findUnique({
    where: { id: shipmentId },
    include: {
      carton_specs: true,
      orders: true,
    },
  })
  if (!shipment) throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found')

  const addr = (shipment.orders.shipping_address_snapshot || {}) as Record<string, string>
  const doc = await PDFDocument.create()
  const page = doc.addPage([288, 432]) // 4x6 thermal shipping label
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const font = await doc.embedFont(StandardFonts.Helvetica)

  page.drawText('MORO CHIPS - 5-PLY FRAGILE SNACKS', { x: 16, y: 404, size: 10, font: bold })
  page.drawText(`AWB: ${shipment.awb_number || 'PENDING'}`, { x: 16, y: 382, size: 12, font: bold })
  page.drawText(`Courier: ${shipment.courier_name}`, { x: 16, y: 365, size: 9, font })
  page.drawText(`Carton: ${shipment.carton_specs?.code || 'STD'} | Billed: ${(shipment.billed_weight_g ?? 1000) / 1000} kg`, {
    x: 16,
    y: 350,
    size: 8.5,
    font,
  })
  page.drawLine({ start: { x: 16, y: 338 }, end: { x: 272, y: 338 }, thickness: 1, color: rgb(0, 0, 0) })
  page.drawText(`Deliver To: ${addr.recipientName || 'Customer'}`, { x: 16, y: 318, size: 10, font: bold })
  page.drawText(`${addr.addressLine || ''}`.slice(0, 44), { x: 16, y: 302, size: 8.5, font })
  page.drawText(`${addr.city || ''}, ${addr.state || ''} - ${addr.pincode || ''}`, { x: 16, y: 288, size: 9, font: bold })
  page.drawText(`Order: ${shipment.orders.order_number} | Mode: ${shipment.orders.payment_method}`, {
    x: 16,
    y: 262,
    size: 9,
    font,
  })

  return doc.save()
}
