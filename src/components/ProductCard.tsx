import { useState } from 'react'
import { money, unitRate100g } from '../data/moroData'
import { PRODUCT_IMAGES } from '../data/productImages'
import type { Product } from '../types'
import { Icon } from './Icons'
import { FssaiVegIcon } from './StatutoryBadges'

export function ProductCard({
  product,
  onAdd,
  onInspect,
  onOpenPage,
}: {
  product: Product
  onAdd: (product: Product, quantity?: number) => void
  onInspect: (product: Product) => void
  onOpenPage?: (slug: string) => void
}) {
  const [justAdded, setJustAdded] = useState(false)
  const [packQty, setPackQty] = useState<1 | 3 | 6>(1)

  const isBestseller = (product.reviewCount ?? 0) >= 280
  const lineTotal = product.price * packQty

  const handleQuickAdd = () => {
    onAdd(product, packQty)
    setJustAdded(true)
    window.setTimeout(() => setJustAdded(false), 900)
  }

  return (
    <article className="product-card ebc-card">
      <div className="product-media-wrap" style={{ backgroundColor: product.color }}>
        <button
          type="button"
          className="product-image-trigger"
          onClick={() => (onOpenPage ? onOpenPage(product.slug) : onInspect(product))}
          aria-label={`Open ${product.name} product page`}
        >
          <img src={PRODUCT_IMAGES[product.id]} alt={product.name} />
          {isBestseller ? (
            <span className="bestseller-yellow-pill">Bestseller</span>
          ) : (
            <span className="product-badge">{product.badge}</span>
          )}
          <span
            className="card-rating-pill tabular"
            aria-label={`Rated ${(product.rating ?? 4.8).toFixed(1)} out of 5`}
          >
            <span className="star-yellow" aria-hidden="true">
              ★
            </span>
            {(product.rating ?? 4.8).toFixed(1)}
            <small>({product.reviewCount ?? 200})</small>
          </span>
        </button>

        <span className="card-veg-corner" title="FSSAI 100% Vegetarian">
          <FssaiVegIcon size={13} />
        </span>

        <button
          type="button"
          className="quick-view-pill"
          onClick={() => onInspect(product)}
          aria-label={`Quick preview ${product.name}`}
          title="Quick Lab & Macro Preview"
        >
          <Icon name="eye" size={14} />
        </button>
      </div>

      <div className="ebc-card-body">
        <span className="card-clean-tag">
          {product.peanutFree
            ? 'Peanut-Free · White Sesame Oil'
            : `${product.oilType} (${product.oilSprayPct}%)`}
        </span>

        <button
          type="button"
          className="product-title-trigger"
          onClick={() => (onOpenPage ? onOpenPage(product.slug) : onInspect(product))}
        >
          <h3>{product.name}</h3>
          <p className="card-subline">{product.detail}</p>
        </button>

        <div className="card-price-strip">
          <div className="card-price-left">
            <strong className="tabular">{money(lineTotal)}</strong>
            <small className="tabular">{unitRate100g(product)}</small>
          </div>
          <span className="card-sfa-chip tabular">{product.nutrition.saturatedFat}g SFA</span>
        </div>

        <label className="sr-only" htmlFor={`pack-select-${product.id}`}>
          Choose pack quantity for {product.name}
        </label>
        <select
          id={`pack-select-${product.id}`}
          className="card-pack-dd"
          value={packQty}
          onChange={(e) => setPackQty(Number(e.target.value) as 1 | 3 | 6)}
        >
          <option value={1}>
            Single Pouch · {product.weight} — {money(product.price)}
          </option>
          <option value={3}>
            3-Pack Bundle ({product.weightG * 3}g) — {money(product.price * 3)}
          </option>
          <option value={6}>
            6-Pack Pantry Stash ({product.weightG * 6}g) — {money(product.price * 6)}
          </option>
        </select>

        <button
          type="button"
          className={`ebc-add-btn ${justAdded ? 'added' : ''}`}
          onClick={handleQuickAdd}
          aria-label={`Add ${packQty} pack of ${product.name} to bag`}
        >
          {justAdded ? (
            <>
              <Icon name="check" size={16} /> ADDED TO BAG
            </>
          ) : (
            <>ADD TO BAG · {money(lineTotal)}</>
          )}
        </button>
      </div>
    </article>
  )
}
