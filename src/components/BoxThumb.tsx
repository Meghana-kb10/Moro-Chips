import { PRODUCT_IMAGES } from '../data/productImages'
import type { Product } from '../types'

export function BoxThumb({
  counts,
  products,
  badgeText,
}: {
  counts: Record<number, number>
  products: Product[]
  badgeText?: string
}) {
  const chosen = products.filter((p) => (counts[p.id] || 0) > 0).slice(0, 4)
  const tiles = chosen.length > 0 ? chosen : products.slice(0, 4)

  return (
    <div className="box-mosaic-thumb" aria-hidden="true">
      {tiles.map((product) => (
        <div key={product.id} style={{ backgroundColor: product.color }}>
          <img src={PRODUCT_IMAGES[product.id]} alt="" />
        </div>
      ))}
      {badgeText && <span className="box-mosaic-badge tabular">{badgeText}</span>}
    </div>
  )
}
