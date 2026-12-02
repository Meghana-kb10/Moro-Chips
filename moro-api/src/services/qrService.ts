import QRCode from 'qrcode'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { AppError } from '../middleware/errorHandler.js'
import { newId } from '../utils/orderNo.js'
import { enqueueQrScan } from '../workers/backgroundWorkers.js'
import { getOrSetCached } from './cacheService.js'

const BATCH_ALIAS_MAP: Record<string, string> = {
  'MRO-2611-MAS01': 'KCH-2611-MAS01',
  'MRO-2611-CUR02': 'KCH-2611-CUR02',
  'MRO-2611-BHU03': 'KCH-2611-BHU03',
  'MRO-2611-SLTP04': 'KCH-2611-SLTP04',
  'MRO-2611-MAD05': 'KCH-2611-MAD05',
  'MRO-2611-PUD06': 'KCH-2611-PUD06',
  'MRO-2607-OLD01': 'KCH-2607-MAS00',
}

export const SAMPLE_REPORT_WARNING =
  'SAMPLE DEMONSTRATION DATA — Not a genuine laboratory verification'

export async function findBatchByCodeOrAlias(rawCode: string) {
  const clean = rawCode.trim().toUpperCase()
  const mapped = BATCH_ALIAS_MAP[clean] || clean

  const batch = await prisma.product_batches.findFirst({
    where: {
      OR: [{ batch_code: clean }, { batch_code: mapped }],
    },
    include: {
      products: true,
      lab_reports: {
        orderBy: { created_at: 'desc' },
      },
    },
  })

  if (!batch) {
    throw new AppError(404, 'BATCH_NOT_FOUND', `Batch "${rawCode}" was not found`)
  }
  return { batch, requestedCode: clean }
}

export async function verifyBatchAndRecordScan(params: {
  batchCode: string
  campaignSource?: string
  anonymousSessionId?: string
  city?: string
  recordScan?: boolean
  bufferScan?: boolean
}) {
  const clean = params.batchCode.trim().toUpperCase()
  const mapped = BATCH_ALIAS_MAP[clean] || clean

  const cachedBase = await getOrSetCached(`moro:cache:batch:${mapped}`, 30, async () => {
    const { batch, requestedCode } = await findBatchByCodeOrAlias(clean)
    const approvedReport =
      batch.lab_reports.find((r) => r.verification_status === 'APPROVED') || batch.lab_reports[0] || null
    const isSampleReport = approvedReport ? approvedReport.is_sample_report : true

    const thresholdRow = await prisma.platform_settings.findUnique({
      where: { key: 'fefo.thresholds' },
    })
    const cfg = (thresholdRow?.value as Record<string, unknown> | undefined) || {}

    return {
      requestedCode,
      batchCode: batch.batch_code,
      batchId: batch.id,
      status: batch.status,
      mfgDate: batch.manufacturing_date.toISOString().slice(0, 10),
      expiryDate: batch.best_before_date.toISOString().slice(0, 10),
      bestBeforeMs: batch.best_before_date.getTime(),
      d2cMin: Number(cfg.d2cMinRemainingDays ?? 60),
      qcomMin: Number(cfg.qcomMinRemainingDays ?? 125),
      quarantineReviewDays: Number(cfg.quarantineReviewDays ?? 55),
      producedQuantity: batch.produced_quantity,
      availableQuantity: batch.available_quantity,
      reservedQuantity: batch.reserved_quantity,
      oilSupplier: batch.oil_supplier,
      oilLotNumber: batch.oil_lot_number,
      oilPressingDate: batch.oil_pressing_date.toISOString().slice(0, 10),
      product: {
        id: batch.products.id,
        sku: batch.products.sku,
        slug: batch.products.slug,
        name: batch.products.name,
        packSize: batch.products.pack_size,
        oilType: batch.products.oil_type,
        allergens: batch.products.allergens,
      },
      labReport: approvedReport
        ? {
            id: approvedReport.id,
            laboratoryName: approvedReport.laboratory_name,
            reportReference: approvedReport.report_reference,
            testingDate: approvedReport.testing_date.toISOString().slice(0, 10),
            verificationStatus: approvedReport.verification_status,
            testResults: approvedReport.test_results,
            isSampleReport: approvedReport.is_sample_report,
            downloadUrl: `/api/batches/${encodeURIComponent(batch.batch_code)}/report`,
          }
        : null,
      isSampleReport,
      mandatoryWarning: isSampleReport ? SAMPLE_REPORT_WARNING : null,
    }
  })

  if (params.recordScan !== false) {
    const scanPayload = {
      batchId: cachedBase.batchId,
      campaignSource: params.campaignSource ?? 'pack_qr',
      anonymousSessionId: params.anonymousSessionId ?? newId('anon'),
      city: params.city ?? null,
    }
    if (!process.env.VITEST || params.bufferScan) {
      await enqueueQrScan(scanPayload)
    } else {
      await prisma.qr_scan_events.create({
        data: {
          id: newId('scan'),
          batch_id: scanPayload.batchId,
          campaign_source: scanPayload.campaignSource,
          anonymous_session_id: scanPayload.anonymousSessionId,
          city: scanPayload.city,
        },
      })
    }
  }

  const daysRemaining = Math.ceil((cachedBase.bestBeforeMs - Date.now()) / (1000 * 60 * 60 * 24))
  const { bestBeforeMs: _ignoreMs, d2cMin, qcomMin, quarantineReviewDays, ...rest } = cachedBase

  return {
    ...rest,
    requestedCode: clean,
    daysRemaining,
    fefoEligibility: {
      d2cEligible: rest.status === 'VERIFIED' && daysRemaining >= d2cMin && rest.availableQuantity > 0,
      qcomEligible: rest.status === 'VERIFIED' && daysRemaining >= qcomMin && rest.availableQuantity > 0,
      quarantined: rest.status === 'QUARANTINED' || daysRemaining < quarantineReviewDays,
    },
  }
}

export async function generateBatchQr(batchCode: string, format: 'svg' | 'png') {
  const { batch } = await findBatchByCodeOrAlias(batchCode)
  const targetUrl = `${env.FRONTEND_URL}/#/verify/${encodeURIComponent(batch.batch_code)}`

  if (format === 'png') {
    const buffer = await QRCode.toBuffer(targetUrl, { width: 320, margin: 2 })
    return { contentType: 'image/png', data: buffer, batchCode: batch.batch_code, targetUrl }
  }

  const svg = await QRCode.toString(targetUrl, { type: 'svg', width: 280, margin: 2 })
  return { contentType: 'image/svg+xml; charset=utf-8', data: svg, batchCode: batch.batch_code, targetUrl }
}
