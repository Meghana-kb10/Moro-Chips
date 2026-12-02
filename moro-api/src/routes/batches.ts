import { Router, type Router as ExpressRouter } from 'express'
import { findBatchByCodeOrAlias, generateBatchQr, SAMPLE_REPORT_WARNING, verifyBatchAndRecordScan } from '../services/qrService.js'

export const batchesRouter: ExpressRouter = Router()

batchesRouter.get('/verify/:batchCode', async (req, res, next) => {
  try {
    const code = String(req.params.batchCode)
    const source = typeof req.query.source === 'string' ? req.query.source : 'pack_qr'
    const anonId =
      typeof req.query.session === 'string'
        ? req.query.session
        : (req.headers['x-session-id'] as string | undefined)
    const recordScan = req.query.recordScan !== 'false'

    const data = await verifyBatchAndRecordScan({
      batchCode: code,
      campaignSource: source,
      anonymousSessionId: anonId,
      recordScan,
    })
    res.json({ ok: true, data })
  } catch (err) {
    next(err)
  }
})

batchesRouter.get('/:batchCode/qr', async (req, res, next) => {
  try {
    const format = req.query.format === 'png' ? 'png' : 'svg'
    const result = await generateBatchQr(String(req.params.batchCode), format)
    res.setHeader('Content-Type', result.contentType)
    res.setHeader('Cache-Control', 'public, max-age=3600')
    res.send(result.data)
  } catch (err) {
    next(err)
  }
})

batchesRouter.get('/:batchCode/report', async (req, res, next) => {
  try {
    const { batch } = await findBatchByCodeOrAlias(String(req.params.batchCode))
    const report =
      batch.lab_reports.find((r) => r.verification_status === 'APPROVED') || batch.lab_reports[0]
    const isSample = report ? report.is_sample_report : true

    const payload = {
      ...(isSample ? { WARNING: SAMPLE_REPORT_WARNING } : {}),
      batchCode: batch.batch_code,
      product: batch.products.name,
      sku: batch.products.sku,
      mfgDate: batch.manufacturing_date.toISOString().slice(0, 10),
      bestBeforeDate: batch.best_before_date.toISOString().slice(0, 10),
      oilSupplier: batch.oil_supplier,
      oilLotNumber: batch.oil_lot_number,
      labReport: report
        ? {
            laboratory: report.laboratory_name,
            reference: report.report_reference,
            testingDate: report.testing_date.toISOString().slice(0, 10),
            status: report.verification_status,
            isSampleReport: report.is_sample_report,
            testResults: report.test_results,
          }
        : null,
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="MORO-Lab-Report-${batch.batch_code}.json"`,
    )
    res.send(JSON.stringify(payload, null, 2))
  } catch (err) {
    next(err)
  }
})
