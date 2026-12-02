import { apiFetch, apiFetchBlob } from './client'

export interface BatchVerifyResponse {
  requestedCode: string
  batchCode: string
  status: string
  mfgDate: string
  expiryDate: string
  daysRemaining: number
  isSampleReport: boolean
  mandatoryWarning: string | null
  labReport: {
    laboratoryName: string
    reportReference: string
    testingDate: string
    verificationStatus: string
    downloadUrl: string
  } | null
}

export async function verifyBatchApi(batchCode: string, source = 'pack_qr') {
  return apiFetch<BatchVerifyResponse>(
    `/api/batches/verify/${encodeURIComponent(batchCode)}?source=${encodeURIComponent(source)}`,
  )
}

export async function downloadBatchReportApi(batchCode: string) {
  return apiFetchBlob(`/api/batches/${encodeURIComponent(batchCode)}/report`)
}
