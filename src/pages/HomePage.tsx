import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from '../components/Icons'
import { ProductCard } from '../components/ProductCard'
import { FopnlHexagon } from '../components/StatutoryBadges'
import { BOX_TIERS, money } from '../data/moroData'
import {
  HERO_IMAGE,
  HERO_NAMKEEN_IMAGE,
  HERO_SPREAD_IMAGE,
  PRODUCT_IMAGES,
} from '../data/productImages'
import type { BoxTierSize, CravingTag, Page, Product } from '../types'

interface HeroSlide {
  id: string
  image: string
  alt: string
  eyebrow: string
  titleLine1: string
  titleLine2: string
  copy: string
  ctaLabel: string
  ctaTarget: 'box' | 'high-protein' | 'peanut-free'
  batchCode: string
  certNo: string
  themeBg: string
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'chips',
    image: HERO_IMAGE,
    alt: 'MORO air-popped chips on diagonal crimson and turmeric flat-lay backdrop',
    eyebrow: '100% COLD-PRESSED • ZERO PALM OIL',
    titleLine1: 'Air-Popped Crunch.',
    titleLine2: 'Cold-Pressed Oils.',
    copy: 'Air-popped chips & baked millet namkeens mist-coated in unrefined Saurashtra groundnut & Tamil Nadu white sesame oil. Lab-verified every batch.',
    ctaLabel: 'Build Your Box — Save up to 12%',
    ctaTarget: 'box',
    batchCode: 'MRO-2611-MAS01',
    certNo: 'TC-8412-26-0914',
    themeBg: '#a51621',
  },
  {
    id: 'namkeen',
    image: HERO_NAMKEEN_IMAGE,
    alt: 'MORO baked millet bhujia & roasted madras mixture pouches on roasted cacao backdrop',
    eyebrow: 'ROASTED NOT DEEP-FRIED • 150G ZIPPER POUCHES',
    titleLine1: 'Millet Bhujia.',
    titleLine2: 'Reimagined Clean.',
    copy: 'High-protein puffed barley, ragi & chana strands roasted crisp without 190°C industrial palm oil vats — built for your 4 PM chai shelf.',
    ctaLabel: 'Shop Baked Namkeens',
    ctaTarget: 'high-protein',
    batchCode: 'MRO-2611-BHU03',
    certNo: 'TC-8412-26-0919',
    themeBg: '#3e1e0e',
  },
  {
    id: 'oils',
    image: HERO_SPREAD_IMAGE,
    alt: 'MORO cold-pressed sesame and plantain snack assortment spread',
    eyebrow: 'SAURASHTRA GROUNDNUT & ERODE SESAME',
    titleLine1: '0.00% Palm Oil.',
    titleLine2: 'Certified Every Lot.',
    copy: 'Explore strict peanut-free Erode white sesame snacks and full-traceability NABL batch passports before tearing open any pouch.',
    ctaLabel: 'Explore Peanut-Free Line',
    ctaTarget: 'peanut-free',
    batchCode: 'MRO-2611-CUR02',
    certNo: 'TC-8412-26-0916',
    themeBg: '#8f4727',
  },
]

const CRAVINGS: { tag: CravingTag; label: string }[] = [
  { tag: '4pm-chai', label: '4 PM Chai Break' },
  { tag: 'office-desk', label: 'Office Desk Crunch' },
  { tag: 'kids-tiffin', label: 'Kids’ Tiffin Safe' },
  { tag: 'peanut-free', label: 'Peanut-Free Sesame' },
  { tag: 'high-protein', label: 'High-Protein ≥12g' },
]

const CATEGORY_CARDS: {
  title: string
  sub: string
  image: string
  action: 'chips' | 'namkeen' | 'peanut-free' | 'box'
}[] = [
  {
    title: 'AIR-POPPED CHIPS',
    sub: '60g · 11% cold-pressed oil',
    image: PRODUCT_IMAGES[1],
    action: 'chips',
  },
  {
    title: 'BAKED NAMKEENS',
    sub: '150g zipper · High-protein',
    image: PRODUCT_IMAGES[4],
    action: 'namkeen',
  },
  {
    title: 'PEANUT-FREE SESAME',
    sub: 'Erode white sesame oil',
    image: PRODUCT_IMAGES[3],
    action: 'peanut-free',
  },
  {
    title: 'BYOB VALUE BOXES',
    sub: 'Save up to 12% + 5-ply ship',
    image: PRODUCT_IMAGES[5],
    action: 'box',
  },
]

const TRUST_PILLARS: { icon: IconName; title: string; sub: string }[] = [
  { icon: 'mapPin', title: 'MADE IN INDIA FOR INDIA', sub: 'Saurashtra & Erode mills' },
  { icon: 'shield', title: '0.00% PALM OIL', sub: 'GC-FID lab checked' },
  { icon: 'spark', title: 'AIR-POPPED & BAKED', sub: 'Never 190°C deep-fried' },
  { icon: 'check', title: 'NABL LAB VERIFIED', sub: 'Open batch QR passports' },
  { icon: 'box', title: '0 RED-HEX WARNINGS', sub: 'SC Nov 2026 FoPNL ready' },
]

const KITCHEN_PILLARS: { icon: IconName; title: string; detail: string }[] = [
  {
    icon: 'spark',
    title: 'Pressure Air-Popped, Zero Oil Bath',
    detail: 'Chips expand in seconds using brief heat & pressure — never submerged in dark vats.',
  },
  {
    icon: 'shield',
    title: '<45°C Wood-Pressed Seed Mills',
    detail: 'Single-origin Saurashtra groundnut and Erode white sesame pressed slowly for Vitamin E.',
  },
  {
    icon: 'check',
    title: '58°C Post-Bake Drum Mist',
    detail: 'Just 10–13% warm oil mist locks whole amchur, cumin & Kashmiri chilli onto each crunch.',
  },
  {
    icon: 'box',
    title: 'N₂-Flushed High-OD VMPET Pack',
    detail: 'Preserved cleanly with natural mixed tocopherols (INS 307b) instead of synthetic TBHQ.',
  },
]

const CUSTOMER_REVIEWS: {
  quote: string
  name: string
  city: string
  sku: string
  tone: 'amber' | 'burnt' | 'maroon'
}[] = [
  {
    quote:
      'Finally a Desi Masala chip that doesn’t leave oil sheen on your keyboard at 4 PM. Bold amchur tang and proper crispness right down to the bottom of the bag.',
    name: 'Ananya Rao',
    city: 'Bengaluru',
    sku: 'Chatpata Desi Masala',
    tone: 'amber',
  },
  {
    quote:
      'Our younger son has a strict peanut allergy, so finding roasted Indian namkeen made only in white sesame oil is huge for us. Scanned the QR and checked the lab sheet myself.',
    name: 'Rohan Mehta',
    city: 'Mumbai',
    sku: 'Curry Leaf & Garlic + Madras Mix',
    tone: 'burnt',
  },
  {
    quote:
      'Switched our studio pantry to the 10-Pack Box. Mixing 150g Millet Bhujia pouches with the 60g chips arrived crisp in that heavy 5-ply carton—not a single crushed corner.',
    name: 'Meera Iyer',
    city: 'Chennai',
    sku: '10-Pack Value Box',
    tone: 'maroon',
  },
  {
    quote:
      'Pink Salt & Cracked Pepper is onion-garlic-free, super clean tasting, and pairs effortlessly with evening filter coffee. Zero synthetic masala aftertaste.',
    name: 'Vikram Nair',
    city: 'New Delhi',
    sku: 'Pink Salt & Pepper',
    tone: 'burnt',
  },
  {
    quote:
      'Every guest at our weekend house party asked where these bhujia and popped chips were from. Crispy, nutty cold-pressed groundnut finish without feeling heavy.',
    name: 'Kavya Deshmukh',
    city: 'Pune',
    sku: '8-Pack Family Box',
    tone: 'amber',
  },
  {
    quote:
      'Ordered off Blinkit using the QR100-MORO offer, verified batch MRO-2611-MAS01 on the lab page, and immediately built an 8-Pack subscription right here.',
    name: 'Siddharth Kulkarni',
    city: 'Hyderabad',
    sku: '30-Day Subscription',
    tone: 'maroon',
  },
  {
    quote:
      'Kids love the crunch in their school tiffins and I love knowing there is zero TBHQ or palmolein hiding behind fancy front-of-pack buzzwords.',
    name: 'Neha Agarwal',
    city: 'Jaipur',
    sku: 'Pudina Chana & Makhana',
    tone: 'burnt',
  },
]

const QCOM_PLATFORMS: {
  name: string
  tag: string
  detail: string
  bg: string
  ink: string
  isBox?: boolean
}[] = [
  {
    name: 'Blinkit',
    tag: '10-MIN SINGLE PACKS',
    detail: 'Quick-commerce lots ≥125d fresh shelf life',
    bg: '#F8CB46',
    ink: '#181512',
  },
  {
    name: 'Zepto',
    tag: '10-MIN DELIVERY',
    detail: 'Includes QR100-MORO ₹100 welcome code inside',
    bg: '#3B006A',
    ink: '#FFFFFF',
  },
  {
    name: 'Swiggy Instamart',
    tag: 'EXPRESS CRUNCH',
    detail: 'All 4 top Metro dark-store zones stocked',
    bg: '#FC8019',
    ink: '#FFFFFF',
  },
  {
    name: 'MORO 8-Pack Box',
    tag: 'BEST VALUE · SAVE 12%',
    detail: 'Free 5-ply shipping + full range ₹699+',
    bg: '#181512',
    ink: '#FAF6EE',
    isBox: true,
  },
]

type CompareTab = 'moro' | 'fried' | 'coconut'
type CrowdTab = 'all' | 'bestsellers' | 'boxes'

const COMPARE_DATA: Record<
  CompareTab,
  {
    label: string
    oilNote: string
    sfaG: number
    sodiumMg: number
    smokeTemp: string
    warnings: string[]
  }
> = {
  moro: {
    label: 'Moro Chips (11% CP Groundnut Spray)',
    oilNote: 'Applied post-bake at 60°C — Vitamin E intact',
    sfaG: 1.9,
    sodiumMg: 460,
    smokeTemp: '60°C warm mist (zero frying)',
    warnings: [],
  },
  fried: {
    label: 'Regular Fried Potato Chips (35% Palmolein)',
    oilNote: '190°C continuous industrial deep-frying',
    sfaG: 17.5,
    sodiumMg: 800,
    smokeTemp: '190°C continuous fry',
    warnings: ['HIGH FAT', 'HIGH SALT'],
  },
  coconut: {
    label: 'Refined / Coconut-Oil Snacks (82% SFA Trap)',
    oilNote: 'Even 12% coconut oil spray yields ~9.8g SFA/100g',
    sfaG: 9.8,
    sodiumMg: 450,
    smokeTemp: 'High saturated lauric fat load',
    warnings: ['HIGH FAT'],
  },
}

/** Scroll-progress driven wavy orange underline matching Eat Better Co's clip-path reveal */
function WavyWord({
  children,
  pauseMotion,
  wide = false,
}: {
  children: string
  pauseMotion?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [progress, setProgress] = useState(pauseMotion ? 100 : 0)

  useEffect(() => {
    if (pauseMotion) {
      setProgress(100)
      return
    }
    let ticking = false
    const update = () => {
      ticking = false
      const el = ref.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 844
      const startY = vh * 0.96
      const endY = vh * 0.42
      const raw = ((startY - rect.top) / Math.max(1, startY - endY)) * 100
      const clamped = Math.max(0, Math.min(100, Math.round(raw)))
      setProgress((prev) => (clamped > prev ? clamped : prev))
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        window.requestAnimationFrame(update)
      }
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [pauseMotion])

  return (
    <span
      ref={ref}
      className={`wavy-word ${wide ? 'is-wide' : ''}`}
      style={{ ['--ul-progress' as string]: `${progress}%` }}
    >
      {children}
      <svg
        className="wavy-svg-underline"
        viewBox="0 0 190 9"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2 5.2 Q 95 1.2 188 4.4"
          stroke="#C8450B"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M24 7.8 Q 112 5.5 174 7.2"
          stroke="#E59838"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

export function HomePage({
  products,
  pauseMotion = false,
  go,
  onAdd,
  onInspect,
  onOpenProductPage,
  onSelectCraving,
  onTraceBatch,
  onSelectTier,
}: {
  products: Product[]
  pauseMotion?: boolean
  go: (page: Page) => void
  onAdd: (product: Product, quantity?: number) => void
  onInspect: (product: Product) => void
  onOpenProductPage: (slug: string) => void
  onSelectCraving: (craving: CravingTag) => void
  onTraceBatch: (code: string) => void
  onSelectTier: (tier: BoxTierSize) => void
}) {
  const [slideIdx, setSlideIdx] = useState(0)
  const [compareTab, setCompareTab] = useState<CompareTab>('moro')
  const [crowdTab, setCrowdTab] = useState<CrowdTab>('all')
  const activeCompare = COMPARE_DATA[compareTab]
  const activeSlide = HERO_SLIDES[slideIdx]

  useEffect(() => {
    if (pauseMotion) return
    const osReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (osReduced) return

    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)
    }, 4200)
    return () => window.clearInterval(id)
  }, [pauseMotion])

  const bestsellers = products.filter((p) => (p.reviewCount ?? 0) >= 250)
  const displayedProducts = crowdTab === 'bestsellers' ? bestsellers : products

  const handleCategoryClick = (action: (typeof CATEGORY_CARDS)[number]['action']) => {
    if (action === 'box') {
      go('box')
      return
    }
    if (action === 'peanut-free') {
      onSelectCraving('peanut-free')
      return
    }
    if (action === 'namkeen') {
      onSelectCraving('high-protein')
      return
    }
    onSelectCraving('4pm-chai')
  }

  const handleSlideCta = () => {
    if (activeSlide.ctaTarget === 'box') {
      go('box')
      return
    }
    onSelectCraving(activeSlide.ctaTarget)
  }

  return (
    <main>
      {/* Multi-Slide Crossfade Hero matching Eat Better Co's compact 530px space + stretching dots */}
      <section
        className="hero hero-slideshow"
        style={{ backgroundColor: activeSlide.themeBg }}
        aria-roledescription="carousel"
        aria-label="Featured MORO snacks"
      >
        <div className="hero-slides-stage">
          {HERO_SLIDES.map((s, idx) => (
            <img
              key={s.id}
              src={s.image}
              alt={s.alt}
              className={`hero-slide-img ${idx === slideIdx ? 'is-selected' : ''}`}
              aria-hidden={idx !== slideIdx}
            />
          ))}
        </div>

        <div className="hero-content" key={activeSlide.id}>
          <p className="eyebrow">{activeSlide.eyebrow}</p>
          <h1>
            {activeSlide.titleLine1}
            <br />
            {activeSlide.titleLine2}
          </h1>
          <p>{activeSlide.copy}</p>
          <div className="hero-actions">
            <button type="button" className="primary" onClick={handleSlideCta}>
              {activeSlide.ctaLabel} <Icon name="arrow" size={16} />
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => onTraceBatch(activeSlide.batchCode)}
            >
              Verify a Batch QR
            </button>
          </div>
          <p className="hero-micro-trust tabular">
            ★ 4.8 • 1,834 Verified Reviews • 0 Red-Hexagon Warnings
          </p>
        </div>

        {/* Official NABL Accredited Batch Seal Badge */}
        <button
          type="button"
          className="official-nabl-seal"
          onClick={() => onTraceBatch(activeSlide.batchCode)}
          aria-label="Inspect Batch MRO-2611-MAS01 NABL lab report"
        >
          <div className="nabl-seal-header">
            <Icon name="shield" size={13} />
            <span>NABL ISO/IEC 17025 · LAB VERIFIED</span>
          </div>
          <div className="nabl-seal-body">
            <strong className="tabular">
              {activeSlide.certNo} · 0.00% PALM OIL
            </strong>
            <span className="tabular">
              Lot {activeSlide.batchCode} · Official Report →
            </span>
          </div>
        </button>

        {/* Eat Better Co Stretching-Dots Carousel Indicators */}
        <div className="hero-page-dots" role="tablist" aria-label="Choose hero slide">
          {HERO_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === slideIdx}
              aria-current={idx === slideIdx ? 'true' : undefined}
              aria-label={`Slide ${idx + 1}: ${s.titleLine1}`}
              className={`hero-dot ${idx === slideIdx ? 'is-active' : ''}`}
              onClick={() => setSlideIdx(idx)}
            />
          ))}
        </div>
      </section>

      {/* Eat Better Style 4-Card Shop By Category Strip */}
      <section className="ebc-category-band" aria-label="Shop by snack category">
        <div className="ebc-cat-grid">
          {CATEGORY_CARDS.map((card) => (
            <button
              key={card.title}
              type="button"
              className="ebc-cat-card"
              onClick={() => handleCategoryClick(card.action)}
            >
              <div className="ebc-cat-media">
                <img src={card.image} alt={card.title} />
              </div>
              <div className="ebc-cat-caption">
                <strong>{card.title}</strong>
                <span>{card.sub}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="craving-strip inline-craving-strip" aria-label="Shop by craving">
          <span className="craving-label">Quick Cravings:</span>
          <div className="craving-pills">
            {CRAVINGS.map((c) => (
              <button
                key={c.tag}
                type="button"
                className="craving-pill"
                onClick={() => onSelectCraving(c.tag)}
              >
                {c.label} <Icon name="arrow" size={12} />
              </button>
            ))}
          </div>
        </div>

        <div className="wavy-view-all-wrap">
          <button type="button" className="wavy-text-cta" onClick={() => go('shop')}>
            <WavyWord pauseMotion={pauseMotion} wide>
              VIEW ALL 6 SNACKS
            </WavyWord>
          </button>
        </div>
      </section>

      {/* CROWD FAVOURITES Showcase with Tabs + Scroll-Animated Wavy Underline */}
      <section className="section products-section ebc-crowd-section">
        <div className="crowd-header-center">
          <h2>
            CROWD{' '}
            <WavyWord pauseMotion={pauseMotion}>FAVOURITES</WavyWord>
          </h2>
          <div className="crowd-tabs" role="tablist" aria-label="Filter product showcase">
            <button
              type="button"
              role="tab"
              aria-selected={crowdTab === 'all'}
              className={crowdTab === 'all' ? 'active' : ''}
              onClick={() => setCrowdTab('all')}
            >
              ALL SNACKS ({products.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={crowdTab === 'bestsellers'}
              className={crowdTab === 'bestsellers' ? 'active' : ''}
              onClick={() => setCrowdTab('bestsellers')}
            >
              BESTSELLERS ({bestsellers.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={crowdTab === 'boxes'}
              className={crowdTab === 'boxes' ? 'active' : ''}
              onClick={() => setCrowdTab('boxes')}
            >
              VALUE BOXES (SAVE 12%)
            </button>
          </div>
        </div>

        {crowdTab === 'boxes' ? (
          <div className="value-boxes-grid">
            {([4, 6, 8, 10] as BoxTierSize[]).map((size) => {
              const tier = BOX_TIERS[size]
              const estPrice = Math.round(size * 95 * (1 - tier.discountRate))
              return (
                <article key={size} className="ebc-card value-box-card">
                  <div className="value-box-top">
                    <span className="bestseller-yellow-pill">{tier.badge}</span>
                    <strong className="tabular value-box-count">{size}-PACK</strong>
                    <p>{tier.label}</p>
                  </div>
                  <div className="ebc-card-body">
                    <span className="card-clean-tag">MIX ANY 60G CHIPS + 150G NAMKEENS</span>
                    <h3>Custom {size}-Pouch Carton</h3>
                    <p className="card-subline">
                      {size >= 8
                        ? 'Includes free 5-ply crush-proof delivery + NABL QR batch trace.'
                        : 'Crush-proof 5-ply corrugated box matched by volumetric calculator.'}
                    </p>
                    <div className="card-price-strip">
                      <div className="card-price-left">
                        <strong className="tabular">~{money(estPrice)}</strong>
                        <small>after {Math.round(tier.discountRate * 100)}% box savings</small>
                      </div>
                      <span className="card-sfa-chip">5-PLY BOX</span>
                    </div>
                    <button
                      type="button"
                      className="ebc-add-btn"
                      onClick={() => {
                        onSelectTier(size)
                        go('box')
                      }}
                    >
                      BUILD {size}-PACK BOX →
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="product-grid">
            {displayedProducts.map((product) => (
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

        <div className="wavy-view-all-wrap">
          <button type="button" className="wavy-text-cta" onClick={() => go('shop')}>
            <WavyWord pauseMotion={pauseMotion} wide>
              FILTER BY OIL & ALLERGENS
            </WavyWord>
          </button>
        </div>
      </section>

      {/* Eat Better Style 5-Pillar Clean-Label Trust Strip */}
      <section className="ebc-five-pillars" aria-label="MORO quality standards">
        <div className="five-pillars-grid">
          {TRUST_PILLARS.map((item) => (
            <div key={item.title} className="pillar-item">
              <div className="pillar-icon-ring">
                <Icon name={item.icon} size={22} />
              </div>
              <strong>{item.title}</strong>
              <span>{item.sub}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Eat Better Style 2-Column Kitchen & Process Spotlight */}
      <section className="section moro-kitchen-band" aria-label="Inside the MORO warm-mist kitchen">
        <div className="kitchen-grid">
          <div className="kitchen-copy">
            <p className="eyebrow">MADE IN OUR CLEAN-LABEL CO-PACKER & REGIONAL MILLS</p>
            <h2>
              Crafted in a warm-mist{' '}
              <WavyWord pauseMotion={pauseMotion}>kitchen,</WavyWord>{' '}
              never a deep fryer.
            </h2>
            <p className="kitchen-lead">
              Every pouch pairs single-origin wood-pressed oil misting with full NABL laboratory
              proof—so you can inspect fatty acid purity before tearing open a bag.
            </p>
            <div className="kitchen-bullets">
              {KITCHEN_PILLARS.map((p) => (
                <div key={p.title} className="kitchen-bullet">
                  <div className="kitchen-bullet-icon">
                    <Icon name={p.icon} size={18} />
                  </div>
                  <div>
                    <strong>{p.title}</strong>
                    <p>{p.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="ebc-add-btn kitchen-cta-btn"
              onClick={() => onTraceBatch('MRO-2611-MAS01')}
            >
              INSPECT A LIVE BATCH PASSPORT →
            </button>
          </div>

          <div className="kitchen-visual-card">
            <img
              src={PRODUCT_IMAGES[2]}
              alt="MORO Himalayan Pink Salt & Cracked Pepper air-popped snack kitchen close-up"
            />
            <div className="kitchen-telemetry-overlay">
              <span className="bestseller-yellow-pill">NABL ISO/IEC 17025 LOGGED</span>
              <strong className="tabular">Batch MRO-2611-MAS01 · PV 1.8 meq/kg</strong>
              <small>0.00% Palm Oil via GC-FID · 58°C Spray · Zero TBHQ</small>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Obsidian Band — Why Post-Bake Spraying Beats Frying + FoPNL Comparator */}
      <section className="obsidian-band" aria-label="FoPNL Red-Hexagon Comparator">
        <div className="obsidian-inner">
          <div className="obsidian-head">
            <div>
              <p className="eyebrow">OIL SCIENCE & NOV 2026 SC FoPNL READINESS</p>
              <h2>Why post-bake spraying beats frying.</h2>
            </div>
            <div className="compare-tabs" role="tablist" aria-label="Compare snack oils">
              {(['moro', 'fried', 'coconut'] as CompareTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={compareTab === tab}
                  className={compareTab === tab ? 'active' : ''}
                  onClick={() => setCompareTab(tab)}
                >
                  {tab === 'moro'
                    ? 'Moro (11% Spray)'
                    : tab === 'fried'
                      ? 'Regular Fried Chips'
                      : 'Coconut-Oil Snacks'}
                </button>
              ))}
            </div>
          </div>

          <div className="compare-board">
            <div className="compare-metrics">
              <div className="compare-title-row">
                <div>
                  <h3>{activeCompare.label}</h3>
                  <p>{activeCompare.oilNote}</p>
                </div>
                <div className="compare-fopnl-status">
                  {activeCompare.warnings.length === 0 ? (
                    <span className="pill-emerald-solid">0 RED WARNINGS</span>
                  ) : (
                    <div className="hex-row">
                      {activeCompare.warnings.map((w) => (
                        <FopnlHexagon key={w} label={w} size={46} />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="compare-bars">
                <div className="compare-bar-item">
                  <div className="compare-bar-head">
                    <span>Saturated Fat / 100g</span>
                    <b className="tabular">{activeCompare.sfaG}g</b>
                  </div>
                  <div className="compare-track">
                    <span
                      className={compareTab === 'moro' ? 'fill-emerald' : 'fill-danger'}
                      style={{ width: `${Math.min(100, (activeCompare.sfaG / 18) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="compare-bar-item">
                  <div className="compare-bar-head">
                    <span>Sodium / 100g</span>
                    <b className="tabular">{activeCompare.sodiumMg} mg</b>
                  </div>
                  <div className="compare-track">
                    <span
                      className={activeCompare.sodiumMg <= 500 ? 'fill-emerald' : 'fill-danger'}
                      style={{
                        width: `${Math.min(100, (activeCompare.sodiumMg / 900) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="compare-bar-item">
                  <div className="compare-bar-head">
                    <span>Thermal Application</span>
                    <b>{activeCompare.smokeTemp}</b>
                  </div>
                </div>
              </div>
            </div>

            {/* Meet Our Two Cold-Pressed Oils */}
            <div className="dual-oils-col">
              <article className="oil-provenance-card">
                <span className="eyebrow">PRIMARY OIL · 48% MUFA</span>
                <h3>Saurashtra Wood-Pressed Groundnut</h3>
                <p>
                  Pressed below 45°C, warm-misted at 58°C. Rich Vitamin E, nutty Indian depth, only
                  1.9g SFA/100g.
                </p>
              </article>
              <article className="oil-provenance-card">
                <span className="eyebrow">PEANUT-FREE · NATURAL SESAMOL</span>
                <h3>Erode Chekku White Sesame</h3>
                <p>
                  Pressed below 45°C with 9–18 month natural antioxidant stability. 100%
                  peanut-free.
                </p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="builder-banner">
        <div className="builder-visual" aria-hidden="true">
          <div className="mini-pack pack-one">
            <span>MORO</span>
            <strong>Desi Masala</strong>
            <small>60g · {money(65)}</small>
          </div>
          <div className="mini-pack pack-two">
            <span>MORO</span>
            <strong>Madras Mix</strong>
            <small>150g · {money(125)}</small>
          </div>
          <div className="mini-pack pack-three">
            <span>MORO</span>
            <strong>Millet Bhujia</strong>
            <small>150g · {money(125)}</small>
          </div>
        </div>
        <div className="builder-copy">
          <p className="eyebrow">VOLUMETRIC BOX BUILDER</p>
          <h2>Pair popped chips & baked namkeens.</h2>
          <p>
            Mix airy 60g chips with dense 150g zipper pouches in crush-proof 5-ply cartons. Unlock
            free shipping at {money(699)} and save up to 12%.
          </p>
          <div className="home-tiers-row">
            {([4, 6, 8, 10] as BoxTierSize[]).map((size) => (
              <button
                key={size}
                type="button"
                className="home-tier-chip"
                onClick={() => {
                  onSelectTier(size)
                  go('box')
                }}
              >
                <b className="tabular">{size}-Pack</b>
                <span>{BOX_TIERS[size].badge}</span>
              </button>
            ))}
          </div>
          <button type="button" className="primary dark" onClick={() => go('box')}>
            Build your custom box <Icon name="arrow" size={16} />
          </button>
        </div>
      </section>

      {/* Eat Better Co Continuous Horizontal Marquee Customer Reviews */}
      <section className="section ebc-reviews-section" aria-label="Verified customer reviews">
        <div className="crowd-header-center">
          <p className="eyebrow">VERIFIED D2C & Q-COM CRUNCHERS</p>
          <h2>
            HAPPY{' '}
            <WavyWord pauseMotion={pauseMotion}>CUSTOMERS</WavyWord>
          </h2>
        </div>

        <div className="ebc-marquee-viewport">
          <div className="ebc-marquee-track">
            {[...CUSTOMER_REVIEWS, ...CUSTOMER_REVIEWS].map((rev, index) => (
              <article
                key={`${rev.name}-${index}`}
                className={`ebc-review-card tone-${rev.tone}`}
                aria-hidden={index >= CUSTOMER_REVIEWS.length}
              >
                <div className="review-stars" aria-label="5 out of 5 stars">
                  ★★★★★
                </div>
                <span className="review-quote-mark left" aria-hidden="true">
                  “
                </span>
                <p className="review-body">{rev.quote}</p>
                <span className="review-quote-mark right" aria-hidden="true">
                  ”
                </span>
                <div className="review-footer">
                  <strong>{rev.name}</strong>
                  <span>
                    {rev.city} · {rev.sku}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Live QR Batch Passport Quick Widget */}
      <section className="section qr-widget-section">
        <div className="qr-widget-card">
          <div>
            <p className="eyebrow">ZERO-LOGIN NABL LAB PASSPORT</p>
            <h2>Check any batch before you crunch.</h2>
            <p>
              Tap a live production lot below to inspect GC-FID 0.00% palm oil, Peroxide Value, and
              claim QR100-MORO on quick-commerce pouches.
            </p>
          </div>
          <div className="qr-widget-pills">
            {['MRO-2611-MAS01', 'MRO-2611-CUR02', 'MRO-2611-BHU03'].map((code) => (
              <button
                key={code}
                type="button"
                className="batch-chip tabular"
                onClick={() => onTraceBatch(code)}
              >
                {code} →
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Eat Better Style Also Available On Quick-Commerce Band */}
      <section className="ebc-available-band" aria-label="Also available on quick-commerce">
        <div className="ebc-available-inner">
          <div className="crowd-header-center">
            <p className="eyebrow">10-MINUTE SINGLE PACKS OR 12% OFF FULL BOXES</p>
            <h2>
              ALSO AVAILABLE{' '}
              <WavyWord pauseMotion={pauseMotion}>ON</WavyWord>
            </h2>
          </div>

          <div className="qcom-tiles-grid">
            {QCOM_PLATFORMS.map((p) => (
              <button
                key={p.name}
                type="button"
                className="qcom-platform-tile"
                onClick={() => (p.isBox ? go('box') : go('shop'))}
              >
                <div className="qcom-logo-square" style={{ backgroundColor: p.bg, color: p.ink }}>
                  <strong>{p.name}</strong>
                </div>
                <span className="qcom-tile-tag">{p.tag}</span>
                <small>{p.detail}</small>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
