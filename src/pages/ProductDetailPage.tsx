import { useEffect, useState } from 'react'
import {
  checkPincodeServiceabilityApi,
  fetchProductDetail,
  type PincodeServiceabilityResponse,
} from '../api/catalog'
import { Icon } from '../components/Icons'
import { FssaiVegIcon } from '../components/StatutoryBadges'
import { BRAND_CONFIG } from '../config/brand.config'
import { money, unitRate100g } from '../data/moroData'
import { PRODUCT_IMAGES } from '../data/productImages'
import { RECIPES } from '../data/recipes'
import { assessCodRisk } from '../lib/rtoRisk'
import { buildBreadcrumbJsonLd, buildProductJsonLd, syncPageJsonLd } from '../lib/schema'
import type { BatchRecord, Page, Product } from '../types'

export function ProductDetailPage({
  product,
  allProducts,
  batch,
  onSelectProduct,
  onAdd,
  onAddTo8Pack,
  onTraceBatch,
  go,
}: {
  product: Product
  allProducts: Product[]
  batch: BatchRecord | null
  onSelectProduct: (slug: string) => void
  onAdd: (product: Product, quantity: number) => void
  onAddTo8Pack: (product: Product) => void
  onTraceBatch: (code: string) => void
  go: (page: Page) => void
}) {
  const [qty, setQty] = useState(1)
  const [pincode, setPincode] = useState('560064')
  const [openStatutory, setOpenStatutory] = useState(false)
  const [liveDetail, setLiveDetail] = useState<{
    stock?: number
    price?: number
    batchCode?: string
    daysRemaining?: number
  } | null>(null)
  const [serviceability, setServiceability] = useState<PincodeServiceabilityResponse | null>(null)

  useEffect(() => {
    setQty(1)
    let active = true
    fetchProductDetail(product.slug)
      .then((res) => {
        if (!active || !res) return
        setLiveDetail({
          stock: res.availableStock,
          price: Math.round(res.sellingPricePaise / 100),
          batchCode: res.activeBatch?.batchCode,
          daysRemaining: res.activeBatch?.daysRemaining,
        })
      })
      .catch(() => {
        if (active) setLiveDetail(null)
      })
    return () => {
      active = false
    }
  }, [product.id, product.slug])

  const cleanPin = pincode.replace(/\D/g, '').slice(0, 6)

  useEffect(() => {
    if (cleanPin.length !== 6) {
      setServiceability(null)
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      checkPincodeServiceabilityApi(cleanPin, product.grossWeightG * qty)
        .then((res) => {
          if (active) setServiceability(res)
        })
        .catch(() => {
          if (active) setServiceability(null)
        })
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [cleanPin, product.grossWeightG, qty])

  const risk =
    cleanPin.length === 6
      ? assessCodRisk({ pincode: cleanPin, street: '42 Main Rd', orderTotalRs: product.price * qty })
      : null
  const displayPrice = liveDetail?.price ?? product.price
  const displayStock = liveDetail?.stock ?? product.stock
  const displayBatchCode = liveDetail?.batchCode ?? batch?.code ?? product.batchCode
  const displayDaysRemaining = liveDetail?.daysRemaining ?? batch?.daysRemaining ?? 140

  useEffect(() => {
    syncPageJsonLd([
      buildProductJsonLd(product),
      buildBreadcrumbJsonLd([
        { name: 'Home', url: `https://${BRAND_CONFIG.domain}/` },
        { name: 'Shop', url: `https://${BRAND_CONFIG.domain}/shop` },
        { name: product.name, url: `https://${BRAND_CONFIG.domain}/product/${product.slug}` },
      ]),
    ])
  }, [product])

  const linkedRecipes = RECIPES.filter((r) => r.featuredProductId === product.id)

  return (
    <main className="page pdp-page">
      <button type="button" className="back-link" onClick={() => go('shop')}>
        <Icon name="arrowLeft" size={14} /> Back to all snacks
      </button>

      <div className="pdp-grid">
        <div className="pdp-media-col">
          <div className="pdp-main-img" style={{ backgroundColor: product.color }}>
            <img src={PRODUCT_IMAGES[product.id]} alt={product.name} />
            <span className="product-badge">{product.format}</span>
            <span className="product-oil-pill">{product.oilType}</span>
          </div>

          <div className="pdp-switcher" aria-label="Switch snack flavour">
            {allProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pdp-thumb-btn ${p.id === product.id ? 'active' : ''}`}
                onClick={() => onSelectProduct(p.slug)}
                title={p.name}
              >
                <img src={PRODUCT_IMAGES[p.id]} alt={p.name} />
                <span>{p.shortName}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pdp-info-col">
          <div className="product-modal-meta">
            <FssaiVegIcon size={16} />
            <span className="eyebrow">
              {product.oilType} ({product.oilSprayPct}%)
            </span>
            <span className="pill-subtle">{product.spiceLevel}</span>
            {product.peanutFree && <span className="pill-sage">Peanut-Free</span>}
          </div>

          <div className="pdp-title-row">
            <div>
              <h1>{product.name}</h1>
              <p className="pdp-rating tabular">
                ★ {(product.rating ?? 4.8).toFixed(1)} · {product.reviewCount ?? 100} verified reviews ·{' '}
                {product.weight}
              </p>
            </div>
            <div className="modal-price-col">
              <strong className="tabular pdp-price">{money(displayPrice)}</strong>
              <small className="tabular">
                {unitRate100g(product)} · Incl. 5% GST · {displayStock} in stock
              </small>
            </div>
          </div>

          <p className="product-modal-desc">{product.description}</p>

          <div className="pdp-purchase-actions">
            <div className="stepper" aria-label="Pack quantity">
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
              className="primary"
              onClick={() => onAdd(product, qty)}
            >
              Add {qty} Pack{qty > 1 ? 's' : ''} ·{' '}
              <span className="tabular">{money(product.price * qty)}</span>
            </button>

            <button
              type="button"
              className="outline"
              onClick={() => onAddTo8Pack(product)}
            >
              Add to 8-Pack Box (−8%)
            </button>
          </div>

          {/* 100% Exact Ingredient Percentage Breakdown */}
          <div className="pct-breakdown">
            <span className="spec-heading">100% Exact Ingredient Breakdown</span>
            <div className="pct-list">
              {product.ingredients.map((part) => (
                <div className="pct-row" key={part.name}>
                  <div className="pct-label-line">
                    <span>
                      {part.name}{' '}
                      {part.note && <small className="muted-inline">({part.note})</small>}
                    </span>
                    <b className="tabular">{part.pct}%</b>
                  </div>
                  <div className="pct-bar">
                    <span style={{ width: `${part.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* FoPNL 0-Warning Nutrition Table */}
          <div className="fopnl-compare-card">
            <div className="fopnl-head">
              <span className="spec-heading">Nutrition Facts (per 100g & 30g serve)</span>
              <span className="pill-sage">0 Red-Hexagon Warnings</span>
            </div>
            <div className="fopnl-grid">
              <div>
                <span>Energy</span>
                <b className="tabular">{product.nutrition.energy}</b>
                <small>Per 100g</small>
              </div>
              <div>
                <span>Sat. Fat</span>
                <b className="tabular">{product.nutrition.saturatedFat}g</b>
                <small className="tabular">vs {product.vsFried.friedSfaG}g fried</small>
              </div>
              <div>
                <span>Protein / Fibre</span>
                <b className="tabular">
                  {product.nutrition.protein}g / {product.nutrition.fibre}g
                </b>
                <small>Trans fat {product.nutrition.transFatG}g</small>
              </div>
              <div>
                <span>Sodium / Sugar</span>
                <b className="tabular">
                  {product.nutrition.sodiumMg}mg / {product.nutrition.totalSugarsG}g
                </b>
                <small>0g Added sugar</small>
              </div>
            </div>
          </div>

          {batch && (
            <>
              <div className="sample-data-warning-banner compact" role="alert">
                <Icon name="alert" size={14} />
                <strong>SAMPLE DEMONSTRATION DATA — Not a genuine laboratory verification</strong>
              </div>
              <div className="product-modal-batch-row">
              <div>
                <span className="batch-label">
                  Latest NABL Lab ({displayBatchCode}) · {displayDaysRemaining}d fresh
                </span>
                <b className="tabular">
                  0.00% Palm Oil · PV {batch.lab.peroxideValueMeq} meq/kg · Aflatoxin{' '}
                  {batch.lab.aflatoxinPpb} ppb
                </b>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => onTraceBatch(displayBatchCode)}
              >
                Open QR Lab Passport <Icon name="arrow" size={14} />
              </button>
              </div>
            </>
          )}

          {/* Pincode Delivery Checker */}
          <div className="pincode-check-row">
            <label>
              <span>Delivery & COD Check</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
              />
            </label>
            <div className="pincode-eta-info">
              {risk ? (
                <>
                  <b>
                    {serviceability?.city ?? risk.city}, {serviceability?.state ?? risk.state} ·{' '}
                    {serviceability?.etaDays ?? risk.etaDays}
                  </b>
                  <small>
                    {serviceability?.recommendedCourier ? `${serviceability.recommendedCourier} · ` : ''}
                    {risk.riskTier} COD Risk · 5-ply crush-proof carton guaranteed
                  </small>
                </>
              ) : (
                <small>Enter a 6-digit Indian pincode.</small>
              )}
            </div>
          </div>

          {/* Mandatory Statutory FSSAI Reg 4(2) Accordion */}
          <div className="statutory-box">
            <button
              type="button"
              className="statutory-trigger"
              aria-expanded={openStatutory}
              onClick={() => setOpenStatutory((v) => !v)}
            >
              <span>Statutory Disclosures (FSSAI Reg 4(2) & Allergens)</span>
              <Icon name="chevron" size={16} />
            </button>
            {openStatutory && (
              <div className="statutory-body">
                <p>
                  <strong>Allergens:</strong> {product.allergens} {product.mayContain}
                </p>
                <p className="tabular">
                  <strong>Relabeller FSSAI:</strong> {BRAND_CONFIG.fssaiRelabellerNo} (
                  {BRAND_CONFIG.fssaiRelabellerAddress})
                </p>
                <p className="tabular">
                  <strong>Co-Packer FSSAI:</strong> {BRAND_CONFIG.fssaiCopackerNo} (
                  {BRAND_CONFIG.fssaiCopackerAddress})
                </p>
                <p>
                  <strong>Shelf life & Storage:</strong> 180 days from manufacture. Store in a cool,
                  dry place away from direct sunlight; reseal zipper after opening.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {linkedRecipes.length > 0 && (
        <section className="pdp-recipes">
          <p className="eyebrow">2-MINUTE PAIRING IDEA</p>
          <h2>{linkedRecipes[0].title}</h2>
          <p>{linkedRecipes[0].summary}</p>
          <button type="button" className="text-button" onClick={() => go('recipes')}>
            See all 2-minute snack recipes <Icon name="arrow" size={14} />
          </button>
        </section>
      )}
    </main>
  )
}
