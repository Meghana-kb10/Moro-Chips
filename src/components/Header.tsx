import { useEffect, useRef, useState } from 'react'
import { BRAND_CONFIG } from '../config/brand.config'
import { FREE_DELIVERY_THRESHOLD, money } from '../data/moroData'
import { HERO_NAMKEEN_IMAGE, PRODUCT_IMAGES } from '../data/productImages'
import type { CravingTag, Page } from '../types'
import { Icon } from './Icons'

const MEGA_MENU_CARDS: {
  label: string
  sub: string
  image: string
  action: 'chips' | 'namkeen' | 'peanut-free' | 'box' | 'all'
}[] = [
  {
    label: 'AIR-POPPED CHIPS',
    sub: '60g · 11% cold-pressed oil',
    image: PRODUCT_IMAGES[1],
    action: 'chips',
  },
  {
    label: 'BAKED NAMKEENS',
    sub: '150g zipper · High-protein',
    image: PRODUCT_IMAGES[4],
    action: 'namkeen',
  },
  {
    label: 'PEANUT-FREE SESAME',
    sub: 'Erode white sesame oil',
    image: PRODUCT_IMAGES[3],
    action: 'peanut-free',
  },
  {
    label: 'BUILD YOUR BOX',
    sub: 'Save up to 12% + Free Ship',
    image: PRODUCT_IMAGES[5],
    action: 'box',
  },
  {
    label: 'SHOP ALL 6 SKUS',
    sub: '0% palm oil · Lab verified',
    image: PRODUCT_IMAGES[2],
    action: 'all',
  },
]

type TopDropdown = 'categories' | 'diet' | 'about' | null

const DIET_MENU_ITEMS: { label: string; sub: string; craving?: CravingTag; page?: Page }[] = [
  { label: 'Zero Palm Oil', sub: '0.00% palm oil · Lab verified', page: 'decode' },
  { label: 'Peanut-Free', sub: 'Erode white sesame oil', craving: 'peanut-free' },
  { label: 'High-Protein Snacks', sub: 'Baked millet & lentil namkeens', craving: 'high-protein' },
  { label: 'Kids’ Tiffin Safe', sub: 'Mild spice · Clean label', craving: 'kids-tiffin' },
  { label: '4 PM Chai Break', sub: 'Light air-popped crunch', craving: '4pm-chai' },
  { label: 'Office Desk', sub: 'Resealable zipper pouches', craving: 'office-desk' },
]

const ABOUT_MENU_ITEMS: { label: string; sub: string; page: Page }[] = [
  { label: 'Our Story & Oils', sub: 'Cold-pressed provenance & NABL lab', page: 'decode' },
  { label: 'Verify Batch QR', sub: 'Zero-login lot purity lookup', page: 'trace' },
  { label: '2-Min Recipes', sub: 'Quick chaat & bowl pairings', page: 'recipes' },
]

function NavChevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`govind-caret ${open ? 'is-open' : ''}`}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 9l7 7 7-7"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Header({
  page,
  setPage,
  cartCount,
  subtotal,
  pauseMotion,
  onToggleMotion,
  onOpenCart,
  onSelectCraving,
  isBestSellersView = false,
  onOpenBestSellers,
}: {
  page: Page
  setPage: (page: Page) => void
  cartCount: number
  subtotal: number
  pauseMotion: boolean
  onToggleMotion: () => void
  onOpenCart: () => void
  onSelectCraving?: (craving: CravingTag) => void
  isBestSellersView?: boolean
  onOpenBestSellers?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [drawerSubmenu, setDrawerSubmenu] = useState(false)
  const [activeDropdown, setActiveDropdown] = useState<TopDropdown>(null)
  const headerWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setOpen(false)
    setDrawerSubmenu(false)
    setActiveDropdown(null)
  }, [page])

  useEffect(() => {
    if (!open && !activeDropdown) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setDrawerSubmenu(false)
        setActiveDropdown(null)
      }
    }
    const onPointerDown = (e: MouseEvent) => {
      if (headerWrapRef.current && !headerWrapRef.current.contains(e.target as Node)) {
        setActiveDropdown(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [open, activeDropdown])

  const go = (next: Page) => {
    setPage(next)
    setOpen(false)
    setDrawerSubmenu(false)
    setActiveDropdown(null)
  }

  const toggleDropdown = (menu: Exclude<TopDropdown, null>) => {
    setActiveDropdown((prev) => (prev === menu ? null : menu))
  }

  const handleDietAction = (item: (typeof DIET_MENU_ITEMS)[number]) => {
    setActiveDropdown(null)
    if (item.craving && onSelectCraving) {
      onSelectCraving(item.craving)
      return
    }
    go(item.page ?? 'shop')
  }

  const handleMegaAction = (action: (typeof MEGA_MENU_CARDS)[number]['action']) => {
    setActiveDropdown(null)
    setOpen(false)
    setDrawerSubmenu(false)
    if (action === 'box') {
      go('box')
      return
    }
    if (action === 'peanut-free' && onSelectCraving) {
      onSelectCraving('peanut-free')
      return
    }
    if (action === 'namkeen' && onSelectCraving) {
      onSelectCraving('high-protein')
      return
    }
    if (action === 'chips' && onSelectCraving) {
      onSelectCraving('4pm-chai')
      return
    }
    go('shop')
  }

  return (
    <>
      <div className="sticky-header-wrap" ref={headerWrapRef}>
        <header className="header ebc-header govind-header">
          <div className="header-left-group">
            <button
              type="button"
              className="menu-button always-visible-menu"
              onClick={() => {
                setDrawerSubmenu(false)
                setOpen(true)
              }}
              aria-label="Open sidebar navigation menu"
              aria-expanded={open}
            >
              <Icon name="menu" size={20} />
            </button>

            <button
              type="button"
              className="wordmark"
              onClick={() => go('home')}
              aria-label={`${BRAND_CONFIG.brandName} Home`}
            >
              {BRAND_CONFIG.shortMark}
              <i aria-hidden="true">●</i>
            </button>
          </div>

          <nav className="desktop-nav govind-desktop-nav" aria-label="Main navigation">
            <button
              type="button"
              className={page === 'shop' && !isBestSellersView && !activeDropdown ? 'active' : ''}
              aria-current={page === 'shop' && !isBestSellersView ? 'page' : undefined}
              onClick={() => go('shop')}
            >
              Shop All
            </button>
            <button
              type="button"
              className={page === 'shop' && isBestSellersView && !activeDropdown ? 'active' : ''}
              aria-current={page === 'shop' && isBestSellersView ? 'page' : undefined}
              onClick={() => {
                setActiveDropdown(null)
                if (onOpenBestSellers) {
                  onOpenBestSellers()
                } else {
                  go('shop')
                }
              }}
            >
              Best Sellers
            </button>
            <button
              type="button"
              className={`nav-mega-trigger ${activeDropdown === 'categories' ? 'active' : ''}`}
              aria-expanded={activeDropdown === 'categories'}
              aria-haspopup="true"
              onClick={() => toggleDropdown('categories')}
            >
              <span>Categories</span>
              <NavChevron open={activeDropdown === 'categories'} />
            </button>
            <button
              type="button"
              className={`nav-mega-trigger ${activeDropdown === 'diet' ? 'active' : ''}`}
              aria-expanded={activeDropdown === 'diet'}
              aria-haspopup="true"
              onClick={() => toggleDropdown('diet')}
            >
              <span>Shop by Diet</span>
              <NavChevron open={activeDropdown === 'diet'} />
            </button>
            <button
              type="button"
              className={page === 'box' && !activeDropdown ? 'active' : ''}
              aria-current={page === 'box' ? 'page' : undefined}
              onClick={() => go('box')}
            >
              Gifting
            </button>
            <button
              type="button"
              className={`nav-mega-trigger ${
                activeDropdown === 'about' || page === 'decode' || page === 'trace' || page === 'recipes'
                  ? 'active'
                  : ''
              }`}
              aria-expanded={activeDropdown === 'about'}
              aria-haspopup="true"
              onClick={() => toggleDropdown('about')}
            >
              <span>About</span>
              <NavChevron open={activeDropdown === 'about'} />
            </button>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="icon-button desktop-only"
              onClick={() => go('shop')}
              aria-label="Quick search snacks"
            >
              <Icon name="search" size={18} />
            </button>
            <button
              type="button"
              className={`icon-button desktop-only ${
                page === 'account' || page === 'orderDetail' ? 'is-active' : ''
              }`}
              onClick={() => go('account')}
              aria-label="My account"
              aria-current={page === 'account' ? 'page' : undefined}
            >
              <Icon name="user" size={19} />
            </button>
            <button
              type="button"
              className="cart-button"
              onClick={onOpenCart}
              aria-label={`Open bag with ${cartCount} ${cartCount === 1 ? 'pack' : 'packs'}`}
            >
              <span className="desktop-only">Bag</span>
              <Icon name="bag" size={17} />
              <b className="tabular">{cartCount}</b>
            </button>
          </div>
        </header>

        {activeDropdown === 'categories' && (
          <div className="shop-mega-menu govind-dropdown" role="region" aria-label="Shop by snack category">
            <div className="shop-mega-grid">
              {MEGA_MENU_CARDS.map((card) => (
                <button
                  key={card.label}
                  type="button"
                  className="mega-cat-card"
                  onClick={() => handleMegaAction(card.action)}
                >
                  <div className="mega-cat-thumb">
                    <img src={card.image} alt={card.label} />
                  </div>
                  <strong>{card.label}</strong>
                  <span>{card.sub}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeDropdown === 'diet' && (
          <div className="shop-mega-menu govind-dropdown" role="region" aria-label="Shop by diet">
            <div className="govind-dropdown-links">
              {DIET_MENU_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="govind-dropdown-link"
                  onClick={() => handleDietAction(item)}
                >
                  <strong>{item.label}</strong>
                  <span>{item.sub}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeDropdown === 'about' && (
          <div className="shop-mega-menu govind-dropdown" role="region" aria-label="About MORO">
            <div className="govind-dropdown-links govind-dropdown-links-compact">
              {ABOUT_MENU_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="govind-dropdown-link"
                  onClick={() => go(item.page)}
                >
                  <strong>{item.label}</strong>
                  <span>{item.sub}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {open && (
        <div
          className="sidebar-backdrop"
          onClick={() => {
            setOpen(false)
            setDrawerSubmenu(false)
          }}
          aria-hidden="true"
        />
      )}

      <aside
        className={`mobile-drawer ebc-sidebar-drawer ${open ? 'open' : ''}`}
        aria-hidden={!open}
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation sidebar"
      >
        <div className="ebc-drawer-head">
          <button type="button" className="wordmark" onClick={() => go('home')}>
            {BRAND_CONFIG.shortMark}
            <i aria-hidden="true">●</i>
          </button>
          <button
            type="button"
            className="ebc-square-ctrl"
            onClick={() => {
              setOpen(false)
              setDrawerSubmenu(false)
            }}
            aria-label="Close sidebar menu"
          >
            <Icon name="close" size={13} />
          </button>
        </div>

        <div className="ebc-drawer-scroll">
          {!drawerSubmenu ? (
            <>
              <div className="ebc-drawer-banner">
                <img
                  src={HERO_NAMKEEN_IMAGE}
                  alt="MORO baked millet namkeens & air-popped chips"
                />
                <div className="ebc-drawer-banner-copy">
                  <strong>BOLD INDIAN CRUNCH</strong>
                  <span>0% Palm Oil · Save up to 12%</span>
                  <button
                    type="button"
                    className="ebc-drawer-banner-btn"
                    onClick={() => go('box')}
                  >
                    BUILD YOUR BOX
                  </button>
                </div>
              </div>

              <nav className="ebc-drawer-nav" aria-label="Sidebar primary navigation">
                <button
                  type="button"
                  className="ebc-drawer-row has-sub"
                  onClick={() => setDrawerSubmenu(true)}
                >
                  <span>SHOP</span>
                  <span className="ebc-square-ctrl" aria-hidden="true">
                    <Icon name="chevron" size={12} />
                  </span>
                </button>
                <button type="button" className="ebc-drawer-row" onClick={() => go('box')}>
                  <span>BUILD YOUR BOX</span>
                </button>
                <button type="button" className="ebc-drawer-row" onClick={() => go('decode')}>
                  <span>OUR OILS & DECODER</span>
                </button>
                <button type="button" className="ebc-drawer-row" onClick={() => go('trace')}>
                  <span>VERIFY BATCH QR</span>
                </button>
                <button type="button" className="ebc-drawer-row" onClick={() => go('recipes')}>
                  <span>2-MIN RECIPES</span>
                </button>
                <button type="button" className="ebc-drawer-row" onClick={() => go('staff')}>
                  <span>OPS & FEFO CONSOLE</span>
                </button>
              </nav>
            </>
          ) : (
            <div className="ebc-drawer-submenu">
              <button
                type="button"
                className="ebc-drawer-back"
                onClick={() => setDrawerSubmenu(false)}
              >
                <span className="ebc-square-ctrl" aria-hidden="true">
                  <Icon name="arrowLeft" size={12} />
                </span>
                <strong>SHOP BY CATEGORY</strong>
              </button>

              <div className="ebc-sub-list">
                {MEGA_MENU_CARDS.map((card) => (
                  <button
                    key={card.label}
                    type="button"
                    className="ebc-sub-item"
                    onClick={() => handleMegaAction(card.action)}
                  >
                    <img src={card.image} alt={card.label} />
                    <div>
                      <strong>{card.label}</strong>
                      <span>{card.sub}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="ebc-drawer-footer">
          <button type="button" className="ebc-add-btn" onClick={() => go('account')}>
            MY ACCOUNT & CREDITS →
          </button>
        </div>
      </aside>
    </>
  )
}
