import { useEffect, useMemo, useState } from 'react'
import { fetchLiveCatalog } from '../api/catalog'
import { Icon } from '../components/Icons'
import { ProductCard } from '../components/ProductCard'
import type { CravingTag, OilType, Page, Product, ProductFormat, SpiceLevel } from '../types'

type FormatFilter = 'All' | ProductFormat
type OilFilter = 'All oils' | OilType
type SpiceFilter = 'All spice' | SpiceLevel
type SortOption = 'featured' | 'price-asc' | 'protein-desc' | 'sodium-asc'

const CRAVING_LABELS: Record<CravingTag, string> = {
  '4pm-chai': '4 PM Chai Break',
  'office-desk': 'Office Desk',
  'kids-tiffin': 'Kids’ Tiffin Safe',
  'peanut-free': 'Peanut-Free',
  'high-protein': 'High-Protein',
}

export function ShopPage({
  products,
  initialCraving,
  initialBestsellersOnly = false,
  onAdd,
  onInspect,
  onOpenProductPage,
  go,
}: {
  products: Product[]
  initialCraving: CravingTag | null
  initialBestsellersOnly?: boolean
  onAdd: (product: Product, quantity?: number) => void
  onInspect: (product: Product) => void
  onOpenProductPage: (slug: string) => void
  go: (page: Page) => void
}) {
  const [format, setFormat] = useState<FormatFilter>('All')
  const [oil, setOil] = useState<OilFilter>('All oils')
  const [spice, setSpice] = useState<SpiceFilter>('All spice')
  const [craving, setCraving] = useState<CravingTag | null>(initialCraving)
  const [bestsellersOnly, setBestsellersOnly] = useState<boolean>(initialBestsellersOnly)
  const [peanutFreeOnly, setPeanutFreeOnly] = useState(false)
  const [glutenFreeOnly, setGlutenFreeOnly] = useState(false)
  const [onionGarlicFreeOnly, setOnionGarlicFreeOnly] = useState(false)
  const [highProteinOnly, setHighProteinOnly] = useState(false)
  const [highFibreOnly, setHighFibreOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('featured')

  const [showMobileFilters, setShowMobileFilters] = useState(false)

  const [serverStockBySku, setServerStockBySku] = useState<Record<string, { stock: number; price: number }>>({})
  const [serverSkus, setServerSkus] = useState<string[] | null>(null)

  useEffect(() => {
    setCraving(initialCraving)
  }, [initialCraving])

  useEffect(() => {
    setBestsellersOnly(initialBestsellersOnly)
    if (initialBestsellersOnly) {
      setFormat('All')
    }
  }, [initialBestsellersOnly])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      fetchLiveCatalog({
        format: format !== 'All' ? format : '',
        oilType: oil !== 'All oils' ? oil : '',
        spiceLevel: spice !== 'All spice' ? spice : '',
        craving: craving || '',
        peanutFree: peanutFreeOnly,
        glutenFree: glutenFreeOnly,
        onionGarlicFree: onionGarlicFreeOnly,
        highProtein: highProteinOnly,
        highFibre: highFibreOnly,
        search: query.trim(),
        sort: sortBy,
      })
        .then((res) => {
          if (!active || !res?.items) return
          const map: Record<string, { stock: number; price: number }> = {}
          const skus: string[] = []
          for (const item of res.items) {
            skus.push(item.sku)
            map[item.sku] = {
              stock: item.availableStock,
              price: Math.round(item.sellingPricePaise / 100),
            }
          }
          setServerStockBySku(map)
          setServerSkus(skus)
        })
        .catch(() => {
          if (active) setServerSkus(null)
        })
    }, 120)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [
    format,
    oil,
    spice,
    craving,
    peanutFreeOnly,
    glutenFreeOnly,
    onionGarlicFreeOnly,
    highProteinOnly,
    highFibreOnly,
    query,
    sortBy,
  ])

  const formatCounts = useMemo(() => {
    const bestsellers = products.filter((p) => (p.reviewCount ?? 0) >= 250).length
    const chips = products.filter((p) => p.format === 'Air-Popped Chips').length
    const namkeen = products.filter((p) => p.format === 'Baked Namkeen').length
    return {
      All: products.length,
      bestsellers,
      'Air-Popped Chips': chips,
      'Baked Namkeen': namkeen,
    }
  }, [products])

  const visible = useMemo(() => {
    const merged = products.map((p) => {
      const live = serverStockBySku[p.skuCode]
      return live ? { ...p, stock: live.stock, price: live.price } : p
    })

    if (serverSkus) {
      const bySku = new Map(merged.map((p) => [p.skuCode, p]))
      const list = serverSkus.map((sku) => bySku.get(sku)).filter((p): p is Product => Boolean(p))
      return bestsellersOnly ? list.filter((p) => (p.reviewCount ?? 0) >= 250) : list
    }

    const q = query.trim().toLowerCase()
    const filtered = merged.filter((p) => {
      if (bestsellersOnly && (p.reviewCount ?? 0) < 250) return false
      if (format !== 'All' && p.format !== format) return false
      if (oil !== 'All oils' && p.oilType !== oil) return false
      if (spice !== 'All spice' && p.spiceLevel !== spice) return false
      if (craving && !p.cravingTags.includes(craving)) return false
      if (peanutFreeOnly && !p.peanutFree) return false
      if (glutenFreeOnly && !p.glutenFree) return false
      if (onionGarlicFreeOnly && !p.onionGarlicFree) return false
      if (highProteinOnly && p.nutrition.protein < 12) return false
      if (highFibreOnly && p.nutrition.fibre < 6) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.detail.toLowerCase().includes(q) ||
        p.oilType.toLowerCase().includes(q) ||
        p.ingredients.some((i) => i.name.toLowerCase().includes(q))
      )
    })

    if (sortBy === 'price-asc') return [...filtered].sort((a, b) => a.price - b.price)
    if (sortBy === 'protein-desc') {
      return [...filtered].sort((a, b) => b.nutrition.protein - a.nutrition.protein)
    }
    if (sortBy === 'sodium-asc') {
      return [...filtered].sort((a, b) => a.nutrition.sodiumMg - b.nutrition.sodiumMg)
    }
    if (bestsellersOnly) {
      return [...filtered].sort((a, b) => (b.reviewCount ?? 0) - (a.reviewCount ?? 0))
    }
    return filtered
  }, [
    products,
    format,
    oil,
    spice,
    craving,
    bestsellersOnly,
    peanutFreeOnly,
    glutenFreeOnly,
    onionGarlicFreeOnly,
    highProteinOnly,
    highFibreOnly,
    query,
    sortBy,
    serverStockBySku,
    serverSkus,
  ])

  const activeChips: { key: string; label: string; clear: () => void }[] = []
  if (bestsellersOnly) activeChips.push({ key: 'best', label: 'Best Sellers', clear: () => setBestsellersOnly(false) })
  if (format !== 'All') activeChips.push({ key: 'format', label: format, clear: () => setFormat('All') })
  if (oil !== 'All oils') activeChips.push({ key: 'oil', label: oil, clear: () => setOil('All oils') })
  if (spice !== 'All spice') activeChips.push({ key: 'spice', label: `${spice} spice`, clear: () => setSpice('All spice') })
  if (craving) activeChips.push({ key: 'craving', label: CRAVING_LABELS[craving], clear: () => setCraving(null) })
  if (peanutFreeOnly) activeChips.push({ key: 'pf', label: 'Peanut-Free', clear: () => setPeanutFreeOnly(false) })
  if (glutenFreeOnly) activeChips.push({ key: 'gf', label: 'Gluten-Free', clear: () => setGlutenFreeOnly(false) })
  if (onionGarlicFreeOnly) activeChips.push({ key: 'ogf', label: 'Onion-Garlic Free', clear: () => setOnionGarlicFreeOnly(false) })
  if (highProteinOnly) activeChips.push({ key: 'hp', label: 'High-Protein (≥12g)', clear: () => setHighProteinOnly(false) })
  if (highFibreOnly) activeChips.push({ key: 'hf', label: 'High-Fibre (≥6g)', clear: () => setHighFibreOnly(false) })
  if (query.trim()) activeChips.push({ key: 'q', label: `“${query.trim()}”`, clear: () => setQuery('') })

  const activeFilterCount = activeChips.length

  const resetFilters = () => {
    setFormat('All')
    setOil('All oils')
    setSpice('All spice')
    setCraving(null)
    setBestsellersOnly(false)
    setPeanutFreeOnly(false)
    setGlutenFreeOnly(false)
    setOnionGarlicFreeOnly(false)
    setHighProteinOnly(false)
    setHighFibreOnly(false)
    setQuery('')
    setSortBy('featured')
  }

  return (
    <main className="page shop-page">
      <div className="shop-hero-header">
        <div>
          <p className="eyebrow">
            {bestsellersOnly ? 'CROWD FAVOURITES · MOST REORDERED' : 'ZERO PALM OIL · COLD-PRESSED RANGE'}
          </p>
          <h1>{bestsellersOnly ? 'Best Sellers' : 'Shop All Snacks'}</h1>
          <p className="shop-hero-sub">
            {bestsellersOnly
              ? 'Our highest-rated, most-reordered cold-pressed snacks — 0% palm oil and NABL lab verified.'
              : 'Every pouch declares exact cold-pressed oil percentages, batch NABL lab proof, and clean nutrition.'}
          </p>
        </div>
        <button type="button" className="shop-box-nudge" onClick={() => go('box')}>
          <div>
            <strong>Build a Custom Box</strong>
            <span>Mix any 4–10 snacks & save up to 12%</span>
          </div>
          <Icon name="arrow" size={16} />
        </button>
      </div>

      {/* Quick Format Tabs + Search + Sort Bar */}
      <div className="shop-top-bar">
        <div className="shop-format-tabs" role="tablist" aria-label="Snack format">
          <button
            type="button"
            role="tab"
            aria-selected={!bestsellersOnly && format === 'All'}
            className={!bestsellersOnly && format === 'All' ? 'is-active' : ''}
            onClick={() => {
              setBestsellersOnly(false)
              setFormat('All')
            }}
          >
            <span>All Snacks</span>
            <small className="tabular">{formatCounts.All}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bestsellersOnly && format === 'All'}
            className={bestsellersOnly && format === 'All' ? 'is-active' : ''}
            onClick={() => {
              setBestsellersOnly(true)
              setFormat('All')
            }}
          >
            <span>Best Sellers</span>
            <small className="tabular">{formatCounts.bestsellers}</small>
          </button>
          {(['Air-Popped Chips', 'Baked Namkeen'] as const).map((f) => (
            <button
              type="button"
              role="tab"
              aria-selected={format === f}
              key={f}
              className={format === f ? 'is-active' : ''}
              onClick={() => {
                setBestsellersOnly(false)
                setFormat(f)
              }}
            >
              <span>{f}</span>
              <small className="tabular">{formatCounts[f]}</small>
            </button>
          ))}
        </div>

        <div className="shop-top-controls">
          <div className="search-input-wrap shop-search-box">
            <Icon name="search" size={15} />
            <input
              type="text"
              inputMode="search"
              placeholder="Search snacks, millets, sesame..."
              aria-label="Search snacks or ingredients"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <Icon name="close" size={13} />
              </button>
            )}
          </div>

          <label className="sort-select-wrap">
            <span className="sr-only">Sort snacks</span>
            <select
              aria-label="Sort snacks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to high</option>
              <option value="protein-desc">Highest Protein</option>
              <option value="sodium-asc">Lowest Sodium</option>
            </select>
          </label>

          <button
            type="button"
            className={`shop-mobile-filter-btn ${showMobileFilters ? 'is-open' : ''}`}
            onClick={() => setShowMobileFilters((v) => !v)}
            aria-expanded={showMobileFilters}
          >
            <span>Filters</span>
            {activeFilterCount > 0 && <b className="tabular">{activeFilterCount}</b>}
          </button>
        </div>
      </div>

      {/* Main 2-Column Storefront: Left Filter Sidebar + Right Product Grid */}
      <div className="shop-layout-grid">
        <aside
          className={`shop-sidebar ${showMobileFilters ? 'is-open' : ''}`}
          aria-label="Filter snacks"
        >
          <div className="shop-sidebar-head">
            <strong>Refine Snacks</strong>
            {activeFilterCount > 0 && (
              <button type="button" className="link-inline" onClick={resetFilters}>
                Clear all ({activeFilterCount})
              </button>
            )}
          </div>

          <div className="shop-filter-section">
            <span className="filter-group-label">Cold-Pressed Oil</span>
            <div className="shop-filter-pills" role="group" aria-label="Filter by cold-pressed oil">
              {(['All oils', 'CP Groundnut', 'CP White Sesame'] as OilFilter[]).map((o) => (
                <button
                  type="button"
                  key={o}
                  className={oil === o ? 'selected' : ''}
                  onClick={() => setOil(o)}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>

          <div className="shop-filter-section">
            <span className="filter-group-label">Diet & Allergens</span>
            <div className="shop-filter-checks" role="group" aria-label="Filter by allergens and nutrition">
              {[
                { label: 'Peanut-Free', active: peanutFreeOnly, toggle: () => setPeanutFreeOnly((v) => !v) },
                { label: 'Gluten-Free', active: glutenFreeOnly, toggle: () => setGlutenFreeOnly((v) => !v) },
                { label: 'Onion-Garlic Free', active: onionGarlicFreeOnly, toggle: () => setOnionGarlicFreeOnly((v) => !v) },
                { label: 'High-Protein (≥12g)', active: highProteinOnly, toggle: () => setHighProteinOnly((v) => !v) },
                { label: 'High-Fibre (≥6g)', active: highFibreOnly, toggle: () => setHighFibreOnly((v) => !v) },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={`shop-check-row ${item.active ? 'is-checked' : ''}`}
                  aria-pressed={item.active}
                  onClick={item.toggle}
                >
                  <span className="shop-check-box" aria-hidden="true">
                    {item.active ? <Icon name="check" size={11} /> : null}
                  </span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="shop-filter-section">
            <span className="filter-group-label">Spice Level</span>
            <div className="shop-filter-pills" role="group" aria-label="Filter by spice level">
              {(['All spice', 'Mild', 'Medium', 'Chatpata'] as SpiceFilter[]).map((s) => (
                <button
                  type="button"
                  key={s}
                  className={spice === s ? 'selected' : ''}
                  onClick={() => setSpice(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="shop-filter-section">
            <span className="filter-group-label">Occasion & Craving</span>
            <div className="shop-filter-pills" role="group" aria-label="Filter by occasion">
              {(Object.keys(CRAVING_LABELS) as CravingTag[]).map((tag) => (
                <button
                  type="button"
                  key={tag}
                  className={craving === tag ? 'selected' : ''}
                  onClick={() => setCraving((prev) => (prev === tag ? null : tag))}
                >
                  {CRAVING_LABELS[tag]}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div className="shop-results-col">
          <div className="shop-results-meta">
            <span className="shop-count tabular">
              Showing <strong>{visible.length}</strong> of {products.length}{' '}
              {visible.length === 1 ? 'snack' : 'snacks'}
            </span>

            {activeChips.length > 0 && (
              <div className="shop-active-chips" aria-label="Active filters">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className="shop-active-chip"
                    onClick={chip.clear}
                  >
                    <span>{chip.label}</span>
                    <Icon name="close" size={11} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {visible.length === 0 ? (
            <div className="empty-panel shop-empty-state">
              <h3>No snacks match those exact filters.</h3>
              <p>Try removing one of the active filters to view all {products.length} cold-pressed snacks.</p>
              <button type="button" className="primary small" onClick={resetFilters}>
                Show all {products.length} snacks
              </button>
            </div>
          ) : (
            <div className="product-grid shop-product-grid">
              {visible.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onAdd={onAdd}
                  onInspect={onInspect}
                  onOpenPage={onOpenProductPage}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="shop-note">
        <Icon name="shield" size={22} />
        <div className="shop-note-copy">
          <h3>Every batch is NABL GC-FID tested for 0% palm oil.</h3>
          <p>
            Scan any pouch QR or jump straight to our Batch Lab Passport to inspect Peroxide Value,
            Aflatoxin, and oil mill pressing dates.
          </p>
        </div>
        <button type="button" className="outline" onClick={() => go('trace')}>
          Batch Lab Passport <Icon name="arrow" size={14} />
        </button>
      </div>
    </main>
  )
}
