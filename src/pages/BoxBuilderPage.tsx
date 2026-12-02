import { useEffect, useState } from 'react'
import { quoteBoxOnServer, type BoxQuoteResponse } from '../api/boxes'
import { Icon } from '../components/Icons'
import {
  BOX_TIERS,
  computeBoxPricing,
  FREE_DELIVERY_THRESHOLD,
  money,
} from '../data/moroData'
import { PRODUCT_IMAGES } from '../data/productImages'
import type { BoxTierSize, Product } from '../types'

interface SlotEntry {
  product: Product
  slotIndex: number
}

export function BoxBuilderPage({
  products,
  tierSize,
  onChangeTier,
  counts,
  isSubscription,
  cadenceDays,
  onToggleSubscription,
  onChangeCadence,
  onChangeCount,
  onApplyPreset,
  onAutoBalance,
  onClear,
  onSaveBox,
  editingBoxId,
  onCancelEdit,
  onInspect,
}: {
  products: Product[]
  tierSize: BoxTierSize
  onChangeTier: (size: BoxTierSize) => void
  counts: Record<number, number>
  isSubscription: boolean
  cadenceDays: 15 | 30
  onToggleSubscription: (next: boolean) => void
  onChangeCadence: (days: 15 | 30) => void
  onChangeCount: (productId: number, delta: number) => void
  onApplyPreset: (preset: 'balanced' | 'peanut-free') => void
  onAutoBalance: () => void
  onClear: () => void
  onSaveBox: () => void
  editingBoxId: string | null
  onCancelEdit: () => void
  onInspect: (product: Product) => void
}) {
  const [serverQuote, setServerQuote] = useState<BoxQuoteResponse | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)

  useEffect(() => {
    const items = products
      .filter((p) => (counts[p.id] || 0) > 0)
      .map((p) => ({ skuOrId: p.skuCode, quantity: counts[p.id] || 0 }))
    if (items.length === 0) {
      setServerQuote(null)
      return
    }
    let active = true
    setQuoteLoading(true)
    const timer = window.setTimeout(() => {
      quoteBoxOnServer({ tierCode: `BOX_${tierSize}`, items })
        .then((q) => {
          if (active) setServerQuote(q)
        })
        .catch(() => {
          if (active) setServerQuote(null)
        })
        .finally(() => {
          if (active) setQuoteLoading(false)
        })
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [counts, tierSize, products])

  const pricing = computeBoxPricing(counts, tierSize, products, isSubscription)
  const { volumetric } = pricing
  const total = serverQuote?.selectedPackCount ?? pricing.pouchCount
  const remaining = tierSize - total
  const effectiveFinalTotal =
    !isSubscription && serverQuote
      ? Math.round(serverQuote.pricing.netBoxPaise / 100)
      : pricing.finalTotal
  const effectiveRawTotal = serverQuote
    ? Math.round(serverQuote.pricing.mrpSubtotalPaise / 100)
    : pricing.rawTotal
  const effectiveSavings = !isSubscription && serverQuote
    ? Math.round(serverQuote.pricing.tierDiscountPaise / 100)
    : pricing.savings
  const unlocksFreeShipping =
    serverQuote?.pricing.freeShippingUnlocked ?? effectiveFinalTotal >= FREE_DELIVERY_THRESHOLD
  const cartonCode = serverQuote?.volumetric.cartonCode ?? volumetric.carton.code
  const cartonDims = serverQuote?.volumetric.cartonDims ?? volumetric.carton.dims
  const deadWeightKg = serverQuote?.volumetric.deadWeightKg ?? volumetric.deadWeightKg
  const volWeightKg = serverQuote?.volumetric.volKg ?? volumetric.volKg
  const billedKg = serverQuote?.volumetric.billedKg
  const nudgeText = serverQuote?.nudgeMessage ?? volumetric.nudgeMessage
  const stockError = serverQuote?.stockErrors?.[0] || null

  const filledSlots: SlotEntry[] = []
  for (const product of products) {
    const count = counts[product.id] || 0
    for (let i = 0; i < count; i += 1) {
      filledSlots.push({ product, slotIndex: filledSlots.length })
    }
  }

  return (
    <main className="page builder-page">
      <div className="builder-header">
        <div>
          <p className="eyebrow">
            {editingBoxId ? 'EDITING BOX IN BAG' : 'VOLUMETRIC BOX CONFIGURATOR'}
          </p>
          <h1>
            Mix your crunch.
            <br />
            Save up to 12%.
          </h1>
        </div>
        <div className="builder-header-aside">
          <p>
            Pair airy 60g popped chips with dense 150g zipper namkeens in crush-proof 5-ply
            cartons. Free shipping unlocks automatically at {money(FREE_DELIVERY_THRESHOLD)}.
          </p>
          <div className="builder-quick-links">
            <button
              type="button"
              className="link-inline"
              onClick={() => onApplyPreset('balanced')}
            >
              Auto-fill balanced mix
            </button>
            <button
              type="button"
              className="link-inline"
              onClick={() => onApplyPreset('peanut-free')}
            >
              Peanut-free mix
            </button>
            {total > 0 && (
              <button type="button" className="link-inline muted" onClick={onClear}>
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Box Tiers */}
      <div className="tier-selector-grid" role="group" aria-label="Select box tier">
        {([4, 6, 8, 10] as BoxTierSize[]).map((size) => {
          const info = BOX_TIERS[size]
          return (
            <button
              key={size}
              type="button"
              className={`tier-card ${tierSize === size ? 'selected' : ''}`}
              onClick={() => onChangeTier(size)}
            >
              <div className="tier-card-top">
                <b className="tabular">{size} Packs</b>
                <span>{info.badge}</span>
              </div>
              <small>{info.label}</small>
            </button>
          )
        })}
      </div>

      <div className="builder-layout">
        <div className="builder-products">
          {products.map((product) => {
            const count = counts[product.id] || 0
            return (
              <article className="builder-product" key={product.id}>
                <button
                  type="button"
                  className="builder-thumb"
                  style={{ backgroundColor: product.color }}
                  onClick={() => onInspect(product)}
                  aria-label={`Inspect ${product.name}`}
                >
                  <img src={PRODUCT_IMAGES[product.id]} alt={product.name} />
                </button>

                <div className="builder-product-copy">
                  <div className="builder-item-tags">
                    <span className="pill-subtle">{product.format}</span>
                    <span className="pill-subtle">{product.oilType}</span>
                    {product.peanutFree && <span className="pill-sage">Peanut-Free</span>}
                  </div>
                  <button
                    type="button"
                    className="builder-name-btn"
                    onClick={() => onInspect(product)}
                  >
                    <h3>{product.name}</h3>
                  </button>
                  <p>
                    {product.detail} · <span className="tabular">{product.weight}</span> ·{' '}
                    <span className="tabular">{product.volumeCm3} cm³</span>
                  </p>
                  <span className="tabular">{money(product.price)}</span>
                </div>

                <div className="stepper" aria-label={`${product.name} quantity in box`}>
                  <button
                    type="button"
                    onClick={() => onChangeCount(product.id, -1)}
                    disabled={count <= 0}
                    aria-label={`Remove one ${product.name}`}
                  >
                    <Icon name="minus" size={16} />
                  </button>
                  <b className="tabular">{count}</b>
                  <button
                    type="button"
                    onClick={() => onChangeCount(product.id, 1)}
                    disabled={total >= tierSize}
                    aria-label={`Add one ${product.name}`}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>

        <aside className="box-summary" aria-label="Custom box summary">
          <div className="box-progress" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (total / tierSize) * 100)}%` }} />
          </div>

          <p className="eyebrow">
            {remaining > 0
              ? `${remaining} MORE ${remaining === 1 ? 'PACK' : 'PACKS'} TO GO`
              : remaining < 0
                ? `REMOVE ${Math.abs(remaining)} TO FIT ${tierSize}-PACK`
                : 'YOUR BOX IS READY'}
          </p>
          <h2 className="tabular">
            {total} of {tierSize} packs
          </h2>

          <div className="box-preview" aria-label="Box slots">
            {Array.from({ length: tierSize }).map((_, idx) => {
              const entry = filledSlots[idx]
              if (!entry) {
                return (
                  <div key={`empty-${idx}`} className="box-slot-empty" aria-label="Empty slot">
                    <Icon name="plus" size={15} />
                  </div>
                )
              }
              return (
                <button
                  key={`${entry.product.id}-${idx}`}
                  type="button"
                  className="box-slot-filled"
                  style={{ backgroundColor: entry.product.color }}
                  onClick={() => onChangeCount(entry.product.id, -1)}
                  aria-label={`Remove ${entry.product.name} from slot ${idx + 1}`}
                  title={`Click to remove ${entry.product.name}`}
                >
                  <span>{entry.product.shortName}</span>
                  <small>Remove</small>
                </button>
              )
            })}
          </div>

          {/* Live Carton Telemetry Bar */}
          <div className="volumetric-meter">
            <div className="volumetric-meter-top">
              <span>
                5-Ply Carton: {cartonCode}
                {quoteLoading ? ' · syncing…' : ''}
              </span>
              <b className="tabular">{volumetric.fillPct}% fill</b>
            </div>
            <div className="volumetric-bar">
              <span style={{ width: `${volumetric.fillPct}%` }} />
            </div>
            <div className="telemetry-grid tabular">
              <span>Dims: {cartonDims}</span>
              <span>Dead: {deadWeightKg} kg</span>
              <span>Vol: {volWeightKg} kg</span>
              <span>Slab: {billedKg ? `${billedKg} kg` : volumetric.slabLabel}</span>
            </div>
          </div>

          {stockError && (
            <div className="crush-nudge" role="alert">
              <Icon name="alert" size={15} />
              <div className="nudge-copy">
                <span>{stockError}</span>
              </div>
            </div>
          )}

          {nudgeText && (
            <div className="crush-nudge" role="status">
              <Icon name="alert" size={15} />
              <div className="nudge-copy">
                <span>{nudgeText}</span>
                {volumetric.needsAutoBalance && (
                  <button
                    type="button"
                    className="auto-balance-btn"
                    onClick={onAutoBalance}
                  >
                    Auto-Balance My Box (Swap 2 Chips → 2 Namkeens)
                  </button>
                )}
              </div>
            </div>
          )}

          {tierSize === 10 && (
            <div className="sub-toggle-box">
              <label className="sub-check-row">
                <input
                  type="checkbox"
                  checked={isSubscription}
                  onChange={(e) => onToggleSubscription(e.target.checked)}
                />
                <div>
                  <b>Fresh Cold-Pressed Discovery Club (−12%)</b>
                  <small>Swap flavours or skip anytime via WhatsApp (48h pre-debit)</small>
                </div>
              </label>
              {isSubscription && (
                <div className="cadence-pills">
                  <button
                    type="button"
                    className={cadenceDays === 15 ? 'selected' : ''}
                    onClick={() => onChangeCadence(15)}
                  >
                    Every 15 days
                  </button>
                  <button
                    type="button"
                    className={cadenceDays === 30 ? 'selected' : ''}
                    onClick={() => onChangeCadence(30)}
                  >
                    Every 30 days
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="price-line">
            <span>Box total</span>
            <div className="price-stack">
              {effectiveSavings > 0 && <s className="tabular">{money(effectiveRawTotal)}</s>}
              <strong className="tabular">{money(effectiveFinalTotal)}</strong>
            </div>
          </div>

          <p
            className={`saving tabular ${
              effectiveSavings > 0 || unlocksFreeShipping ? 'active' : ''
            }`}
          >
            {effectiveSavings > 0
              ? `${Math.round(BOX_TIERS[tierSize].discountRate * 100)}% tier discount (−${money(effectiveSavings)})`
              : `${BOX_TIERS[tierSize].label}`}
            {unlocksFreeShipping
              ? ' · Free 5-Ply Shipping unlocked'
              : ` · Add ${money(Math.max(0, FREE_DELIVERY_THRESHOLD - effectiveFinalTotal))} for free ship`}
          </p>

          <button
            type="button"
            className="primary wide"
            disabled={total !== tierSize || Boolean(stockError)}
            onClick={onSaveBox}
          >
            {editingBoxId ? 'Save box changes' : 'Add box to bag'} <Icon name="arrow" size={16} />
          </button>

          {editingBoxId && (
            <button type="button" className="outline wide mt-2" onClick={onCancelEdit}>
              Cancel edit
            </button>
          )}

          <small>5% GST included · Zero palm oil verified per batch.</small>
        </aside>
      </div>
    </main>
  )
}
