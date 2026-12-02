import { useEffect, useState } from 'react'
import {
  cartItemsToServerLines,
  validateCartOnServer,
  type CartValidationResponse,
} from '../api/boxes'
import { validateCouponApi } from '../api/cart'
import { ApiError } from '../api/client'
import {
  BOX_TIERS,
  computeBoxPricing,
  computeCartTotals,
  FREE_DELIVERY_THRESHOLD,
  FREE_GIFT_THRESHOLD,
  money,
  summarizeBoxCounts,
} from '../data/moroData'
import { PRODUCT_IMAGES } from '../data/productImages'
import type { BoxTierSize, CartItem, Page, Product } from '../types'
import { BoxThumb } from './BoxThumb'
import { Icon } from './Icons'

export function CartDrawer({
  open,
  onClose,
  items,
  products,
  appliedPromo,
  onApplyPromo,
  onAddUpsell,
  onUpdateQty,
  onRemove,
  onEditBox,
  onNavigate,
}: {
  open: boolean
  onClose: () => void
  items: CartItem[]
  products: Product[]
  appliedPromo: string | null
  onApplyPromo: (code: string | null) => void
  onAddUpsell: (product: Product) => void
  onUpdateQty: (id: string, delta: number) => void
  onRemove: (id: string) => void
  onEditBox: (
    itemId: string,
    tierSize: BoxTierSize,
    counts: Record<number, number>,
    isSubscription?: boolean,
  ) => void
  onNavigate: (page: Page) => void
}) {
  const [couponInput, setCouponInput] = useState('')
  const [couponErr, setCouponErr] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [serverCart, setServerCart] = useState<CartValidationResponse | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open || items.length === 0) {
      setServerCart(null)
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      validateCartOnServer({
        items: cartItemsToServerLines(items, products),
        couponCode: appliedPromo,
      })
        .then((res) => {
          if (active) setServerCart(res)
        })
        .catch(() => {
          if (active) setServerCart(null)
        })
    }, 150)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [open, items, appliedPromo, products])

  const localTotals = computeCartTotals(items, products)
  const subtotal = serverCart ? Math.round(serverCart.subtotalPaise / 100) : localTotals.subtotal
  const serverDiscountRs = serverCart ? Math.round(serverCart.discountPaise / 100) : 0
  const itemCount = localTotals.itemCount
  const pouchCount = localTotals.pouchCount
  const volumetric = localTotals.volumetric
  const freeGiftEligible = Boolean(serverCart?.freeGiftTitle) || localTotals.freeGiftEligible
  const progressPct = Math.min(100, (subtotal / FREE_GIFT_THRESHOLD) * 100)
  const remainingShip = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal)
  const remainingGift = Math.max(0, FREE_GIFT_THRESHOLD - subtotal)

  const namkeenUpsells = products.filter((p) => p.format === 'Baked Namkeen').slice(0, 2)

  const handleCouponSubmit = async () => {
    const code = couponInput.trim().toUpperCase()
    if (!code) return
    setCouponErr('')
    setCouponLoading(true)
    try {
      await validateCouponApi({
        code,
        subtotalPaise: subtotal * 100,
        hasPrepaidDiscount: false,
      })
      onApplyPromo(code)
      setCouponInput('')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'API_UNCONFIGURED') {
        const minMap: Record<string, number> = {
          'QR100-MORO': 750,
          PREPAID40: 699,
          MORO10: 499,
        }
        const minOrder = minMap[code]
        if (minOrder !== undefined) {
          if (subtotal >= minOrder) {
            onApplyPromo(code)
            setCouponInput('')
          } else {
            setCouponErr(`${code} requires minimum subtotal of ${money(minOrder)}.`)
          }
        } else {
          setCouponErr('Try QR100-MORO, PREPAID40, or MORO10.')
        }
      } else {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Try QR100-MORO, PREPAID40, or MORO10.'
        setCouponErr(msg)
      }
    } finally {
      setCouponLoading(false)
    }
  }

  return (
    <div
      className={`drawer-backdrop ${open ? 'open' : ''}`}
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside
        className={`cart-drawer ${open ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Your snack bag"
      >
        <div className="cart-drawer-head">
          <div>
            <p className="eyebrow">YOUR BAG</p>
            <h2>
              {itemCount === 0
                ? 'Empty bag'
                : `${pouchCount} ${pouchCount === 1 ? 'pack' : 'packs'} · ${volumetric.carton.code}`}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close bag"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* 2-Tier Live Reward Progress Bar */}
        <div className="delivery-meter">
          <div className="delivery-meter-copy">
            <Icon name="truck" size={15} />
            {subtotal === 0 ? (
              <span>
                <b>₹699:</b> Free 5-Ply Shipping · <b>₹899:</b> Free 60g Trial Pouch
              </span>
            ) : remainingShip > 0 ? (
              <span>
                Add <strong className="tabular">{money(remainingShip)}</strong> for Free 5-Ply
                Shipping
              </span>
            ) : remainingGift > 0 ? (
              <span>
                <span className="unlocked">Free Shipping unlocked!</span> Add{' '}
                <strong className="tabular">{money(remainingGift)}</strong> for a Free 60g Trial
                Pouch
              </span>
            ) : (
              <span className="unlocked">
                Tier 1 + Tier 2 unlocked: Free 5-Ply Shipping + Free 60g Trial Pouch
              </span>
            )}
          </div>
          <div className="delivery-meter-bar">
            <span style={{ width: `${progressPct}%` }} />
          </div>
          <div className="reward-ticks tabular">
            <span className={subtotal >= FREE_DELIVERY_THRESHOLD ? 'reached' : ''}>
              ₹699 Free Ship
            </span>
            <span className={freeGiftEligible ? 'reached' : ''}>₹899 Free 60g Pouch</span>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="cart-empty">
            <div className="cart-empty-icon">
              <Icon name="bag" size={26} />
            </div>
            <h3>Nothing in your bag yet.</h3>
            <p>
              Build a custom 4, 6, 8, or 10-pack box pairing airy popped chips with dense baked
              namkeens to unlock bundle savings up to 12%.
            </p>
            <div className="cart-empty-actions">
              <button
                type="button"
                className="primary wide"
                onClick={() => {
                  onClose()
                  onNavigate('box')
                }}
              >
                Build a custom box <Icon name="arrow" size={16} />
              </button>
              <button
                type="button"
                className="outline wide"
                onClick={() => {
                  onClose()
                  onNavigate('shop')
                }}
              >
                Browse individual packs
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="cart-items-list">
              {items.map((item) => {
                if (item.kind === 'pouch') {
                  const product = products.find((p) => p.id === item.productId)
                  if (!product) return null
                  return (
                    <div className="cart-line" key={item.id}>
                      <div className="cart-line-thumb" style={{ backgroundColor: product.color }}>
                        <img src={PRODUCT_IMAGES[product.id]} alt={product.name} />
                      </div>
                      <div className="cart-line-body">
                        <div className="cart-line-top">
                          <div>
                            <h3>{product.name}</h3>
                            <p>
                              {product.weight} · {product.oilType}
                            </p>
                          </div>
                          <strong className="tabular">
                            {money(product.price * item.quantity)}
                          </strong>
                        </div>
                        <div className="cart-line-controls">
                          <div className="stepper compact">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, -1)}
                              aria-label={`Decrease quantity of ${product.name}`}
                            >
                              <Icon name="minus" size={14} />
                            </button>
                            <b className="tabular">{item.quantity}</b>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, 1)}
                              aria-label={`Increase quantity of ${product.name}`}
                            >
                              <Icon name="plus" size={14} />
                            </button>
                          </div>
                          <button
                            type="button"
                            className="cart-remove-btn"
                            onClick={() => onRemove(item.id)}
                            aria-label={`Remove ${product.name}`}
                          >
                            <Icon name="trash" size={14} /> Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                }

                const box = computeBoxPricing(
                  item.counts,
                  item.tierSize,
                  products,
                  item.isSubscription,
                )
                const summary = summarizeBoxCounts(item.counts, products)
                return (
                  <div className="cart-line" key={item.id}>
                    <div className="cart-line-thumb box-swatch-thumb">
                      <BoxThumb
                        counts={item.counts}
                        products={products}
                        badgeText={`${item.tierSize}×`}
                      />
                    </div>
                    <div className="cart-line-body">
                      <div className="cart-line-top">
                        <div>
                          <h3>
                            {BOX_TIERS[item.tierSize].label}
                            {item.isSubscription ? ' (Autopay)' : ''}
                          </h3>
                          <p>{summary}</p>
                        </div>
                        <strong className="tabular">
                          {money(box.finalTotal * item.quantity)}
                        </strong>
                      </div>
                      <div className="cart-line-box-actions">
                        {box.savings > 0 && (
                          <span className="pill-sage tabular">
                            Bundle off (−{money(box.savings * item.quantity)})
                          </span>
                        )}
                        <button
                          type="button"
                          className="link-inline"
                          onClick={() => {
                            onClose()
                            onEditBox(item.id, item.tierSize, item.counts, item.isSubscription)
                          }}
                        >
                          Edit flavours
                        </button>
                      </div>
                      <div className="cart-line-controls">
                        <div className="stepper compact">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            aria-label="Decrease box quantity"
                          >
                            <Icon name="minus" size={14} />
                          </button>
                          <b className="tabular">{item.quantity}</b>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            aria-label="Increase box quantity"
                          >
                            <Icon name="plus" size={14} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="cart-remove-btn"
                          onClick={() => onRemove(item.id)}
                          aria-label="Remove custom box"
                        >
                          <Icon name="trash" size={14} /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}

              {freeGiftEligible && (
                <div className="cart-line gift-line">
                  <div className="cart-line-thumb" style={{ backgroundColor: '#5d6e50' }}>
                    <img src={PRODUCT_IMAGES[3]} alt="Free 60g Trial Pouch" />
                  </div>
                  <div className="cart-line-body">
                    <div className="cart-line-top">
                      <div>
                        <h3>Free 60g Trial Pouch</h3>
                        <p>Tier 2 Reward (Curry Leaf & Garlic · Peanut-Free)</p>
                      </div>
                      <strong className="tabular text-sage">FREE</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* 1-Click Dense Namkeen Upsell */}
              <div className="cart-upsells">
                <span className="spec-heading">Pair With Your Box (Dense 150g Zippers)</span>
                {namkeenUpsells.map((u) => (
                  <div className="upsell-row" key={u.id}>
                    <div>
                      <b>{u.name}</b>
                      <small className="tabular">
                        150g · {u.oilType} · {money(u.price)}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="outline compact"
                      onClick={() => onAddUpsell(u)}
                    >
                      + {money(u.price)}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="cart-drawer-foot">
              {appliedPromo ? (
                <div className="promo-applied mb-3">
                  <span>
                    Code <b>{appliedPromo}</b> active
                  </span>
                  <button
                    type="button"
                    className="link-inline"
                    onClick={() => onApplyPromo(null)}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="drawer-coupon-wrap">
                  <div className="promo">
                    <input
                      placeholder="Coupon: QR100-MORO or PREPAID40"
                      aria-label="Coupon code"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                    />
                    <button type="button" onClick={handleCouponSubmit} disabled={couponLoading}>
                      {couponLoading ? '...' : 'Apply'}
                    </button>
                  </div>
                  {couponErr && <p className="promo-error">{couponErr}</p>}
                </div>
              )}

              {appliedPromo && serverDiscountRs > 0 && (
                <div className="cart-subtotal-row">
                  <span>Coupon ({appliedPromo})</span>
                  <strong className="tabular text-sage">−{money(serverDiscountRs)}</strong>
                </div>
              )}

              <div className="cart-subtotal-row">
                <span>Subtotal (incl. 5% GST)</span>
                <strong className="tabular">{money(subtotal)}</strong>
              </div>
              <p className="cart-foot-note tabular">
                Matched 5-ply carton: {volumetric.carton.code} ({volumetric.carton.dims} ·{' '}
                {volumetric.slabLabel})
              </p>
              <button
                type="button"
                className="primary wide"
                onClick={() => {
                  onClose()
                  onNavigate('checkout')
                }}
              >
                Checkout · <span className="tabular">{money(Math.max(0, subtotal - serverDiscountRs))}</span>
                <Icon name="arrow" size={16} />
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
