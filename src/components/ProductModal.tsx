import { useEffect, useState } from 'react'
import { BRAND, lookupPincode, money } from '../data/moroData'
import { PRODUCT_IMAGES } from '../data/productImages'
import type { BatchRecord, Product } from '../types'
import { Icon } from './Icons'

export function ProductModal({
  product,
  batch,
  onClose,
  onAdd,
  onTraceBatch,
}: {
  product: Product | null
  batch: BatchRecord | null
  onClose: () => void
  onAdd: (product: Product, quantity: number) => void
  onTraceBatch: (batchCode: string) => void
}) {
  const [qty, setQty] = useState(1)
  const [pincode, setPincode] = useState('560038')

  useEffect(() => {
    setQty(1)
  }, [product?.id])

  useEffect(() => {
    if (!product) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [product, onClose])

  if (!product) return null

  const cleanPin = pincode.replace(/\D/g, '').slice(0, 6)
  const pinResult = cleanPin.length === 6 ? lookupPincode(cleanPin) : null

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="product-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close product details"
        >
          <Icon name="close" size={18} />
        </button>

        <div className="product-modal-media" style={{ backgroundColor: product.color }}>
          <img src={PRODUCT_IMAGES[product.id]} alt={product.name} />
          <span className="product-badge">{product.format}</span>
        </div>

        <div className="product-modal-body">
          <div className="product-modal-meta">
            <span className="eyebrow">{product.oilType} ({product.oilSprayPct}%)</span>
            <span className="pill-subtle">{product.spiceLevel}</span>
            <span className="pill-subtle tabular">{product.weight}</span>
            {product.peanutFree && <span className="pill-sage">Peanut-Free</span>}
          </div>

          <div className="product-modal-heading">
            <h2 id="product-modal-title">{product.name}</h2>
            <div className="modal-price-col">
              <strong className="tabular">{money(product.price)}</strong>
              <small>Incl. 5% GST</small>
            </div>
          </div>

          <p className="product-modal-desc">{product.description}</p>

          {/* 100% Ingredient Percentage Breakdown */}
          <div className="pct-breakdown">
            <span className="spec-heading">100% Ingredient Breakdown</span>
            <div className="pct-list">
              {product.ingredients.map((part) => (
                <div className="pct-row" key={part.name}>
                  <div className="pct-label-line">
                    <span>{part.name}</span>
                    <b className="tabular">{part.pct}%</b>
                  </div>
                  <div className="pct-bar">
                    <span style={{ width: `${part.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* FoPNL & Fried-Chip Comparison Card */}
          <div className="fopnl-compare-card">
            <div className="fopnl-head">
              <span className="spec-heading">FoPNL Red-Hexagon Readiness (per 100g)</span>
              <span className="pill-sage">0 Red Warnings</span>
            </div>
            <div className="fopnl-grid">
              <div>
                <span>Saturated Fat</span>
                <b className="tabular">{product.nutrition.saturatedFat}g</b>
                <small className="tabular">vs {product.vsFried.friedSfaG}g fried</small>
              </div>
              <div>
                <span>Total Fat</span>
                <b className="tabular">{product.nutrition.fat}</b>
                <small className="tabular">vs {product.vsFried.friedFatG}g fried</small>
              </div>
              <div>
                <span>Sodium</span>
                <b className="tabular">{product.nutrition.sodiumMg}mg</b>
                <small className="tabular">vs {product.vsFried.friedSodiumMg}mg fried</small>
              </div>
              <div>
                <span>Protein / Fibre</span>
                <b className="tabular">
                  {product.nutrition.protein}g / {product.nutrition.fibre}g
                </b>
                <small>Clean-label macro</small>
              </div>
            </div>
          </div>

          {/* Live Batch Lab Preview */}
          {batch && (
            <div className="product-modal-batch-row">
              <div>
                <span className="batch-label">
                  Latest NABL Lab ({batch.code}) · {batch.daysRemaining}d fresh
                </span>
                <b className="tabular">
                  {batch.lab.palmOilDetected ? 'Palm Oil Detected' : '0% Palm Oil (GC-FID)'} · PV{' '}
                  {batch.lab.peroxideValueMeq} meq/kg
                </b>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  onClose()
                  onTraceBatch(batch.code)
                }}
              >
                Full Lab Passport <Icon name="arrow" size={14} />
              </button>
            </div>
          )}

          {/* Pincode ETA Checker */}
          <div className="pincode-check-row">
            <label>
              <span>Check delivery & COD</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit pincode"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
              />
            </label>
            <div className="pincode-eta-info">
              {pinResult ? (
                <>
                  <b>
                    {pinResult.city} · {pinResult.etaDays}
                  </b>
                  <small>
                    {pinResult.riskTier === 'High'
                      ? 'Prepaid UPI only (high-RTO zone)'
                      : pinResult.riskTier === 'Medium'
                        ? 'UPI or ₹100 Partial COD'
                        : 'UPI (0% fee) & Verified COD eligible'}
                  </small>
                </>
              ) : (
                <small>Enter a 6-digit pincode to check dispatch ETA.</small>
              )}
            </div>
          </div>

          <p className="fssai-legal-line tabular">
            <strong>{product.allergens}</strong> · Relabeller FSSAI {BRAND.relabellerFssai} · Co-Packer{' '}
            {BRAND.copackerFssai}
          </p>

          <div className="product-modal-actions">
            <div className="stepper" aria-label="Quantity selector">
              <button
                type="button"
                onClick={() => setQty((n) => Math.max(1, n - 1))}
                disabled={qty <= 1}
                aria-label="Decrease quantity"
              >
                <Icon name="minus" size={15} />
              </button>
              <b className="tabular">{qty}</b>
              <button
                type="button"
                onClick={() => setQty((n) => Math.min(12, n + 1))}
                disabled={qty >= 12}
                aria-label="Increase quantity"
              >
                <Icon name="plus" size={15} />
              </button>
            </div>

            <button
              type="button"
              className="primary wide"
              onClick={() => {
                onAdd(product, qty)
                onClose()
              }}
            >
              Add to bag · <span className="tabular">{money(product.price * qty)}</span>
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
