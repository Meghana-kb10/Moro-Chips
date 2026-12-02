import { useEffect, useState, type FormEvent } from 'react'
import { downloadBatchReportApi, verifyBatchApi } from '../api/batches'
import { Icon } from '../components/Icons'
import type { BatchRecord, Product } from '../types'

export function TracePage({
  batches,
  products,
  initialCode,
  pauseMotion,
  qrCouponUnlocked,
  onClaimQrCoupon,
  onInspectProduct,
  onGoBox,
}: {
  batches: BatchRecord[]
  products: Product[]
  initialCode: string
  pauseMotion: boolean
  qrCouponUnlocked: boolean
  onClaimQrCoupon: (phone: string, batchCode: string) => void
  onInspectProduct: (product: Product) => void
  onGoBox: () => void
}) {
  const [inputCode, setInputCode] = useState(initialCode)
  const [submittedCode, setSubmittedCode] = useState(initialCode)
  const [loading, setLoading] = useState(false)
  const [claimPhone, setClaimPhone] = useState('')
  const [claimError, setClaimError] = useState('')
  const [showLabCert, setShowLabCert] = useState(false)
  const [liveSampleFlag, setLiveSampleFlag] = useState<boolean>(true)
  const [liveWarningText, setLiveWarningText] = useState<string>(
    'SAMPLE DEMONSTRATION DATA — Not a genuine laboratory verification',
  )

  useEffect(() => {
    if (initialCode) {
      setInputCode(initialCode)
      setSubmittedCode(initialCode)
    }
  }, [initialCode])

  useEffect(() => {
    if (!submittedCode.trim()) return
    let active = true
    verifyBatchApi(submittedCode.trim())
      .then((res) => {
        if (!active) return
        setLiveSampleFlag(Boolean(res.isSampleReport))
        if (res.mandatoryWarning) setLiveWarningText(res.mandatoryWarning)
      })
      .catch(() => {
        if (active) setLiveSampleFlag(true)
      })
    return () => {
      active = false
    }
  }, [submittedCode])

  const runLookup = (nextCode: string) => {
    setShowLabCert(false)
    if (pauseMotion) {
      setSubmittedCode(nextCode)
      return
    }
    setLoading(true)
    window.setTimeout(() => {
      setSubmittedCode(nextCode)
      setLoading(false)
    }, 450)
  }

  const normalized = submittedCode.trim().toUpperCase()
  const matchedBatch = normalized
    ? batches.find((b) => b.code.toUpperCase() === normalized) || null
    : null

  const matchedProduct = matchedBatch
    ? products.find((p) => p.id === matchedBatch.productId) || null
    : null

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    runLookup(inputCode.trim())
  }

  const pickBatch = (code: string) => {
    setInputCode(code)
    runLookup(code)
  }

  const handleCouponClaim = (e: FormEvent) => {
    e.preventDefault()
    const digits = claimPhone.replace(/\D/g, '')
    if (digits.length < 10) {
      setClaimError('Enter a valid 10-digit mobile number to lock QR100-MORO.')
      return
    }
    setClaimError('')
    onClaimQrCoupon(digits.slice(-10), matchedBatch?.code || 'MRO-2611-MAS01')
  }

  const freshnessPct = matchedBatch
    ? Math.min(100, Math.max(0, Math.round((matchedBatch.daysRemaining / 180) * 100)))
    : 0

  return (
    <main className="trace-page">
      <section className="trace-intro">
        <p className="eyebrow">ZERO-LOGIN QR BATCH LAB PASSPORT</p>
        <h1>
          Every pouch proves
          <br />
          0.00% palm oil.
        </h1>
        <p>
          Scan the QR code on your pouch or enter the batch ID below to inspect its NABL GC-FID
          fatty-acid test, Peroxide Value, cold-pressed oil pressing date, and freshness.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="batch">Batch code</label>
          <div>
            <input
              id="batch"
              placeholder="e.g. MRO-2611-MAS01"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
            />
            <button type="submit" className="primary" disabled={!inputCode.trim() || loading}>
              {loading ? 'Checking lab...' : 'Verify batch'} <Icon name="arrow" size={16} />
            </button>
          </div>
        </form>

        <div className="batch-samples" aria-label="Active batch codes">
          <span>Sample NABL lots:</span>
          {batches.map((b) => (
            <button
              key={b.code}
              type="button"
              className={`batch-chip tabular ${normalized === b.code ? 'active' : ''}`}
              onClick={() => pickBatch(b.code)}
            >
              {b.code} · {b.productName}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <section className="batch-result batch-skeleton" aria-busy="true">
          <div className="skeleton-bar wide" />
          <div className="skeleton-bar mid" />
          <div className="skeleton-grid">
            <div />
            <div />
            <div />
          </div>
        </section>
      ) : matchedBatch ? (
        <section className="batch-result" aria-live="polite">
          {liveSampleFlag && (
            <div className="sample-data-warning-banner" role="alert">
              <Icon name="alert" size={16} />
              <strong>{liveWarningText}</strong>
            </div>
          )}
          <div className="result-top">
            <div>
              <div className="batch-status-row">
                <span
                  className={`status ${
                    matchedBatch.status === 'ACTIVE' ? 'status-delivered' : 'status-paid'
                  }`}
                >
                  <i aria-hidden="true" />
                  {matchedBatch.status === 'ACTIVE'
                    ? '100% COLD-PRESSED • 0.00% PALM OIL VERIFIED'
                    : matchedBatch.status === 'HOLD_LOW_LIFE'
                      ? 'Auto-Quarantined (<55d Shelf Life)'
                      : 'Pending NABL Clearance'}
                </span>
                <span className="pill-sage">FSSAI ≥45d Delivery Rule Pass</span>
              </div>
              <p className="eyebrow tabular">BATCH {matchedBatch.code}</p>
              <h2>{matchedBatch.productName}</h2>
              <p className="batch-origin-line">
                {matchedBatch.origin} · {matchedBatch.roastNote}
              </p>
            </div>
            <div className="batch-mark tabular">{matchedBatch.batchNumber}</div>
          </div>

          <div className="freshness-card">
            <div className="freshness-head">
              <span>Remaining Freshness (180-Day Ambient Spec)</span>
              <b className="tabular">
                {matchedBatch.daysRemaining} days remaining ({freshnessPct}% fresh)
              </b>
            </div>
            <div className="volumetric-bar">
              <span style={{ width: `${freshnessPct}%` }} />
            </div>
            <small className="laminate-spec-line">{matchedBatch.laminateBarrier}</small>
          </div>

          <div className="batch-facts">
            <div>
              <span>Manufactured / Best before</span>
              <b className="tabular">
                {matchedBatch.mfgDate} → {matchedBatch.expiryDate}
              </b>
            </div>
            <div>
              <span>Cold-Pressed Oil Mill Origin</span>
              <b className="tabular">{matchedBatch.oilMillLot}</b>
            </div>
            <div>
              <span>Batch size</span>
              <b className="tabular">{matchedBatch.batchSize} pouches</b>
            </div>
          </div>

          <div className="nabl-panel">
            <div className="nabl-head">
              <div>
                <span className="eyebrow">NABL LABORATORY CERTIFICATE</span>
                <h3>
                  {matchedBatch.lab.labName} ·{' '}
                  <span className="tabular">{matchedBatch.lab.nablCertNo}</span>
                </h3>
              </div>
              <div className="claim-actions">
                <button
                  type="button"
                  className="outline compact"
                  onClick={() => setShowLabCert((v) => !v)}
                >
                  <Icon name="eye" size={14} />{' '}
                  {showLabCert ? 'Hide certificate' : 'Open NABL Document'}
                </button>
                <button
                  type="button"
                  className="outline compact"
                  onClick={() => {
                    downloadBatchReportApi(matchedBatch.code)
                      .catch(() => {
                        const fallback = {
                          WARNING:
                            'SAMPLE DEMONSTRATION DATA — Not a genuine laboratory verification',
                          batchCode: matchedBatch.code,
                          product: matchedProduct?.name || matchedBatch.productName,
                          sku: matchedProduct?.skuCode || matchedBatch.batchNumber,
                          mfgDate: matchedBatch.mfgDate,
                          bestBeforeDate: matchedBatch.expiryDate,
                          oilSupplier: matchedBatch.oilMillLot,
                          oilPressingDate: matchedBatch.oilPressedDate,
                          labReport: matchedBatch.lab,
                        }
                        return new Blob([JSON.stringify(fallback, null, 2)], {
                          type: 'application/json;charset=utf-8',
                        })
                      })
                      .then((blob) => {
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a')
                        a.href = url
                        a.download = `MORO-Lab-Report-${matchedBatch.code}.json`
                        document.body.appendChild(a)
                        a.click()
                        a.remove()
                        URL.revokeObjectURL(url)
                      })
                  }}
                >
                  Download NABL Report
                </button>
              </div>
            </div>

            <div className="nabl-metrics-grid">
              <div>
                <span>GC-FID Palm Oil</span>
                <b>{matchedBatch.lab.palmOilDetected ? 'Detected' : '0.00% (Pass)'}</b>
              </div>
              <div>
                <span>Peroxide Value</span>
                <b className="tabular">{matchedBatch.lab.peroxideValueMeq} meq/kg</b>
                <small>Limit &lt; 10.0</small>
              </div>
              <div>
                <span>Free Fatty Acids</span>
                <b className="tabular">{matchedBatch.lab.ffaPct}%</b>
                <small>Limit &lt; 0.50%</small>
              </div>
              <div>
                <span>Aflatoxin B1</span>
                <b className="tabular">{matchedBatch.lab.aflatoxinPpb} ppb</b>
                <small>Limit &lt; 5.0 ppb</small>
              </div>
              <div>
                <span>Moisture</span>
                <b className="tabular">{matchedBatch.lab.moisturePct}%</b>
                <small>Limit &lt; 3.0%</small>
              </div>
            </div>

            {showLabCert && (
              <div className="nabl-cert-preview" role="dialog" aria-label="NABL Lab Certificate">
                <p>
                  <strong>Verified NABL Certificate ({matchedBatch.lab.reportDate}):</strong>{' '}
                  Sampled finished pouches from lot <b>{matchedBatch.code}</b>. Gas
                  chromatography (GC-FID) fatty-acid profile confirms 100% pure unrefined oil with
                  zero palmolein adulteration. Packaging barrier:{' '}
                  <span className="tabular">{matchedBatch.laminateBarrier}</span>.
                </p>
              </div>
            )}
          </div>

          <div className="ingredient-grid">
            <div className="ingredient-block">
              <h3>Inside this pouch</h3>
              <p>{matchedBatch.ingredients}</p>
            </div>
            <div className="ingredient-block">
              <h3>Allergen check</h3>
              <p>{matchedBatch.allergens}</p>
            </div>
          </div>

          <div className="timeline">
            {matchedBatch.timeline.map((step) => (
              <div key={step.time + step.title}>
                <i aria-hidden="true" />
                <span className="tabular">{step.time}</span>
                <b>{step.title}</b>
                <p>{step.detail}</p>
              </div>
            ))}
          </div>

          <div className="qcom-hook-card">
            <div>
              <span className="eyebrow">BOUGHT THIS POUCH ON BLINKIT, ZEPTO OR INSTAMART?</span>
              <h3>Unlock ₹100 OFF your first 8-Pack D2C Box</h3>
              <p>
                Issues single-use phone-locked coupon <b className="tabular">QR100-MORO</b> (valid
                on ₹699+ custom boxes).
              </p>
            </div>
            {qrCouponUnlocked ? (
              <div className="qcom-hook-claimed">
                <span className="pill-sage">QR100-MORO Saved to Your Bag</span>
                <button type="button" className="primary small" onClick={onGoBox}>
                  Build 8-Pack D2C Box <Icon name="arrow" size={14} />
                </button>
              </div>
            ) : (
              <form className="qcom-claim-form" onSubmit={handleCouponClaim}>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  aria-label="Mobile number to unlock QR100-MORO"
                  value={claimPhone}
                  onChange={(e) => {
                    setClaimPhone(e.target.value)
                    if (claimError) setClaimError('')
                  }}
                />
                <button type="submit" className="primary small">
                  Claim QR100-MORO
                </button>
                {claimError && <span className="field-error">{claimError}</span>}
              </form>
            )}
          </div>

          <div className="batch-result-foot">
            <button
              type="button"
              className="link-inline"
              onClick={() => {
                setInputCode('')
                setSubmittedCode('')
              }}
            >
              Clear lookup
            </button>
            {matchedProduct && (
              <button
                type="button"
                className="outline"
                onClick={() => onInspectProduct(matchedProduct)}
              >
                Inspect {matchedProduct.name} <Icon name="arrow" size={14} />
              </button>
            )}
          </div>
        </section>
      ) : normalized ? (
        <section className="batch-not-found" role="status">
          <Icon name="alert" size={22} />
          <div>
            <h3>No batch found for “{submittedCode.trim()}”</h3>
            <p>
              Check the batch code near the top seal of your pouch or click any NABL lot chip
              above.
            </p>
          </div>
          <button
            type="button"
            className="outline"
            onClick={() => {
              setInputCode('')
              setSubmittedCode('')
            }}
          >
            Reset search
          </button>
        </section>
      ) : (
        <section className="trace-steps">
          <div>
            <span className="tabular">1</span>
            <h3>Scan pouch QR</h3>
            <p>Printed near the zipper seal on every chip and namkeen pack.</p>
          </div>
          <div>
            <span className="tabular">2</span>
            <h3>Verify 0.00% palm oil</h3>
            <p>Inspect live NABL GC-FID fatty-acid and Peroxide Value readings.</p>
          </div>
          <div>
            <span className="tabular">3</span>
            <h3>Unlock QR100-MORO</h3>
            <p>Convert quick-commerce trial packs into direct 8-pack custom boxes.</p>
          </div>
        </section>
      )}
    </main>
  )
}
